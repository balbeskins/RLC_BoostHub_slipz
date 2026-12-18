// Training in free play (the core's plugin "training"): what the user does there is counted, and a small line on
// the screen shows it.
//
// Counted (game thread, tick() every 0.2 s): the user's touches of the ball (Car_TA.OnHitBall of the local car) and
// the time he is really playing: in free play, with a car, the editor and the showroom closed, and the car moving
// (over 500 uu/s) or a touch in the last 4 s. Both are running totals since the plugin loaded; they go to the core
// in status.json ("freeplay": { touches, activeMs }), and the core turns every 5 minutes of it into a little XP.
// Never online, never in a match: only free play.
//
// Shown (render thread, a canvas drawable: no window, so nothing takes the keyboard or the controller): the core's
// "training" command says whether to show it and the day's numbers (XP today and the day's most, where the current
// 5 minutes began in the totals); "training-toast" shows "+30 XP" for a few seconds when a block is done.
#include "plugin.h"

#include <cctype>
#include "util.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

#include "bakkesmod/wrappers/includes.h"

namespace rlcc {

namespace {
using Lock = std::lock_guard<std::recursive_mutex>;
constexpr float kMovingUu = 500.f;      // uu/s: driving, not standing about
constexpr int64_t kTouchKeepsMs = 4000; // after a touch, the next 4 s count even standing still (a juggle, a setup)
constexpr int64_t kTouchGapMs = 60;     // two reports of one touch
constexpr int64_t kToastMs = 4500;

// 0-255 each (the SDK takes char)
void color(CanvasWrapper& c, int r, int g, int b, int a) {
	auto ch = [](int v) { return static_cast<char>(static_cast<unsigned char>(std::max(0, std::min(255, v)))); };
	c.SetColor(ch(r), ch(g), ch(b), ch(a));
}

std::string clock(int64_t ms) {
	const int64_t s = std::max<int64_t>(0, ms / 1000);
	char b[16];
	std::snprintf(b, sizeof b, "%d:%02d", static_cast<int>(s / 60), static_cast<int>(s % 60));
	return b;
}
}  // namespace

void RLCareerCore::trainingLoad() {
	gameWrapper->HookEventWithCallerPost<CarWrapper>("Function TAGame.Car_TA.OnHitBall", [this](CarWrapper car, void*, std::string) {
		if (unloading_ || car.IsNull() || !gameWrapper->IsInFreeplay()) return;
		CarWrapper mine = gameWrapper->GetLocalCar();
		if (mine.IsNull() || mine.memory_address != car.memory_address) return;
		const int64_t now = nowMs();
		if (now - fpLastTouch_.load() < kTouchGapMs) return;
		fpLastTouch_ = now;
		fpTouches_++;
	});
}

void RLCareerCore::trainingTick(int64_t now, bool hasCar, bool editorOpen) {
	const int64_t dt = fpLastTick_ ? std::min<int64_t>(1000, std::max<int64_t>(0, now - fpLastTick_)) : 0;
	fpLastTick_ = now;
	if (where_ != Where::Freeplay || !hasCar || editorOpen || showroom_) return;
	CarWrapper car = gameWrapper->GetLocalCar();
	if (car.IsNull()) return;
	const Vector v = car.GetVelocity();
	const float speed = std::sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z);
	if (speed > kMovingUu || now - fpLastTouch_.load() < kTouchKeepsMs) fpActiveMs_ += dt;
}

void RLCareerCore::trainingStatus(Json& st) {
	Json fp = Json::object();
	fp.set("touches", static_cast<double>(fpTouches_.load()));
	fp.set("activeMs", static_cast<double>(fpActiveMs_.load()));
	st.set("freeplay", fp);
}

void RLCareerCore::handleTraining(const Json& c) {
	Lock lk(mx_);
	tr_.on = c["on"].asBool(false);
	tr_.de = c["lang"].asString() != "en";
	tr_.blockMs = std::max<int64_t>(60000, static_cast<int64_t>(c["blockMs"].asNumber(300000)));
	tr_.baseActive = static_cast<int64_t>(c["baseActiveMs"].asNumber(0));
	tr_.baseTouches = static_cast<int64_t>(c["baseTouches"].asNumber(0));
	tr_.today = c["today"].asInt(0);
	tr_.cap = c["cap"].asInt(0);
	tr_.full = c["full"].asBool(false);
}

// a workshop map for free play (the training plugin): BakkesMod's own loader; if the game is not on a map a moment
// later (an older BakkesMod without it), the map is started the engine's way
void RLCareerCore::handleWorkshop(const Json& c) {
	const std::string file = c["file"].str("");
	if (file.empty() || file.size() > 400 || file.find('"') != std::string::npos) return;
	const std::string low = [&] {
		std::string x = file;
		for (char& ch : x) ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
		return x;
	}();
	if (low.size() < 5 || (low.compare(low.size() - 4, 4, ".udk") != 0 && low.compare(low.size() - 4, 4, ".upk") != 0)) return;
	workshopFile_ = file;
	workshopAt_ = nowMs();
	cvarManager->executeCommand("load_workshop \"" + file + "\"", false);
	logLine("workshop: loading " + file);
}

void RLCareerCore::workshopTick(int64_t now) {
	if (workshopFile_.empty() || now - workshopAt_ < 6000) return;
	const std::string file = workshopFile_;
	workshopFile_.clear();
	if (where_ == Where::Freeplay || where_ == Where::Training) return;  // it loaded
	cvarManager->executeCommand("unreal_command \"start \\\"" + file + "\\\"?Game=TAGame.GameInfo_Tutorial_TA?GameTags=Freeplay\"", false);
	logLine("workshop: the loader did not answer, the engine starts the map");
}

