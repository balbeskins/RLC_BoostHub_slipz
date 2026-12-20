// The casters in Rocket League: the pure part (caster.h).
#include "caster.h"

#include <algorithm>

namespace rlcc {
namespace caster {

namespace {
/** at most `max` bytes, never in the middle of a UTF-8 letter; line breaks become spaces */
std::string cut(std::string s, size_t max) {
	for (char& ch : s)
		if (ch == '\n' || ch == '\r' || ch == '\t') ch = ' ';
	if (s.size() <= max) return s;
	size_t n = max;
	while (n > 0 && (static_cast<unsigned char>(s[n]) & 0xC0) == 0x80) n--;
	return s.substr(0, n);
}
std::string trim(const std::string& s) {
	size_t a = s.find_first_not_of(' '), b = s.find_last_not_of(' ');
	return a == std::string::npos ? "" : s.substr(a, b - a + 1);
}
size_t letters(const std::string& s) {
	size_t n = 0;
	for (unsigned char ch : s)
		if ((ch & 0xC0) != 0x80) n++;
	return n;
}
}  // namespace

int64_t durationMs(const std::string& text) {
	return std::min<int64_t>(9000, 4000 + 40 * static_cast<int64_t>(letters(text)));
}

bool parse(const Json& c, bool* on, std::vector<Line>* lines, std::string* why) {
	if (!c.isObject()) {
		if (why) *why = "not an object";
		return false;
	}
	*on = c["on"].asBool(false);
	lines->clear();
	int bad = 0;
	const Json& list = c["lines"];
	for (size_t i = 0; i < list.size() && i < 12; i++) {
		const Json& l = list[i];
		Line x;
		x.id = l["id"].asInt(0);
		x.text = trim(cut(l["text"].str(), kTextMax));
		x.name = trim(cut(l["name"].str(), kNameMax));
		x.color = l["who"].str() == "color";
		if (x.id <= 0 || x.text.empty()) {
			bad++;
			continue;
		}
		lines->push_back(std::move(x));
	}
	if (why) *why = bad ? std::to_string(bad) + " line(s) without an id or a text were dropped" : "";
	return true;
}

void add(Captions& c, const std::vector<Line>& lines) {
	for (const Line& l : lines) {
		if (l.id <= c.lastId) continue;
		c.lastId = l.id;
		Line w = l;
		w.from = w.until = 0;
		c.waiting.push_back(std::move(w));
	}
	if (c.waiting.size() > kQueueMax) c.waiting.erase(c.waiting.begin(), c.waiting.begin() + (c.waiting.size() - kQueueMax));
}

void tick(Captions& c, int64_t now) {
	c.shown.erase(std::remove_if(c.shown.begin(), c.shown.end(), [&](const Line& l) { return now >= l.until; }), c.shown.end());
	while (!c.waiting.empty() && static_cast<int>(c.shown.size()) < kShownMax) {
		Line l = std::move(c.waiting.front());
		c.waiting.erase(c.waiting.begin());
		l.from = now;
		l.until = now + durationMs(l.text);
		c.shown.push_back(std::move(l));
	}
}

void clear(Captions& c) {
	c.shown.clear();
	c.waiting.clear();
}

float alpha(const Line& l, int64_t now) {
	if (now < l.from || now >= l.until) return 0.f;
	const float in = static_cast<float>(now - l.from) / 300.f, out = static_cast<float>(l.until - now) / 300.f;
	return std::max(0.f, std::min(1.f, std::min(in, out)));
}

int clockMark(Clock& k, int left, bool ot) {
	const int before = k.last;
	k.last = left;
	if (ot || before < 0 || left < 0) return 0;
	if (!k.said60 && before > 60 && left <= 60) {
		k.said60 = true;
		return 60;
	}
	if (!k.said30 && before > 30 && left <= 30) {
		k.said30 = true;
		k.said60 = true;  // a match that starts under a minute says its 30 alone
		return 30;
	}
	return 0;
}

std::string creditFor(const Credit& c, int64_t now, int64_t withinMs) {
	return !c.name.empty() && c.at > 0 && now - c.at <= withinMs ? c.name : "";
}

Json event(const std::string& type) {
	Json j = Json::object();
	j.set("type", type);
	return j;
}

Json goalEvent(bool my, const std::string& player, const std::string& assister, int left, bool ot, int myScore, int theirScore) {
	Json j = event("goal");
	j.set("my", my);
	if (!player.empty()) j.set("player", cut(player, kNameMax));
	if (!assister.empty() && assister != player) j.set("assister", cut(assister, kNameMax));
	if (left >= 0) j.set("left", left);
	j.set("ot", ot);
	Json s = Json::array();
	s.push(myScore);
	s.push(theirScore);
	j.set("score", s);
	return j;
}

Json playerEvent(const std::string& type, bool my, const std::string& player) {
	Json j = event(type);
	j.set("my", my);
	if (!player.empty()) j.set("player", cut(player, kNameMax));
	return j;
}

Json clockEvent(int left) {
	Json j = event("clock");
	j.set("left", left);
	return j;
}

Json endEvent(bool ot, int myScore, int theirScore) {
	Json j = event("end");
	j.set("ot", ot);
	Json s = Json::array();
	s.push(myScore);
	s.push(theirScore);
	j.set("score", s);
	return j;
}

std::string statKind(const std::string& n) {
	auto has = [&](const char* w) { return n.find(w) != std::string::npos; };
	if (has("OwnGoal")) return "";
	if (has("Assist")) return "assist";
	if (has("EpicSave")) return "epic-save";
	if (has("Save")) return "save";
	if (has("Demoli")) return "demo";
	if (has("Goal")) return "goal";
	return "";
}

}  // namespace caster
}  // namespace rlcc
