// Match binds (game thread). The hub's own plugin (rlcareermode, not ours) puts its career buttons on 8 keys when
// the hub arms it for a career match (D-pad up/down/left/right, keyboard 1..4: "8 keys carry only the career's
// buttons this match") and puts your binds back at full time ("your binds are back on the career's keys").
//
// We watch those 8 keys (every 200 ms, getBindStringForKey). While the hub does not hold them, what is on them is
// yours: remembered (also in binds-user.json, for a plugin loaded while the hub holds them). When the hub takes them
// and the core's setting says
//   "own": the 8 keys get your binds back and the keys you chose carry the career's commands (copied from what the
//          hub put on its D-pad, so the team talk comes along),
//   "off": the 8 keys get your binds back, nothing else,
//   "hub": the keyboard's 1..4 keep the hub's buttons.
// In every mode the D-pad gets your binds back (none when they are not known): it is the controller's quick chat
// (testers), and a career button never goes on it.
// If the hub sets its keys again during the match, ours are put again. After the match (full time, leaving the
// match, or no match within 3 minutes of the hub taking the keys) and when the plugin unloads, every key we changed
// gets back what it had, unless you bound it again yourself meanwhile. binds-active.json keeps that record while a
// match runs, so a crash is repaired at the next start.
#include "plugin.h"

#include "bakkesmod/wrappers/includes.h"

