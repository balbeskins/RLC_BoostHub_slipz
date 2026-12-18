// The scoreboard at the top of a career match, in one of three designs ("Esports Pro", "Minimal Broadcast",
// "Cyber Tournament"). The core sends the "board" command before each match: the design (the hub's setting
// "Scoreboard"; "automatic" is decided there), both teams (name, short name, colours, logo file), the series and
// the competition. Score, clock and overtime come live from the game (board_game.cpp).
//
// Rocket League's own scorebug cannot be switched off from a plugin (it is the game's Flash HUD), so the board is
// drawn over it: its middle part (scores and clock) is opaque and at least as wide and high as the game's own at
// 100 % HUD scale. Pure logic here (the command, texts, colours, sizes), so the self test can check it; the
// drawing is board_ui.cpp.
#pragma once

#include <cstdint>
#include <string>

#include "json.h"

namespace rlcc {
namespace board {

enum class Design { Off, Pro, Minimal, Cyber };

/** "off", "pro", "minimal", "cyber" */
const char* name(Design d);
/** the design of a name; false (and `out` untouched) for an unknown one */
bool fromName(const std::string& s, Design* out);

struct Team {
	std::string name;   // "Team Vitality"
	std::string tag;    // "VIT" (made from the name when the hub sent none)
	uint32_t color = 0;    // 0xRRGGBB, the team's main colour
	uint32_t color2 = 0;   // its second colour
	bool hasColor = false;
	std::string logo;   // a PNG in data\rlcareercore\board\ ("" = none: the tag in a badge)
};

struct Profile {
	bool on = false;
	Design design = Design::Off;
	int match = -1;        // the hub's fixture id (a series sends one per game)
	Team team[2];          // 0 blue, 1 orange (as in the game)
	int game = 1;          // this game of the series
	int bestOf = 1;
	int wins[2] = {0, 0};  // games won before this one
	std::string event;     // "OPEN 3" (shown in capitals)
	std::string round;     // "GRUPPENPHASE"
	bool hubLine = true;   // off profiles: RL Career Hub's own score line may stay (false: we turn it off too)
};

/** reads a "board" command. A design "off" (or none) gives a profile that is off. false and `why` when it cannot
 *  be read at all; unknown parts fall back (no team names: the game's own ones are used). */
bool parse(const Json& cmd, Profile* out, std::string* why);

/** "#rrggbb" or "#rgb" to 0xRRGGBB; false for anything else */
bool parseColor(const std::string& s, uint32_t* out);
/** the short name: the given one (at most 5 characters), else the initials of the name's words ("Team Vitality"
 *  -> "TV"), else its first three letters */
std::string tagOf(const std::string& name, const std::string& given);
/** upper case for ASCII and the Latin-1 letters (ä -> Ä), the rest as it is */
std::string upper(const std::string& utf8);

/** the clock: "3:22", "0:05"; in overtime "+1:05" (seconds played over) */
std::string clock(int seconds, bool overtime);
/** "GAME 4 / BO7" ("SPIEL 4 / BO7"); "" for a single game */
std::string gameLine(int game, int bestOf, bool german);
/** the line above the board: "OPEN 3  //  GRUPPENPHASE  //  BO3"; parts that are empty are left out */
std::string eventLine(const Profile& p);
/** games needed to win the series (the number of dots per team); 0 for a single game */
int winsNeeded(int bestOf);
/** black or white text on a colour, whichever reads better */
uint32_t textOn(uint32_t rgb);
/** a logo of w x h inside a square: the share of the square's width and height it takes, its proportions kept
 *  (a wide logo was squeezed into the square: slipz's "buggy logos"). 1, 1 when the size is not known */
void fitAspect(float w, float h, float* fx, float* fy);
/** a colour lighter (amount > 0) or darker (< 0), amount -1 .. 1 */
uint32_t shade(uint32_t rgb, float amount);
/** how far apart two colours are (0 .. 441); blue and orange too close get pulled apart by the drawing */
float distance(uint32_t a, uint32_t b);

/** the board's size on a screen sh pixels high (shares of the height, so the same look at every resolution) */
struct Size {
	float width = 0.f;    // the whole board
	float height = 0.f;   // the whole board, lines above and below included
	float mainTop = 0.f;  // where the bar with names, scores and clock begins
	float mainH = 0.f;    // its height
	float centreW = 0.f;  // scores and clock together (the opaque part over the game's own scorebug)
};
Size size(Design d, float sw, float sh, bool eventLine, bool gameLine);

// the game's own scorebug at 100 % HUD scale, as shares of the screen height (measured at 1080p): the board's
// opaque middle covers at least this much, centred at the top
constexpr float kNativeW = 0.36f;
constexpr float kNativeH = 0.088f;

}  // namespace board
}  // namespace rlcc
