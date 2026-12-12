// How a match notice is drawn (render thread): plain lines of text with no box behind them, a touch bolder than
// the font (drawn twice, a pixel apart) and kept readable on bright scenes by a soft dark outline and a drop
// shadow. A notice is built as a block of lines (title, text, pips, a progress bar), measured, put on the screen
// by notices::place (RLCareerCore::drawNotice) and drawn there, its lines lined up left, centred or right.
// One place for the look of every notice: forfeit_game.cpp and kickoff_game.cpp only say what is in them.
#pragma once

#include "imgui.h"

#include <algorithm>
#include <cfloat>
#include <cmath>
#include <string>
#include <vector>

#include "ui_kit.h"

namespace rlcc {
namespace ui {

/** the colour with its alpha times `a` */
inline ImU32 fade(ImU32 col, float a) {
	const float base = static_cast<float>((col >> IM_COL32_A_SHIFT) & 0xFF);
	const int out = static_cast<int>(std::lround(std::max(0.f, std::min(1.f, a)) * base));
	return (col & ~IM_COL32_A_MASK) | (static_cast<ImU32>(out) << IM_COL32_A_SHIFT);
}

/** the fonts and sizes of the notices (made once per frame by RLCareerCore::noticeStyle) */
struct NoticeStyle {
	float s = 1.f;  // screen height / 1080
	ImFont* title = nullptr;
	float titlePx = 17.f;
	ImFont* main = nullptr;
	float mainPx = 30.f;
	ImFont* sub = nullptr;
	float subPx = 21.f;
	/** the outline's distance and the second pass's offset, in whole pixels */
	float outline() const { return std::max(1.f, std::round(s)); }
	float bold() const { return std::max(1.f, std::round(s * 0.75f)); }
};

/** text with a soft outline and a drop shadow, drawn twice a little apart (bolder): no box behind it */
inline void noticeText(ImDrawList* dl, const NoticeStyle& st, ImFont* font, float px, ImVec2 p, ImU32 col, const std::string& t, float alpha) {
	if (!font || t.empty() || alpha <= 0.f) return;
	const float o = st.outline(), b = st.bold();
	const char* s = t.c_str();
	const ImU32 rim = rgb(0x000000, 0.2f * alpha), drop = rgb(0x000000, 0.45f * alpha);
	dl->AddText(font, px, ImVec2(p.x + b * 0.5f, p.y + 2.f * o), drop, s);  // the drop shadow
	// the outline around both passes: left of the first, right of the second, above and under them
	const float xs[3] = {p.x - o, p.x + b * 0.5f, p.x + b + o};
	for (int dy = -1; dy <= 1; dy++)
		for (int i = 0; i < 3; i++) {
			if (i == 1 && dy == 0) continue;
			dl->AddText(font, px, ImVec2(xs[i], p.y + dy * o), rim, s);
		}
	const ImU32 c = fade(col, alpha);
	dl->AddText(font, px, p, c, s);
	dl->AddText(font, px, ImVec2(p.x + b, p.y), c, s);
}

/** a thin bar with a dark rim (the same shadow as the text) */
inline void noticeBar(ImDrawList* dl, const NoticeStyle& st, ImVec2 a, ImVec2 b, float frac, ImU32 col, float alpha) {
	const float o = st.outline(), r = (b.y - a.y) * 0.5f;
	dl->AddRectFilled(ImVec2(a.x - o, a.y), ImVec2(b.x + o, b.y + 2.f * o), rgb(0x000000, 0.35f * alpha), r + o);  // shadow, a little down
	dl->AddRectFilled(ImVec2(a.x - o, a.y - o), ImVec2(b.x + o, b.y + o), rgb(0x000000, 0.30f * alpha), r + o);
	dl->AddRectFilled(a, b, rgb(0xffffff, 0.22f * alpha), r);
	frac = std::max(0.f, std::min(1.f, frac));
	if (frac > 0.f) dl->AddRectFilled(a, ImVec2(a.x + (b.x - a.x) * frac, b.y), fade(col, alpha), r);
}

class NoticeBlock {
public:
	NoticeBlock(const NoticeStyle& st, float alpha) : st_(st), alpha_(std::max(0.f, std::min(1.f, alpha))) {}

