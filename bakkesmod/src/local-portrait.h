#pragma once
#include <algorithm>
#include <cstdint>

struct PortraitBox {
  int x = 0, y = 0, side = 0;
};

// The local player has a white square frame, even when the scoreboard reorders.
inline PortraitBox findPortrait(const uint32_t* pixels, int width, int height, int minSide, int maxSide) {
  auto white = [&](int x, int y) {
    auto c = pixels[y * width + x];
    return (c & 255) >= 205 && ((c >> 8) & 255) >= 205 && ((c >> 16) & 255) >= 205;
  };
  for (int y = 0; y + minSide < height; ++y) {
    for (int x = 0; x < width; ++x) {
      if (!white(x,y)) continue;
      int left = x;
      while (x < width && white(x,y)) ++x;
      int side = x - left;
      if (side < minSide || side > maxSide || y + side + 3 >= height) continue;
      int hits = 0;
      for (int i = 1; i < 8; ++i) {
        int row = y + side*i/8;
        auto edge = [&](int col) {
          for (int dx = -3; dx <= 3; ++dx)
            if (col+dx >= 0 && col+dx < width && white(col+dx,row)) return true;
          return false;
        };
        if (edge(left) && edge(x-1)) ++hits;
      }
      if (hits < 6) continue;
      for (int bottom = y + side - 4; bottom <= y + side + 3; ++bottom) {
        int count = 0;
        for (int i = 1; i < 8; ++i) count += white(left + side*i/8,bottom);
        if (count >= 6) {
          int size = std::min(side-4,bottom-y-3);
          return {left+(side-size)/2, y+2, size};
        }
      }
    }
  }
  return {};
}