namespace rlcc {

namespace {
constexpr int64_t kNoMatchMs = 180000;  // the hub took its keys but no match came: given back after this

fs::path cfgFile(const Mailbox& b) { return b.dir() / L"binds.json"; }
fs::path userFile(const Mailbox& b) { return b.dir() / L"binds-user.json"; }
fs::path recordFile(const Mailbox& b) { return b.dir() / L"binds-active.json"; }

Json bindsJson(const binds::Binds& b) {
	Json j = Json::object();
	for (auto& kv : b) j.set(kv.first, kv.second);
	return j;
}
binds::Binds bindsOf(const Json& j) {
	binds::Binds b;
	if (!j.isObject()) return b;
	for (auto& kv : j.entries())
		if (kv.second.isString() && binds::validKey(kv.first)) b[kv.first] = kv.second.str();
	return b;
}
Json readJsonFile(const fs::path& f) {
	auto text = readText(f);
	return text ? Json::parse(*text) : Json();
}
std::string listOf(const std::vector<std::pair<std::string, std::string>>& set) {
	std::string s;
	for (auto& kv : set) s += (s.empty() ? "" : ", ") + kv.first + " = \"" + kv.second + "\"";
	return s.empty() ? "nothing to change" : s;
}
}  // namespace

binds::Binds RLCareerCore::readBinds(const std::vector<std::string>& keys) {
	binds::Binds b;
	for (const std::string& k : keys) b[k] = cvarManager->getBindStringForKey(k);
	return b;
}

void RLCareerCore::applyBinds(const std::vector<std::pair<std::string, std::string>>& set) {
	for (auto& kv : set) {
		if (kv.second.empty()) cvarManager->removeBind(kv.first);
		else cvarManager->setBind(kv.first, kv.second);
	}
}

void RLCareerCore::saveBindsRecord() {
	if (!bdActive_) {
		std::error_code ec;
		fs::remove(recordFile(box_), ec);
		return;
	}
	Json j = Json::object();
	j.set("ours", bindsJson(bdOurs_));
	j.set("restore", bindsJson(bdRestore_));
	j.set("at", static_cast<double>(nowMs()));
	writeTextAtomic(recordFile(box_), j.dump(2));
}

void RLCareerCore::loadMatchBinds() {
	std::string why;
	Json cfg = readJsonFile(cfgFile(box_));
	if (cfg.isObject() && !binds::parse(cfg, &bdCfg_, &why)) logLine("binds: binds.json not read: " + why);
	bdUser_ = bindsOf(readJsonFile(userFile(box_)));
}

void RLCareerCore::repairMatchBinds() {
	bdReady_ = true;
	// a match that did not end cleanly (Rocket League closed or crashed): its keys back now
	Json rec = readJsonFile(recordFile(box_));
	if (rec.isObject()) {
		binds::Binds ours = bindsOf(rec["ours"]), restore = bindsOf(rec["restore"]);
		std::vector<std::string> keys;
		for (auto& kv : restore) keys.push_back(kv.first);
		std::vector<std::string> notes;
		auto set = binds::planRestore(restore, ours, readBinds(keys), &notes);
		applyBinds(set);
		std::error_code ec;
		fs::remove(recordFile(box_), ec);
		logLine("binds: a match's keys were not put back last time: done now (" + listOf(set) + ")");
		for (auto& n : notes) logLine("binds: " + n);
	}
}

void RLCareerCore::handleMatchBinds(const Json& c) {
	binds::Config cfg;
	std::string why;
	if (!binds::parse(c, &cfg, &why)) {
		logLine("binds: match-binds not read: " + why);
		return;
	}
	bool same = binds::toJson(cfg).dump() == binds::toJson(bdCfg_).dump();
	bdCfg_ = cfg;
	writeTextAtomic(cfgFile(box_), binds::toJson(cfg).dump(2));
	if (same) return;
	std::string keys;
	if (cfg.mode == "own")
		for (int a = 0; a < binds::kActions; a++) keys += std::string(" ") + binds::actionKey(a) + "=" + (cfg.key[a].empty() ? "-" : cfg.key[a]);
	logLine("binds: in career matches: " + cfg.mode + keys + (bdActive_ ? " (from the next match on)" : ""));
}

void RLCareerCore::bindsTick() {
	if (!bdReady_) return;
	binds::Binds hub = readBinds(binds::hubKeys());
	const bool holds = binds::hubHolds(hub);
	const int64_t now = nowMs();

	if (!bdActive_) {
		if (!holds) {  // the hub's keys are yours now: remembered
			bdHubHeld_ = false;
			if (hub != bdUser_) {
				bdUser_ = hub;
				writeTextAtomic(userFile(box_), bindsJson(hub).dump(2));
			}
			return;
		}
		if (!bdHubHeld_) {
			bdHubHeld_ = true;
			std::string list;
			for (auto& kv : hub) list += " " + kv.first + "=\"" + kv.second + "\"";
			logLine("binds: the hub's plugin took its keys for a match:" + list);
		}
		// ours for this match ("hub" too: the D-pad is always the player's, for quick chat)
		binds::Binds cur = hub;
		for (int a = 0; a < binds::kActions; a++)
			if (!bdCfg_.key[a].empty() && !cur.count(bdCfg_.key[a])) cur[bdCfg_.key[a]] = cvarManager->getBindStringForKey(bdCfg_.key[a]);
		binds::Plan p = binds::planMatch(bdCfg_, bdUser_, cur);
		applyBinds(p.set);
		bdOurs_ = p.ours;
		bdRestore_ = p.restore;
		bdActive_ = true;
		bdSince_ = now;
		bdSawMatch_ = false;
		bdAgain_ = 0;
		saveBindsRecord();
		logLine("binds: " + bdCfg_.mode + " keys for this match: " + listOf(p.set));
		for (auto& n : p.notes) logLine("binds: " + n);
		return;
	}

	// a match with our keys: when it is over, they go back
	const bool inMatch = where_ == Where::Offline || where_ == Where::Online;
	if (inMatch) bdSawMatch_ = true;
	if (bdSawMatch_ && !inMatch) {
		endMatchBinds("left the match");
		return;
	}
	if (!bdSawMatch_ && now - bdSince_ > kNoMatchMs) {
		endMatchBinds("no match came");
		return;
	}
	if (holds) {  // the hub put its buttons on its keys again: ours again
		binds::Binds cur = hub;
		for (auto& kv : bdOurs_)
			if (!cur.count(kv.first)) cur[kv.first] = cvarManager->getBindStringForKey(kv.first);
		binds::Plan p = binds::planMatch(bdCfg_, bdUser_, cur, bdRestore_);
		// "hub" keeps the hub's 1..4: they hold its buttons all match long, nothing to do unless the D-pad changed
		if (p.set.empty()) return;
		applyBinds(p.set);
		for (auto& kv : p.ours) bdOurs_[kv.first] = kv.second;
		for (auto& kv : p.restore) bdRestore_.emplace(kv.first, kv.second);
		saveBindsRecord();
		if (++bdAgain_ <= 3) logLine("binds: the hub set its keys again: ours again (" + listOf(p.set) + ")");
	}
}

void RLCareerCore::endMatchBinds(const char* why) {
	if (!bdActive_) return;
	std::vector<std::string> keys;
	for (auto& kv : bdRestore_) keys.push_back(kv.first);
	std::vector<std::string> notes;
	auto set = binds::planRestore(bdRestore_, bdOurs_, readBinds(keys), &notes);
	applyBinds(set);
	bdActive_ = false;
	bdOurs_.clear();
	bdRestore_.clear();
	saveBindsRecord();
	logLine(std::string("binds: keys put back (") + why + "): " + listOf(set));
	for (auto& n : notes) logLine("binds: " + n);
}

}  // namespace rlcc
