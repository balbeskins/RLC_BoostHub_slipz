// The notices drawn during a match (forfeit, the forfeit offer, the held first kickoff): where they go on the
// screen. The core sends the user's choice as the "notices" command (`position`, one of eight spots); the default
// is top centre, just under the game's scoreboard. Pure logic here (the names, the command, the placement), so
// the self test can check it; the drawing is notice_ui.h, the notices themselves forfeit_game.cpp and
// kickoff_game.cpp.
#pragma once

#include <string>

#include "json.h"

namespace rlcc {
namespace notices {

enum class Pos { TopLeft, TopCenter, TopRight, MiddleLeft, MiddleRight, BottomLeft, BottomCenter, BottomRight };
constexpr Pos kDefault = Pos::TopCenter;
constexpr int kPositions = 8;

// shares of the screen's height (the same look at 16:9, 16:10 and 21:9, at 1080p, 1440p and 4K)
constexpr float kUnderScoreboard = 0.115f;  // top centre: the game's scoreboard and clock end at about 10 %
constexpr float kEdge = 0.035f;             // the other spots: this far from the screen's edges
constexpr float kAboveBoost = 0.30f;        // bottom right: above the game's boost meter
constexpr float kGap = 0.012f;              // between two notices shown at once

/** "top-left", "top-center", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-center",
 *  "bottom-right" */
const char* name(Pos p);
/** the spot of a name; false (and `out` untouched) for an unknown one */
bool fromName(const std::string& s, Pos* out);

/** reads a "notices" command: `position` (one of the names); missing or unknown: top centre, and `why` says so */
Pos parse(const Json& cmd, std::string* why);

/** -1 left, 0 centre, 1 right: how the lines of a notice line up at that spot */
int align(Pos p);

struct Spot {
	float x = 0.f, y = 0.f;  // the notice's top left corner, in pixels
};
/** where a notice of w x h goes on a screen of sw x sh. `before`: the height (gaps included) of the notices
 *  already placed this frame; they stack away from the edge (downwards at the top and in the middle, upwards at
 *  the bottom). Whole pixels, always on the screen. */
Spot place(Pos p, float sw, float sh, float w, float h, float before = 0.f);
/** the gap between two stacked notices on a screen sh high */
float gap(float sh);

}  // namespace notices
}  // namespace rlcc
