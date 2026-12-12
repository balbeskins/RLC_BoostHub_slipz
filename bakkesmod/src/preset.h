// A car preset the way BoostHub keeps it (core/plugins/car-presets/model.js), and how it becomes the
// item mod setup of one team. No game access here: the self test checks it on its own.
//
//   { "name": "Auto 1",
//     "items":  { "wheels": { "id": 1234, "paint": 3 }, ... },   both teams; a missing slot keeps your own item
//     "orange": { "boost": { "id": 0 }, ... } | null,             orange only; id 0 = your own item there
//     "colors": { "blue": "#rrggbb", "orange": "#rrggbb", "accent": "#rrggbb" } | null }
#pragma once

#include <array>
#include <functional>
#include <map>
#include <optional>
#include <string>
#include <vector>

#include "json.h"
#include "loadout_code.h"

namespace rlcc {

struct SlotDef {
	const char* key;    // our slot key, as in the core
	int index;          // the item mod / loadout slot
	const char* list;   // the item list it takes items from
	bool paint;         // items here can be painted
	const char* de;     // label
	const char* en;
};

/** the slots in the order the editor shows them */
const std::vector<SlotDef>& slotDefs();
const SlotDef* slotByKey(const std::string& key);
const SlotDef* slotByIndex(int index);
/** the list a product of a loadout slot belongs to ("finish" for paint and accent finishes), or "" */
std::string listOfProductSlot(int productSlot);

constexpr int kMaxPresets = 8;
constexpr int kNameMax = 32;
constexpr int kPaintMax = 18;

struct PresetItem {
	int id = 0;
	int paint = 0;
	bool operator==(const PresetItem& o) const { return id == o.id && paint == o.paint; }
};

struct Preset {
	std::string name;
	std::map<std::string, PresetItem> items;
	std::map<std::string, PresetItem> orange;  // id 0: your own item on orange
	std::map<std::string, std::string> colors;  // blue / orange / accent -> "#rrggbb"

	static Preset fromJson(const Json& j);
	Json toJson() const;
	/** the items on one team ("blue" or "orange"): orange changes on top of the blue items; id 0 = your own */
	std::map<std::string, PresetItem> side(bool orangeTeam) const;
	/** set an item for the team being edited: blue edits the shared items, orange the orange changes */
	void setItem(const std::string& slot, bool orangeTeam, std::optional<PresetItem> item);
	/** drop orange changes that equal the blue items, as the core does */
	void tidy();
	bool operator==(const Preset& o) const { return name == o.name && items == o.items && orange == o.orange && colors == o.colors; }
};

/** "#e5b453" -> {229, 180, 83} */
std::optional<std::array<uint8_t, 3>> hexToRgb(const std::string& hex);
std::string rgbToHex(const std::array<uint8_t, 3>& rgb);
std::string cleanHex(const std::string& hex);

/** a decal's fit: does decal `decalId` show on body `bodyId`? (unknown body 0: yes if it fits every car) */
using DecalFits = std::function<bool(int decalId, int bodyId)>;

/**
 * The item mod setup of one team: your own setup (`own`) with the preset on top. Mirrors loadoutFor in the
 * core's model.js, so the car in Rocket League looks as it will in a career match.
 *   drivenBody  the body your car has now (when neither the preset nor your own setup sets one)
 */
CodeTeam teamLook(const Preset& p, bool orangeTeam, const CodeTeam& own, int drivenBody, const DecalFits& fits);

}  // namespace rlcc
