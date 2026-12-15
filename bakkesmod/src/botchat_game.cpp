// Bots' quick chat in Rocket League's chat feed (game thread, from tick() through handleCommand).
//
// The Bots plugin's relay (core/plugins/bot-tuning/relay) picks a line for a bot ("I got it!", "Nice shot!") and
// writes a "bot-chat" command straight into our inbox: { name, team, text, teamOnly, at }. Here it goes into the
// game's chat feed under the bot's name, team-mates' calls with "[TEAM]" as in Rocket League.
//
// The way in is BakkesMod's chat line (LogToChatbox), which shows in every offline match. The game's own chat call
// (ChatMessage_TA on the local controller with the bot's PRI) is only a choice (rlcc_botchat_method "game"): it
// is a call the server makes to a client, and with it players saw no bot line at all, so it is not the default.
// Only in an offline match (the hub's), never online. A line that waited too long (the game was busy loading) is
// dropped: a late "I got it!" is worse than none. What happens is logged once per match, so a missing chat can be
// followed in bakkesmod.log.
#include "plugin.h"
#include "util.h"

#include <cctype>

#include "bakkesmod/wrappers/includes.h"
#include "bakkesmod/wrappers/Engine/EnumWrapper.h"

namespace rlcc {

namespace {
constexpr int64_t kStaleMs = 4000;    // older lines are dropped
constexpr size_t kTextMax = 120;      // bytes of a line we show (cut at a whole character)

std::string lower(std::string s) {
	for (auto& ch : s) ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
	return s;
}

std::string cutUtf8(const std::string& s, size_t max) {
	if (s.size() <= max) return s;
	size_t n = max;
	while (n > 0 && (static_cast<unsigned char>(s[n]) & 0xC0) == 0x80) n--;  // not inside a character
	return s.substr(0, n);
}

/** the game's value for a chat channel by its label ("EChatChannel_Team"), or `def` */
unsigned char channel(const char* label, unsigned char def) {
	try {
		EnumWrapper e = EnumWrapper::GetChatChannels();
		if (!e.IsNull()) return e.GetEnumValue(label);
	} catch (...) {
	}
	return def;
}
}  // namespace

void RLCareerCore::botChatNote(const std::string& key, const std::string& line) {
	if (botChatNoted_.insert(key).second) logLine("bot chat: " + line);
}

void RLCareerCore::handleBotChat(const Json& c) {
	const std::string name = c["name"].str();
	const std::string text = cutUtf8(c["text"].str(), kTextMax);
	if (name.empty() || text.empty()) return;
	const double at = c["at"].asNumber(0);
	if (at > 0 && nowMs() - static_cast<int64_t>(at) > kStaleMs) {
		botChatNote("stale", "a line came " + std::to_string(nowMs() - static_cast<int64_t>(at)) + " ms late and was dropped");
		return;
	}
	if (gameWrapper->IsInOnlineGame()) return;
	if (where_ != Where::Offline) {
		botChatNote("where", std::string("a line came outside a match (") + whereName(where_) + "), dropped");
		return;
	}
	const bool teamOnly = c["teamOnly"].asBool(false);
	const int team = c["team"].asInt(-1);

	std::string method = "chatbox";
	try {
		CVarWrapper cv = cvarManager->getCvar("rlcc_botchat_method");
		if (!cv.IsNull()) method = cv.getStringValue();
	} catch (...) {
	}

	if (method == "game") {
		ServerWrapper sw = gameWrapper->GetGameEventAsServer();
		PlayerControllerWrapper pc = gameWrapper->GetPlayerController();
		if (!sw.IsNull() && !pc.IsNull()) {
			// the bot's PRI: its exact name (as RLBot gave it), else the same name in other case; same team where known
			PriWrapper found(0);
			ArrayWrapper<PriWrapper> pris = sw.GetPRIs();
			const std::string want = lower(name);
			for (int pass = 0; pass < 2 && found.IsNull(); pass++) {
				for (int i = 0; i < pris.Count(); i++) {
					PriWrapper p = pris.Get(i);
					if (p.IsNull()) continue;
					UnrealStringWrapper n = p.GetPlayerName();
					if (n.IsNull()) continue;
					std::string have = toUtf8(n.ToWideString());
					if (pass == 0 ? have != name : lower(have) != want) continue;
					if (team >= 0 && p.GetTeamNum() != team) continue;
					found = p;
					break;
				}
			}
			if (!found.IsNull()) {
				const unsigned char ch = teamOnly ? channel("EChatChannel_Team", 1) : channel("EChatChannel_Match", 0);
				pc.ChatMessage_TA(found, text, ch, 0);
				botChatNote("first", "first line through the game's chat call (" + name + ": " + text + ")");
				return;
			}
			if (botChatMissed_.insert(name).second)
				logLine("bot chat: no player \"" + name + "\" in this match, its lines go through the chat line");
		}
	}
	gameWrapper->LogToChatbox(text, teamOnly ? "[TEAM] " + name : name);
	botChatNote("first", "first line in the chat feed (" + name + ": " + text + ")");
}

}  // namespace rlcc
