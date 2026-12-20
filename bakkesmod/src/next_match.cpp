#include "next_match.h"

#include <algorithm>
#include <cstdio>

namespace rlcc {
namespace nextmatch {

namespace {

/** at most `max` bytes, never in the middle of a UTF-8 character */
std::string cut(const std::string& s, size_t max) {
	if (s.size() <= max) return s;
	size_t n = max;
	while (n > 0 && (static_cast<unsigned char>(s[n]) & 0xC0) == 0x80) n--;
	return s.substr(0, n);
}

}  // namespace

State parse(const Json& cmd) {
	State st;
	if (!cmd.isObject()) return st;
	const std::string s = cmd["stage"].str("off");
	st.stage = s == "offer" ? Stage::Offer : s == "search" ? Stage::Search : s == "found" ? Stage::Found : s == "wait" ? Stage::Wait : Stage::Off;
	if (st.stage == Stage::Off) return st;
	st.title = cut(cmd["title"].str(""), kTextMax);
	st.head = cut(cmd["head"].str(""), kTextMax);
	st.sub = cut(cmd["sub"].str(""), kTextMax);
	const int mode = cmd["mode"].isNumber() ? cmd["mode"].asInt() : 0;
	st.mode = mode >= 1 && mode <= 3 ? mode : 0;
	const int64_t wait = cmd["waitMs"].isNumber() ? static_cast<int64_t>(cmd["waitMs"].asNumber()) : 0;
	st.waitMs = std::max<int64_t>(0, std::min<int64_t>(wait, 600000));
	return st;
}

const char* name(Stage s) {
	switch (s) {
	case Stage::Offer: return "offer";
	case Stage::Asked: return "asked";
	case Stage::Search: return "search";
	case Stage::Found: return "found";
	case Stage::Wait: return "wait";
	default: return "off";
	}
}

float holdFrac(int64_t since, int64_t now) {
	if (since <= 0 || now < since) return 0.f;
	return std::min(1.f, static_cast<float>(now - since) / static_cast<float>(kHoldMs));
}

std::string clock(int64_t ms) {
	const int64_t s = std::max<int64_t>(0, ms) / 1000;
	char buf[24];
	std::snprintf(buf, sizeof buf, "%lld:%02lld", static_cast<long long>(s / 60), static_cast<long long>(s % 60));
	return buf;
}

std::string holdLine(bool de, bool freeplay, const std::string& keys) {
	if (keys.empty()) return holdLine(de, freeplay);
	return de ? keys + " halten: erneut suchen" : "Hold " + keys + " to search again";
}

std::string holdLine(bool de, bool freeplay) {
	if (freeplay) return de ? "Touchpad/View oder Tab halten: erneut suchen" : "Hold Touchpad/View or Tab to search again";
	return de ? "Quadrat (X) oder F halten: erneut suchen" : "Hold Square (X) or F to search again";
}

}  // namespace nextmatch
}  // namespace rlcc
