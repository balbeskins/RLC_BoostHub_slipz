#include "kickoff.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace rlcc {
namespace kickoff {

bool parse(const Json& cmd, Hold* out, std::string* why) {
	auto no = [&](const char* w) {
		if (why) *why = w;
		return false;
	};
	if (!cmd["on"].isBool()) return no("no on (true or false)");
	Hold h;
	h.match = cmd["match"].asInt(-1);
	h.on = cmd["on"].asBool();
	const Json& r = cmd["release"];
	if (r.isString() && !r.str().empty()) h.release = r.str();
	if (h.release != "focus+input") {
		if (why) *why = "release \"" + h.release + "\" unknown: focus+input";
		h.release = "focus+input";
	}
	double t = cmd["timeout"].asNumber(kDefaultTimeoutS);
	if (!std::isfinite(t)) t = kDefaultTimeoutS;
	h.timeoutS = static_cast<int>(std::lround(std::max<double>(kMinTimeoutS, std::min<double>(kMaxTimeoutS, t))));
	const Json& l = cmd["lang"];
	if (l.isString()) h.lang = l.str() == "de" ? 1 : l.str() == "en" ? 0 : -1;
	*out = h;
	return true;
}

std::string readyLine(bool german) { return german ? "Bereit? Drück eine Taste" : "Ready? Press any button"; }

std::string startsInLine(int secondsLeft, bool german) {
	secondsLeft = std::max(0, secondsLeft);
	char b[16];
	std::snprintf(b, sizeof b, "%d:%02d", secondsLeft / 60, secondsLeft % 60);
	return (german ? "Startet von selbst in " : "Starts by itself in ") + std::string(b);
}

bool PressWatch::update(bool front, int64_t now, const std::vector<bool>& down) {
	bool first = prev_.size() != down.size();
	std::vector<bool> before = std::move(prev_);
	prev_ = down;
	if (!front) {
		frontSince_ = -1;
		return false;
	}
	if (frontSince_ < 0) frontSince_ = now;
	if (first || !settled(now)) return false;  // only read: a key held from before (Alt of Alt+Tab) is not a press
	for (size_t i = 0; i < down.size(); i++)
		if (down[i] && !before[i]) return true;
	return false;
}

}  // namespace kickoff
}  // namespace rlcc
