// The next ranked match from inside Rocket League: after a ranked match the core sends the "next-match" command
// (stage "offer": the result, the mode) and the plugin shows a notice under the game's scoreboard. Holding Square
// (X) or F searches again: the plugin sends the "next-match" event ({ action: "queue" }) and the hub queues the
// same mode, without the player leaving the game. The core then sends the search, the match found, and "off" once
// the next match loads. Pure rules here (the command, the stages, the hold), for the self test; the drawing and the
// keys are nextmatch_game.cpp.
#pragma once

#include <cstdint>
#include <string>

#include "json.h"

namespace rlcc {
namespace nextmatch {

// Wait: a co-op friend's notice after the match (the result, "waiting for the host"): no hold, the host searches
enum class Stage { Off, Offer, Asked, Search, Found, Wait };

constexpr int64_t kHoldMs = 700;        // the key held this long searches again
constexpr int64_t kAskedMs = 8000;      // no answer of the hub after the hold: the offer comes back
constexpr size_t kTextMax = 80;         // a line of the notice, at most

struct State {
	Stage stage = Stage::Off;
	std::string title;   // "RANKED 2V2"
	std::string head;    // "WIN 3:1 · +9 MMR"
	std::string sub;     // "Champion II · 1234 MMR"
	int mode = 0;        // 1, 2 or 3 (players a side)
	int64_t waitMs = 0;  // the search's length (stage Search), for its clock
};

/** reads the command ({ stage, title, head, sub, mode, waitMs }); an unknown stage is Off. Texts are cut at
 *  kTextMax (whole UTF-8 characters). */
State parse(const Json& cmd);

/** the stage's name ("off", "offer", "asked", "search", "found", "wait") */
const char* name(Stage s);

/** the hold: the key held since `since` (0: not held), now `now`. 0..1 filled; done at 1 */
float holdFrac(int64_t since, int64_t now);

/** the clock of the search: "0:07" (seconds since it began) */
std::string clock(int64_t ms);

/** the line that says what to hold, in the user's language; in free play another key (the scoreboard's: Square/X
 *  is the powerslide there, a long slide would search by accident) */
std::string holdLine(bool de, bool freeplay = false);
/** the same with the keys the player chose (keys.h: "Triangle (Y) or G") */
std::string holdLine(bool de, bool freeplay, const std::string& keys);

}  // namespace nextmatch
}  // namespace rlcc
