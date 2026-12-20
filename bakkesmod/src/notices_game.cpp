// The match notices' one place for where they go and how they look. The core sends the user's choice of spot as
// the "notices" command (`position`, notices.h; the hub's setting "Notices in the match", car-presets); the
// default is top centre, just under the game's scoreboard. Every notice (forfeit, the forfeit offer, the held
// first kickoff) is a ui::NoticeBlock (notice_ui.h: plain text with a soft shadow, no box) that drawNotice puts at
// that spot; two at once stack, the second under the first (above it at the bottom).
#include "imgui.h"

#include "plugin.h"
#include "notice_ui.h"
#include "util.h"

#include <algorithm>
#include <cmath>

namespace rlcc {

using Lock = std::lock_guard<std::recursive_mutex>;

// ------------------------------------------------------------------ our keys (keys.h; the "keys" command, keys.json)

void RLCareerCore::handleKeys(const Json& c) {
	keys::Config k;
	std::string why;
	if (!keys::parse(c, &k, &why)) {
		logLine("keys: not read: " + why);
		return;
	}
	if (!why.empty()) logLine("keys: " + why);
	bool same;
	{
		Lock lk(mx_);
		same = keys::toJson(k).dump() == keys::toJson(keys_).dump();
		keys_ = k;
		// looked up again (the game's names of the keys) where they are used
		youKeys_[0] = youKeys_[1] = -1;
		searchKeys_[0] = searchKeys_[1] = -1;
		freeKeys_[0] = freeKeys_[1] = -1;
		for (int& q : qrKeys_) q = 0;
	}
	writeTextAtomic(box_.dir() / L"keys.json", keys::toJson(k).dump(2));
	if (same) return;
	std::string list;
	for (int a = 0; a < keys::kActions; a++) list += std::string(a ? ", " : "") + keys::name(a) + " " + k.pad[a] + "/" + k.kb[a];
	logLine("keys: " + list);
}

void RLCareerCore::loadKeys() {
	auto text = readText(box_.dir() / L"keys.json");
	if (!text) return;
	keys::Config k;
	std::string why;
	if (keys::parse(Json::parse(*text), &k, &why)) {
		Lock lk(mx_);
		keys_ = k;
	}
}

void RLCareerCore::handleNotices(const Json& c) {
	std::string why;
	const notices::Pos p = notices::parse(c, &why);
	if (!why.empty()) logLine("notices: " + why);
	// the queue bar's own spot ("" with the notices, a spot's name, "tracker": above the free play training panel)
	std::string q = c["queue"].str("");
	notices::Pos qp;
	if (!q.empty() && q != "tracker" && !notices::fromName(q, &qp)) q.clear();
	Lock lk(mx_);
	if (q != nmSpot_) {
		nmSpot_ = q;
		logLine(std::string("notices: the queue bar ") + (q.empty() ? "with the notices" : "at " + q));
	}
	if (p == noticePos_) return;
	noticePos_ = p;
	logLine(std::string("notices: shown at ") + notices::name(p));
}

ui::NoticeStyle RLCareerCore::noticeStyle() {
	ImGuiIO& io = ImGui::GetIO();
	ui::NoticeStyle st;
	st.s = io.DisplaySize.y > 0.f ? std::max(0.5f, std::min(3.f, io.DisplaySize.y / 1080.f)) : 1.f;
	// our fonts were loaded at 21 px (and so on) times fontScale_: sized to the screen from that (the same size,
	// so crisp, when the editor's own scale is 1); ImGui's default font until they are there
	const float k = st.s / std::max(0.1f, fontScale_);
	ImFont* fallback = ImGui::GetFont();
	auto pick = [&](ImFont* ours, float px1080, ImFont** font, float* px) {
		if (ours) {
			*font = ours;
			*px = std::round(ours->FontSize * k);
		} else {
			*font = fallback;
			*px = std::round(px1080 * st.s);
		}
	};
	pick(fontSmall_ ? fontSmall_ : fontBody_, 17.f, &st.title, &st.titlePx);
	pick(fontBig_, 30.f, &st.main, &st.mainPx);  // Segoe UI Semibold
	pick(fontBody_, 21.f, &st.sub, &st.subPx);
	return st;
}

void RLCareerCore::drawNoticeSpot(const ui::NoticeBlock& b, const std::string& spot) {
	if (spot.empty()) return drawNotice(b);
	ImGuiIO& io = ImGui::GetIO();
	const ImVec2 size = b.size();
	if (size.x <= 0.f || size.y <= 0.f || io.DisplaySize.x <= 0.f || io.DisplaySize.y <= 0.f) return;
	if (spot == "tracker") {
		// on the left, its bottom just above the training panel of free play (training_game.cpp: 24 px in, at 60 %)
		const float s = std::max(0.6f, std::min(3.f, io.DisplaySize.y / 1080.f));
		const float y = io.DisplaySize.y * 0.60f - size.y - notices::gap(io.DisplaySize.y);
		b.draw(ImGui::GetForegroundDrawList(), ImVec2(std::round(24.f * s), std::round(std::max(0.f, y))), -1);
		return;
	}
	notices::Pos p;
	if (!notices::fromName(spot, &p)) return drawNotice(b);
	// top right in free play: under the drills' list of keys the hub's own plugin shows there (about a fifth of the
	// screen), never over it
	const float before = p == notices::Pos::TopRight && where_ == Where::Freeplay ? io.DisplaySize.y * 0.22f : 0.f;
	const notices::Spot at = notices::place(p, io.DisplaySize.x, io.DisplaySize.y, size.x, size.y, before);
	b.draw(ImGui::GetForegroundDrawList(), ImVec2(at.x, at.y), notices::align(p));
}

void RLCareerCore::drawNotice(const ui::NoticeBlock& b) {
	ImGuiIO& io = ImGui::GetIO();
	const ImVec2 size = b.size();
	if (size.x <= 0.f || size.y <= 0.f || io.DisplaySize.x <= 0.f || io.DisplaySize.y <= 0.f) return;
	const notices::Spot at = notices::place(noticePos_, io.DisplaySize.x, io.DisplaySize.y, size.x, size.y, noticeStacked_);
	float y = at.y;
	if (noticePos_ == notices::Pos::TopCenter) {
		float floorY = boardBottom_;
		if (boardLive_.show && boardLive_.ivory && boardLive_.finalAt) {
			floorY = std::max(floorY, io.DisplaySize.y * 0.27f);
		}
		if (floorY > 0.f) {
			const float minY = floorY + notices::gap(io.DisplaySize.y) + noticeStacked_;
			if (y < minY) y = minY;
		}
	}
	noticeStacked_ += size.y + notices::gap(io.DisplaySize.y);
	b.draw(ImGui::GetForegroundDrawList(), ImVec2(at.x, y), notices::align(noticePos_));
}

}  // namespace rlcc
