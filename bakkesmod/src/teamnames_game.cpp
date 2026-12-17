// The team names on Rocket League's own scoreboard (game thread, from tick()). The core sends "team-names" before
// each game of the hub's match: { match, blue, orange }. As Rocket League does it: a team of club mates shows its
// club, anybody else blue and orange (the core decides which: car-presets/board.js teamNames). Without it the game
// may show the name of some esports team whose items a bot happens to wear.
//
// Set on both teams of the hub's offline match (never online) as soon as the match is there, and again whenever
// the game changes it back (checked every tick, 200 ms). Forgotten 5 minutes after the last offline match, like the
// match length: it was for the hub's match.
#include "plugin.h"
#include "util.h"

#include "bakkesmod/wrappers/includes.h"

namespace rlcc {

namespace {
constexpr int64_t kForgetAfterMs = 5 * 60 * 1000;
constexpr size_t kNameMax = 32;  // bytes of a name (cut at a whole character)

std::string cutName(const std::string& s) {
	if (s.size() <= kNameMax) return s;
	size_t n = kNameMax;
	while (n > 0 && (static_cast<unsigned char>(s[n]) & 0xC0) == 0x80) n--;
	return s.substr(0, n);
}
}  // namespace

void RLCareerCore::handleTeamNames(const Json& c) {
	tnName_[0] = cutName(c["blue"].str());
	tnName_[1] = cutName(c["orange"].str());
	tnOn_ = !tnName_[0].empty() && !tnName_[1].empty();
	tnSince_ = nowMs();
	tnSaid_ = 0;
	if (tnOn_) logLine("team names: \"" + tnName_[0] + "\" - \"" + tnName_[1] + "\" for match " + std::to_string(c["match"].asInt(-1)));
	else logLine("team names: off");
}

// every frame (the viewport's tick): Rocket League sets its own team names back now and then (a match's start and
// end, a new game of the series); the 200 ms tick put ours back a moment later, and for that moment the score line
// read "BLUE" and "ORANGE" (a player's report). Here they are put back in the same frame, before anything is drawn.
void RLCareerCore::teamNamesFrame() {
	if (!tnOn_ || tnSetting_) return;
	if (where_ != Where::Offline || gameWrapper->IsInOnlineGame()) return;
	ServerWrapper sw = gameWrapper->GetGameEventAsServer();
	if (sw.IsNull()) return;
	ArrayWrapper<TeamWrapper> teams = sw.GetTeams();
	for (int i = 0; i < teams.Count(); i++) {
		TeamWrapper t = teams.Get(i);
		if (t.IsNull()) continue;
		const int n = t.GetTeamNum();
		if (n < 0 || n > 1) continue;
		UnrealStringWrapper cur = t.GetCustomTeamName();
		const std::string have = cur.IsNull() ? std::string() : toUtf8(cur.ToWideString());
		if (have == tnName_[n]) continue;
		tnSetting_ = true;
		t.SetCustomTeamName(tnName_[n]);
		tnSetting_ = false;
		tnCaught_++;
		const uintptr_t addr = static_cast<uintptr_t>(sw.memory_address);
		if (tnCaughtSaid_ != addr && tnSaid_ == addr) {  // after the first set of this match: a reset the game made
			tnCaughtSaid_ = addr;
			logLine("team names: the game set \"" + (have.empty() ? std::string("(none)") : have) + "\", put back in the same frame");
		}
	}
}

void RLCareerCore::teamNamesTick() {
	if (!tnOn_) return;
	const int64_t now = nowMs();
	ServerWrapper sw = where_ == Where::Offline && !gameWrapper->IsInOnlineGame() ? gameWrapper->GetGameEventAsServer() : ServerWrapper(0);
	if (sw.IsNull()) {
		if (now - tnSince_ > kForgetAfterMs) {
			tnOn_ = false;
			logLine("team names: forgotten (no match for 5 minutes)");
		}
		return;
	}
	tnSince_ = now;  // a match is there: the names stay while it lasts
	ArrayWrapper<TeamWrapper> teams = sw.GetTeams();
	for (int i = 0; i < teams.Count(); i++) {
		TeamWrapper t = teams.Get(i);
		if (t.IsNull()) continue;
		const int n = t.GetTeamNum();
		if (n < 0 || n > 1) continue;
		UnrealStringWrapper cur = t.GetCustomTeamName();
		std::string have = cur.IsNull() ? std::string() : toUtf8(cur.ToWideString());
		if (have == tnName_[n]) continue;
		t.SetCustomTeamName(tnName_[n]);
		const uintptr_t addr = static_cast<uintptr_t>(sw.memory_address);
		if (tnSaid_ != addr) {  // once per match, not every time the game puts its own back
			tnSaid_ = addr;
			logLine("team names: set (" + tnName_[0] + " - " + tnName_[1] + ")" + (have.empty() ? "" : ", the game had \"" + have + "\""));
		}
	}
}

}  // namespace rlcc
