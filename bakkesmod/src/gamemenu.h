// Our own menu inside Rocket League: in the pause of a hub match and after it. Pure rules here (what the menu
// offers, how the controller moves through it, what happens when Rocket League's own menus change), so the self
// test can walk through it; the drawing is gamemenu_ui.cpp, the game's side gamemenu_game.cpp.
//
// Layout (like a console sports game): actions on the left (Resume, Settings, Forfeit; after the match Search
// again, Back to the hub, Settings), pages on the right switched with LB / RB (Overview, Heatmap, Shots). Up / down
// moves through the actions, A picks, B and Start resume in the pause.
//
// Rocket League's own pause menu stays under ours (it holds the game paused); while ours shows, its buttons are
// kept from it. "Settings" hides ours and lets Rocket League's menu lead to its settings; when Rocket League's menu
// stack is back at the menu ours opened over (the root), ours comes back. If Rocket League's menu closes by itself
// (the match resumed), ours closes too.
#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace rlcc {
namespace gamemenu {

enum class Context { None, Pause, Post };
enum class Shown { Closed, Open, Away, Resuming };  // Away: Rocket League's menus have the screen (settings)
enum class Action { Resume, Settings, Forfeit, SearchAgain, ToHub, Cancel };
enum class Page { Overview, Heatmap, Shots };

constexpr int64_t kResumeMs = 1500;   // after asking Rocket League to resume: closed for good after this
constexpr int64_t kForfeitHoldMs = 1200;
constexpr int kPages = 3;

struct Item {
	Action action;
	bool enabled = true;
	std::string why;  // when disabled: why (shown small under it)
};

/** what the hub says about this match ("game-menu" command): may the menu show, what it may offer */
struct Profile {
	bool on = false;          // a hub match: our menu replaces the look of Rocket League's pause and end screens
	std::string title;        // "RANKED 2V2", "RLCS OPEN 4 · GRAND FINAL"
	std::string kind;         // "ranked", "career", "tournament", "kickoff"
	bool canSearch = false;   // after the match: "Search again" (ranked)
	bool canForfeit = false;  // the user may give up (forfeit profile "you")
};

struct State {
	Context ctx = Context::None;
	Shown shown = Shown::Closed;
	int focus = 0;            // the action in focus
	Page page = Page::Overview;
	std::string root;         // Rocket League's top menu when ours opened (we come back when it is top again)
	int64_t at = 0;           // when the current shown-state began
	int64_t holdSince = 0;    // the forfeit is held since
	bool searching = false;   // after "Search again": the hub searches (the next-match stages)
};

/** the actions of a context (in order) with what is possible now */
std::vector<Item> items(Context c, const Profile& p, bool behind, bool searching);

/** the menu opens (pause or end); `top` is Rocket League's top menu now */
void open(State& s, Context c, const std::string& top, int64_t now);
/** up (-1) / down (+1): the next enabled action, staying at the ends */
void move(State& s, const std::vector<Item>& list, int dir);
/** LB (-1) / RB (+1): the next page, round */
void page(State& s, int dir);
/** A on the action in focus: what to do (Cancel when nothing: a disabled one) */
Action pick(const State& s, const std::vector<Item>& list);

/** Rocket League's top menu changed. Returns true when ours should show again (back at the root after the
 *  settings). An empty top (no menu) while ours shows or is away: the menu is gone (the game resumed). */
bool topChanged(State& s, const std::string& top, int64_t now);

/** asked to resume: ours goes, Rocket League closes its menu */
void resuming(State& s, int64_t now);
/** the settings: ours steps aside until Rocket League's menu is back at the root */
void away(State& s, int64_t now);
void close(State& s);

/** the buttons ours keeps from Rocket League's menus now */
bool takesInput(const State& s);
/** is ours on the screen? */
bool visible(const State& s);

// ---- the shots page: where each team shot, scored and saved (from the game's stat events and the ball's place)
enum class Stat { None, Shot, Goal, Save };
/** what a stat event of the game is, by its object's name ("Goal", "AerialGoal", "EpicSave", "Shot", ...; an own
 *  goal, an assist, a demolition and the rest are None) */
Stat statOf(const std::string& statName);

struct Mark {
	Stat stat = Stat::None;
	int team = 0;        // 0 blue, 1 orange
	float x = 0.f, y = 0.f;  // the ball's place on the field (Unreal units: x across, y along; blue's goal at -y)
	std::string who;     // the player's name
	float t = 0.f;       // game seconds played
};
constexpr size_t kMaxMarks = 200;
/** keeps a mark (at most kMaxMarks, the oldest go); a shot that becomes a goal a moment later is kept once, as the
 *  goal */
void addMark(std::vector<Mark>& list, const Mark& m);

/** what the menu shows (filled on the game thread from the match) */
struct Player {
	std::string name;
	int team = 0, score = 0, goals = 0, assists = 0, saves = 0, shots = 0;
	bool me = false, bot = false;
};
struct Snap {
	std::vector<Player> players;
	int score[2] = {0, 0};
	int secs = 0;
	bool ot = false, ended = false;
	int myTeam = 0;
	std::vector<uint32_t> heat;  // report::kCols x report::kRows, row 0 at the user's goal
	int heatSamples = 0;
	std::vector<Mark> marks;
	std::string names[2];
	uint32_t cols[2] = {0x2f6fe0, 0xf08a24};
};
/** the next ranked match as the menu shows it after the game (next_match.h's stage) */
struct Next {
	int stage = 0;  // 0 off, 1 offer, 2 asked, 3 search, 4 found
	std::string head, sub;
	int64_t since = 0, waitMs = 0;
};

const char* actionKey(Action a);  // "resume", "settings", ... (log, hub events)
const char* pageKey(Page p);
/** the label of an action / a page in the user's language */
std::string label(Action a, bool de);
std::string pageLabel(Page p, bool de);

}  // namespace gamemenu
}  // namespace rlcc
