#include "protocol.h"

#include <algorithm>
#include <cstdio>

namespace rlcc {

std::string queueName(int64_t ms, int counter) {
	char buf[48];
	std::snprintf(buf, sizeof buf, "%013lld-%04d.json", static_cast<long long>(ms), counter % 10000);
	return buf;
}

Json envelope(const std::string& kind) {
	Json j = Json::object();
	j.set("v", kProtocol);
	j.set("kind", kind);
	j.set("at", static_cast<double>(nowMs()));
	return j;
}

bool validCommand(const Json& j, std::string* why) {
	auto no = [&](const char* w) {
		if (why) *why = w;
		return false;
	};
	if (!j.isObject()) return no("not a JSON object");
	if (j["kind"].str() != "rlcareercore-command") return no("not a command");
	int v = j["v"].asInt();
	if (v < 1) return no("no protocol version");
	if (v > kProtocol) return no("a newer protocol than this plugin knows: update the plugin");
	if (j["cmd"].str().empty()) return no("no cmd");
	return true;
}

std::vector<Json> Mailbox::takeCommands(std::vector<std::string>* bad) {
	std::vector<Json> out;
	std::error_code ec;
	if (dir_.empty() || !fs::is_directory(inbox(), ec)) return out;
	std::vector<fs::path> files;
	for (auto& e : fs::directory_iterator(inbox(), ec)) {
		if (!e.is_regular_file(ec)) continue;
		if (e.path().extension() != L".json") continue;  // ".tmp": still being written
		files.push_back(e.path());
	}
	std::sort(files.begin(), files.end());
	for (auto& f : files) {
		auto text = readText(f);
		if (!text) continue;  // locked for a moment: next time
		std::string err;
		Json j = Json::parse(*text, &err);
		if (err.empty() && pid_ && j.isObject() && j.has("pid") && j["pid"].asInt(0) != pid_) {
			// another game's: left for it, unless it is old (that game is gone; the bots' relays also wrote their
			// own process as "pid" before beta.65, and 168 of their lines were lying here unread)
			const double at = j["at"].asNumber(0);
			if (at > 0 && static_cast<double>(nowMs()) - at > kForeignMaxMs) removeFile(f);
			continue;
		}
		removeFile(f);
		std::string why;
		if (!err.empty()) why = "not JSON (" + err + ")";
		else if (!validCommand(j, &why)) {
		} else {
			out.push_back(std::move(j));
			continue;
		}
		if (bad) bad->push_back(toUtf8(f.filename().wstring()) + ": " + why);
	}
	return out;
}

bool Mailbox::sendEvent(const std::string& event, Json payload) {
	if (dir_.empty()) return false;
	Json j = envelope("rlcareercore-event");
	j.set("event", event);
	if (payload.isObject())
		for (auto& kv : payload.entries()) j.set(kv.first, kv.second);
	return writeTextAtomic(outbox() / fromUtf8(queueName(nowMs(), counter_++)), j.dump());
}

bool Mailbox::writeStatus(Json status) {
	if (dir_.empty()) return false;
	Json j = envelope("rlcareercore-status");
	if (status.isObject())
		for (auto& kv : status.entries()) j.set(kv.first, kv.second);
	return writeTextAtomic(statusFile(), j.dump(2));
}

}  // namespace rlcc
