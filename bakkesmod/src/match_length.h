// A shorter match than Rocket League's shortest (5 minutes): the core's "match-length" command says how many
// seconds the hub's next matches last (1 to 4 minutes; 0 = the game's own). The hub starts them as 5-minute
// matches; at the first moment of each game the plugin sets the clock to the shorter time (match_length_game in
// board_game.cpp). Pure rules here, for the self test.
#pragma once

#include "json.h"

namespace rlcc {
namespace matchlen {

constexpr int kMin = 30;     // anything shorter is not a match
constexpr int kMax = 299;    // 5 minutes and more are the game's own lengths

struct Want {
	int seconds = 0;  // 0: leave the clock alone
	int match = -1;   // the hub's fixture id
};

/** the command: { seconds, match }; outside kMin..kMax (or missing) is "off" */
Want parse(const Json& cmd);

/** set the clock now? Only at the start of a game: the clock still at (or near) the full configured time,
 *  above the wanted time, no overtime and the match not over */
bool shouldApply(int want, int secondsRemaining, int configured, bool overtime, bool ended);

}  // namespace matchlen
}  // namespace rlcc
