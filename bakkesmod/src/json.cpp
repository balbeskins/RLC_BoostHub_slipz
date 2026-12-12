#include "json.h"

#include <cmath>
#include <cstdio>
#include <cstdlib>

namespace rlcc {

namespace {

const Json kNull;
const std::string kEmpty;

struct Parser {
	const std::string& s;
	size_t i = 0;
	std::string err;

	void ws() {
		while (i < s.size() && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) i++;
	}
	bool fail(const char* what) {
		if (err.empty()) err = std::string(what) + " at " + std::to_string(i);
		return false;
	}
	static void utf8(std::string& out, unsigned cp) {
		if (cp < 0x80) out += static_cast<char>(cp);
		else if (cp < 0x800) {
			out += static_cast<char>(0xC0 | (cp >> 6));
			out += static_cast<char>(0x80 | (cp & 0x3F));
		} else if (cp < 0x10000) {
			out += static_cast<char>(0xE0 | (cp >> 12));
			out += static_cast<char>(0x80 | ((cp >> 6) & 0x3F));
			out += static_cast<char>(0x80 | (cp & 0x3F));
		} else {
			out += static_cast<char>(0xF0 | (cp >> 18));
			out += static_cast<char>(0x80 | ((cp >> 12) & 0x3F));
			out += static_cast<char>(0x80 | ((cp >> 6) & 0x3F));
			out += static_cast<char>(0x80 | (cp & 0x3F));
		}
	}
	bool hex4(unsigned& v) {
		if (i + 4 > s.size()) return fail("short \\u escape");
		v = 0;
		for (int k = 0; k < 4; k++) {
			char c = s[i++];
			v <<= 4;
			if (c >= '0' && c <= '9') v |= c - '0';
			else if (c >= 'a' && c <= 'f') v |= c - 'a' + 10;
			else if (c >= 'A' && c <= 'F') v |= c - 'A' + 10;
			else return fail("bad \\u escape");
		}
		return true;
	}
	bool string(std::string& out) {
		if (s[i] != '"') return fail("expected a string");
		i++;
		while (i < s.size()) {
			char c = s[i++];
			if (c == '"') return true;
			if (c != '\\') {
				out += c;
				continue;
			}
			if (i >= s.size()) break;
			char e = s[i++];
			switch (e) {
			case '"': out += '"'; break;
			case '\\': out += '\\'; break;
			case '/': out += '/'; break;
			case 'b': out += '\b'; break;
			case 'f': out += '\f'; break;
			case 'n': out += '\n'; break;
			case 'r': out += '\r'; break;
			case 't': out += '\t'; break;
			case 'u': {
				unsigned cp;
				if (!hex4(cp)) return false;
				if (cp >= 0xD800 && cp <= 0xDBFF && i + 6 <= s.size() && s[i] == '\\' && s[i + 1] == 'u') {
					i += 2;
					unsigned lo;
					if (!hex4(lo)) return false;
					cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
				}
				utf8(out, cp);
				break;
			}
			default: return fail("bad escape");
			}
		}
		return fail("unterminated string");
	}
	bool value(Json& out, int depth) {
		if (depth > 64) return fail("too deep");
		ws();
		if (i >= s.size()) return fail("unexpected end");
		char c = s[i];
		if (c == '{') {
			i++;
			out = Json::object();
			ws();
			if (i < s.size() && s[i] == '}') {
				i++;
				return true;
			}
			while (true) {
				ws();
				std::string key;
				if (i >= s.size() || !string(key)) return fail("expected a key");
				ws();
				if (i >= s.size() || s[i] != ':') return fail("expected ':'");
				i++;
				Json v;
				if (!value(v, depth + 1)) return false;
				out.set(key, std::move(v));
				ws();
				if (i < s.size() && s[i] == ',') {
					i++;
					continue;
				}
				if (i < s.size() && s[i] == '}') {
					i++;
					return true;
				}
				return fail("expected ',' or '}'");
			}
		}
		if (c == '[') {
			i++;
			out = Json::array();
			ws();
			if (i < s.size() && s[i] == ']') {
				i++;
				return true;
			}
			while (true) {
				Json v;
				if (!value(v, depth + 1)) return false;
				out.push(std::move(v));
				ws();
				if (i < s.size() && s[i] == ',') {
					i++;
					continue;
				}
				if (i < s.size() && s[i] == ']') {
					i++;
					return true;
				}
				return fail("expected ',' or ']'");
			}
		}
		if (c == '"') {
			std::string str;
			if (!string(str)) return false;
			out = Json(std::move(str));
			return true;
		}
		if (s.compare(i, 4, "true") == 0) {
			i += 4;
			out = Json(true);
			return true;
		}
		if (s.compare(i, 5, "false") == 0) {
			i += 5;
			out = Json(false);
			return true;
		}
		if (s.compare(i, 4, "null") == 0) {
			i += 4;
			out = Json();
			return true;
		}
		if (c == '-' || (c >= '0' && c <= '9')) {
			const char* start = s.c_str() + i;
			char* end = nullptr;
			double d = std::strtod(start, &end);
			if (end == start) return fail("bad number");
			i += static_cast<size_t>(end - start);
			out = Json(d);
			return true;
		}
		return fail("unexpected character");
	}
};

void escape(std::string& out, const std::string& s) {
	out += '"';
	for (unsigned char c : s) {
		switch (c) {
		case '"': out += "\\\""; break;
		case '\\': out += "\\\\"; break;
		case '\n': out += "\\n"; break;
		case '\r': out += "\\r"; break;
		case '\t': out += "\\t"; break;
		default:
			if (c < 0x20) {
				char buf[8];
				std::snprintf(buf, sizeof buf, "\\u%04x", c);
				out += buf;
			} else out += static_cast<char>(c);  // UTF-8 passes through as it is
		}
	}
	out += '"';
}

}  // namespace

Json Json::parse(const std::string& text, std::string* error) {
	// a UTF-8 byte order mark is not JSON, but editors write it
	size_t start = text.size() >= 3 && static_cast<unsigned char>(text[0]) == 0xEF && static_cast<unsigned char>(text[1]) == 0xBB &&
	                       static_cast<unsigned char>(text[2]) == 0xBF
	                   ? 3
	                   : 0;
	Parser p{text};
	p.i = start;
	Json out;
	if (!p.value(out, 0)) {
		if (error) *error = p.err;
		return Json();
	}
	p.ws();
	if (p.i != text.size()) {
		if (error) *error = "trailing characters at " + std::to_string(p.i);
		return Json();
	}
	return out;
}

const std::string& Json::asString() const { return type_ == Type::String ? str_ : kEmpty; }

const Json& Json::operator[](size_t i) const { return type_ == Type::Array && i < arr_.size() ? arr_[i] : kNull; }

Json& Json::push(Json v) {
	if (type_ != Type::Array) *this = array();
	arr_.push_back(std::move(v));
	return arr_.back();
}

bool Json::has(const std::string& key) const {
	if (type_ != Type::Object) return false;
	for (auto& kv : obj_)
		if (kv.first == key) return true;
	return false;
}

const Json& Json::operator[](const std::string& key) const {
	if (type_ != Type::Object) return kNull;
	for (auto& kv : obj_)
		if (kv.first == key) return kv.second;
	return kNull;
}

Json& Json::set(const std::string& key, Json v) {
	if (type_ != Type::Object) *this = object();
	for (auto& kv : obj_)
		if (kv.first == key) {
			kv.second = std::move(v);
			return kv.second;
		}
	obj_.emplace_back(key, std::move(v));
	return obj_.back().second;
}

void Json::erase(const std::string& key) {
	for (auto it = obj_.begin(); it != obj_.end(); ++it)
		if (it->first == key) {
			obj_.erase(it);
			return;
		}
}

std::string Json::dump(int indent) const {
	std::string out;
	write(out, indent, 0);
	return out;
}

void Json::write(std::string& out, int indent, int depth) const {
	auto nl = [&](int d) {
		if (indent < 0) return;
		out += '\n';
		out.append(static_cast<size_t>(indent * d), ' ');
	};
	switch (type_) {
	case Type::Null: out += "null"; break;
	case Type::Bool: out += bool_ ? "true" : "false"; break;
	case Type::Number: {
		if (!std::isfinite(num_)) {
			out += "null";
			break;
		}
		double r = std::round(num_);
		char buf[40];
		if (r == num_ && std::fabs(num_) < 9e15) std::snprintf(buf, sizeof buf, "%lld", static_cast<long long>(r));
		else std::snprintf(buf, sizeof buf, "%.9g", num_);
		out += buf;
		break;
	}
	case Type::String: escape(out, str_); break;
	case Type::Array:
		out += '[';
		for (size_t k = 0; k < arr_.size(); k++) {
			if (k) out += ',';
			nl(depth + 1);
			arr_[k].write(out, indent, depth + 1);
		}
		if (!arr_.empty()) nl(depth);
		out += ']';
		break;
	case Type::Object:
		out += '{';
		for (size_t k = 0; k < obj_.size(); k++) {
			if (k) out += ',';
			nl(depth + 1);
			escape(out, obj_[k].first);
			out += indent < 0 ? ":" : ": ";
			obj_[k].second.write(out, indent, depth + 1);
		}
		if (!obj_.empty()) nl(depth);
		out += '}';
		break;
	}
}

}  // namespace rlcc
