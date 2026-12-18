// Our menu in game, the drawing and the controller (render thread, under mx_). gamemenu.h has the rules,
// gamemenu_game.cpp the game's side.
//
// The look: the match dims behind a dark veil (Rocket League's own pause menu with it), the actions in a column on
// the left under the score, the pages in a glass panel on the right, gold for what is in focus, the teams' own
// colours for the teams. Everything is sized from the screen's height (1080p as the base) and fades in.
// Controller: up / down the actions, A picks (Forfeit: hold), B / Start resume, LB / RB the pages. Keyboard: arrow
// keys, Enter, Escape, Q / E. Mouse: hover and click.

#include <windows.h>
#include <Xinput.h>

#include "imgui.h"

#include "plugin.h"
#include "gamemenu_draw.h"
#include "ui_kit.h"


#include <algorithm>
#include <cmath>
#include <cstdio>

namespace rlcc {

using namespace ui;


// ------------------------------------------------------------------ input (render thread, under mx_)

void RLCareerCore::gameMenuInput() {
	using namespace gamemenu;
	if (!visible(gms_)) {
		gmPad_ = GmPad{};
		return;
	}
	const int64_t now = nowMs();
	const bool behind = gmSnap_.score[1 - gmSnap_.myTeam] > gmSnap_.score[gmSnap_.myTeam];
	const auto list = items(gms_.ctx, gm_, behind, gms_.searching);

	XINPUT_STATE xs;
	bool found = false;
	for (DWORD i = 0; i < 4 && !found; i++) {
		ZeroMemory(&xs, sizeof xs);
		if (XInputGetState(i, &xs) == ERROR_SUCCESS) found = true;
	}
	gmPad_.prev = gmPad_.buttons;
	gmPad_.buttons = found ? xs.Gamepad.wButtons : 0;
	const float ly = found ? xs.Gamepad.sThumbLY / 32767.f : 0.f;
	// the first frame takes what is held already (the Start that opened the pause is no "resume")
	if (now - gms_.at < 150) gmPad_.prev = gmPad_.buttons;
	auto pressed = [&](WORD b) { return (gmPad_.buttons & b) && !(gmPad_.prev & b); };
	auto key = [&](ImGuiKey_ k) { return ImGui::IsKeyPressed(ImGui::GetKeyIndex(k), false); };

	int dir = 0;
	if ((gmPad_.buttons & XINPUT_GAMEPAD_DPAD_UP) || ly > 0.6f) dir = -1;
	else if ((gmPad_.buttons & XINPUT_GAMEPAD_DPAD_DOWN) || ly < -0.6f) dir = 1;
	int step = 0;
	if (dir && dir != gmPad_.lastDir) step = dir, gmPad_.repeatAt = now + 380;
	else if (dir && now >= gmPad_.repeatAt) step = dir, gmPad_.repeatAt = now + 120;
	gmPad_.lastDir = dir;
	if (key(ImGuiKey_UpArrow)) step = -1;
	if (key(ImGuiKey_DownArrow)) step = 1;
	if (step) move(gms_, list, step);

	// the pages (overview, heatmap, shots) are the end screen's; the pause is one small box
	if (gms_.ctx == Context::Post && (pressed(XINPUT_GAMEPAD_LEFT_SHOULDER) || ImGui::IsKeyPressed('Q', false))) page(gms_, -1);
	if (gms_.ctx == Context::Post && (pressed(XINPUT_GAMEPAD_RIGHT_SHOULDER) || ImGui::IsKeyPressed('E', false))) page(gms_, 1);

	const Action a = pick(gms_, list);
	const bool aDown = (gmPad_.buttons & XINPUT_GAMEPAD_A) || ImGui::IsKeyDown(ImGui::GetKeyIndex(ImGuiKey_Enter));
	if (a == Action::Forfeit) {
		// giving up is held, never a tap
		if (aDown && !gms_.holdSince) gms_.holdSince = now;
		if (!aDown) gms_.holdSince = 0;
		if (gms_.holdSince && now - gms_.holdSince >= kForfeitHoldMs) {
			gms_.holdSince = 0;
			gmQueue_.push_back(Action::Forfeit);
		}
	} else if ((pressed(XINPUT_GAMEPAD_A) || key(ImGuiKey_Enter)) && a != Action::Cancel) {
		gmQueue_.push_back(a);
	}
	if (gms_.ctx == Context::Pause && (pressed(XINPUT_GAMEPAD_B) || pressed(XINPUT_GAMEPAD_START) || key(ImGuiKey_Escape))) gmQueue_.push_back(Action::Resume);
}

// ------------------------------------------------------------------ drawing (render thread, under mx_)

void RLCareerCore::renderGameMenu() {
	using namespace gamemenu;
	if (!visible(gms_)) {
		gmAnim_ = 0.f, gmFocusY_ = -1.f;
		return;
	}
	gameMenuInput();
	if (!visible(gms_)) return;
	ImGuiIO& io = ImGui::GetIO();
	if (io.DisplaySize.x <= 0.f || io.DisplaySize.y <= 0.f) return;
	const float W = io.DisplaySize.x, H = io.DisplaySize.y, s = H / 1080.f;
	const bool de = lang_de();
	const int64_t now = nowMs();
	gmAnim_ = std::min(1.f, (now - gms_.at) / 220.f);
	ImDrawList* dl = ImGui::GetForegroundDrawList();
	loadBoardFonts(s);
	ImFont* fBlack = boardFont_[1] ? boardFont_[1] : fontBig_;
	ImFont* fItalic = boardFont_[0] ? boardFont_[0] : fBlack;
	ImFont* fBody = fontBody_ ? fontBody_ : ImGui::GetFont();
	ImFont* fSmall = fontSmall_ ? fontSmall_ : fBody;

	gamemenu::DrawIn in;
	in.st = &gms_;
	in.profile = &gm_;
	in.snap = &gmSnap_;
	gamemenu::Next nx;
	nx.stage = nm_.stage == nextmatch::Stage::Offer ? 1 : nm_.stage == nextmatch::Stage::Asked ? 2 : nm_.stage == nextmatch::Stage::Search ? 3 : nm_.stage == nextmatch::Stage::Found ? 4 : 0;
	nx.head = nm_.head, nx.sub = nm_.sub, nx.since = nmAt_, nx.waitMs = nm_.waitMs;
	in.next = &nx;
	in.de = de;
	in.now = now;
	in.W = W, in.H = H;
	in.anim = gmAnim_;
	in.dt = io.DeltaTime;
	in.focusY = &gmFocusY_;
	in.fonts = {fBlack, fItalic, fBody, fSmall};
	in.mouse = io.MousePos;
	in.mouseMoved = io.MouseDelta.x != 0.f || io.MouseDelta.y != 0.f;
	in.click = ImGui::IsMouseClicked(0);
	gamemenu::DrawOut out;
	gamemenu::draw(dl, in, out);
	if (out.hoverFocus >= 0) gms_.focus = out.hoverFocus;
	if (out.clickedPage >= 0) gms_.page = static_cast<gamemenu::Page>(out.clickedPage);
	for (auto a2 : out.clicked) gmQueue_.push_back(a2);
}

}  // namespace rlcc
