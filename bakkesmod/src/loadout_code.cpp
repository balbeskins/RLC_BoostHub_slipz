#include "loadout_code.h"

namespace rlcc {

namespace {

const char* kB64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

class BitWriter {
public:
	void put(uint32_t value, int bits) {
		for (int k = 0; k < bits; k++, pos_++) {
			size_t byte = pos_ >> 3;
			if (byte >= bytes_.size()) bytes_.push_back(0);
			if ((value >> k) & 1u) bytes_[byte] |= static_cast<uint8_t>(1u << (pos_ & 7));
		}
	}
	/** overwrite bits already written (the header's size and check byte) */
	void putAt(size_t at, uint32_t value, int bits) {
		for (int k = 0; k < bits; k++, at++) {
			uint8_t mask = static_cast<uint8_t>(1u << (at & 7));
			if ((value >> k) & 1u) bytes_[at >> 3] |= mask;
			else bytes_[at >> 3] &= static_cast<uint8_t>(~mask);
		}
	}
	size_t bits() const { return pos_; }
	std::vector<uint8_t>& bytes() { return bytes_; }

private:
	std::vector<uint8_t> bytes_;
	size_t pos_ = 0;
};

class BitReader {
public:
	explicit BitReader(const std::vector<uint8_t>& b) : b_(b) {}
	bool get(int bits, uint32_t& out) {
		out = 0;
		for (int k = 0; k < bits; k++, pos_++) {
			size_t byte = pos_ >> 3;
			if (byte >= b_.size()) return false;
			out |= static_cast<uint32_t>((b_[byte] >> (pos_ & 7)) & 1u) << k;
		}
		return true;
	}

private:
	const std::vector<uint8_t>& b_;
	size_t pos_ = 0;
};

bool writeTeam(BitWriter& w, const CodeTeam& t) {
	std::vector<std::pair<int, CodeItem>> list;
	for (auto& kv : t.items) {
		if (kv.second.id <= 0) continue;
		if (kv.first < 0 || kv.first > 31 || kv.second.id > 0xFFFF) return false;
		list.emplace_back(kv.first, kv.second);
	}
	if (list.size() > static_cast<size_t>(kCodeMaxItems)) return false;
	w.put(static_cast<uint32_t>(list.size()), 4);
	for (auto& it : list) {
		w.put(static_cast<uint32_t>(it.first), 5);
		w.put(static_cast<uint32_t>(it.second.id), 16);
		int paint = it.second.paint > 0 && it.second.paint < 64 ? it.second.paint : 0;
		w.put(paint ? 1 : 0, 1);
		if (paint) w.put(static_cast<uint32_t>(paint), 6);
	}
	w.put(t.hasColors ? 1 : 0, 1);
	if (t.hasColors) {
		for (uint8_t c : t.primary) w.put(c, 8);
		for (uint8_t c : t.accent) w.put(c, 8);
	}
	w.put(static_cast<uint32_t>(t.wheelTeam & 0x3F), 6);
	return true;
}

bool readTeam(BitReader& r, int version, CodeTeam& t) {
	uint32_t count, v;
	if (!r.get(4, count)) return false;
	for (uint32_t k = 0; k < count; k++) {
		uint32_t slot, id, painted, paint = 0;
		if (!r.get(5, slot) || !r.get(version >= 4 ? 16 : 13, id) || !r.get(1, painted)) return false;
		if (painted && !r.get(6, paint)) return false;
		t.items[static_cast<int>(slot)] = CodeItem{static_cast<int>(id), static_cast<int>(paint)};
	}
	if (!r.get(1, v)) return false;
	t.hasColors = v != 0;
	if (t.hasColors) {
		for (auto& c : t.primary) {
			if (!r.get(8, v)) return false;
			c = static_cast<uint8_t>(v);
		}
		for (auto& c : t.accent) {
			if (!r.get(8, v)) return false;
			c = static_cast<uint8_t>(v);
		}
	}
	t.wheelTeam = 0;
	if (version > 2) {
		if (!r.get(6, v)) return false;
		t.wheelTeam = static_cast<int>(v);
	}
	return true;
}

}  // namespace

std::string base64Encode(const std::vector<uint8_t>& b) {
	std::string out;
	size_t i = 0;
	for (; i + 2 < b.size(); i += 3) {
		uint32_t n = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
		out += kB64[(n >> 18) & 63];
		out += kB64[(n >> 12) & 63];
		out += kB64[(n >> 6) & 63];
		out += kB64[n & 63];
	}
	if (i + 1 == b.size()) {
		uint32_t n = b[i] << 16;
		out += kB64[(n >> 18) & 63];
		out += kB64[(n >> 12) & 63];
		out += "==";
	} else if (i + 2 == b.size()) {
		uint32_t n = (b[i] << 16) | (b[i + 1] << 8);
		out += kB64[(n >> 18) & 63];
		out += kB64[(n >> 12) & 63];
		out += kB64[(n >> 6) & 63];
		out += '=';
	}
	return out;
}

std::optional<std::vector<uint8_t>> base64Decode(const std::string& text) {
	std::vector<uint8_t> out;
	uint32_t acc = 0;
	int bits = 0;
	for (char c : text) {
		int v;
		if (c >= 'A' && c <= 'Z') v = c - 'A';
		else if (c >= 'a' && c <= 'z') v = c - 'a' + 26;
		else if (c >= '0' && c <= '9') v = c - '0' + 52;
		else if (c == '+' || c == '-') v = 62;
		else if (c == '/' || c == '_') v = 63;
		else if (c == '=' || c == ' ' || c == '\r' || c == '\n' || c == '\t') continue;
		else return std::nullopt;
		acc = (acc << 6) | static_cast<uint32_t>(v);
		bits += 6;
		if (bits >= 8) {
			bits -= 8;
			out.push_back(static_cast<uint8_t>((acc >> bits) & 0xFF));
		}
	}
	return out;
}

std::string encodeLoadout(const LoadoutCode& code) {
	BitWriter w;
	w.put(kCodeVersion, 6);
	w.put(0, 10);  // size, written below
	w.put(0, 8);   // check byte, written below
	bool same = !code.orange.has_value();
	w.put(same ? 1 : 0, 1);
	if (!writeTeam(w, code.blue)) return "";
	if (!same && !writeTeam(w, *code.orange)) return "";
	size_t size = (w.bits() + 7) / 8;
	if (size > 1023) return "";
	w.bytes().resize(size, 0);
	w.putAt(6, static_cast<uint32_t>(size), 10);
	uint8_t check = 0xFF;
	for (size_t k = 3; k < size; k++) check ^= w.bytes()[k];
	w.putAt(16, check, 8);
	return base64Encode(w.bytes());
}

std::optional<LoadoutCode> decodeLoadout(const std::string& text) {
	auto bytes = base64Decode(text);
	if (!bytes || bytes->size() < 4) return std::nullopt;
	BitReader r(*bytes);
	uint32_t version, size, check, same;
	if (!r.get(6, version) || !r.get(10, size) || !r.get(8, check)) return std::nullopt;
	if (size > bytes->size() || size < 4) return std::nullopt;
	uint8_t sum = 0xFF;
	for (size_t k = 3; k < size; k++) sum ^= (*bytes)[k];
	if (sum != check) return std::nullopt;
	if (!r.get(1, same)) return std::nullopt;
	LoadoutCode out;
	out.version = static_cast<int>(version);
	if (!readTeam(r, out.version, out.blue)) return std::nullopt;
	if (!same) {
		CodeTeam orange;
		if (!readTeam(r, out.version, orange)) return std::nullopt;
		out.orange = orange;
	}
	return out;
}

}  // namespace rlcc
