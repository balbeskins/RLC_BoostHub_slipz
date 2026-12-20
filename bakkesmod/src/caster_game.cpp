// The casters in Rocket League, the game's side (caster.h): the "caster" command, the moments of the hub's offline
// match sent back as "match-event" (the score and clock from the server each tick, the scorer, the assist, saves
// and demolitions from the game's stat events), and the captions drawn as a lower third at the bottom centre.
//
// Rocket League's parts used:
//   Function TAGame.PRI_TA.EventStatEvent   a stat of a player (Goal, Assist, Save, EpicSave, Demolish, ...); the
//                                           hook itself is in gamemenu_game.cpp, which hands every stat on here
//   ServerWrapper: the score (readScores), GetbRoundActive, GetSecondsRemaining, GetbOverTime, GetbMatchEnded
// Everything but the drawing runs on the game thread.
#include "imgui.h"

#include "plugin.h"
#include "caster.h"
#include "notice_ui.h"
#include "ui_kit.h"
#include "util.h"
#include "uobj.h"

#include "bakkesmod/wrappers/includes.h"

#include <algorithm>
#include <cfloat>
#include <cmath>

namespace rlcc {

using Lock = std::lock_guard<std::recursive_mutex>;

namespace {
constexpr int64_t kGoalWaitMs = 600;      // a goal seen in the score waits this long for its scorer's and assist's stats
constexpr int64_t kReopenEveryMs = 1500;  // our window closed (Esc, BakkesMod): opened again
constexpr int kMaxOpens = 6;              // ... but not over and over

struct StatRaw {  // PRI_TA.EventStatEvent
	void* pri;
	void* stat;
	int32_t count;
};
}  // namespace

void RLCareerCore::handleCaster(const Json& c) {
	bool on = false;
	std::vector<caster::Line> lines;
	std::string why;
	if (!caster::parse(c, &on, &lines, &why)) {
		logLine("caster: " + why);
		return;
	}
	if (!why.empty()) logLine("caster: " + why);
	Lock lk(mx_);
	const bool was = casterOn_;
	casterOn_ = on;
	if (!on) {
		caster::clear(cap_);
		casterShow_ = false;
		if (was) logLine("caster: off");
		return;
	}
	if (!was) logLine("caster: on, the match's moments go to the hub");
	// only the hub's offline matches show captions; a line that comes elsewhere is not kept for later
	if (where_ == Where::Offline && !gameWrapper->IsInOnlineGame()) caster::add(cap_, lines);
}

void RLCareerCore::casterSend(const Json& ev) {
	if (casterSent_++ < 6) logLine("caster: moment \"" + ev["type"].str() + "\" to the hub");
	box_.sendEvent("match-event", ev);
}

void RLCareerCore::casterStat(void* params) {
	if (!params || where_ != Where::Offline || casterTeam_ < 0) return;
	{
		Lock lk(mx_);
		if (!casterOn_) return;
	}
	if (gameWrapper->IsInOnlineGame() || !uobjReady()) return;
	StatRaw p{};
	if (!uobj::read(params, &p, sizeof p) || !p.pri || !p.stat) return;
	const std::string kind = caster::statKind(reflect_->name(p.stat));
	if (kind.empty()) return;
	PriWrapper pri(reinterpret_cast<uintptr_t>(p.pri));
	if (pri.IsNull()) return;
	const int team = pri.GetTeamNum() == 1 ? 1 : 0;
	UnrealStringWrapper n = pri.GetPlayerName();
	const std::string who = n.IsNull() ? "" : toUtf8(n.ToWideString());
	const int64_t now = nowMs();
	if (kind == "goal") casterScorer_[team] = {who, now};
	else if (kind == "assist") casterAssist_[team] = {who, now};
	else casterSend(caster::playerEvent(kind, team == casterTeam_, who));  // save, epic-save, demo (the attacker)
}

void RLCareerCore::casterTick(int64_t now) {
	bool on;
	{
		Lock lk(mx_);
		on = casterOn_;
	}
	const bool offline = where_ == Where::Offline && !gameWrapper->IsInOnlineGame();
	ServerWrapper sw = on && offline ? gameWrapper->GetGameEventAsServer() : ServerWrapper(0);
	if (sw.IsNull()) {
		casterMatch_ = 0;
		casterGoals_.clear();
	} else {
		CarWrapper car = gameWrapper->GetLocalCar();
		if (!car.IsNull()) {
			const int t = car.GetTeamNum2();
			if (t == 0 || t == 1) casterTeam_ = t;
		}
		int score[2] = {0, 0};
		const bool scored = readScores(sw, score);
		const bool ot = sw.GetbOverTime() != 0;
		const bool ended = sw.GetbMatchEnded() != 0;
		const int left = sw.GetSecondsRemaining();
		const uintptr_t addr = static_cast<uintptr_t>(sw.memory_address);
		if (addr != casterMatch_) {
			// a new match (or one joined late, after a plugin reload): what is already past is not called again
			casterMatch_ = addr;
			casterScore_[0] = scored ? score[0] : -1;
			casterScore_[1] = scored ? score[1] : -1;
			casterKick_ = sw.GetbBallHasBeenHit() != 0 || ended;
			casterOt_ = ot;
			casterEnd_ = ended;
			casterClock_ = caster::Clock{};
			casterClock_.last = left;
			casterScorer_[0] = casterScorer_[1] = casterAssist_[0] = casterAssist_[1] = caster::Credit{};
			casterGoals_.clear();
		}
		if (casterTeam_ >= 0 && !casterEnd_) {
			const int mine = casterTeam_, theirs = 1 - casterTeam_;
			// goals: from the score (an own goal has no stat of its own), the scorer from the stats
			if (scored) {
				for (int t = 0; t < 2; t++) {
					if (casterScore_[t] >= 0)
						for (int g = casterScore_[t]; g < score[t]; g++) casterGoals_.push_back({t, now, ot ? -1 : left, ot, score[mine], score[theirs]});
					casterScore_[t] = score[t];
				}
			}
			if (!casterKick_ && sw.GetbRoundActive() != 0) {
				casterKick_ = true;
				casterSend(caster::event("kickoff"));
			}
			if (casterKick_) {
				const int mark = caster::clockMark(casterClock_, left, ot);
				if (mark) casterSend(caster::clockEvent(mark));
			}
			if (ot && !casterOt_) {
				casterOt_ = true;
				casterSend(caster::event("overtime"));
			}
			// a goal waits a moment for its stats (or goes at once when the match ends with it)
			while (!casterGoals_.empty() && (ended || now - casterGoals_.front().at >= kGoalWaitMs)) {
				const CasterGoal g = casterGoals_.front();
				casterGoals_.erase(casterGoals_.begin());
				const std::string scorer = caster::creditFor(casterScorer_[g.team], now);
				const std::string assister = caster::creditFor(casterAssist_[g.team], now);
				casterScorer_[g.team] = casterAssist_[g.team] = caster::Credit{};
				casterSend(caster::goalEvent(g.team == mine, scorer, assister, g.left, g.ot, g.my, g.their));
			}
			if (ended) {
				casterEnd_ = true;
				casterSend(caster::endEvent(ot, scored ? score[mine] : 0, scored ? score[theirs] : 0));
			}
		}
	}

	bool show, wantWindow = false;
	{
		Lock lk(mx_);
		if (!on || !offline) caster::clear(cap_);
		caster::tick(cap_, now);
		show = on && offline && !cap_.shown.empty();
		casterShow_ = show;
		if (!show) casterOpens_ = 0;
		wantWindow = show && !ed_.menuOpen && casterOpens_ < kMaxOpens && now - casterOpenAsked_ > kReopenEveryMs;
		if (wantWindow) {
			casterOpenAsked_ = now;
			casterOpens_++;
		}
	}
	if (wantWindow) showNoticeWindow();
	else if (!show) closeNoticeWindowIfDone();
}

// ------------------------------------------------------------------ the captions (render thread, under mx_)

void RLCareerCore::renderCaster() {
	if (!casterOn_ || !casterShow_ || cap_.shown.empty()) return;
	ImGuiIO& io = ImGui::GetIO();
	if (io.DisplaySize.x <= 0.f || io.DisplaySize.y <= 0.f) return;
	const ui::NoticeStyle st = noticeStyle();
	ImFont* fName = st.title;
	ImFont* fText = st.sub;
	if (!fName || !fText) return;
	const float s = st.s;
	const float pxName = std::round(st.titlePx * 0.82f);
	const float pxText = std::round(st.subPx * 1.05f);
	const float padX = std::round(16.f * s), padY = std::round(9.f * s), gap = std::round(8.f * s), bar = std::max(2.f, std::round(4.f * s));
	const float wrap = std::round(std::min(io.DisplaySize.x * 0.56f, 1000.f * s));
	const int64_t now = nowMs();
	ImDrawList* dl = ImGui::GetForegroundDrawList();

	// a lower third: the newest at the bottom, just above the bottom edge (the boost meter is at the right)
	float bottom = std::round(io.DisplaySize.y * 0.885f);
	for (auto it = cap_.shown.rbegin(); it != cap_.shown.rend(); ++it) {
		const caster::Line& l = *it;
		const float a = caster::alpha(l, now);
		if (a <= 0.f) continue;
		const ImVec2 nameSize = l.name.empty() ? ImVec2(0, 0) : fName->CalcTextSizeA(pxName, FLT_MAX, 0.f, l.name.c_str());
		const ImVec2 textSize = fText->CalcTextSizeA(pxText, FLT_MAX, wrap, l.text.c_str());
		const float w = std::max(nameSize.x, textSize.x) + padX * 2.f + bar;
		const float h = padY * 2.f + (l.name.empty() ? 0.f : nameSize.y + std::round(2.f * s)) + textSize.y;
		const float slide = (1.f - std::min(1.f, a * 1.4f)) * std::round(10.f * s);
		const float x = std::round((io.DisplaySize.x - w) * 0.5f);
		const float y = std::round(bottom - h + slide);
		const uint32_t accent = l.color ? ui::kBlue : ui::kGold;
		dl->AddRectFilled(ImVec2(x, y), ImVec2(x + w, y + h), ui::rgb(0x0c0e12, 0.82f * a), std::round(8.f * s));
		dl->AddRectFilled(ImVec2(x, y), ImVec2(x + bar, y + h), ui::rgb(accent, a), std::round(8.f * s), ImDrawCornerFlags_Left);
		float ty = y + padY;
		if (!l.name.empty()) {
			dl->AddText(fName, pxName, ImVec2(x + bar + padX, ty), ui::rgb(accent, a), l.name.c_str());
			ty += nameSize.y + std::round(2.f * s);
		}
		dl->AddText(fText, pxText, ImVec2(x + bar + padX, ty), ui::rgb(l.color ? 0xd8dbe1u : ui::kText, a), l.text.c_str(), nullptr, wrap);
		bottom = y - gap;
	}
}

}  // namespace rlcc
