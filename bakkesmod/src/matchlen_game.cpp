// Matches shorter than 5 minutes (match_length.h): the core's "match-length" command, and the clock set at the
// start of each game of the hub's offline match (game thread, from tick()).
#include "plugin.h"
#include "match_length.h"
#include "util.h"

#include "bakkesmod/wrappers/includes.h"

namespace rlcc {

namespace {
constexpr int64_t kForgetAfterMs = 5 * 60 * 1000;  // no match for this long: the want goes (it was for the hub's)
}  // namespace

void RLCareerCore::handleMatchLength(const Json& c) {
	ml_ = matchlen::parse(c);
	mlDone_ = 0;
	mlGoneSince_ = nowMs();
	if (ml_.seconds > 0)
		logLine("match length: " + std::to_string(ml_.seconds) + " s for match " + std::to_string(ml_.match));
	else
		logLine("match length: the game's own");
}

void RLCareerCore::matchLengthTick() {
	if (ml_.seconds <= 0) return;
	const int64_t now = nowMs();
	ServerWrapper sw = where_ == Where::Offline ? gameWrapper->GetGameEventAsServer() : ServerWrapper(0);
	if (sw.IsNull()) {
		if (mlGoneSince_ == 0) mlGoneSince_ = now;
		if (now - mlGoneSince_ > kForgetAfterMs) {
			logLine("match length: no match came, back to the game's own");
			ml_ = matchlen::Want{};
		}
		return;
	}
	mlGoneSince_ = 0;
	const uintptr_t game = sw.memory_address;
	if (game == mlDone_) return;
	const bool ended = sw.GetbMatchEnded() != 0;
	const bool ot = sw.GetbOverTime() != 0;
	const int left = sw.GetSecondsRemaining();
	const int configured = sw.GetGameTime();
	if (!matchlen::shouldApply(ml_.seconds, left, configured, ot, ended)) {
		if (!ended) mlDone_ = game;  // under way already (or short already): this game is left as it is
		return;
	}
	sw.SetGameTimeRemaining(static_cast<float>(ml_.seconds));
	sw.SetSecondsRemaining(ml_.seconds);
	mlDone_ = game;
	logLine("match length: clock set to " + std::to_string(ml_.seconds) + " s (was " + std::to_string(left) + " of " + std::to_string(configured) + ")");
}

}  // namespace rlcc