void RLCareerCore::handleTrainingToast(const Json& c) {
	Lock lk(mx_);
	tr_.toastTitle = c["title"].asString();
	tr_.toastLine = c["line"].asString();
	tr_.toastAt = nowMs();
}

void RLCareerCore::drawTrainingCanvas(CanvasWrapper canvas) {
	if (where_ != Where::Freeplay || showroom_) return;
	TrainingHud t;
	{
		Lock lk(mx_);
		if (!tr_.on || ed_.open) return;
		t = tr_;
	}
	Vector2 size = canvas.GetSize();
	if (size.X <= 0 || size.Y <= 0) return;
	const float s = std::max(0.6f, std::min(3.f, size.Y / 1080.f));
	const int64_t active = std::max<int64_t>(0, fpActiveMs_.load() - t.baseActive);
	const int64_t touches = std::max<int64_t>(0, fpTouches_.load() - t.baseTouches);
	const float frac = t.full ? 1.f : std::min(1.f, static_cast<float>(active) / static_cast<float>(t.blockMs));

	// one quiet panel at the left edge, under the middle (out of the way of the ball and the boost meter): a gold
	// edge, the block's time big, the touches on the right, a bar, the day's XP. Before: three loose lines of text.
	const float w = 290.f * s, hgt = 112.f * s;
	const float x = 24.f * s, y = size.Y * 0.60f;
	color(canvas, 8, 10, 16, 170);
	canvas.SetPosition(Vector2F{x, y});
	canvas.FillBox(Vector2F{w, hgt});
	color(canvas, 229, 180, 83, 235);
	canvas.SetPosition(Vector2F{x, y});
	canvas.FillBox(Vector2F{4.f * s, hgt});
	const float px = x + 18.f * s;
	color(canvas, 229, 180, 83, 235);
	canvas.SetPosition(Vector2F{px, y + 12.f * s});
	canvas.DrawString(t.de ? "TRAINING  ·  FREEPLAY" : "TRAINING  ·  FREE PLAY", 0.95f * s, 0.95f * s, true);
	if (t.full) {
		color(canvas, 255, 255, 255, 225);
		canvas.SetPosition(Vector2F{px, y + 38.f * s});
		canvas.DrawString(t.de ? "Tageslimit erreicht" : "Daily limit reached", 1.5f * s, 1.5f * s, true);
		color(canvas, 255, 255, 255, 150);
		canvas.SetPosition(Vector2F{px, y + 70.f * s});
		canvas.DrawString(t.de ? "Freeplay zaehlt morgen wieder" : "Free play counts again tomorrow", 1.0f * s, 1.0f * s, true);
	} else {
		// the time of this block, big, and its length small after it
		color(canvas, 255, 255, 255, 240);
		canvas.SetPosition(Vector2F{px, y + 32.f * s});
		canvas.DrawString(clock(active), 2.3f * s, 2.3f * s, true);
		color(canvas, 255, 255, 255, 130);
		canvas.SetPosition(Vector2F{px + 96.f * s, y + 46.f * s});
		canvas.DrawString("/ " + clock(t.blockMs), 1.05f * s, 1.05f * s, true);
		// the touches on the right: the number big, the word under it
		const std::string n = std::to_string(touches);
		const float nx = x + w - 18.f * s - 13.f * s * static_cast<float>(n.size()) * 1.0f;
		color(canvas, 229, 180, 83, 240);
		canvas.SetPosition(Vector2F{nx, y + 32.f * s});
		canvas.DrawString(n, 2.3f * s, 2.3f * s, true);
		color(canvas, 255, 255, 255, 140);
		const std::string word = t.de ? "BALLKONTAKTE" : "TOUCHES";
		canvas.SetPosition(Vector2F{x + w - 18.f * s - 7.2f * s * static_cast<float>(word.size()), y + 66.f * s});
		canvas.DrawString(word, 0.8f * s, 0.8f * s, true);
	}
	// the block's bar and the day's XP
	const float bx = px, bw = w - 36.f * s, bh = 5.f * s, by = y + hgt - 26.f * s;
	color(canvas, 255, 255, 255, 45);
	canvas.SetPosition(Vector2F{bx, by});
	canvas.FillBox(Vector2F{bw, bh});
	color(canvas, 229, 180, 83, 235);
	canvas.SetPosition(Vector2F{bx, by});
	canvas.FillBox(Vector2F{bw * frac, bh});
	color(canvas, 255, 255, 255, 150);
	canvas.SetPosition(Vector2F{bx, by + 9.f * s});
	canvas.DrawString((t.de ? "Heute " : "Today ") + std::to_string(t.today) + " / " + std::to_string(t.cap) + " XP", 0.85f * s, 0.85f * s, true);

	// "+30 XP" when a block is done
	const int64_t age = nowMs() - t.toastAt;
	if (t.toastAt && age < kToastMs) {
		const float a = age < 300 ? age / 300.f : age > kToastMs - 600 ? (kToastMs - age) / 600.f : 1.f;
		const float ty = y - 62.f * s;
		color(canvas, 229, 180, 83, static_cast<int>(240 * a));
		canvas.SetPosition(Vector2F{x, ty});
		canvas.DrawString(t.toastTitle, 2.0f * s, 2.0f * s, true);
		color(canvas, 255, 255, 255, static_cast<int>(220 * a));
		canvas.SetPosition(Vector2F{x, ty + 30.f * s});
		canvas.DrawString(t.toastLine, 1.1f * s, 1.1f * s, true);
	}
}

}  // namespace rlcc
