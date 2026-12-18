// The match report's numbers (pure, tested in the self test): where the user's car was (a heatmap on a grid over
// the field), how fast, how much of it on the ground, in the air, supersonic, and its boost. report_game.cpp feeds
// it samples during a match (every 0.2 s) and sends the whole at full time ("match-report" event to the core).
#pragma once
#include <cstdint>
#include <string>
#include <vector>

#include "json.h"

namespace rlcc {
namespace report {

// the soccar field: x from wall to wall, y from goal line to goal line (Unreal units), a little room for the goals
constexpr float kHalfX = 4096.f;
constexpr float kHalfY = 5120.f;
constexpr int kCols = 24;  // across
constexpr int kRows = 32;  // along: row 0 at your own goal, the last row at theirs
constexpr float kSupersonic = 2200.f;

struct Sample {
	float x = 0.f, y = 0.f, speed = 0.f;
	bool ground = true;
	float boost = -1.f;  // 0..100, -1 unknown
};

class Heat {
public:
	/** the grid cell of a position for a player of `team` (0 blue: attacks +y; 1 orange: attacks -y, so the field is
	 *  turned for them: your own goal is always at the bottom) */
	static int cell(float x, float y, int team);
	void add(const Sample& s, int team);
	void clear();
	int samples() const { return samples_; }
	const std::vector<uint32_t>& grid() const { return grid_; }
	/** { cols, rows, grid: [...], samples, avgSpeed, supersonicPct, groundPct, airPct, boostAvg, thirds: [own, mid, theirs] } */
	Json toJson() const;

private:
	std::vector<uint32_t> grid_ = std::vector<uint32_t>(kCols * kRows, 0);
	int samples_ = 0;
	double speedSum_ = 0;
	int supersonic_ = 0, ground_ = 0, boostN_ = 0;
	double boostSum_ = 0;
	int thirds_[3] = {0, 0, 0};
};

}  // namespace report
}  // namespace rlcc
