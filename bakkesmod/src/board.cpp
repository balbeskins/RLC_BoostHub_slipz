#include "board.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>

namespace rlcc {
namespace board {

namespace {
const char* const kNames[] = {"off", "pro", "minimal", "cyber"};

int hexDigit(char c) {
	if (c >= '0' && c <= '9') return c - '0';
	if (c >= 'a' && c <= 'f') return c - 'a' + 10;
	if (c >= 'A' && c <= 'F') return c - 'A' + 10;
	return -1;
}

/** a file name the plugin may open: letters, digits, "-", "_", "." and nothing that leaves the folder */
bool safeFile(const std::string& f) {
	if (f.empty() || f.size() > 120 || f[0] == '.') return false;
	for (char c : f)
		if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '-' || c == '_' || c == '.')) return false;
	return f.find("..") == std::string::npos;
}

Team readTeam(const Json& j) {
	Team t;
	if (!j.isObject()) return t;
	t.name = j["name"].str();
	if (t.name.size() > 64) t.name = t.name.substr(0, 64);
	t.tag = tagOf(t.name, j["tag"].str());
	t.hasColor = parseColor(j["color"].str(), &t.color);
	if (!parseColor(j["color2"].str(), &t.color2)) t.color2 = shade(t.color, -0.55f);
	const std::string logo = j["logo"].str();
	if (safeFile(logo)) t.logo = logo;
	return t;
}

int clampInt(int v, int lo, int hi) { return std::max(lo, std::min(hi, v)); }
}  // namespace

const char* name(Design d) {
	int i = static_cast<int>(d);
	return i >= 0 && i < 4 ? kNames[i] : kNames[0];
}

bool fromName(const std::string& s, Design* out) {
	for (int i = 0; i < 4; i++)
		if (s == kNames[i]) {
			if (out) *out = static_cast<Design>(i);
			return true;
		}
	return false;
}

bool parse(const Json& cmd, Profile* out, std::string* why) {
	if (!out) return false;
	if (!cmd.isObject()) {
		if (why) *why = "not an object";
		return false;
	}
	Profile p;
	const std::string d = cmd["design"].str("off");
	if (!fromName(d, &p.design)) {
		if (why) *why = "design \"" + d + "\" unknown: off";
		p.design = Design::Off;
	}
	p.on = p.design != Design::Off;
	p.match = cmd["match"].isNumber() ? cmd["match"].asInt() : -1;
	p.team[0] = readTeam(cmd["blue"]);
	p.team[1] = readTeam(cmd["orange"]);
	const Json& s = cmd["series"];
	if (s.isObject()) {
		p.bestOf = clampInt(s["bestOf"].asInt(1), 1, 15);
		p.game = clampInt(s["game"].asInt(1), 1, p.bestOf);
		const int need = winsNeeded(p.bestOf);
		p.wins[0] = clampInt(s["blue"].asInt(0), 0, std::max(0, need - 1));
		p.wins[1] = clampInt(s["orange"].asInt(0), 0, std::max(0, need - 1));
	}
	p.event = cmd["event"].str();
	p.round = cmd["round"].str();
	if (p.event.size() > 60) p.event = p.event.substr(0, 60);
	if (p.round.size() > 60) p.round = p.round.substr(0, 60);
	p.hubLine = cmd["hubLine"].asBool(true);
	*out = p;
	return true;
}

bool parseColor(const std::string& s, uint32_t* out) {
	if (s.size() != 7 && s.size() != 4) return false;
	if (s[0] != '#') return false;
	uint32_t v = 0;
	if (s.size() == 7) {
		for (size_t i = 1; i < 7; i++) {
			int d = hexDigit(s[i]);
			if (d < 0) return false;
			v = (v << 4) | static_cast<uint32_t>(d);
		}
	} else {
		for (size_t i = 1; i < 4; i++) {
			int d = hexDigit(s[i]);
			if (d < 0) return false;
			v = (v << 8) | static_cast<uint32_t>(d * 17);
		}
	}
	if (out) *out = v;
	return true;
}

std::string tagOf(const std::string& name, const std::string& given) {
	std::string g;
	for (char c : given)
		if (c != ' ') g += c;
	if (!g.empty()) return upper(g.size() > 5 ? g.substr(0, 5) : g);
	std::string initials, letters;
	bool start = true;
	for (char c : name) {
		const unsigned char u = static_cast<unsigned char>(c);
		if (c == ' ' || c == '-' || c == '_' || c == '.') {
			start = true;
			continue;
		}
		if (u < 0x80 && std::isalnum(u)) {
			if (start) initials += c;
			if (letters.size() < 3) letters += c;
		}
		start = false;
	}
	const std::string t = initials.size() >= 2 ? initials.substr(0, 4) : letters;
	return upper(t);
}

