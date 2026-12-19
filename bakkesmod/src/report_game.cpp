// The match report in the game (game thread): every 0.2 s of a running round the user's car is sampled (where,
// how fast, on the ground or not, its boost) into report::Heat, and every other car of the match into its own (the
// end screen shows each player's heatmap and numbers); at full time the scoreboard of every player and the
// heatmap go to the core as one "match-report" event. Any match the user plays in: the hub's offline matches, a
// co-op lobby this game hosts, or one it joined (then the match is the online game). Replays and the time between
// rounds are not counted.
#include "plugin.h"
#include "util.h"

#include <cmath>

#include "bakkesmod/wrappers/includes.h"

namespace rlcc {

namespace {
ServerWrapper reportServer(std::shared_ptr<GameWrapper> gw, int where) {
	if (where == static_cast<int>(Where::Offline)) return gw->GetGameEventAsServer();
	if (where == static_cast<int>(Where::Online)) return gw->GetOnlineGame();
	return ServerWrapper(0);
}
}  // namespace

void RLCareerCore::reportTick(int64_t now) {
	if (now - heatAt_ < 200) return;
	heatAt_ = now;
	ServerWrapper sw = reportServer(gameWrapper, static_cast<int>(where_));
	if (sw.IsNull()) return;
	const uintptr_t addr = static_cast<uintptr_t>(sw.memory_address);
	// the lobby's restart of a finished co-op match is not a new match for the report (its heatmap stays for the end
	// screen); a new match is
	if (addr != heatServer_ && !(coopDone(sw) && heatServer_ == coopEndedServer_)) {  // a new match: a fresh report
		// Keep the finished match's heatmap intact until a genuinely new match has an active round
		if (heatSent_ && (sw.GetbMatchEnded() || !sw.GetbRoundActive())) return;
		heatServer_ = addr;
		heat_.clear();
		heats_.clear();
		heatSent_ = false;
	}
	if (addr != heatServer_ || heatSent_) return;  // finished match or co-op restart: keep the match's heatmap frozen
	if (sw.GetbMatchEnded() || !sw.GetbRoundActive()) return;  // between rounds, replays, the podium
	// every car of the match, by its player's name
	ArrayWrapper<CarWrapper> cars = sw.GetCars();
	for (int i = 0; i < cars.Count() && i < 16; i++) {
		CarWrapper c = cars.Get(i);
		if (c.IsNull()) continue;
		PriWrapper p = c.GetPRI();
		if (p.IsNull()) continue;
		const int t = p.GetTeamNum();
		if (t != 0 && t != 1) continue;
		UnrealStringWrapper n = p.GetPlayerName();
		if (n.IsNull()) continue;
		report::Sample cs;
		const Vector cl = c.GetLocation();
		const Vector cv = c.GetVelocity();
		cs.x = cl.X, cs.y = cl.Y;
		cs.speed = std::sqrt(cv.X * cv.X + cv.Y * cv.Y + cv.Z * cv.Z);
		cs.ground = c.IsOnGround() != 0;
		BoostWrapper cb = c.GetBoostComponent();
		if (!cb.IsNull()) cs.boost = cb.GetCurrentBoostAmount() * 100.f;
		heats_[n.ToString()].add(cs, t);
	}
	CarWrapper car = gameWrapper->GetLocalCar();
	if (car.IsNull()) return;
	PriWrapper pri = car.GetPRI();
	const int team = pri.IsNull() ? 0 : pri.GetTeamNum();
	if (team != 0 && team != 1) return;
	heatTeam_ = team;
	report::Sample s;
	const Vector loc = car.GetLocation();
	const Vector v = car.GetVelocity();
	s.x = loc.X;
	s.y = loc.Y;
	s.speed = std::sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z);
	s.ground = car.IsOnGround() != 0;
	BoostWrapper b = car.GetBoostComponent();
	if (!b.IsNull()) s.boost = b.GetCurrentBoostAmount() * 100.f;
	heat_.add(s, team);
}

void RLCareerCore::reportMatchEnded() {
	if (heatSent_) return;
	ServerWrapper sw = reportServer(gameWrapper, static_cast<int>(where_));
	if (sw.IsNull() || heat_.samples() < 25) return;  // under 5 s of play: no report
	heatSent_ = true;
	Json players = Json::array();
	std::string me;
	{
		CarWrapper car = gameWrapper->GetLocalCar();
		PriWrapper mine = car.IsNull() ? PriWrapper(0) : car.GetPRI();
		if (!mine.IsNull()) {
			UnrealStringWrapper n = mine.GetPlayerName();
			if (!n.IsNull()) me = toUtf8(n.ToWideString());
		}
	}
	ArrayWrapper<PriWrapper> pris = sw.GetPRIs();
	for (int i = 0; i < pris.Count(); i++) {
		PriWrapper p = pris.Get(i);
		if (p.IsNull() || p.IsSpectator()) continue;
		const int team = p.GetTeamNum();
		if (team != 0 && team != 1) continue;
		Json l = Json::object();
		UnrealStringWrapper n = p.GetPlayerName();
		const std::string name = n.IsNull() ? std::string() : toUtf8(n.ToWideString());
		l.set("name", name);
		l.set("team", team);
		l.set("bot", p.GetbBot() != 0);
		l.set("you", !me.empty() && name == me);
		l.set("score", p.GetMatchScore());
		l.set("goals", p.GetMatchGoals());
		l.set("assists", p.GetMatchAssists());
		l.set("saves", p.GetMatchSaves());
		l.set("shots", p.GetMatchShots());
		players.push(l);
	}
	int score[2] = {0, 0};
	ArrayWrapper<TeamWrapper> teams = sw.GetTeams();
	for (int i = 0; i < teams.Count(); i++) {
		TeamWrapper t = teams.Get(i);
		if (!t.IsNull() && (t.GetTeamNum() == 0 || t.GetTeamNum() == 1)) score[t.GetTeamNum()] = t.GetScore();
	}
	Json ev = Json::object();
	ev.set("team", heatTeam_);
	Json sc = Json::array();
	sc.push(score[0]);
	sc.push(score[1]);
	ev.set("score", sc);
	ev.set("overtime", sw.GetbOverTime() != 0);
	ev.set("online", where_ == Where::Online);
	ev.set("players", players);
	ev.set("heat", heat_.toJson());
	// the goals in order (team, game second): comebacks and the like (the titles' challenges)
	{
		Json goals = Json::array();
		if (gmMarksServer_ == sw.memory_address)
			for (const auto& m : gmMarks_)
				if (m.stat == gamemenu::Stat::Goal) {
					Json g = Json::object();
					g.set("team", m.team);
					g.set("t", static_cast<int>(m.t));
					goals.push(g);
				}
		ev.set("goals", goals);
		bool hub;
		{
			std::lock_guard<std::recursive_mutex> lk(mx_);
			hub = gm_.on;
		}
		ev.set("hub", hub);  // a match the hub started (not one the user plays on his own)
	}
	box_.sendEvent("match-report", ev);
	logLine("report: the match's report went to the hub (" + std::to_string(heat_.samples()) + " samples)");
}

}  // namespace rlcc
