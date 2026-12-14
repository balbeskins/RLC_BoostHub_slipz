// Bots' quick chat in Rocket League's own chat feed (game thread, from tick() through handleCommand).
//
// The Bots plugin's relay (core/plugins/bot-tuning/relay) picks a line for a bot ("I got it!", "Nice shot!") and
// writes a "bot-chat" command straight into our inbox: { name, team, text, teamOnly, at }. Here it becomes a real
// chat message of that bot: the game's own ChatMessage_TA on the local player's controller, with the bot's PRI as
// the sender. So it shows in the game's chat feed like any player's message (with [TEAM] for team-mates), not as
// RLBot's overlay. Only in an offline match (the hub's), never online. A line that waited too long (the game was
// busy loading) is dropped: a late "I got it!" is worse than none.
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

void RLCareerCore::handleBotChat(const Json& c) {
	const std::string name = c["name"].str();
	const std::string text = cutUtf8(c["text"].str(), kTextMax);
	if (name.empty() || text.empty()) return;
	const double at = c["at"].asNumber(0);
	if (at > 0 && nowMs() - static_cast<int64_t>(at) > kStaleMs) return;
	if (where_ != Where::Offline || gameWrapper->IsInOnlineGame()) return;

	ServerWrapper sw = gameWrapper->GetGameEventAsServer();
	PlayerControllerWrapper pc = gameWrapper->GetPlayerController();
	if (sw.IsNull() || pc.IsNull()) return;
	const int team = c["team"].asInt(-1);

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
	if (found.IsNull()) {
		if (botChatMissed_.insert(name).second)
			logLine("bot chat: no player \"" + name + "\" in this match, its lines are dropped");
		return;
	}
	const bool teamOnly = c["teamOnly"].asBool(false);
	const unsigned char ch = teamOnly ? channel("EChatChannel_Team", 1) : channel("EChatChannel_Match", 0);
	pc.ChatMessage_TA(found, text, ch, 0);
}

}  // namespace rlcc
