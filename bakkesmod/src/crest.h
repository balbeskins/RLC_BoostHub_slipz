#pragma once
#include <algorithm>
struct CrestExtent { float x, y; };
inline CrestExtent fitCrest(int width, int height, float radius) {
    if (width <= 0 || height <= 0) return {0, 0};
    const float scale = radius / std::max(width, height);
    return {width * scale, height * scale};
}