	/** the small gold caption ("AUFGABE"), with a dot before it when `dot` is set (a team's colour) */
	void title(const std::string& t, ImU32 col, ImU32 dot = 0) { add(Item::Title, st_.title, st_.titlePx, t, col, dot); }
	/** the main line */
	void headline(const std::string& t, ImU32 col) { add(Item::Text, st_.main, st_.mainPx, t, col, 0); }
	/** a line under it */
	void sub(const std::string& t, ImU32 col) { add(Item::Text, st_.sub, st_.subPx, t, col, 0); }
	/** one pip per player, each filled 0..1 */
	void pips(const std::vector<float>& fill, ImU32 col) {
		if (fill.empty()) return;
		Item it;
		it.kind = Item::Pips;
		it.fill = fill;
		it.col = col;
		const float n = static_cast<float>(fill.size());
		it.w = n * pipW() + (n - 1.f) * pipGap();
		it.h = std::round(6.f * st_.s);
		items_.push_back(it);
	}
	/** a progress bar as wide as the widest line (at least a minimum) */
	void bar(float frac, ImU32 col) {
		Item it;
		it.kind = Item::Bar;
		it.frac = frac;
		it.col = col;
		it.w = std::round(240.f * st_.s);
		it.h = std::max(2.f, std::round(3.f * st_.s));
		items_.push_back(it);
	}
	/** space before the next line */
	void gap(float px1080) {
		Item it;
		it.kind = Item::Gap;
		it.h = std::round(px1080 * st_.s);
		items_.push_back(it);
	}

	ImVec2 size() const {
		float w = 0.f, h = 0.f;
		for (const Item& it : items_) {
			w = std::max(w, it.w);
			h += it.h;
		}
		return ImVec2(std::ceil(w), std::ceil(h));
	}

	/** draws the block with its top left corner at `at`; `align` -1 left, 0 centre, 1 right */
	void draw(ImDrawList* dl, ImVec2 at, int align) const {
		if (alpha_ <= 0.f) return;
		const ImVec2 total = size();
		float y = at.y;
		for (const Item& it : items_) {
			const float w = it.kind == Item::Bar ? total.x : it.w;
			const float x = align < 0 ? at.x : align > 0 ? at.x + total.x - w : at.x + std::round((total.x - w) * 0.5f);
			switch (it.kind) {
			case Item::Title: {
				float tx = x;
				if (it.dot) {
					const float r = dotR(), c = y + it.h * 0.5f;
					dl->AddCircleFilled(ImVec2(tx + r, c + st_.outline()), r + st_.outline(), rgb(0x000000, 0.4f * alpha_), 16);
					dl->AddCircleFilled(ImVec2(tx + r, c), r, fade(it.dot, alpha_), 16);
					tx += r * 2.f + dotGap();
				}
				noticeText(dl, st_, it.font, it.px, ImVec2(tx, y), it.col, it.text, alpha_);
				break;
			}
			case Item::Text: noticeText(dl, st_, it.font, it.px, ImVec2(x, y), it.col, it.text, alpha_); break;
			case Item::Pips:
				for (size_t i = 0; i < it.fill.size(); i++) {
					const float px = x + static_cast<float>(i) * (pipW() + pipGap());
					noticeBar(dl, st_, ImVec2(px, y), ImVec2(px + pipW(), y + it.h), it.fill[i], it.col, alpha_);
				}
				break;
			case Item::Bar: noticeBar(dl, st_, ImVec2(x, y), ImVec2(x + w, y + it.h), it.frac, it.col, alpha_); break;
			default: break;
			}
			y += it.h;
		}
	}

private:
	struct Item {
		enum Kind { Title, Text, Pips, Bar, Gap } kind = Gap;
		ImFont* font = nullptr;
		float px = 0.f;
		std::string text;
		ImU32 col = 0, dot = 0;
		std::vector<float> fill;
		float frac = 0.f;
		float w = 0.f, h = 0.f;
	};
	float dotR() const { return std::round(5.f * st_.s); }
	float dotGap() const { return std::round(8.f * st_.s); }
	float pipW() const { return std::round(46.f * st_.s); }
	float pipGap() const { return std::round(8.f * st_.s); }
	void add(Item::Kind k, ImFont* font, float px, const std::string& t, ImU32 col, ImU32 dot) {
		if (!font || t.empty()) return;
		Item it;
		it.kind = k;
		it.font = font;
		it.px = px;
		it.text = t;
		it.col = col;
		it.dot = dot;
		const ImVec2 ts = font->CalcTextSizeA(px, FLT_MAX, 0.f, t.c_str());
		it.w = ts.x + st_.bold() + st_.outline() + (dot ? dotR() * 2.f + dotGap() : 0.f);
		it.h = ts.y;
		items_.push_back(it);
	}

	NoticeStyle st_;
	float alpha_;
	std::vector<Item> items_;
};

}  // namespace ui
}  // namespace rlcc
