#include "gamemenu.h"

#include <algorithm>
#include <iterator>

namespace rlcc {
namespace gamemenu {

std::vector<Item> items(Context c, const Profile& p, bool behind, bool searching) {
	std::vector<Item> out;
	if (c == Context::Pause) {
		out.push_back({Action::Resume, true, ""});
		out.push_back({Action::Settings, true, ""});
		if (p.canForfeit) out.push_back({Action::Forfeit, behind, behind ? "" : "behind"});
	} else if (c == Context::Post) {
		if (p.canSearch) out.push_back({Action::SearchAgain, !searching, searching ? "searching" : ""});
		out.push_back({Action::ToHub, true, ""});
		out.push_back({Action::Settings, true, ""});
	}
	return out;
}

namespace {
int firstEnabled(const std::vector<Item>& list) {
	for (size_t i = 0; i < list.size(); i++)
		if (list[i].enabled) return static_cast<int>(i);
	return 0;
}
}  // namespace

void open(State& s, Context c, const std::string& top, int64_t now) {
	s.ctx = c;
	s.shown = Shown::Open;
	s.focus = 0;
	s.page = Page::Overview;
	s.root = top;
	s.at = now;
	s.holdSince = 0;
	s.searching = false;
}

void move(State& s, const std::vector<Item>& list, int dir) {
	if (list.empty() || !dir) return;
	int i = std::max(0, std::min(static_cast<int>(list.size()) - 1, s.focus));
	for (int k = i + dir; k >= 0 && k < static_cast<int>(list.size()); k += dir) {
		if (list[static_cast<size_t>(k)].enabled) {
			s.focus = k;
			s.holdSince = 0;
			return;
		}
	}
}

void page(State& s, int dir) {
	int p = static_cast<int>(s.page) + (dir < 0 ? -1 : 1);
	p = (p % kPages + kPages) % kPages;
	s.page = static_cast<Page>(p);
}

Action pick(const State& s, const std::vector<Item>& list) {
	if (s.focus < 0 || s.focus >= static_cast<int>(list.size())) return Action::Cancel;
	const Item& it = list[static_cast<size_t>(s.focus)];
	return it.enabled ? it.action : Action::Cancel;
}

bool topChanged(State& s, const std::string& top, int64_t now) {
	if (s.shown == Shown::Closed) return false;
	const bool none = top.empty() || top == "None";
	if (none) {
		// Rocket League's menu went: the game runs again (resumed there, or by us)
		close(s);
		return false;
	}
	if (s.root.empty()) s.root = top;  // opened before the first menu change: the first one is the root
	if (s.shown == Shown::Away && top == s.root) {
		s.shown = Shown::Open;
		s.at = now;
		return true;
	}
	return false;
}

void resuming(State& s, int64_t now) {
	s.shown = Shown::Resuming;
	s.at = now;
	s.holdSince = 0;
}

void away(State& s, int64_t now) {
	s.shown = Shown::Away;
	s.at = now;
	s.holdSince = 0;
}

void close(State& s) {
	s.shown = Shown::Closed;
	s.ctx = Context::None;
	s.holdSince = 0;
	s.searching = false;
	s.root.clear();
}

bool takesInput(const State& s) { return s.shown == Shown::Open; }
bool visible(const State& s) { return s.shown == Shown::Open; }

Stat statOf(const std::string& n) {
	auto has = [&](const char* w) { return n.find(w) != std::string::npos; };
	if (has("OwnGoal") || has("Assist") || has("PoolShot")) return Stat::None;
	if (has("Goal")) return Stat::Goal;
	if (has("Save")) return Stat::Save;
	if (has("Shot")) return Stat::Shot;
	return Stat::None;
}

void addMark(std::vector<Mark>& list, const Mark& m) {
	if (m.stat == Stat::None) return;
	if (m.stat == Stat::Goal) {
		// the shot that scored (same player, a moment before): it becomes the goal
		for (auto it = list.rbegin(); it != list.rend(); ++it) {
			if (m.t - it->t > 3.f) break;
			if (it->stat == Stat::Shot && it->who == m.who && it->team == m.team) {
				list.erase(std::next(it).base());
				break;
			}
		}
	}
	list.push_back(m);
	if (list.size() > kMaxMarks) list.erase(list.begin(), list.begin() + static_cast<long>(list.size() - kMaxMarks));
}

const char* actionKey(Action a) {
	switch (a) {
	case Action::Resume: return "resume";
	case Action::Settings: return "settings";
	case Action::Forfeit: return "forfeit";
	case Action::SearchAgain: return "search";
	case Action::ToHub: return "hub";
	default: return "cancel";
	}
}

const char* pageKey(Page p) {
	switch (p) {
	case Page::Heatmap: return "heatmap";
	case Page::Shots: return "shots";
	default: return "overview";
	}
}

std::string label(Action a, bool de) {
	switch (a) {
	case Action::Resume: return de ? "Weiterspielen" : "Resume";
	case Action::Settings: return de ? "Einstellungen" : "Settings";
	case Action::Forfeit: return de ? "Aufgeben" : "Forfeit";
	case Action::SearchAgain: return de ? "Erneut suchen" : "Search again";
	case Action::ToHub: return de ? "Zum Hub" : "Back to the hub";
	default: return "";
	}
}

std::string pageLabel(Page p, bool de) {
	switch (p) {
	case Page::Heatmap: return "Heatmap";
	case Page::Shots: return de ? "Schüsse" : "Shots";
	default: return de ? "Übersicht" : "Overview";
	}
}

}  // namespace gamemenu
}  // namespace rlcc
