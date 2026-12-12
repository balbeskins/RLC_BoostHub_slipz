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

}  // namespace kickoff
}  // namespace rlcc
