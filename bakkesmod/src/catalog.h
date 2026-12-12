// The game's items as the editor needs them, read from items.json (the file this plugin writes from the
// game's product database). One code path: the dump writes the file, the editor reads the file.
#pragma once

#include <map>
#include <memory>
#include <string>
#include <vector>

#include "json.h"

namespace rlcc {

struct Product {
	int id = 0;
	int slot = -1;            // the product's loadout slot
	std::string list;         // "body", "decal" ... ("" for products no slot of ours takes)
	std::string label;        // the name in the game's language
	std::string fold;         // label for the search
	int quality = 0;
	bool paintable = false;
	bool listed = false;      // shown in the editor (equippable car items, not blueprints, crates ...)
	std::string thumb;        // thumbnail package, e.g. "Wheel_Crypt_T_SF"
	std::vector<int> bodies;  // decals: the bodies it is made for (empty: every car)
};

struct Paint {
	int id = 0;
	std::string label;
	std::string hex;  // first colour of the paint, "#rrggbb"
};

class Catalog {
public:
	static std::shared_ptr<Catalog> fromJson(const Json& items);

	const Product* byId(int id) const;
	/** the items of a list, sorted by name */
	const std::vector<const Product*>& list(const std::string& name) const;
	/** does decal `decal` show on body `body`? (made for every car, or for this body) */
	bool decalFits(int decal, int body) const;
	size_t size() const { return products_.size(); }
	const std::vector<Paint>& paints() const { return paints_; }
	const std::string& build() const { return build_; }

private:
	std::vector<Product> products_;
	std::map<int, size_t> byId_;
	std::map<std::string, std::vector<const Product*>> lists_;
	std::vector<Paint> paints_;
	std::string build_;
};

/** RL's item quality as a colour for the editor's tiles, 0xAABBGGRR as ImGui wants it */
unsigned int qualityColor(int quality);

}  // namespace rlcc
