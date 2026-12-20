// Hold the first kickoff: the core sends "hold-kickoff" before the hub's offline match; at that match's first
// kickoff countdown the plugin pauses the game (the game's own pause) and shows "Ready? Press any button" until
// Rocket League is the window in front and a key or controller button is pressed, or the timeout runs out. Pure
// logic here (the command, the words, when a press counts), so the self test can check it; the game side is
// kickoff_game.cpp.
#pragma once

#include <cstdint>
#include <string>
#include <vector>

#include "json.h"

namespace rlcc {
namespace kickoff {

constexpr int kDefaultTimeoutS = 300;
constexpr int kMinTimeoutS = 5, kMaxTimeoutS = 3600;
constexpr int kSettleMs = 300;  // Rocket League in front this long before a press counts (the click or Alt+Tab that
                                // brought it there is not "ready")

struct Hold {
	int match = -1;
	bool on = false;
	std::string release = "focus+input";  // the only way known (an unknown one is read as this)
	int timeoutS = kDefaultTimeoutS;
	int lang = -1;  // -1 the plugin's language, 0 English, 1 German
};

/** reads a "hold-kickoff" command: on (true/false) is required; timeout in seconds (5..3600, default 300) */
bool parse(const Json& cmd, Hold* out, std::string* why);

/** "Bereit? Drück eine Taste" / "Ready? Press any button" */
std::string readyLine(bool german);
/** "Startet von selbst in 4:32" / "Starts by itself in 4:32" */
std::string startsInLine(int secondsLeft, bool german);

/** when a press counts: Rocket League in front for kSettleMs, then any input that goes down (was up the time before).
 *  Fed every frame with the state of all inputs (keys, buttons; the same order every time). */
class PressWatch {
public:
	void reset() {
		frontSince_ = -1;
		prev_.clear();
	}
	/** true when an input went down while Rocket League is settled in front */
	bool update(bool front, int64_t now, const std::vector<bool>& down);
	/** Rocket League is in front and has been for kSettleMs (for presses seen elsewhere, e.g. the game's own input) */
	bool settled(int64_t now) const { return frontSince_ >= 0 && now - frontSince_ >= kSettleMs; }

private:
	int64_t frontSince_ = -1;
	std::vector<bool> prev_;
};

/**
 * The bots: each bot's relay (BoostHub's, in front of every RLBot bot) writes "bot-start" when it starts and
 * "bot-ready" when its bot has loaded (RLBot's InitComplete). A press releases the held kickoff only once every
 * bot that started is ready, after kBotGraceMs (the relays may still be starting) and never later than kBotWaitMs
 * after the press. Bots without our relay (Psyonix bots) never start here: nothing to wait for.
 */
constexpr int kBotGraceMs = 1500;
constexpr int kBotWaitMs = 20000;
constexpr int kBotStaleMs = 5000;  // a relay's line from before the hold was armed (this much earlier): not this match

class BotWait {
public:
	void reset(int64_t armedAt) {
		armed_ = armedAt;
		started_.clear();
		ready_.clear();
	}
	/** a relay started (pid, its time); false when it is too old for this hold or already known */
	bool start(int pid, int64_t at);
	/** a relay's bot is ready; false when it is too old or already known */
	bool ready(int pid, int64_t at);
	int started() const { return static_cast<int>(started_.size()); }
	int readyCount() const { return static_cast<int>(ready_.size()); }
	/** a bot started and is not ready yet */
	bool pending() const;

private:
	static bool has(const std::vector<int>& v, int x);
	int64_t armed_ = 0;
	std::vector<int> started_, ready_;
};

/** after the user's press: release the kickoff now? */
bool releaseAfterPress(const BotWait& w, int64_t holdAt, int64_t pressAt, int64_t now);
/** "Bots laden … 1/3" / "Bots loading … 1/3" */
std::string botsLine(int ready, int started, bool german);

/**
 * Seconds played in the game so far. configured: the game's length (GetGameTime, 300 for 5 minutes); remaining: its
 * clock; shortClock: the length our "match-length" command set (match_length.h, 60 for 1 minute; 0 = the game's own).
 * A 1-minute game is a 5-minute game whose clock was set to 1:00: counted from 5:00 it looked 240 s old at its first
 * kickoff, and the first kickoff was not held. Unlimited time: the game's own count (totalPlayed).
 */
float playedSeconds(bool unlimited, float totalPlayed, float configured, float remaining, int shortClock);

}  // namespace kickoff
}  // namespace rlcc
