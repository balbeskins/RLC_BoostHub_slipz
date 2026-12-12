// The editor's look, shared by the editor window (editor.cpp) and the showroom stage (showroom_ui.cpp): the hub's
// colours and a few hand-drawn widgets.
#pragma once

#include "imgui.h"

#include <algorithm>
#include <cfloat>
#include <cstdint>
#include <string>

namespace rlcc {
namespace ui {

inline constexpr ImU32 rgb(uint32_t hex, float a = 1.f) {
	return IM_COL32((hex >> 16) & 255, (hex >> 8) & 255, hex & 255, static_cast<int>(a * 255));
}
inline ImVec4 rgbv(uint32_t hex, float a = 1.f) { return ImVec4(((hex >> 16) & 255) / 255.f, ((hex >> 8) & 255) / 255.f, (hex & 255) / 255.f, a); }

// the hub's design tokens (core/renderer/theme.js)
inline constexpr uint32_t kBg = 0x101318, kSurface = 0x15181e, kSurface2 = 0x1c2027, kSurface3 = 0x252a32, kLine = 0x2c313a;
inline constexpr uint32_t kText = 0xf3f3f5, kDim = 0xa3a6ad, kFaint = 0x6d7179, kGold = 0xe5b453, kGold2 = 0xf2cf83, kGoldInk = 0x1c1406;
inline constexpr uint32_t kBlue = 0x2f6fe0, kOrange = 0xf08a24;

/** text cut with "…" to fit `w` */
inline std::string ellipsize(ImFont* font, float size, const std::string& s, float w) {
	if (font->CalcTextSizeA(size, FLT_MAX, 0.f, s.c_str()).x <= w) return s;
	std::string out = s;
	while (!out.empty()) {
		// drop one UTF-8 character
		size_t k = out.size() - 1;
		while (k > 0 && (static_cast<unsigned char>(out[k]) & 0xC0) == 0x80) k--;
		out.erase(k);
		std::string t = out + "\xE2\x80\xA6";
		if (font->CalcTextSizeA(size, FLT_MAX, 0.f, t.c_str()).x <= w) return t;
	}
	return "\xE2\x80\xA6";
}

/** up to two lines of wrapped text inside a box */
inline void text2(ImDrawList* dl, ImFont* font, float size, ImVec2 pos, float w, ImU32 col, const std::string& s) {
	const char* end = s.c_str() + s.size();
	const char* cut = font->CalcWordWrapPositionA(size / font->FontSize, s.c_str(), end, w);
	std::string first(s.c_str(), cut);
	while (cut < end && *cut == ' ') cut++;
	std::string rest(cut, end);
	dl->AddText(font, size, pos, col, first.c_str());
	if (!rest.empty()) dl->AddText(font, size, ImVec2(pos.x, pos.y + size * 1.15f), col, ellipsize(font, size, rest, w).c_str());
}

inline bool pill(const char* id, const std::string& label, bool on, ImU32 dot, float h, ImFont* font) {
	ImVec2 ts = font->CalcTextSizeA(font->FontSize, FLT_MAX, 0.f, label.c_str());
	float w = ts.x + h * (dot ? 1.25f : 0.8f);
	ImVec2 p = ImGui::GetCursorScreenPos();
	bool hit = ImGui::InvisibleButton(id, ImVec2(w, h));
	bool hov = ImGui::IsItemHovered();
	ImDrawList* dl = ImGui::GetWindowDrawList();
	dl->AddRectFilled(p, ImVec2(p.x + w, p.y + h), on ? rgb(kGold, 0.16f) : hov ? rgb(kSurface3) : rgb(kSurface2), h * 0.5f);
	dl->AddRect(p, ImVec2(p.x + w, p.y + h), on ? rgb(kGold) : rgb(kLine), h * 0.5f, ImDrawCornerFlags_All, on ? 2.f : 1.f);
	float x = p.x + h * 0.4f;
	if (dot) {
		dl->AddCircleFilled(ImVec2(x + h * 0.16f, p.y + h * 0.5f), h * 0.16f, dot);
		x += h * 0.45f;
	}
	dl->AddText(font, font->FontSize, ImVec2(x, p.y + (h - ts.y) * 0.5f), on ? rgb(kText) : rgb(kDim), label.c_str());
	return hit;
}

inline bool button(const char* id, const std::string& label, bool gold, float h, ImFont* font, float minW = 0) {
	ImVec2 ts = font->CalcTextSizeA(font->FontSize, FLT_MAX, 0.f, label.c_str());
	float w = std::max(minW, ts.x + h * 1.2f);
	ImVec2 p = ImGui::GetCursorScreenPos();
	bool hit = ImGui::InvisibleButton(id, ImVec2(w, h));
	bool hov = ImGui::IsItemHovered(), act = ImGui::IsItemActive();
	ImDrawList* dl = ImGui::GetWindowDrawList();
	ImU32 bg = gold ? (act ? rgb(kGold2) : hov ? rgb(kGold2) : rgb(kGold)) : (hov ? rgb(kSurface3) : rgb(kSurface2));
	dl->AddRectFilled(p, ImVec2(p.x + w, p.y + h), bg, 8.f);
	if (!gold) dl->AddRect(p, ImVec2(p.x + w, p.y + h), rgb(kLine), 8.f);
	dl->AddText(font, font->FontSize, ImVec2(p.x + (w - ts.x) * 0.5f, p.y + (h - ts.y) * 0.5f), gold ? rgb(kGoldInk) : rgb(kText), label.c_str());
	return hit;
}

}  // namespace ui
}  // namespace rlcc
