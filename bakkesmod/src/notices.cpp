#include "notices.h"

#include <algorithm>
#include <cmath>

namespace rlcc {
namespace notices {

namespace {
const char* const kNames[kPositions] = {"top-left",    "top-center",  "top-right",     "middle-left",
                                        "middle-right", "bottom-left", "bottom-center", "bottom-right"};
}  // namespace

const char* name(Pos p) {
	int i = static_cast<int>(p);
	return i >= 0 && i < kPositions ? kNames[i] : kNames[static_cast<int>(kDefault)];
}

bool fromName(const std::string& s, Pos* out) {
	for (int i = 0; i < kPositions; i++)
		if (s == kNames[i]) {
			if (out) *out = static_cast<Pos>(i);
			return true;
		}
	return false;
}

Pos parse(const Json& cmd, std::string* why) {
	const Json& p = cmd["position"];
	Pos out = kDefault;
	if (!p.isString()) {
		if (why) *why = "no position: top-center";
	} else if (!fromName(p.str(), &out)) {
		if (why) *why = "position \"" + p.str() + "\" unknown: top-center";
		out = kDefault;
	}
	return out;
}

int align(Pos p) {
	switch (p) {
	case Pos::TopLeft:
	case Pos::MiddleLeft:
	case Pos::BottomLeft: return -1;
	case Pos::TopRight:
	case Pos::MiddleRight:
	case Pos::BottomRight: return 1;
	default: return 0;
	}
}

float gap(float sh) { return std::round(std::max(0.f, sh) * kGap); }

Spot place(Pos p, float sw, float sh, float w, float h, float before) {
	sw = std::max(0.f, sw);
	sh = std::max(0.f, sh);
	w = std::max(0.f, w);
	h = std::max(0.f, h);
	before = std::max(0.f, before);
	const float edge = sh * kEdge;
	Spot s;
	switch (align(p)) {
	case -1: s.x = edge; break;
	case 1: s.x = sw - edge - w; break;
	default: s.x = (sw - w) * 0.5f; break;
	}
	switch (p) {
	case Pos::TopCenter: s.y = sh * kUnderScoreboard + before; break;
	case Pos::TopLeft:
	case Pos::TopRight: s.y = edge + before; break;
	case Pos::MiddleLeft:
	case Pos::MiddleRight: s.y = (sh - h) * 0.5f + before; break;
	case Pos::BottomRight: s.y = sh - sh * kAboveBoost - h - before; break;
	default: s.y = sh - edge - h - before; break;  // bottom left, bottom centre
	}
	s.x = std::round(std::max(0.f, std::min(s.x, sw - w)));
	s.y = std::round(std::max(0.f, std::min(s.y, sh - h)));
	return s;
}

}  // namespace notices
}  // namespace rlcc
