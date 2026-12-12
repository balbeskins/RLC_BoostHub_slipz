#include "preset.h"

#include <algorithm>
#include <cctype>
#include <cstdio>
#include <set>

namespace rlcc {

const std::vector<SlotDef>& slotDefs() {
	static const std::vector<SlotDef> defs = {
	    {"body", 0, "body", true, "Karosserie", "Body"},
	    {"decal", 1, "decal", true, "Aufkleber", "Decal"},
	    {"wheels", 2, "wheels", true, "R\xC3\xA4" "der", "Wheels"},
	    {"boost", 3, "boost", true, "Boost", "Boost"},
	    {"antenna", 4, "antenna", true, "Antenne", "Antenna"},
	    {"topper", 5, "topper", true, "Topper", "Topper"},
	    {"finish", 7, "finish", false, "Lackierung", "Paint finish"},
	    {"accent", 12, "finish", false, "Akzent-Finish", "Accent finish"},
	    {"engine", 13, "engine", false, "Motor-Sound", "Engine audio"},
	    {"trail", 14, "trail", true, "Spur", "Trail"},
	    {"goal", 15, "goal", true, "Torexplosion", "Goal explosion"},
	    {"anthem", 18, "anthem", false, "Hymne", "Player anthem"},
	};
	return defs;
}

const SlotDef* slotByKey(const std::string& key) {
	for (auto& s : slotDefs())
		if (key == s.key) return &s;
	return nullptr;
}

const SlotDef* slotByIndex(int index) {
	for (auto& s : slotDefs())
		if (s.index == index) return &s;
	return nullptr;
}

std::string listOfProductSlot(int productSlot) {
	switch (productSlot) {
	case 0: return "body";
	case 1: return "decal";
	case 2: return "wheels";
	case 3: return "boost";
	case 4: return "antenna";
	case 5: return "topper";
	case 7:
	case 12: return "finish";
	case 13: return "engine";
	case 14: return "trail";
	case 15: return "goal";
	case 18: return "anthem";
	default: return "";
	}
}

std::string cleanHex(const std::string& hex) {
	if (hex.size() != 7 || hex[0] != '#') return "";
	std::string out = "#";
	for (size_t k = 1; k < 7; k++) {
		char c = static_cast<char>(std::tolower(static_cast<unsigned char>(hex[k])));
		if (!std::isxdigit(static_cast<unsigned char>(c))) return "";
		out += c;
	}
	return out;
}

std::optional<std::array<uint8_t, 3>> hexToRgb(const std::string& hex) {
	std::string h = cleanHex(hex);
	if (h.empty()) return std::nullopt;
	unsigned v = static_cast<unsigned>(std::stoul(h.substr(1), nullptr, 16));
	return std::array<uint8_t, 3>{static_cast<uint8_t>((v >> 16) & 255), static_cast<uint8_t>((v >> 8) & 255), static_cast<uint8_t>(v & 255)};
}

std::string rgbToHex(const std::array<uint8_t, 3>& c) {
	char buf[8];
	std::snprintf(buf, sizeof buf, "#%02x%02x%02x", c[0], c[1], c[2]);
	return buf;
}

namespace {

int clampPaint(int v) { return std::max(0, std::min(kPaintMax, v)); }

std::string cleanName(const std::string& raw) {
	std::string out;
	bool space = false;
	for (char c : raw) {
		if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
			space = !out.empty();
			continue;
		}
		if (space) out += ' ';
		space = false;
		out += c;
	}
	// at most kNameMax characters, not cutting a UTF-8 sequence
	size_t chars = 0, k = 0;
	for (; k < out.size(); k++) {
		if ((static_cast<unsigned char>(out[k]) & 0xC0) != 0x80) {
			if (chars == static_cast<size_t>(kNameMax)) break;
			chars++;
		}
	}
	return out.substr(0, k);
}

PresetItem itemFrom(const SlotDef& s, const Json& v) {
	PresetItem it;
	it.id = std::max(0, v["id"].asInt());
	it.paint = s.paint ? clampPaint(v["paint"].asInt()) : 0;
	return it;
}

}  // namespace

Preset Preset::fromJson(const Json& j) {
	Preset p;
	p.name = cleanName(j["name"].str());
	for (auto& s : slotDefs()) {
		const Json& v = j["items"][s.key];
		if (!v.isObject()) continue;
		PresetItem it = itemFrom(s, v);
		if (it.id > 0) p.items[s.key] = it;
	}
	for (auto& s : slotDefs()) {
		const Json& v = j["orange"][s.key];
		if (!v.isObject()) continue;
		PresetItem it = itemFrom(s, v);
		if (it.id > 0 || p.items.count(s.key)) p.orange[s.key] = it.id > 0 ? it : PresetItem{};
	}
	for (const char* k : {"blue", "orange", "accent"}) {
		std::string h = cleanHex(j["colors"][k].str());
		if (!h.empty()) p.colors[k] = h;
	}
	p.tidy();
	return p;
}

