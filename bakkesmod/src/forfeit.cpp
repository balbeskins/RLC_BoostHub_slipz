#include "forfeit.h"

#include <algorithm>
#include <cmath>

namespace rlcc {
namespace forfeit {

namespace {
float clampf(float v, float lo, float hi) { return std::max(lo, std::min(hi, v)); }
float num(const Json& j, float def) {
	double v = j.asNumber(def);
	return std::isfinite(v) ? static_cast<float>(v) : def;
}
}  // namespace

bool Watch::see(uint64_t event, int64_t now) {
	waiting = 0;
	if (on && event == game) {
		seen += std::max<int64_t>(0, std::min(kLookMs, now - last));
		last = now;
		if (seen >= kBegunMs) begun = true;
		return false;
	}
	on = true;
	begun = false;
	game = event;
	last = now;
	seen = 0;
	return true;
}

bool Watch::gone(int64_t now) {
	if (on) {
		if (begun) return true;
		*this = Watch{};
		waiting = now;
		return false;
	}
	return waiting && now - waiting >= kWaitMs;
}

bool parse(const Json& cmd, Profile* out, std::string* why) {
	auto no = [&](const char* w) {
		if (why) *why = w;
		return false;
	};
	Profile p;
	p.match = cmd["match"].asInt(-1);
	const Json& teams = cmd["teams"];
	if (!teams.isObject()) return no("no teams object");
	const char* keys[2] = {"blue", "orange"};
	for (int i = 0; i < 2; i++) {
		const Json& t = teams[keys[i]];
		if (t.isNull()) continue;  // missing or null: this team never gives up
		if (!t.isObject()) return no("a team is neither null nor an object");
		Team& team = p.team[i];
		team.on = true;
		for (const Json& n : t["names"].items())
			if (n.isString() && !n.str().empty()) team.names.push_back(n.str());
		team.tolerance = std::max(0.f, num(t["tolerance"], 2.f));
		team.perGoal = clampf(num(t["perGoal"], 0.f), 0.f, 1.f);
		team.timeWeight = clampf(num(t["timeWeight"], 0.f), 0.f, 1.f);
		double s = t["seed"].asNumber(0);
		team.seed = static_cast<uint64_t>(static_cast<int64_t>(std::isfinite(s) ? s : 0));
	}
	const Json& you = cmd["you"];
	if (you.isObject()) {
		p.you = true;
		for (const Json& n : you["names"].items())
			if (n.isString() && !n.str().empty()) p.youNames.push_back(n.str());
	}
	*out = p;
	return true;
}

float elapsedFraction(float played, float remaining, bool overtime) {
	if (overtime) return 1.f;
	played = std::max(0.f, played);
	remaining = std::max(0.f, remaining);
	if (played + remaining <= 0.f) return 0.f;
	return played / (played + remaining);
}

float chance(int deficit, const Team& t, float elapsed) {
	if (!t.on || deficit < 1) return 0.f;
	float p = (deficit - t.tolerance + 1.f) * t.perGoal * (1.f + t.timeWeight * clampf(elapsed, 0.f, 1.f));
	return clampf(p, 0.f, kMaxChance);
}

double roll(uint64_t seed, int evaluation) {
	// splitmix64 of the seed and the roll's number: the same dice every time, independent rolls
	uint64_t z = seed + 0x9E3779B97F4A7C15ull * (static_cast<uint64_t>(evaluation) + 1ull);
	z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
	z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
	z ^= z >> 31;
	return static_cast<double>(z >> 11) / 9007199254740992.0;  // 53 bits -> [0, 1)
}

std::string teamLabel(int team, bool german) {
	if (team == 1) return "Team Orange";
	return german ? "Team Blau" : "Team Blue";
}

std::string giveUpLine(const Team& t, int team, bool german) {
	std::string who = t.names.size() == 1 ? t.names[0] : teamLabel(team, german);
	return who + (german ? " gibt auf" : " forfeits");
}

std::string youLine(size_t teamSize, bool german) {
	if (teamSize > 1) return german ? "Dein Team gibt auf" : "Your team forfeits";
	return german ? "Du gibst auf" : "You forfeit";
}

std::string offerLine(bool german, const std::string& keys) {
	if (keys.empty()) return offerLine(german);
	return german ? keys + " halten" : "Hold " + keys;
}

std::string offerLine(bool german) {
	return german ? "Viereck (X) oder F halten" : "Hold Square (X) or F";
}

std::string voteLine(int team, int votes, int of, bool german) {
	return teamLabel(team, german) + (german ? ": Aufgabe " : ": forfeit ") + std::to_string(votes) + "/" + std::to_string(of);
}

}  // namespace forfeit
}  // namespace rlcc
