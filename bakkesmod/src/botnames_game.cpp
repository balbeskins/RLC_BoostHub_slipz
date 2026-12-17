// The right name on every bot of the hub's match, per team (game thread, from tick()).
//
// Without community bots RL Career Hub plays a match with Rocket League's own bots and hands its plugin one list of
// names, the user's team-mates first, then the opponents ("rlcareer_set_bots"). That plugin names the bots in the
// order Rocket League lists them, whatever team they stand in: opponents' names landed on the user's team and one
// bot kept Rocket League's own name ("Slider"). The core sends "bot-names" before each game: { match, mine, theirs }
// (the names as the game gives them). Here every bot whose name does not belong to its side takes the next free
// name of its side; the user's side is the team of the local player. With community bots the names are right
// already and nothing changes. Once per match the log lists every player (name, team, bot, spectator, local), so a
// scoreboard that looks wrong can be read from the log.
#include "plugin.h"
#include "util.h"

#include <set>

#include "bakkesmod/wrappers/includes.h"

namespace rlcc {

namespace {
constexpr int64_t kForgetAfterMs = 5 * 60 * 1000;
constexpr size_t kNameMax = 32;

std::string cutName(const std::string& s) {
	if (s.size() <= kNameMax) return s;
	size_t n = kNameMax;
	while (n > 0 && (static_cast<unsigned char>(s[n]) & 0xC0) == 0x80) n--;
	return s.substr(0, n);
}

std::vector<std::string> namesOf(const Json& a) {
	std::vector<std::string> out;
	if (!a.isArray()) return out;
	for (const Json& x : a.items()) {
		if (!x.isString()) continue;
		std::string n = cutName(x.str());
		if (!n.empty()) out.push_back(n);
	}
	return out;
}

std::string nameOf(PriWrapper p) {
	UnrealStringWrapper n = p.GetPlayerName();
	return n.IsNull() ? std::string() : toUtf8(n.ToWideString());
}
}  // namespace

void RLCareerCore::handleBotNames(const Json& c) {
	bnSide_[0] = namesOf(c["mine"]);
	bnSide_[1] = namesOf(c["theirs"]);
	bnOn_ = !bnSide_[0].empty() || !bnSide_[1].empty();
	bnSince_ = nowMs();
	bnSaid_ = 0;
	bnListed_ = 0;
	logLine("bot names: " + std::to_string(bnSide_[0].size()) + " mate(s), " + std::to_string(bnSide_[1].size()) + " opponent(s) for match " + std::to_string(c["match"].asInt(-1)));
}

void RLCareerCore::botNamesTick() {
	if (!bnOn_) return;
	const int64_t now = nowMs();
	ServerWrapper sw = where_ == Where::Offline && !gameWrapper->IsInOnlineGame() ? gameWrapper->GetGameEventAsServer() : ServerWrapper(0);
	if (sw.IsNull()) {
		if (now - bnSince_ > kForgetAfterMs) {
			bnOn_ = false;
			logLine("bot names: forgotten (no match for 5 minutes)");
		}
		return;
	}
	bnSince_ = now;
	const uintptr_t addr = static_cast<uintptr_t>(sw.memory_address);

	// the user's team: the local player's (no local player in a team: nothing to go by)
	PlayerControllerWrapper pc = gameWrapper->GetPlayerController();
	PriWrapper me = pc.IsNull() ? PriWrapper(0) : pc.GetPRI();
	const int myTeam = me.IsNull() ? -1 : me.GetTeamNum();

	ArrayWrapper<PriWrapper> pris = sw.GetPRIs();
	// once per match: every player as Rocket League has him
	if (bnListed_ != addr && pris.Count() > 0) {
		bnListed_ = addr;
		std::string line = "players:";
		for (int i = 0; i < pris.Count(); i++) {
			PriWrapper p = pris.Get(i);
			if (p.IsNull()) continue;
			line += " [" + nameOf(p) + " t" + std::to_string(p.GetTeamNum()) + (p.GetbBot() ? " bot" : "") + (p.IsSpectator() ? " spec" : "") +
			        (!me.IsNull() && p.memory_address == me.memory_address ? " you" : "") + "]";
		}
		logLine(line);
	}
	if (myTeam != 0 && myTeam != 1) return;

	for (int team = 0; team <= 1; team++) {
		const std::vector<std::string>& want = bnSide_[team == myTeam ? 0 : 1];
		if (want.empty()) continue;
		std::set<std::string> wanted(want.begin(), want.end());
		std::vector<PriWrapper> bots;
		std::set<std::string> taken;
		for (int i = 0; i < pris.Count(); i++) {
			PriWrapper p = pris.Get(i);
			if (p.IsNull() || !p.GetbBot() || p.IsSpectator() || p.GetTeamNum() != team) continue;
			const std::string n = nameOf(p);
			if (wanted.count(n) && !taken.count(n)) taken.insert(n);
			else bots.push_back(p);
		}
		for (PriWrapper p : bots) {
			std::string next;
			for (const std::string& n : want)
				if (!taken.count(n)) {
					next = n;
					break;
				}
			if (next.empty()) break;  // more bots than names: the rest keep theirs
			const std::string was = nameOf(p);
			p.eventSetPlayerName(next);
			taken.insert(next);
			if (bnSaid_ != addr) logLine("bot names: \"" + was + "\" is \"" + next + "\" (" + (team == myTeam ? "your team" : "opponents") + ")");
		}
	}
	bnSaid_ = addr;
}

}  // namespace rlcc
