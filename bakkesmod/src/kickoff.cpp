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

bool BotWait::has(const std::vector<int>& v, int x) { return std::find(v.begin(), v.end(), x) != v.end(); }

bool BotWait::start(int pid, int64_t at) {
	if (at > 0 && at < armed_ - kBotStaleMs) return false;
	if (has(started_, pid)) return false;
	started_.push_back(pid);
	return true;
}

bool BotWait::ready(int pid, int64_t at) {
	if (at > 0 && at < armed_ - kBotStaleMs) return false;
	if (!has(started_, pid)) started_.push_back(pid);  // its start may have come too late or been missed
	if (has(ready_, pid)) return false;
	ready_.push_back(pid);
	return true;
}

bool BotWait::pending() const {
	for (int pid : started_)
		if (!has(ready_, pid)) return true;
	return false;
}

bool releaseAfterPress(const BotWait& w, int64_t holdAt, int64_t pressAt, int64_t now) {
	if (pressAt <= 0) return false;
	if (now - pressAt >= kBotWaitMs) return true;   // never longer than this after the press
	if (now - holdAt < kBotGraceMs) return false;   // the relays may still be starting
	return !w.pending();
}

std::string botsLine(int ready, int started, bool german) {
	char b[64];
	std::snprintf(b, sizeof b, "%s %d/%d", german ? "Bots laden \xe2\x80\xa6" : "Bots loading \xe2\x80\xa6", ready, started);
	return b;
}

float playedSeconds(bool unlimited, float totalPlayed, float configured, float remaining, int shortClock) {
	if (unlimited) return std::max(0.f, totalPlayed);
	const float start = (shortClock > 0 && static_cast<float>(shortClock) < configured) ? static_cast<float>(shortClock) : configured;
	return std::max(0.f, start - std::max(0.f, remaining));
}

}  // namespace kickoff
}  // namespace rlcc