std::string upper(const std::string& utf8) {
	std::string out;
	out.reserve(utf8.size());
	for (size_t i = 0; i < utf8.size(); i++) {
		const unsigned char c = static_cast<unsigned char>(utf8[i]);
		if (c < 0x80) {
			out += static_cast<char>(std::toupper(c));
		} else if (c == 0xC3 && i + 1 < utf8.size()) {
			// Latin-1 letters: U+00E0..U+00FE (not ÷) are the lower case of U+00C0..U+00DE
			unsigned char d = static_cast<unsigned char>(utf8[i + 1]);
			if (d >= 0xA0 && d <= 0xBE && d != 0xB7) d = static_cast<unsigned char>(d - 0x20);
			out += static_cast<char>(c);
			out += static_cast<char>(d);
			i++;
		} else {
			out += static_cast<char>(c);
		}
	}
	return out;
}

std::string clock(int seconds, bool overtime) {
	const int s = std::max(0, seconds);
	char buf[24];
	std::snprintf(buf, sizeof buf, "%s%d:%02d", overtime ? "+" : "", s / 60, s % 60);
	return buf;
}

std::string gameLine(int game, int bestOf, bool german) {
	if (bestOf <= 1) return "";
	char buf[40];
	std::snprintf(buf, sizeof buf, "%s %d / BO%d", german ? "SPIEL" : "GAME", std::max(1, game), bestOf);
	return buf;
}

std::string eventLine(const Profile& p) {
	std::string out;
	auto add = [&](const std::string& s) {
		if (s.empty()) return;
		if (!out.empty()) out += "  //  ";
		out += upper(s);
	};
	add(p.event);
	add(p.round);
	if (!out.empty() && p.bestOf > 1) add("BO" + std::to_string(p.bestOf));
	return out;
}

int winsNeeded(int bestOf) { return bestOf <= 1 ? 0 : bestOf / 2 + 1; }

uint32_t textOn(uint32_t rgb) {
	const float r = ((rgb >> 16) & 0xFF) / 255.f, g = ((rgb >> 8) & 0xFF) / 255.f, b = (rgb & 0xFF) / 255.f;
	const float lum = 0.2126f * r + 0.7152f * g + 0.0722f * b;
	return lum > 0.6f ? 0x111317u : 0xFFFFFFu;
}

void fitAspect(float w, float h, float* fx, float* fy) {
	float x = 1.f, y = 1.f;
	if (w > 0.f && h > 0.f) {
		if (w >= h) y = h / w;
		else x = w / h;
	}
	if (fx) *fx = x;
	if (fy) *fy = y;
}

uint32_t shade(uint32_t rgb, float amount) {
	const float a = std::max(-1.f, std::min(1.f, amount));
	auto ch = [&](int shift) {
		const float c = static_cast<float>((rgb >> shift) & 0xFF);
		const float v = a >= 0.f ? c + (255.f - c) * a : c * (1.f + a);
		return static_cast<uint32_t>(std::lround(std::max(0.f, std::min(255.f, v)))) << shift;
	};
	return ch(16) | ch(8) | ch(0);
}

float distance(uint32_t a, uint32_t b) {
	const float dr = static_cast<float>(static_cast<int>((a >> 16) & 0xFF) - static_cast<int>((b >> 16) & 0xFF));
	const float dg = static_cast<float>(static_cast<int>((a >> 8) & 0xFF) - static_cast<int>((b >> 8) & 0xFF));
	const float db = static_cast<float>(static_cast<int>(a & 0xFF) - static_cast<int>(b & 0xFF));
	return std::sqrt(dr * dr + dg * dg + db * db);
}

Size size(Design d, float sw, float sh, bool event, bool game) {
	Size z;
	if (d == Design::Off || sw <= 0.f || sh <= 0.f) return z;
	float w = 1.f, top = 0.f, main = 0.f, below = 0.f, centre = 0.f;
	switch (d) {
	case Design::Pro:
		w = 1.04f;
		top = event ? 0.030f : 0.012f;
		main = 0.078f;
		below = game ? 0.030f : 0.f;
		centre = 0.42f;
		break;
	case Design::Minimal:
		w = 0.98f;
		top = 0.016f;
		main = 0.074f;
		below = game ? 0.028f : 0.f;
		centre = 0.40f;
		break;
	case Design::Cyber:
		w = 0.96f;
		top = event ? 0.034f : 0.014f;
		main = 0.076f;
		below = game ? 0.032f : 0.f;
		centre = 0.42f;
		break;
	default: break;
	}
	// never wider than the screen (4:3 and 5:4); the middle never narrower than the game's own scorebug
	z.width = std::round(std::min(w * sh, 0.96f * sw));
	z.centreW = std::round(std::max(kNativeW * sh, std::min(centre * sh, z.width * 0.5f)));
	z.mainTop = std::round(top * sh);
	z.mainH = std::round(std::max(main * sh, kNativeH * sh - z.mainTop + 2.f));
	z.height = z.mainTop + z.mainH + std::round(below * sh);
	return z;
}

}  // namespace board
}  // namespace rlcc
