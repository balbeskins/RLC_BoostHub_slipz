// Our menu in game: the drawing (gamemenu.h). One function for the plugin (gamemenu_ui.cpp, over Rocket League)
// and the preview tool (tools/menu_preview.cpp, the same pictures without the game).
//
// The look: the match dims behind a dark veil (Rocket League's own pause menu with it), the actions in a column on
// the left under the score, the pages in a glass panel on the right, gold for what is in focus, the teams' own
// colours for the teams. Everything is sized from the screen's height (1080p as the base) and fades in.

#include "gamemenu_draw.h"

#include "board.h"
#include "next_match.h"
#include "report.h"
#include "ui_kit.h"

#include <algorithm>
#include <cfloat>
#include <cmath>
#include <cstdio>

namespace rlcc {
namespace gamemenu {

using namespace ui;

namespace {

constexpr float kVeil = 0.72f;

ImU32 fadeCol(uint32_t hex, float a) { return rgb(hex, std::max(0.f, std::min(1.f, a))); }

/** a heat colour: transparent, deep blue, green, yellow, red (as the hub's match report) */
ImU32 heatColour(float v, float alpha) {
	v = std::max(0.f, std::min(1.f, v));
	struct Stop {
		float at, r, g, b, a;
	};
	static const Stop stops[] = {{0.f, 30, 60, 160, 0.f}, {0.2f, 40, 90, 220, 0.55f}, {0.45f, 40, 200, 140, 0.75f}, {0.7f, 240, 210, 60, 0.85f}, {1.f, 240, 70, 50, 0.95f}};
	for (int i = 1; i < 5; i++) {
		if (v <= stops[i].at) {
			const Stop& a = stops[i - 1];
			const Stop& b = stops[i];
			const float f = (v - a.at) / (b.at - a.at);
			auto mix = [&](float x, float y) { return x + (y - x) * f; };
			return IM_COL32(static_cast<int>(mix(a.r, b.r)), static_cast<int>(mix(a.g, b.g)), static_cast<int>(mix(a.b, b.b)), static_cast<int>(255.f * mix(a.a, b.a) * alpha));
		}
	}
	return IM_COL32(240, 70, 50, static_cast<int>(240 * alpha));
}

/** text, its width measured with the font at that size */
float textW(ImFont* f, float px, const std::string& s) { return f ? f->CalcTextSizeA(px, FLT_MAX, 0.f, s.c_str()).x : 0.f; }

void label(ImDrawList* dl, ImFont* f, float px, ImVec2 p, ImU32 col, const std::string& s) {
	if (f && !s.empty()) dl->AddText(f, px, p, col, s.c_str());
}

/** a button glyph: a small round badge with its letter (A, B, LB ...) */
void glyph(ImDrawList* dl, ImFont* f, float px, ImVec2 p, const char* t, uint32_t col, float a) {
	const float w = std::max(px * 1.35f, textW(f, px * 0.72f, t) + px * 0.7f), h = px * 1.35f;
	dl->AddRectFilled(p, ImVec2(p.x + w, p.y + h), fadeCol(col, 0.9f * a), h * 0.5f);
	const float tw = textW(f, px * 0.72f, t);
	label(dl, f, px * 0.72f, ImVec2(p.x + (w - tw) * 0.5f, p.y + h * 0.17f), fadeCol(0x0b0d10, a), t);
}

/** the field seen from above, own goal at the bottom: lines, the centre circle, both goals */
void field(ImDrawList* dl, ImVec2 a, ImVec2 b, float s, float alpha) {
	const ImU32 line = fadeCol(0xffffff, 0.16f * alpha);
	dl->AddRectFilled(a, b, fadeCol(0x0e1a14, 0.85f * alpha), 14.f * s);
	dl->AddRect(a, b, line, 14.f * s, ImDrawCornerFlags_All, 1.5f * s);
	const float cy = (a.y + b.y) * 0.5f, cx = (a.x + b.x) * 0.5f;
	dl->AddLine(ImVec2(a.x, cy), ImVec2(b.x, cy), line, 1.5f * s);
	dl->AddCircle(ImVec2(cx, cy), (b.x - a.x) * 0.16f, line, 40, 1.5f * s);
	const float gw = (b.x - a.x) * 0.22f, gh = 10.f * s;
	dl->AddRectFilled(ImVec2(cx - gw * 0.5f, b.y - 2.f * s), ImVec2(cx + gw * 0.5f, b.y + gh), fadeCol(0xffffff, 0.22f * alpha), 3.f * s);  // own
	dl->AddRectFilled(ImVec2(cx - gw * 0.5f, a.y - gh), ImVec2(cx + gw * 0.5f, a.y + 2.f * s), fadeCol(0xffffff, 0.22f * alpha), 3.f * s);  // theirs
}

/** a field position to the drawn field (the user's goal at the bottom) */
ImVec2 onField(float x, float y, int myTeam, ImVec2 a, ImVec2 b) {
	if (myTeam == 1) x = -x, y = -y;
	const float fx = (std::max(-report::kHalfX, std::min(report::kHalfX, x)) + report::kHalfX) / (2.f * report::kHalfX);
	const float fy = (std::max(-report::kHalfY, std::min(report::kHalfY, y)) + report::kHalfY) / (2.f * report::kHalfY);
	return ImVec2(a.x + fx * (b.x - a.x), b.y - fy * (b.y - a.y));
}

}  // namespace

namespace {

/**
 * The pause: a small box in the middle of the screen, where Rocket League's own pause box is (it covers that box,
 * nothing else: the match stays in sight around it). The score, the clock, the actions, a short scoreboard.
 */
void drawPause(ImDrawList* dl, const DrawIn& in, DrawOut& out) {
	const State& st = *in.st;
	const Profile& pr = *in.profile;
	const Snap& sn = *in.snap;
	const float W = in.W, H = in.H, s = H / 1080.f;
	const bool de = in.de;
	const int64_t now = in.now;
	const float a = in.anim;
	ImFont* fBlack = in.fonts.black;
	ImFont* fItalic = in.fonts.italic ? in.fonts.italic : fBlack;
	ImFont* fBody = in.fonts.body;
	ImFont* fSmall = in.fonts.light ? in.fonts.light : fBody;

	const bool behind = sn.score[1 - sn.myTeam] > sn.score[sn.myTeam];
	const auto list = items(Context::Pause, pr, behind, false);
	// the box: as wide and as high as Rocket League's pause box at least (centred), a little up while it fades in
	const float bw = 640.f * s, ih = 56.f * s, gap = 8.f * s;
	int rows = 0;
	for (const Player& p : sn.players) rows += p.team == 0 || p.team == 1;
	const float bh = 150.f * s + list.size() * (ih + gap) + 46.f * s + rows * 34.f * s + 70.f * s;
	const float bx = (W - bw) * 0.5f, by = std::max(40.f * s, (H - bh) * 0.5f) + (1.f - a) * 16.f * s;
	dl->AddRectFilled(ImVec2(bx + 4.f * s, by + 10.f * s), ImVec2(bx + bw + 4.f * s, by + bh + 14.f * s), fadeCol(0x000000, 0.35f * a), 20.f * s);  // shadow
	dl->AddRectFilled(ImVec2(bx, by), ImVec2(bx + bw, by + bh), fadeCol(0x0e1117, 0.97f * a), 18.f * s);  // Rocket League's box under it stays hidden
	dl->AddRect(ImVec2(bx, by), ImVec2(bx + bw, by + bh), fadeCol(0xffffff, 0.08f * a), 18.f * s, ImDrawCornerFlags_All, 1.f);
	dl->AddRectFilled(ImVec2(bx + 28.f * s, by), ImVec2(bx + 120.f * s, by + 3.f * s), fadeCol(kGold, a), 2.f * s);
	const float L = bx + 28.f * s, R = bx + bw - 28.f * s;

	// the head: PAUSE · the match's title, the clock on the right
	std::string kicker = de ? "PAUSE" : "PAUSED";
	if (!pr.title.empty()) kicker += "  \xC2\xB7  " + board::upper(pr.title);
	label(dl, fSmall, 16.f * s, ImVec2(L, by + 22.f * s), fadeCol(kGold, a), kicker);
	char clock[24];
	std::snprintf(clock, sizeof clock, "%s%d:%02d", sn.ot ? "+" : "", sn.secs / 60, sn.secs % 60);
	label(dl, fBlack, 20.f * s, ImVec2(R - textW(fBlack, 20.f * s, clock), by + 18.f * s), fadeCol(sn.ot ? kGold2 : kText, a), clock);
	// the score: both teams on one line, their colours, the numbers big in the middle
	const float sy = by + 56.f * s, mid = (L + R) * 0.5f;
	char sc[16];
	std::snprintf(sc, sizeof sc, "%d - %d", sn.score[0], sn.score[1]);
	const float scw = textW(fItalic, 52.f * s, sc);
	label(dl, fItalic, 52.f * s, ImVec2(mid - scw * 0.5f, sy - 4.f * s), fadeCol(kText, a), sc);
	for (int t = 0; t < 2; t++) {
		const std::string nm = ellipsize(fBlack, 18.f * s, board::upper(sn.names[t]), (R - L) * 0.5f - scw * 0.5f - 40.f * s);
		const float w = textW(fBlack, 18.f * s, nm);
		const float x = t == 0 ? mid - scw * 0.5f - 22.f * s - w : mid + scw * 0.5f + 22.f * s;
		label(dl, fBlack, 18.f * s, ImVec2(x, sy + 18.f * s), fadeCol(t == sn.myTeam ? kText : kDim, a), nm);
		const float bx0 = t == 0 ? x + w + 8.f * s : x - 14.f * s;
		dl->AddRectFilled(ImVec2(bx0, sy + 20.f * s), ImVec2(bx0 + 6.f * s, sy + 42.f * s), fadeCol(sn.cols[t], a), 3.f * s);
	}

	// the actions
	float iy = by + 136.f * s;
	const float targetY = iy + st.focus * (ih + gap);
	*in.focusY = *in.focusY < 0.f ? targetY : *in.focusY + (targetY - *in.focusY) * std::min(1.f, in.dt * 18.f);
	dl->AddRectFilled(ImVec2(L, *in.focusY), ImVec2(R, *in.focusY + ih), fadeCol(0xffffff, 0.08f * a), 12.f * s);
	dl->AddRectFilled(ImVec2(L, *in.focusY + 12.f * s), ImVec2(L + 4.f * s, *in.focusY + ih - 12.f * s), fadeCol(kGold, a), 2.f * s);
	for (size_t i = 0; i < list.size(); i++) {
		const Item& it = list[i];
		const bool focus = static_cast<int>(i) == st.focus;
		if (in.mouse.x >= L && in.mouse.x <= R && in.mouse.y >= iy && in.mouse.y <= iy + ih && it.enabled) {
			if (in.mouseMoved) out.hoverFocus = static_cast<int>(i);
			if (in.click && it.action != Action::Forfeit) out.clicked.push_back(it.action);
		}
		const uint32_t col = !it.enabled ? kFaint : focus ? kText : kDim;
		label(dl, fBlack, 23.f * s, ImVec2(L + 24.f * s, iy + 15.f * s), fadeCol(col, a), board::upper(label(it.action, de)));
		std::string why;
		if (it.why == "behind") why = de ? "Nur im R\xC3\xBC" "ckstand" : "Only while behind";
		if (it.action == Action::Forfeit && it.enabled) why = de ? "Halten" : "Hold";
		if (it.action == Action::Settings) why = "Rocket League";
		if (!why.empty()) label(dl, fSmall, 15.f * s, ImVec2(R - 16.f * s - textW(fSmall, 15.f * s, why), iy + 20.f * s), fadeCol(kFaint, a), why);
		if (it.action == Action::Forfeit && focus && st.holdSince) {
			const float f = std::min(1.f, (now - st.holdSince) / static_cast<float>(kForfeitHoldMs));
			dl->AddRectFilled(ImVec2(L, iy + ih - 4.f * s), ImVec2(L + (R - L) * f, iy + ih), fadeCol(0xe04848, a), 2.f * s);
		}
		iy += ih + gap;
	}

	// a short scoreboard: every player, goals, assists, saves, shots
	iy += 12.f * s;
	dl->AddLine(ImVec2(L, iy), ImVec2(R, iy), fadeCol(0xffffff, 0.07f * a), 1.f);
	iy += 12.f * s;
	const char* heads[] = {de ? "T" : "G", de ? "V" : "A", "SV", de ? "SCH" : "SH"};
	const float cols[] = {R - 190.f * s, R - 136.f * s, R - 82.f * s, R - 28.f * s};
	for (int c = 0; c < 4; c++) label(dl, fSmall, 13.f * s, ImVec2(cols[c], iy), fadeCol(kFaint, a), heads[c]);
	iy += 22.f * s;
	for (int t = 0; t < 2; t++)
		for (const Player& p : sn.players) {
			if (p.team != t) continue;
			dl->AddRectFilled(ImVec2(L, iy + 7.f * s), ImVec2(L + 4.f * s, iy + 23.f * s), fadeCol(sn.cols[t], a), 2.f * s);
			label(dl, fBody, 18.f * s, ImVec2(L + 14.f * s, iy + 3.f * s), fadeCol(p.me ? kGold2 : kText, a), ellipsize(fBody, 18.f * s, p.name, cols[0] - L - 30.f * s));
			const int v[] = {p.goals, p.assists, p.saves, p.shots};
			for (int c = 0; c < 4; c++) {
				char n[8];
				std::snprintf(n, sizeof n, "%d", v[c]);
				label(dl, fBlack, 18.f * s, ImVec2(cols[c], iy + 3.f * s), fadeCol(kDim, a), n);
			}
			iy += 34.f * s;
		}

	// the buttons at the bottom of the box
	float hx = L;
	const float hy = by + bh - 44.f * s;
	auto hint = [&](const char* g, const std::string& t) {
		glyph(dl, fSmall, 16.f * s, ImVec2(hx, hy), g, kText, a);
		hx += 32.f * s;
		label(dl, fBody, 17.f * s, ImVec2(hx, hy), fadeCol(kDim, a), t);
		hx += textW(fBody, 17.f * s, t) + 28.f * s;
	};
	hint("A", de ? "Ausw\xC3\xA4hlen" : "Select");
	hint("B", de ? "Weiterspielen" : "Resume");
}

}  // namespace

void draw(ImDrawList* dl, const DrawIn& in, DrawOut& out) {
	if (in.st->ctx == Context::Pause) return drawPause(dl, in, out);
	const State& st = *in.st;
	const Profile& pr = *in.profile;
	const Snap& sn = *in.snap;
	const Next& nx = *in.next;
	const float W = in.W, H = in.H, s = H / 1080.f;
	const bool de = in.de;
	const int64_t now = in.now;
	const float a = in.anim;
	const float slide = (1.f - a) * 24.f * s;
	ImFont* fBlack = in.fonts.black;
	ImFont* fItalic = in.fonts.italic ? in.fonts.italic : fBlack;
	ImFont* fBody = in.fonts.body;
	ImFont* fSmall = in.fonts.light ? in.fonts.light : fBody;

	// the veil over the match and Rocket League's own menu
	dl->AddRectFilled(ImVec2(0, 0), ImVec2(W, H), fadeCol(0x05070a, kVeil * a));
	dl->AddRectFilledMultiColor(ImVec2(0, 0), ImVec2(W * 0.45f, H), fadeCol(0x000000, 0.35f * a), fadeCol(0x000000, 0.f), fadeCol(0x000000, 0.f), fadeCol(0x000000, 0.35f * a));

		const bool post = st.ctx == Context::Post;
	const float L = 96.f * s + slide * -1.f, T = 120.f * s;

	// ---- the head: kicker, score, clock
	std::string kicker = post ? (de ? "SPIELENDE" : "FULL TIME") : (de ? "PAUSE" : "PAUSED");
	if (!pr.title.empty()) kicker += "  \xC2\xB7  " + board::upper(pr.title);
	label(dl, fSmall, 18.f * s, ImVec2(L, T), fadeCol(kGold, a), kicker);
	// the score as a broadcast card: one row per team (its colour, its name, its goals), the clock under it
	const float sy = T + 34.f * s, cardW = 380.f * s, rowH = 58.f * s;
	dl->AddRectFilled(ImVec2(L, sy), ImVec2(L + cardW, sy + rowH * 2.f), fadeCol(0x10141b, 0.82f * a), 12.f * s);
	for (int t = 0; t < 2; t++) {
		const float ry = sy + rowH * t;
		const bool lead = sn.score[t] > sn.score[1 - t];
		dl->AddRectFilled(ImVec2(L, ry + (t == 0 ? 0.f : 0.f)), ImVec2(L + 6.f * s, ry + rowH), fadeCol(sn.cols[t], a), t == 0 ? 12.f * s : 0.f, t == 0 ? ImDrawCornerFlags_TopLeft : ImDrawCornerFlags_BotLeft);
		const std::string nm = ellipsize(fBlack, 22.f * s, board::upper(sn.names[t]), cardW - 110.f * s);
		label(dl, fBlack, 22.f * s, ImVec2(L + 24.f * s, ry + 15.f * s), fadeCol(sn.myTeam == t ? kText : kDim, a), nm);
		char g[8];
		std::snprintf(g, sizeof g, "%d", sn.score[t]);
		const float gw = textW(fItalic, 44.f * s, g);
		label(dl, fItalic, 44.f * s, ImVec2(L + cardW - 22.f * s - gw, ry + 2.f * s), fadeCol(lead ? kText : kDim, a), g);
		if (t == 0) dl->AddLine(ImVec2(L + 18.f * s, ry + rowH), ImVec2(L + cardW - 18.f * s, ry + rowH), fadeCol(0xffffff, 0.06f * a), 1.f);
	}
	const float spx = rowH * 2.f - 30.f * s;  // what comes under the card starts after it
	if (post) {
		const bool won = sn.score[sn.myTeam] > sn.score[1 - sn.myTeam];
		const std::string verdict = won ? (de ? "SIEG" : "WIN") : (de ? "NIEDERLAGE" : "LOSS");
		label(dl, fBlack, 30.f * s, ImVec2(L, sy + 30.f * s + spx + 4.f * s), fadeCol(won ? kGold2 : kDim, a), verdict);
		// ranked: the MMR change beside the verdict (the hub's line is "WIN 3:1 · +9 MMR": the part after the dot),
		// the rank under it
		if (!nx.head.empty() && nx.stage != 0) {
			const size_t dot = nx.head.find("\xC2\xB7");
			const std::string mmr = dot == std::string::npos ? nx.head : nx.head.substr(dot + 2);
			const float vw = textW(fBlack, 30.f * s, verdict);
			label(dl, fBlack, 24.f * s, ImVec2(L + vw + 18.f * s, sy + 30.f * s + spx + 9.f * s), fadeCol(won ? kGold : kDim, a), mmr.size() > 1 && mmr[0] == ' ' ? mmr.substr(1) : mmr);
		}
		if (!nx.sub.empty() && nx.stage == 1) label(dl, fSmall, 18.f * s, ImVec2(L, sy + 30.f * s + spx + 46.f * s), fadeCol(kDim, a), nx.sub);
	} else {
		char c[24];
		std::snprintf(c, sizeof c, "%s%d:%02d", sn.ot ? "+" : "", sn.secs / 60, sn.secs % 60);
		const float cw2 = textW(fBlack, 22.f * s, c) + 28.f * s;
		const float cy2 = sy + rowH * 2.f + 12.f * s;
		dl->AddRectFilled(ImVec2(L, cy2), ImVec2(L + cw2, cy2 + 34.f * s), fadeCol(0xffffff, 0.08f * a), 17.f * s);
		label(dl, fBlack, 22.f * s, ImVec2(L + 14.f * s, cy2 + 3.f * s), fadeCol(sn.ot ? kGold2 : kText, a), c);
	}

	// ---- the actions
	const bool behind = sn.score[1 - sn.myTeam] > sn.score[sn.myTeam];
	const auto list = items(st.ctx, pr, behind, st.searching);
	const float iw = 380.f * s, ih = 62.f * s, gap = 10.f * s;
	float iy = sy + 30.f * s + spx + (post ? 120.f : 70.f) * s;
	const float targetY = iy + st.focus * (ih + gap);
	*in.focusY = *in.focusY < 0.f ? targetY : *in.focusY + (targetY - *in.focusY) * std::min(1.f, in.dt * 18.f);
	// the focus: a glass bar gliding to its item, a gold edge
	dl->AddRectFilled(ImVec2(L, *in.focusY), ImVec2(L + iw, *in.focusY + ih), fadeCol(0xffffff, 0.09f * a), 12.f * s);
	dl->AddRectFilled(ImVec2(L, *in.focusY + 12.f * s), ImVec2(L + 4.f * s, *in.focusY + ih - 12.f * s), fadeCol(kGold, a), 2.f * s);
	for (size_t i = 0; i < list.size(); i++) {
		const Item& it = list[i];
		const ImVec2 p(L, iy);
		const bool focus = static_cast<int>(i) == st.focus;
		// the mouse: hover moves the focus, a click picks
		if (in.mouse.x >= p.x && in.mouse.x <= p.x + iw && in.mouse.y >= p.y && in.mouse.y <= p.y + ih && it.enabled) {
			if (in.mouseMoved) out.hoverFocus = static_cast<int>(i);
			if (in.click && it.action != Action::Forfeit) out.clicked.push_back(it.action);
		}
		const uint32_t col = !it.enabled ? kFaint : focus ? kText : kDim;
		label(dl, fBlack, 26.f * s, ImVec2(p.x + 26.f * s, p.y + (it.why.empty() ? 15.f : 8.f) * s), fadeCol(col, a), board::upper(label(it.action, de)));
		std::string why;
		if (it.why == "behind") why = de ? "Nur im Rückstand" : "Only while behind";
		else if (it.why == "searching") why = de ? "Suche läuft ..." : "Searching ...";
		if (it.action == Action::Forfeit && it.enabled) why = de ? "Halten" : "Hold";
		if (!why.empty()) label(dl, fSmall, 16.f * s, ImVec2(p.x + 26.f * s, p.y + 39.f * s), fadeCol(kFaint, a), why);
		// the forfeit's hold fills its row
		if (it.action == Action::Forfeit && focus && st.holdSince) {
			const float f = std::min(1.f, (now - st.holdSince) / static_cast<float>(kForfeitHoldMs));
			dl->AddRectFilled(ImVec2(p.x, p.y + ih - 4.f * s), ImVec2(p.x + iw * f, p.y + ih), fadeCol(0xe04848, a), 2.f * s);
		}
		iy += ih + gap;
	}
	// the search from the end menu: its stage
	if (post && st.searching) {
		std::string st = nx.stage == 4 ? (de ? "Match gefunden" : "Match found")
		                 : nx.stage == 3 ? (de ? "Suche läuft  " : "Searching  ") + nextmatch::clock(now - nx.since)
		                                                          : (de ? "Suche startet ..." : "Starting the search ...");
		label(dl, fBody, 21.f * s, ImVec2(L, iy + 8.f * s), fadeCol(kGold2, a), st);
		if (nx.stage == 4 && !nx.sub.empty()) label(dl, fSmall, 18.f * s, ImVec2(L, iy + 36.f * s), fadeCol(kDim, a), nx.sub);
		if (nx.stage == 3 && nx.waitMs > 0) {
			const float f = std::min(1.f, (now - nx.since) / static_cast<float>(nx.waitMs));
			dl->AddRectFilled(ImVec2(L, iy + 40.f * s), ImVec2(L + iw, iy + 44.f * s), fadeCol(0xffffff, 0.15f * a), 2.f * s);
			dl->AddRectFilled(ImVec2(L, iy + 40.f * s), ImVec2(L + iw * f, iy + 44.f * s), fadeCol(kBlue, a), 2.f * s);
		}
	}

	// ---- the pages: a glass panel on the right
	const float PX = std::max(L + iw + 80.f * s, W * 0.36f) - slide, PY = 112.f * s, PW = W - PX - 96.f * s, PH = H - PY - 150.f * s;
	if (PW > 300.f * s) {
		dl->AddRectFilled(ImVec2(PX, PY), ImVec2(PX + PW, PY + PH), fadeCol(0x10141b, 0.86f * a), 18.f * s);
		dl->AddRect(ImVec2(PX, PY), ImVec2(PX + PW, PY + PH), fadeCol(0xffffff, 0.07f * a), 18.f * s, ImDrawCornerFlags_All, 1.f);
		// the tabs: LB  Overview  Heatmap  Shots  RB
		float tx = PX + 28.f * s;
		const float ty = PY + 24.f * s;
		glyph(dl, fSmall, 18.f * s, ImVec2(tx, ty + 4.f * s), "LB", kDim, a);
		tx += 52.f * s;
		for (int i = 0; i < kPages; i++) {
			const Page pg = static_cast<Page>(i);
			const std::string t = board::upper(pageLabel(pg, de));
			const bool on = pg == st.page;
			const float w = textW(fBlack, 22.f * s, t);
			if (in.mouse.x >= tx && in.mouse.x <= tx + w && in.mouse.y >= ty && in.mouse.y <= ty + 34.f * s && in.click) out.clickedPage = i;
			label(dl, fBlack, 22.f * s, ImVec2(tx, ty), fadeCol(on ? kText : kFaint, a), t);
			if (on) dl->AddRectFilled(ImVec2(tx, ty + 34.f * s), ImVec2(tx + w, ty + 37.f * s), fadeCol(kGold, a), 2.f * s);
			tx += w + 34.f * s;
		}
		glyph(dl, fSmall, 18.f * s, ImVec2(tx - 8.f * s, ty + 4.f * s), "RB", kDim, a);
		const float cx = PX + 28.f * s, cy = PY + 86.f * s, cw = PW - 56.f * s, ch = PH - 110.f * s;

		if (st.page == Page::Overview) {
			// both teams: player, score, goals, assists, saves, shots; the user in gold, the MVP after the match
			const char* heads[] = {"", "SCORE", de ? "TORE" : "GOALS", de ? "VORL." : "AST", "SAVES", de ? "SCH\xC3\x9C" "SSE" : "SHOTS"};
			const float colX[] = {0.f, 0.48f, 0.60f, 0.70f, 0.80f, 0.90f};
			float y = cy;
			int mvp = -1, best = -1;
			if (post) {
				const int winner = sn.score[0] > sn.score[1] ? 0 : 1;
				for (size_t i = 0; i < sn.players.size(); i++)
					if (sn.players[i].team == winner && sn.players[i].score > best) best = sn.players[i].score, mvp = static_cast<int>(i);
			}
			for (int t = 0; t < 2; t++) {
				dl->AddRectFilled(ImVec2(cx, y), ImVec2(cx + 6.f * s, y + 26.f * s), fadeCol(sn.cols[t], a), 3.f * s);
				label(dl, fBlack, 22.f * s, ImVec2(cx + 18.f * s, y), fadeCol(kText, a), board::upper(sn.names[t]));
				for (int c = 1; c < 6; c++) label(dl, fSmall, 15.f * s, ImVec2(cx + cw * colX[c], y + 6.f * s), fadeCol(kFaint, a), heads[c]);
				y += 40.f * s;
				for (size_t i = 0; i < sn.players.size(); i++) {
					const Player& p = sn.players[i];
					if (p.team != t) continue;
					const float rh = 44.f * s;
					dl->AddRectFilled(ImVec2(cx, y), ImVec2(cx + cw, y + rh - 6.f * s), fadeCol(p.me ? 0xe5b453 : 0xffffff, (p.me ? 0.12f : 0.04f) * a), 8.f * s);
					std::string name = p.name + (p.bot ? "" : "");
					if (static_cast<int>(i) == mvp) name += "   MVP";
					label(dl, fBody, 21.f * s, ImVec2(cx + 16.f * s, y + 8.f * s), fadeCol(p.me ? kGold2 : kText, a), ellipsize(fBody, 21.f * s, name, cw * 0.44f));
					const int vals[] = {0, p.score, p.goals, p.assists, p.saves, p.shots};
					for (int c = 1; c < 6; c++) {
						char v[16];
						std::snprintf(v, sizeof v, "%d", vals[c]);
						label(dl, c == 1 ? fBlack : fBody, 21.f * s, ImVec2(cx + cw * colX[c], y + 8.f * s), fadeCol(c == 1 ? kText : kDim, a), v);
					}
					y += rh;
				}
				y += 22.f * s;
			}
		} else if (st.page == Page::Heatmap) {
			// where the user drove: the field upright, the own goal at the bottom
			const float fh = ch, fw = std::min(cw * 0.55f, fh * (2.f * report::kHalfX) / (2.f * report::kHalfY));
			const ImVec2 fa(cx, cy), fb(cx + fw, cy + fh);
			field(dl, fa, fb, s, a);
			// smoothed (a 5x5 blur of the grid), then drawn finer than the grid (each cell in 3x3, the values in
			// between interpolated): soft blobs on the field, no blocks
			if (sn.heat.size() == static_cast<size_t>(report::kCols * report::kRows)) {
				const int C = report::kCols, R = report::kRows;
				std::vector<float> sm(static_cast<size_t>(C * R), 0.f);
				static const float k[5] = {1.f, 4.f, 6.f, 4.f, 1.f};
				float peak = 0.f;
				for (int r = 0; r < R; r++)
					for (int c = 0; c < C; c++) {
						float sum = 0.f, wsum = 0.f;
						for (int dr = -2; dr <= 2; dr++)
							for (int dc = -2; dc <= 2; dc++) {
								const int rr = r + dr, cc = c + dc;
								if (rr < 0 || rr >= R || cc < 0 || cc >= C) continue;
								const float w = k[dr + 2] * k[dc + 2];
								sum += w * static_cast<float>(sn.heat[static_cast<size_t>(rr * C + cc)]), wsum += w;
							}
						const float v = wsum > 0.f ? sum / wsum : 0.f;
						sm[static_cast<size_t>(r * C + c)] = v;
						peak = std::max(peak, v);
					}
				auto at = [&](float r, float c) {
					r = std::max(0.f, std::min(R - 1.f, r)), c = std::max(0.f, std::min(C - 1.f, c));
					const int r0 = static_cast<int>(r), c0 = static_cast<int>(c), r1 = std::min(R - 1, r0 + 1), c1 = std::min(C - 1, c0 + 1);
					const float fr = r - r0, fc = c - c0;
					auto g = [&](int rr, int cc) { return sm[static_cast<size_t>(rr * C + cc)]; };
					return (g(r0, c0) * (1 - fc) + g(r0, c1) * fc) * (1 - fr) + (g(r1, c0) * (1 - fc) + g(r1, c1) * fc) * fr;
				};
				const int sub = 3;
				const float cwid = fw / (C * sub), chei = fh / (R * sub);
				dl->PushClipRect(ImVec2(fa.x + 1.f, fa.y + 1.f), ImVec2(fb.x - 1.f, fb.y - 1.f), true);
				for (int r = 0; r < R * sub; r++)
					for (int c = 0; c < C * sub; c++) {
						const float v = peak > 0.f ? at((r + 0.5f) / sub - 0.5f, (c + 0.5f) / sub - 0.5f) / peak : 0.f;
						if (v < 0.01f) continue;
						// whole pixels, edge to edge (no seams), the low values fading out (no hard border)
						const float x0 = std::round(fa.x + c * cwid), x1 = std::round(fa.x + (c + 1) * cwid);
						const float y1 = std::round(fb.y - r * chei), y0 = std::round(fb.y - (r + 1) * chei);
						dl->AddRectFilled(ImVec2(x0, y0), ImVec2(x1, y1), heatColour(std::sqrt(v), 0.8f * a * std::min(1.f, v / 0.22f)));
					}
				dl->PopClipRect();
				// the lines again over the colours (the field stays readable)
				const ImU32 line = fadeCol(0xffffff, 0.22f * a);
				dl->AddLine(ImVec2(fa.x, (fa.y + fb.y) * 0.5f), ImVec2(fb.x, (fa.y + fb.y) * 0.5f), line, 1.5f * s);
				dl->AddCircle(ImVec2((fa.x + fb.x) * 0.5f, (fa.y + fb.y) * 0.5f), (fb.x - fa.x) * 0.16f, line, 40, 1.5f * s);
			}
			// beside it: the share of time in each third
			const float sx = fb.x + 48.f * s;
			int third[3] = {0, 0, 0}, all = 0;
			for (int r = 0; r < report::kRows && static_cast<size_t>(r * report::kCols) < sn.heat.size(); r++)
				for (int c = 0; c < report::kCols; c++) {
					const uint32_t v = sn.heat[static_cast<size_t>(r * report::kCols + c)];
					third[std::min(2, r * 3 / report::kRows)] += static_cast<int>(v), all += static_cast<int>(v);
				}
			const char* names[3] = {de ? "DEFENSIVE" : "DEFENCE", de ? "MITTE" : "MIDFIELD", de ? "OFFENSIVE" : "ATTACK"};
			float yy = cy;
			label(dl, fSmall, 16.f * s, ImVec2(sx, yy), fadeCol(kFaint, a), de ? "ZEIT IN DEN DRITTELN" : "TIME IN EACH THIRD");
			yy += 34.f * s;
			for (int k = 2; k >= 0; k--) {
				const float f = all ? static_cast<float>(third[k]) / all : 0.f;
				char v[16];
				std::snprintf(v, sizeof v, "%d %%", static_cast<int>(std::lround(f * 100.f)));
				label(dl, fBody, 19.f * s, ImVec2(sx, yy), fadeCol(kDim, a), names[k]);
				label(dl, fBlack, 26.f * s, ImVec2(sx + 220.f * s, yy - 4.f * s), fadeCol(kText, a), v);
				dl->AddRectFilled(ImVec2(sx, yy + 32.f * s), ImVec2(sx + 300.f * s, yy + 36.f * s), fadeCol(0xffffff, 0.1f * a), 2.f * s);
				dl->AddRectFilled(ImVec2(sx, yy + 32.f * s), ImVec2(sx + 300.f * s * f, yy + 36.f * s), fadeCol(kGold, a), 2.f * s);
				yy += 64.f * s;
			}
			if (sn.heatSamples < 25) label(dl, fBody, 19.f * s, ImVec2(sx, yy + 10.f * s), fadeCol(kFaint, a), de ? "Noch zu wenig gespielt." : "Not enough played yet.");
		} else {
			// the shots: every shot (ring), goal (filled, glowing) and save (square) of both teams
			const float fh = ch, fw = std::min(cw * 0.55f, fh * (2.f * report::kHalfX) / (2.f * report::kHalfY));
			const ImVec2 fa(cx, cy), fb(cx + fw, cy + fh);
			field(dl, fa, fb, s, a);
			int count[2][3] = {{0, 0, 0}, {0, 0, 0}};
			for (const gamemenu::Mark& m : sn.marks) {
				const ImVec2 p = onField(m.x, m.y, sn.myTeam, fa, fb);
				const ImU32 c = fadeCol(sn.cols[m.team == 1 ? 1 : 0], a);
				const float r = 7.f * s;
				if (m.stat == Stat::Goal) {
					dl->AddCircleFilled(p, r * 2.2f, fadeCol(sn.cols[m.team], 0.25f * a), 24);
					dl->AddCircleFilled(p, r, c, 24);
					count[m.team][1]++;
				} else if (m.stat == Stat::Shot) {
					dl->AddCircle(p, r, c, 24, 2.5f * s);
					count[m.team][0]++;
				} else {
					dl->AddRect(ImVec2(p.x - r, p.y - r), ImVec2(p.x + r, p.y + r), c, 2.f * s, ImDrawCornerFlags_All, 2.5f * s);
					count[m.team][2]++;
				}
			}
			const float sx = fb.x + 48.f * s;
			float yy = cy;
			for (int t = 0; t < 2; t++) {
				dl->AddRectFilled(ImVec2(sx, yy), ImVec2(sx + 6.f * s, yy + 26.f * s), fadeCol(sn.cols[t], a), 3.f * s);
				label(dl, fBlack, 22.f * s, ImVec2(sx + 18.f * s, yy), fadeCol(kText, a), board::upper(sn.names[t]));
				yy += 40.f * s;
				const char* what[3] = {de ? "Sch\xC3\xBC" "sse" : "Shots", de ? "Tore" : "Goals", "Saves"};
				for (int k = 0; k < 3; k++) {
					char v[16];
					std::snprintf(v, sizeof v, "%d", count[t][k] + (k == 0 ? count[t][1] : 0));  // a goal was a shot too
					label(dl, fBody, 19.f * s, ImVec2(sx + 18.f * s, yy), fadeCol(kDim, a), what[k]);
					label(dl, fBlack, 22.f * s, ImVec2(sx + 200.f * s, yy - 2.f * s), fadeCol(kText, a), v);
					yy += 32.f * s;
				}
				yy += 24.f * s;
			}
			// every player: shots and goals (from the marks)
			for (int t = 0; t < 2; t++)
				for (const Player& p : sn.players) {
					if (p.team != t) continue;
					int sh = 0, gl = 0;
					for (const gamemenu::Mark& m : sn.marks)
						if (m.who == p.name && m.team == t) (m.stat == Stat::Goal ? gl : m.stat == Stat::Shot ? sh : sh) += m.stat == Stat::Save ? 0 : 1;
					dl->AddCircleFilled(ImVec2(sx + 6.f * s, yy + 12.f * s), 4.f * s, fadeCol(sn.cols[t], a), 12);
					label(dl, fBody, 19.f * s, ImVec2(sx + 18.f * s, yy), fadeCol(p.me ? kGold2 : kDim, a), ellipsize(fBody, 19.f * s, p.name, 170.f * s));
					char v[24];
					std::snprintf(v, sizeof v, "%d / %d", sh + gl, gl);
					label(dl, fBlack, 19.f * s, ImVec2(sx + 200.f * s, yy), fadeCol(kText, a), v);
					yy += 30.f * s;
				}
			label(dl, fSmall, 14.f * s, ImVec2(sx + 200.f * s, yy), fadeCol(kFaint, a), de ? "SCH\xC3\x9C" "SSE / TORE" : "SHOTS / GOALS");
			yy += 40.f * s;
			// the legend: the shapes themselves
			{
				float lx = sx;
				const float ly = yy + 9.f * s, r = 6.f * s;
				dl->AddCircle(ImVec2(lx + r, ly), r, fadeCol(kDim, a), 20, 2.f * s);
				label(dl, fSmall, 16.f * s, ImVec2(lx + 2.f * r + 8.f * s, yy), fadeCol(kFaint, a), de ? "Schuss" : "Shot");
				lx += 110.f * s;
				dl->AddCircleFilled(ImVec2(lx + r, ly), r, fadeCol(kDim, a), 20);
				label(dl, fSmall, 16.f * s, ImVec2(lx + 2.f * r + 8.f * s, yy), fadeCol(kFaint, a), de ? "Tor" : "Goal");
				lx += 90.f * s;
				dl->AddRect(ImVec2(lx, ly - r), ImVec2(lx + 2.f * r, ly + r), fadeCol(kDim, a), 2.f * s, ImDrawCornerFlags_All, 2.f * s);
				label(dl, fSmall, 16.f * s, ImVec2(lx + 2.f * r + 8.f * s, yy), fadeCol(kFaint, a), "Save");
			}
			if (sn.marks.empty()) label(dl, fBody, 19.f * s, ImVec2(sx, yy + 30.f * s), fadeCol(kFaint, a), de ? "Noch keine Sch\xC3\xBC" "sse." : "No shots yet.");
		}
	}

	// ---- the hints at the bottom
	float hx = L;
	const float hy = H - 86.f * s;
	auto hint = [&](const char* g, const std::string& t) {
		glyph(dl, fSmall, 18.f * s, ImVec2(hx, hy), g, kText, a);
		hx += 38.f * s;
		label(dl, fBody, 19.f * s, ImVec2(hx, hy), fadeCol(kDim, a), t);
		hx += textW(fBody, 19.f * s, t) + 36.f * s;
	};
	hint("A", de ? "Ausw\xC3\xA4hlen" : "Select");
	if (!post) hint("B", de ? "Weiterspielen" : "Resume");
	hint("LB", de ? "Seite" : "Page");
}

}  // namespace gamemenu
}  // namespace rlcc
