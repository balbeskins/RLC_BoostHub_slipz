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

#include <windows.h>
#include <xinput.h>
#include <cctype>
#include <cstring>

#include "bakkesmod/wrappers/includes.h"
#include "bakkesmod/wrappers/Engine/EnumWrapper.h"

namespace rlcc {

using Lock = std::lock_guard<std::recursive_mutex>;

namespace {
constexpr int64_t kStaleMs = 4000;    // older lines are dropped
constexpr size_t kTextMax = 120;      // bytes of a line we show (cut at a whole character)
constexpr int64_t kCoopChatGapMs = 600;  // co-op host: at most one bot line in this time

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

namespace {
struct FStringRaw {
	wchar_t* data;
	int32_t count, max;
};
/** a chat line as Rocket League's HUD gets it (HUDBase_TA.OnChatMessage's FChatMessage, its first fields) */
struct ChatRaw {
	int32_t team;
	int32_t pad;
	FStringRaw name;
	FStringRaw message;
};
std::string readF(const FStringRaw& s) {
	if (!s.data || s.count <= 0 || s.count > 400) return "";
	std::wstring w;
	for (int32_t i = 0; i < s.count - 1; i++) w.push_back(s.data[i]);  // count includes the closing 0
	return toUtf8(w);
}
}  // namespace

/**
 * The team colour of the bots' lines: BakkesMod's chat line (LogToChatbox) reaches Rocket League's chat
 * (GFxData_Chat_TA.OnChatMessage, found in the game: the line of ours went through it, team 0 first, then the name)
 * as a message of team 0, so every bot line was blue (testers: an orange bot's "Nice shot!" in blue). Before the
 * chat shows it, a line that is one of ours (the same sender and text, a moment ago) gets its bot's team. The layout
 * is checked before anything is written (a team of -1..3, two readable texts), and the first lines are logged, so a
 * game build that changed it shows in bakkesmod.log instead of breaking anything.
 */
void RLCareerCore::botChatHooks() {
	gameWrapper->HookEventWithCaller<ActorWrapper>("Function TAGame.GFxData_Chat_TA.OnChatMessage", [this](ActorWrapper, void* params, std::string) {
		if (!params || bcPending_.empty()) return;
		ChatRaw m{};
		std::memcpy(&m, params, sizeof m);
		if (m.team < -1 || m.team > 3) {
			botChatNote("layout-team", "the game's chat line does not start with a team (" + std::to_string(m.team) + "): bot lines keep BakkesMod's colour");
			return;
		}
		const std::string name = readF(m.name), text = readF(m.message);
		if (bcSeen_ < 3) bcSeen_++, logLine("bot chat: the game's chat line: team " + std::to_string(m.team) + ", \"" + name + "\": \"" + text + "\"");
		if (name.empty() || text.empty()) return;
		const int64_t now = nowMs();
		for (auto it = bcPending_.begin(); it != bcPending_.end(); ++it) {
			if (now - it->at > 3000) continue;
			if (it->sender != name || it->text != text) continue;
			if (m.team != it->team) {
				static_cast<ChatRaw*>(params)->team = it->team;
				botChatNote("colour", "bot lines get their team's colour (" + name + ": team " + std::to_string(it->team) + ")");
			}
			bcPending_.erase(it);
			break;
		}
	});
}

void RLCareerCore::botChatNote(const std::string& key, const std::string& line) {
	if (botChatNoted_.insert(key).second) logLine("bot chat: " + line);
}

void RLCareerCore::handleBotChat(const Json& c) {
	const std::string name = c["name"].str();
	const std::string text = cutUtf8(c["text"].str(), kTextMax);
	const bool botGoal = c["botGoal"].asBool(false);
	if (name.empty() || (text.empty() && !botGoal)) return;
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
	if (botGoal) {
		openQuickReply(1, true, c["scorer"].str(name), c["scorerTeam"].asInt(c["team"].asInt(0)), 5000);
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
	// co-op host: the friends' games see the line too (Wingzxyy: only the host saw the bots' chat). And not more
	// than one line in kCoopChatGapMs: a burst of lines on top of the match's traffic made the friends' game stutter.
	const bool coopHost = coopRole_ == "host" && (coopPhase_ == "playing" || coopPhase_ == "listening");
	if (coopHost) {
		const int64_t now = nowMs();
		if (now - coopChatAt_ < kCoopChatGapMs) {
			botChatNote("coop-gap", "co-op: lines closer than " + std::to_string(kCoopChatGapMs) + " ms are dropped (no burst over the network)");
			return;
		}
		coopChatAt_ = now;
	}
	// its team for the chat's colour (OnChatMessage below gives it to the line: BakkesMod's chat line is always blue)
	const std::string sender = teamOnly ? "[TEAM] " + name : name;
	if (team == 0 || team == 1) {
		bcPending_.push_back({sender, text, team, nowMs()});
		if (bcPending_.size() > 16) bcPending_.erase(bcPending_.begin());
	}
	gameWrapper->LogToChatbox(text, sender);
	botChatNote("first", "first line in the chat feed (" + name + ": " + text + ")");
	if (coopHost) coopChatToFriends(name, text, team, teamOnly);

	// Show "Reply to quickchat" prompt when a bot compliments the player
	const bool compliment = c["compliment"].asBool(false) ||
	    text == "Nice shot!" || text == "Nice one!" || text == "What a shot!" || text == "Great shot!" ||
	    text == "Great pass!" || text == "Nice pass!";
	if (compliment) {
		const std::string asst = c["assister"].str("");
		openQuickReply(0, c["assisted"].asBool(false), asst.empty() ? name : asst, c["assisterTeam"].asInt(team >= 0 ? team : 0), 5000);
	}
}

const char* RLCareerCore::quickReplyText(int mode, bool second, bool de) {
	if (mode == 2) return "gg";
	if (mode == 0) {
		if (second) return de ? "Toller Pass!" : "Great pass!";
		return de ? "Danke!" : "Thanks!";
	}
	if (second) return de ? "Nicht schlecht!" : "Nice one!";
	if (mode == 3) return de ? "Was für eine Parade!" : "What a save!";
	return de ? "Schöner Schuss!" : "Nice shot!";
}

void RLCareerCore::openQuickReply(int mode, bool assisted, const std::string& botName, int botTeam, int64_t durationMs) {
	if (ed_.open) return;
	// the hub's language (every command carries it, lang_), not Rocket League's UI language: asking the game for that
	// here, at a team-mate's goal, froze or crashed Rocket League (tested 2026-12-20: the trial froze at the goal replay)
	const bool german = lang_ == "de";
	bool showQr = false;
	const int64_t now = nowMs();
	{
		Lock lk(mx_);
		// Don't let an incoming "Great pass!" compliment overwrite an active "Nice shot!" prompt; queue it for right after
		if (qrActive_ && (qrMode_ == 1 || qrMode_ == 3) && mode == 0) {
			qrQueuedThanks_ = true;
			return;
		}
		if (!notice_.on || notice_.kind == Notice::QuickReply) {
			qrActive_ = true;
			qrMode_ = mode;
			qrGerman_ = german;
			qrAssisted_ = assisted;
			qrAssister_ = botName;
			qrAssisterTeam_ = botTeam;
			qrDuration_ = durationMs > 0 ? durationMs : 5000;
			qrUntil_ = now + qrDuration_;
			notice_.on = true;
			notice_.kind = Notice::QuickReply;
			notice_.at = now;
			notice_.doneAt = 0;
			showQr = true;
		}
	}
	if (showQr) showNoticeWindow();
}

bool RLCareerCore::quickReplyKey(void* params) {
	if (!params || where_ != Where::Offline || gameWrapper->IsInOnlineGame()) return false;
	bool active = false, assisted = false;
	int mode = 0;
	int64_t until = 0;
	const int64_t now = nowMs();
	{
		Lock lk(mx_);
		active = qrActive_;
		assisted = qrAssisted_;
		mode = qrMode_;
		until = qrUntil_;
	}
	if (!active || now >= until) return false;
	if (!qrKeys_[0]) {
		// the player's keys for the two replies (keys.h; by default 1 / 2 and the D-pad up / left)
		keys::Config k;
		{
			Lock lk(mx_);
			k = keys_;
		}
		qrKeys_[0] = gameWrapper->GetFNameIndexByString(k.kb[keys::Reply1]);
		qrKeys_[1] = gameWrapper->GetFNameIndexByString(k.kb[keys::Reply2]);
		qrKeys_[2] = gameWrapper->GetFNameIndexByString(k.pad[keys::Reply1]);
		qrKeys_[3] = gameWrapper->GetFNameIndexByString(k.pad[keys::Reply2]);
	}
	unsigned char* p = static_cast<unsigned char*>(params);
	const int key = *reinterpret_cast<const int*>(p + 4);
	const unsigned char type = p[12];
	const bool isFirst = (key == qrKeys_[0] || key == qrKeys_[2]);
	const bool isSecond = (assisted || mode == 1 || mode == 3) && (key == qrKeys_[1] || key == qrKeys_[3]);
	if (!isFirst && !isSecond) return false;
	// Consume key press/release so Rocket League tactics binds (1/2/D-Pad) do NOT fire while quick-reply is active
	p[12] = 255;
	if (type == 0) triggerQuickReply(isSecond, now);
	return true;
}

void RLCareerCore::triggerQuickReply(bool second, int64_t now) {
	int mode = 0;
	std::string meName;
	int meTeam = 0;
	{
		Lock lk(mx_);
		if (!qrActive_) return;
		mode = qrMode_;
		meName = careerName_;
	}
	PlayerControllerWrapper pc = gameWrapper->GetPlayerController();
	if (!pc.IsNull()) {
		PriWrapper pri = pc.GetPRI();
		if (!pri.IsNull()) {
			meTeam = pri.GetTeamNum();
			if (meName.empty()) {
				UnrealStringWrapper n = pri.GetPlayerName();
				if (!n.IsNull()) meName = toUtf8(n.ToWideString());
			}
		}
	}
	if (meName.empty()) meName = qrGerman_ ? "Du" : "You";
	const std::string replyText =
	    quickReplyText(mode, second, qrGerman_);
	if (meTeam == 0 || meTeam == 1) {
		bcPending_.push_back({meName, replyText, meTeam, now});
		if (bcPending_.size() > 16) bcPending_.erase(bcPending_.begin());
	}
	gameWrapper->LogToChatbox(replyText, meName);
	if (mode == 1 || mode == 3 || second) {
		Lock lk(mx_);
		qrBotReplyAt_ = now + 850;
		qrBotReplyName_ = qrAssister_;
		qrBotReplyTeam_ = qrAssisterTeam_;
		qrBotReplyText_ = quickReplyText(0, false, qrGerman_);
	}
	{
		Lock lk(mx_);
		qrActive_ = false;
		if (notice_.on && notice_.kind == Notice::QuickReply) notice_.on = false;
		if (mode == 1 && qrQueuedThanks_) {
			qrQueuedThanks_ = false;
			qrQueuedAt_ = now + 600;
		}
	}
	closeNoticeWindowIfDone();
}

void RLCareerCore::quickReplyFrame(int64_t now) {
	if (!pendingGgs_.empty()) {
		if (where_ != Where::Offline || gameWrapper->IsInOnlineGame() || now > pendingGgs_.front().at + 5000) {
			pendingGgs_.clear();
		} else if (now >= pendingGgs_.front().at) {
			auto line = pendingGgs_.front();
			pendingGgs_.erase(pendingGgs_.begin());
			line.at = now;
			bcPending_.push_back(line);
			if (bcPending_.size() > 16) bcPending_.erase(bcPending_.begin());
			gameWrapper->LogToChatbox(line.text, line.sender);
		}
	}
	if (qrQueuedAt_ && now >= qrQueuedAt_) {
		qrQueuedAt_ = 0;
		openQuickReply(0, false, qrAssister_, qrAssisterTeam_, 5000);
	}
	if (qrBotReplyAt_ && now >= qrBotReplyAt_) {
		const std::string nm = qrBotReplyName_;
		const std::string txt = qrBotReplyText_;
		const int tm = qrBotReplyTeam_;
		qrBotReplyAt_ = 0;
		if (where_ == Where::Offline && !gameWrapper->IsInOnlineGame() && !nm.empty()) {
			if (tm == 0 || tm == 1) {
				bcPending_.push_back({nm, txt, tm, now});
				if (bcPending_.size() > 16) bcPending_.erase(bcPending_.begin());
			}
			gameWrapper->LogToChatbox(txt, nm);
		}
	}
	bool active = false;
	int64_t until = 0;
	{
		Lock lk(mx_);
		active = qrActive_;
		until = qrUntil_;
	}
	if (!active) return;
	if (where_ != Where::Offline || gameWrapper->IsInOnlineGame() || now >= until) {
		{
			Lock lk(mx_);
			qrActive_ = false;
			if (notice_.on && notice_.kind == Notice::QuickReply) notice_.on = false;
		}
		closeNoticeWindowIfDone();
	}
}

/**
 * Co-op host: a bot's line to the friends in the match. The game's chat call on a friend's own controller is a call
 * from the server to that friend's game, which shows it in their chat feed under the bot's name (only the host's own
 * controller does not show it: there the chat line above does). Team lines only to that team.
 */
void RLCareerCore::coopChatToFriends(const std::string& name, const std::string& text, int team, bool teamOnly) {
	ServerWrapper sw = gameWrapper->GetGameEventAsServer();
	if (sw.IsNull()) return;
	ArrayWrapper<PriWrapper> pris = sw.GetPRIs();
	PriWrapper bot(0);
	const std::string want = lower(name);
	for (int i = 0; i < pris.Count() && bot.IsNull(); i++) {
		PriWrapper p = pris.Get(i);
		if (p.IsNull()) continue;
		UnrealStringWrapper n = p.GetPlayerName();
		if (n.IsNull() || lower(toUtf8(n.ToWideString())) != want) continue;
		if (team >= 0 && p.GetTeamNum() != team) continue;
		bot = p;
	}
	if (bot.IsNull()) {
		botChatNote("coop-nobot", "co-op: no player \"" + name + "\" in the match: the friends do not get its lines");
		return;
	}
	const unsigned char ch = teamOnly ? channel("EChatChannel_Team", 1) : channel("EChatChannel_Match", 0);
	int sent = 0;
	for (int i = 0; i < pris.Count(); i++) {
		PriWrapper p = pris.Get(i);
		if (p.IsNull() || p.GetbBot() || p.IsLocalPlayerPRI()) continue;
		if (teamOnly && p.GetTeamNum() != team) continue;
		CarWrapper car = p.GetCar();
		if (car.IsNull()) continue;
		PlayerControllerWrapper pc = car.GetPlayerController();
		if (pc.IsNull()) continue;
		pc.ChatMessage_TA(bot, text, ch, 0);
		sent++;
	}
	if (sent) botChatNote("coop-first", "co-op: first bot line to " + std::to_string(sent) + " friend(s) (" + name + ": " + text + ")");
}

}  // namespace rlcc
