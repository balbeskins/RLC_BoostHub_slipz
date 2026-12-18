#include "report.h"

#include <algorithm>
#include <cmath>

namespace rlcc {
namespace report {

int Heat::cell(float x, float y, int team) {
	if (team == 1) {  // orange plays the other way: turn the field so their goal is at the bottom too
		x = -x;
		y = -y;
	}
	const float fx = (std::max(-kHalfX, std::min(kHalfX - 1.f, x)) + kHalfX) / (2.f * kHalfX);
	const float fy = (std::max(-kHalfY, std::min(kHalfY - 1.f, y)) + kHalfY) / (2.f * kHalfY);
	const int c = std::min(kCols - 1, std::max(0, static_cast<int>(fx * kCols)));
	const int r = std::min(kRows - 1, std::max(0, static_cast<int>(fy * kRows)));
	return r * kCols + c;
}

void Heat::add(const Sample& s, int team) {
	const int i = cell(s.x, s.y, team);
	grid_[static_cast<size_t>(i)]++;
	samples_++;
	speedSum_ += s.speed;
	if (s.speed >= kSupersonic) supersonic_++;
	if (s.ground) ground_++;
	if (s.boost >= 0.f) {
		boostSum_ += s.boost;
		boostN_++;
		// boost used: what the tank lost since the last sample (at most a little over 0.2 s of boosting; a bigger
		// drop is a demolition or a kickoff reset, not boost the user burned)
		if (lastBoost_ >= 0.f && s.boost < lastBoost_ && lastBoost_ - s.boost <= 12.f) boostUsed_ += lastBoost_ - s.boost;
		lastBoost_ = s.boost;
	}
	const int row = i / kCols;
	thirds_[row < kRows / 3 ? 0 : row < 2 * kRows / 3 ? 1 : 2]++;
}

void Heat::clear() {
	std::fill(grid_.begin(), grid_.end(), 0u);
	samples_ = 0;
	speedSum_ = 0;
	supersonic_ = ground_ = boostN_ = 0;
	boostSum_ = 0;
	boostUsed_ = 0;
	lastBoost_ = -1.f;
	thirds_[0] = thirds_[1] = thirds_[2] = 0;
}

Json Heat::toJson() const {
	Json j = Json::object();
	j.set("cols", kCols);
	j.set("rows", kRows);
	Json g = Json::array();
	for (uint32_t v : grid_) g.push(static_cast<double>(v));
	j.set("grid", g);
	j.set("samples", samples_);
	const double n = samples_ > 0 ? samples_ : 1;
	j.set("avgSpeed", std::round(speedSum_ / n));
	j.set("supersonicPct", std::round(100.0 * supersonic_ / n));
	j.set("groundPct", std::round(100.0 * ground_ / n));
	j.set("airPct", std::round(100.0 * (samples_ - ground_) / n));
	j.set("boostAvg", boostN_ ? std::round(boostSum_ / boostN_) : -1.0);
	Json t = Json::array();
	for (int k = 0; k < 3; k++) t.push(std::round(100.0 * thirds_[k] / n));
	j.set("thirds", t);
	return j;
}

}  // namespace report
}  // namespace rlcc
