// The match notices' one place for where they go and how they look. The core sends the user's choice of spot as
// the "notices" command (`position`, notices.h; the hub's setting "Notices in the match", car-presets); the
// default is top centre, just under the game's scoreboard. Every notice (forfeit, the forfeit offer, the held
// first kickoff) is a ui::NoticeBlock (notice_ui.h: plain text with a soft shadow, no box) that drawNotice puts at
// that spot; two at once stack, the second under the first (above it at the bottom).
#include "imgui.h"

#include "plugin.h"
#include "notice_ui.h"

#include <algorithm>
#include <cmath>

namespace rlcc {

using Lock = std::lock_guard<std::recursive_mutex>;

void RLCareerCore::handleNotices(const Json& c) {
	std::string why;
	const notices::Pos p = notices::parse(c, &why);
	if (!why.empty()) logLine("notices: " + why);
	Lock lk(mx_);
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
