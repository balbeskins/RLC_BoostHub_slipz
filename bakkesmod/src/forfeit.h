// Bots give up: the core sends a profile per team ("forfeit-profile"); in the hub's offline match the plugin rolls
// after every goal and every 30 s of game time whether a team that is behind gives up. Pure logic here (parsing,
// the chance, the dice, the notice's words), so the self test can check it; the game side is forfeit_game.cpp.
#pragma once

#include <cstdint>
#include <string>
#include <vector>

#include "json.h"

namespace rlcc {
namespace forfeit {

constexpr float kMaxChance = 0.9f;      // never certain
constexpr float kEvalEvery = 30.f;      // seconds of game time between two rolls (besides the goals)
constexpr int kNoticeMs = 3000;         // the notice shows this long, then the match ends
constexpr int kYouHoldMs = 1500;        // the user gives up by holding the key this long (in the pause, when behind)

/** one team's mood: from a deficit of `tolerance` goals it may give up, `perGoal` more per goal beyond, a late
 *  deficit weighs more (timeWeight 0..1). `names` are the team's players (for the notice). */
struct Team {
	bool on = false;
	std::vector<std::string> names;
	float tolerance = 0.f, perGoal = 0.f, timeWeight = 0.f;
	uint64_t seed = 0;
};

/** 0 = blue, 1 = orange (the game's team numbers) */
struct Profile {
	int match = -1;
	Team team[2];
	/** the user (blue) may give up: in the game's pause, while behind, by holding a key. `youNames`: the user first,
	 *  then the teammates (for the notice) */
	bool you = false;
	std::vector<std::string> youNames;
	bool any() const { return team[0].on || team[1].on || you; }
};

/** reads a "forfeit-profile" command. `teams: {}` (or both null) gives a profile without teams: clear it. False
 *  only for a command that can not be read (no teams object, a team that is neither null nor an object). */
bool parse(const Json& cmd, Profile* out, std::string* why);

/** share of regulation time played: played / (played + remaining); overtime counts as 1 */
float elapsedFraction(float played, float remaining, bool overtime);

/** the chance that a team `deficit` goals behind gives up now (0 when not behind):
 *  clamp((deficit - tolerance + 1) * perGoal * (1 + timeWeight * elapsed), 0, 0.9) */
float chance(int deficit, const Team& t, float elapsed);

/** the dice: a number in [0, 1) from the team's seed and the number of the roll (the same every time) */
double roll(uint64_t seed, int evaluation);

/** "Team Orange" / "Team Blau" */
std::string teamLabel(int team, bool german);
/** the notice's main line: one player: "nory gibt auf"; a team: "Team Orange gibt auf" */
std::string giveUpLine(const Team& t, int team, bool german);
/** the user gives up: "Du gibst auf" / "Dein Team gibt auf" (a team of several) */
std::string youLine(size_t teamSize, bool german);
/** the offer in the pause: what to hold */
std::string offerLine(bool german);
/** the same with the keys the player chose (keys.h) */
std::string offerLine(bool german, const std::string& keys);

/** the vote line of a team of several, `votes` of `of`: "Team Orange: Aufgabe 1/2" */
std::string voteLine(int team, int votes, int of, bool german);

}  // namespace forfeit
}  // namespace rlcc
