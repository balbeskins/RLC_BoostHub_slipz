#include "keys.h"

namespace rlcc {
namespace keys {

namespace {
const char* kNames[kActions] = {"search", "searchFree", "forfeit", "reply1", "reply2"};
}  // namespace

const char* name(int action) { return action >= 0 && action < kActions ? kNames[action] : "?"; }

Config defaults() {
	Config c;
	const char* pad[kActions] = {"XboxTypeS_X", "XboxTypeS_Back", "XboxTypeS_X", "XboxTypeS_DPad_Up", "XboxTypeS_DPad_Left"};
	const char* kb[kActions] = {"F", "Tab", "F", "One", "Two"};
	const char* de[kActions] = {"Viereck (X) oder F", "Touchpad/View oder Tab", "Viereck (X) oder F", "Steuerkreuz oben oder 1", "Steuerkreuz links oder 2"};
	const char* en[kActions] = {"Square (X) or F", "Touchpad/View or Tab", "Square (X) or F", "D-pad up or 1", "D-pad left or 2"};
	for (int a = 0; a < kActions; a++) {
		c.pad[a] = pad[a];
		c.kb[a] = kb[a];
		c.labelDe[a] = de[a];
		c.labelEn[a] = en[a];
	}
	return c;
}

bool validKey(const std::string& k) {
	if (k.empty() || k.size() > 40) return false;
	for (char ch : k)
		if (!((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '_')) return false;
	return true;
}

namespace {
/** a hint's text: printable, at most 60 bytes (cut on a whole UTF-8 character) */
bool soundLabel(const std::string& s) {
	if (s.empty() || s.size() > 60) return false;
	for (unsigned char ch : s)
		if (ch < 0x20) return false;
	return true;
}
}  // namespace

bool parse(const Json& j, Config* out, std::string* why) {
	if (!j.isObject()) {
		if (why) *why = "not an object";
		return false;
	}
	Config c = defaults();
	const Json& pad = j["pad"];
	const Json& kb = j["kb"];
	const Json& label = j["label"];
	int bad = 0;
	for (int a = 0; a < kActions; a++) {
		const std::string p = pad[kNames[a]].str(""), k = kb[kNames[a]].str("");
		if (validKey(p)) c.pad[a] = p;
		else if (!p.empty()) bad++;
		if (validKey(k)) c.kb[a] = k;
		else if (!k.empty()) bad++;
		const std::string de = label["de"][kNames[a]].str(""), en = label["en"][kNames[a]].str("");
		if (soundLabel(de)) c.labelDe[a] = de;
		if (soundLabel(en)) c.labelEn[a] = en;
	}
	if (bad && why) *why = std::to_string(bad) + " key name(s) not taken (their defaults stay)";
	*out = c;
	return true;
}

Json toJson(const Config& c) {
	Json j = Json::object();
	Json pad = Json::object(), kb = Json::object(), de = Json::object(), en = Json::object();
	for (int a = 0; a < kActions; a++) {
		pad.set(kNames[a], c.pad[a]);
		kb.set(kNames[a], c.kb[a]);
		de.set(kNames[a], c.labelDe[a]);
		en.set(kNames[a], c.labelEn[a]);
	}
	Json label = Json::object();
	label.set("de", de);
	label.set("en", en);
	j.set("pad", pad);
	j.set("kb", kb);
	j.set("label", label);
	return j;
}

const std::string& label(const Config& c, int action, bool de) {
	static const std::string none;
	if (action < 0 || action >= kActions) return none;
	return de ? c.labelDe[action] : c.labelEn[action];
}

}  // namespace keys
}  // namespace rlcc
