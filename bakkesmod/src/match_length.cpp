#include "match_length.h"

namespace rlcc {
namespace matchlen {

Want parse(const Json& cmd) {
	Want w;
	if (!cmd.isObject()) return w;
	const int s = cmd["seconds"].asInt(0);
	if (s >= kMin && s <= kMax) w.seconds = s;
	if (cmd["match"].isNumber()) w.match = cmd["match"].asInt();
	return w;
}

bool shouldApply(int want, int secondsRemaining, int configured, bool overtime, bool ended) {
	if (want < kMin || want > kMax || overtime || ended) return false;
	if (secondsRemaining <= want) return false;               // already short (set before, or later in the game)
	if (configured > 0 && secondsRemaining < configured - 15) return false;  // the game is well under way: leave it
	return true;
}

}  // namespace matchlen
}  // namespace rlcc
