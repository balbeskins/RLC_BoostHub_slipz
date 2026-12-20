// Our own keys in Rocket League (the core's plugin "car-presets", rl-keys.js): the hold to search again after a
// match, the one in free play, the hold to give up in the pause, the two quick replies to a bot's "Nice shot!".
// Each on a controller button and a keyboard key, the player's choice; the hints name them ("Hold Triangle (Y) or G").
// The core sends the "keys" command; we keep it in keys.json for the next start. Pure logic here (the command, the
// defaults, the hint texts), so the self test can check it.
#pragma once

#include <string>

#include "json.h"

namespace rlcc {
namespace keys {

enum Action { Search = 0, SearchFree, Forfeit, Reply1, Reply2, kActions };

/** "search", "searchFree", "forfeit", "reply1", "reply2" */
const char* name(int action);

struct Config {
	std::string pad[kActions];      // a controller button (BakkesMod's name, "XboxTypeS_X")
	std::string kb[kActions];       // a keyboard key ("F")
	std::string labelDe[kActions];  // how the hints name the two ("Viereck (X) oder F")
	std::string labelEn[kActions];
};

/** the keys as they were before they could be chosen: Square (X) / F, Touchpad/View / Tab in free play, the D-pad
 *  up and left / 1 and 2 for the replies */
Config defaults();
/** a key name we accept: letters, digits and "_", at most 40 */
bool validKey(const std::string& k);
/** reads a "keys" command (or keys.json): { pad: { action: name }, kb: { ... }, label: { de: { ... }, en: { ... } } }.
 *  Anything missing or not sound keeps its default. false (and why) only when it is no object at all. */
bool parse(const Json& j, Config* out, std::string* why);
Json toJson(const Config& c);
/** the two keys of an action as a hint names them */
const std::string& label(const Config& c, int action, bool de);

}  // namespace keys
}  // namespace rlcc
