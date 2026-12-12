// BakkesMod's item mod code ("cl_itemmod_code"): a car setup for both teams as one base64 text.
//
// Written from the format as BakkesMod documents and uses it (our own code, BoostHub License). The bytes are a bit stream,
// lowest bit of each byte first:
//
//   header  version (6 bits) | size in bytes (10) | check byte (8): 0xFF xor every byte from byte 3 on
//   1 bit   1 = the orange team wears the same as the blue team (only one team follows)
//   team    item count (4 bits, at most 15), then per item:
//              slot (5) | product id (16 bits from version 4 on, 13 before) | painted (1) [| paint id (6)]
//           custom colours (1) [| primary R G B (8 each) | accent R G B (8 each)]
//           from version 3 on: the esports team of the wheels (6)
//
// No game access here, so the self test can check it on its own.
#pragma once

#include <array>
#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace rlcc {

struct CodeItem {
	int id = 0;
	int paint = 0;  // 0 = unpainted
	bool operator==(const CodeItem& o) const { return id == o.id && paint == o.paint; }
};

struct CodeTeam {
	std::map<int, CodeItem> items;  // by slot index (0 body, 1 decal, 2 wheels ...)
	bool hasColors = false;
	std::array<uint8_t, 3> primary{0, 0, 0};
	std::array<uint8_t, 3> accent{0, 0, 0};
	int wheelTeam = 0;
	bool operator==(const CodeTeam& o) const {
		return items == o.items && hasColors == o.hasColors && (!hasColors || (primary == o.primary && accent == o.accent)) && wheelTeam == o.wheelTeam;
	}
};

struct LoadoutCode {
	int version = 4;
	CodeTeam blue;
	std::optional<CodeTeam> orange;  // empty: the same as blue
};

constexpr int kCodeVersion = 4;
constexpr int kCodeMaxItems = 15;

/** the code text, or "" when the setup does not fit the format (more than 15 items, ids out of range) */
std::string encodeLoadout(const LoadoutCode& code);

/** the setup of a code, or nothing when it is not a valid code */
std::optional<LoadoutCode> decodeLoadout(const std::string& text);

std::string base64Encode(const std::vector<uint8_t>& bytes);
std::optional<std::vector<uint8_t>> base64Decode(const std::string& text);

}  // namespace rlcc