Json Preset::toJson() const {
	Json j = Json::object();
	j.set("name", name);
	Json it = Json::object();
	for (auto& s : slotDefs()) {
		auto f = items.find(s.key);
		if (f == items.end() || f->second.id <= 0) continue;
		Json v = Json::object();
		v.set("id", f->second.id);
		v.set("paint", f->second.paint);
		it.set(s.key, v);
	}
	j.set("items", it);
	if (orange.empty()) j.set("orange", Json());
	else {
		Json o = Json::object();
		for (auto& s : slotDefs()) {
			auto f = orange.find(s.key);
			if (f == orange.end()) continue;
			Json v = Json::object();
			v.set("id", f->second.id);
			v.set("paint", f->second.paint);
			o.set(s.key, v);
		}
		j.set("orange", o);
	}
	if (colors.empty()) j.set("colors", Json());
	else {
		Json c = Json::object();
		for (const char* k : {"blue", "orange", "accent"}) {
			auto f = colors.find(k);
			if (f != colors.end()) c.set(k, f->second);
		}
		j.set("colors", c);
	}
	return j;
}

std::map<std::string, PresetItem> Preset::side(bool orangeTeam) const {
	std::map<std::string, PresetItem> out = items;
	if (orangeTeam)
		for (auto& kv : orange) {
			if (kv.second.id > 0) out[kv.first] = kv.second;
			else out.erase(kv.first);
		}
	return out;
}

void Preset::setItem(const std::string& slot, bool orangeTeam, std::optional<PresetItem> item) {
	if (!orangeTeam) {
		if (item && item->id > 0) items[slot] = *item;
		else items.erase(slot);
	} else {
		if (item) orange[slot] = *item;  // id 0: your own item on orange
		else orange.erase(slot);        // nothing: the same as blue
	}
	tidy();
}

void Preset::tidy() {
	for (auto it = orange.begin(); it != orange.end();) {
		auto b = items.find(it->first);
		bool sameAsBlue = b != items.end() && it->second.id > 0 && b->second == it->second;
		bool ownWithoutBlue = it->second.id <= 0 && b == items.end();
		if (sameAsBlue || ownWithoutBlue) it = orange.erase(it);
		else ++it;
	}
}

CodeTeam teamLook(const Preset& p, bool orangeTeam, const CodeTeam& own, int drivenBody, const DecalFits& fits) {
	CodeTeam out;
	out.wheelTeam = own.wheelTeam;
	for (auto& kv : own.items)
		if (kv.second.id > 0) out.items[kv.first] = kv.second;
	std::optional<CodeItem> ownDecal;
	if (out.items.count(1)) ownDecal = out.items[1];

	std::set<int> fromPreset;
	for (auto& kv : p.side(orangeTeam)) {
		const SlotDef* s = slotByKey(kv.first);
		if (!s || kv.second.id <= 0) continue;
		out.items[s->index] = CodeItem{kv.second.id, s->paint ? kv.second.paint : 0};
		fromPreset.insert(s->index);
	}
	int body = out.items.count(0) ? out.items[0].id : drivenBody;
	// a decal of the preset that does not fit this body: your own one stays (if that fits)
	if (fromPreset.count(1) && fits && !fits(out.items[1].id, body)) {
		fromPreset.erase(1);
		if (ownDecal) out.items[1] = *ownDecal;
		else out.items.erase(1);
	}
	if (out.items.count(1) && !fromPreset.count(1) && fits && !fits(out.items[1].id, body)) out.items.erase(1);
	// too many items for the code: your own extras go first, highest slots first
	while (out.items.size() > static_cast<size_t>(kCodeMaxItems)) {
		int drop = -1;
		for (auto it = out.items.rbegin(); it != out.items.rend(); ++it)
			if (!fromPreset.count(it->first)) {
				drop = it->first;
				break;
			}
		if (drop < 0) drop = out.items.rbegin()->first;
		out.items.erase(drop);
	}

	out.hasColors = own.hasColors;
	out.primary = own.primary;
	out.accent = own.accent;
	auto team = p.colors.find(orangeTeam ? "orange" : "blue");
	auto accent = p.colors.find("accent");
	std::optional<std::array<uint8_t, 3>> primary = team != p.colors.end() ? hexToRgb(team->second) : std::nullopt;
	std::optional<std::array<uint8_t, 3>> acc = accent != p.colors.end() ? hexToRgb(accent->second) : std::nullopt;
	if (primary || acc) {
		// RL's own team colours when neither the preset nor your setup has a primary colour
		std::array<uint8_t, 3> teamDefault = orangeTeam ? std::array<uint8_t, 3>{0xe8, 0x76, 0x1e} : std::array<uint8_t, 3>{0x24, 0x63, 0xc9};
		out.primary = primary ? *primary : own.hasColors ? own.primary : teamDefault;
		out.accent = acc ? *acc : own.hasColors ? own.accent : std::array<uint8_t, 3>{229, 229, 229};
		out.hasColors = true;
	}
	return out;
}

}  // namespace rlcc
