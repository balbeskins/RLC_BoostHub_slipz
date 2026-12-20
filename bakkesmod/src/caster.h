// The casters in Rocket League (core plugin commentator): two broadcast captions at the bottom of the screen, like the
// lower third of an RLCS stream, and the match's moments sent back to the core so the casters can call them.
//
//   core -> plugin  "caster"       { on, lang, lines: [{ id, who: "pbp"|"color", name, text }] }
//                   on: true shows the lines and switches the moment feed on (it stays on while Rocket League runs);
//                   on: false hides the captions and stops the feed.
//   plugin -> core  "match-event"  { type, my, player, assister, left, ot, score: [my, their] }
//                   type: kickoff (the first of the match), goal, save, epic-save, demo, clock (60 and 30 seconds
//                   left), overtime, end. Only in offline matches, never online.
//
// Pure logic here (the command, the queue of captions, the clock's marks, the events), so the self test can check
// it; the hooks, the tick and the drawing are caster_game.cpp.
#pragma once

#include <cstdint>
#include <string>
#include <vector>

#include "json.h"

namespace rlcc {
namespace caster {

constexpr size_t kTextMax = 180;   // bytes of a caption's text (cut at a whole UTF-8 letter)
constexpr size_t kNameMax = 32;
constexpr int kShownMax = 2;       // captions at once (the newest below)
constexpr size_t kQueueMax = 6;    // waiting behind them; older ones are dropped

struct Line {
	int id = 0;
	bool color = false;            // the analyst ("color"); else play-by-play
	std::string name;              // small above the text ("Kommentar", "Analyst")
	std::string text;
	int64_t from = 0, until = 0;   // shown from .. until (0 while waiting)
};

/** a caption's time on screen: about 4 s plus 40 ms a letter, at most 9 s */
int64_t durationMs(const std::string& text);

/** the "caster" command: on, and its lines (each checked: an id, a text); false for a command that is no object */
bool parse(const Json& c, bool* on, std::vector<Line>* lines, std::string* why);

struct Captions {
	std::vector<Line> shown;       // oldest first, at most kShownMax
	std::vector<Line> waiting;     // in the order they came
	int lastId = 0;                // the core's numbers only grow: a line sent twice is shown once
};

/** new lines from the core: queued behind the ones shown (a line seen before is skipped) */
void add(Captions& c, const std::vector<Line>& lines);
/** the time goes on: captions that are over go, waiting ones move up (each starts when it shows) */
void tick(Captions& c, int64_t now);
void clear(Captions& c);
/** the fade of a caption: 0..1 in its first and last 300 ms */
float alpha(const Line& l, int64_t now);

/** the clock's marks: 60 and 30 seconds left, each once a match, never in overtime. Returns 60, 30 or 0. */
struct Clock {
	int last = -1;                 // seconds left at the last look (-1: not seen yet)
	bool said60 = false, said30 = false;
};
int clockMark(Clock& k, int left, bool ot);

/** a goal of `team` (0 blue, 1 orange) seen in the score: who scored and assisted, from the game's stats, when they
 *  came within `withinMs` of it */
struct Credit {
	std::string name;
	int64_t at = 0;
};
std::string creditFor(const Credit& c, int64_t now, int64_t withinMs = 3000);

/** the "match-event" payloads */
Json event(const std::string& type);
Json goalEvent(bool my, const std::string& player, const std::string& assister, int left, bool ot, int myScore, int theirScore);
Json playerEvent(const std::string& type, bool my, const std::string& player);
Json clockEvent(int left);
Json endEvent(bool ot, int myScore, int theirScore);

/** what a stat of the game is for the casters, by its object's name: "goal", "assist", "save", "epic-save", "demo",
 *  or "" (an own goal, a shot, the rest) */
std::string statKind(const std::string& statName);

}  // namespace caster
}  // namespace rlcc
