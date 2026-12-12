/**
 * The one timeline of the BoostHub film, shared by the picture (index.html) and the sound (sound.js).
 * 120 bpm: a beat is 0.5 s, a bar 2 s. Every scene starts on a bar, every hit sits on a beat.
 */
(function (root) {
  "use strict";
  const BPM = 120;
  const BEAT = 60 / BPM;
  const DURATION = 48;

  /** scenes: name, start, end (seconds) */
  const SCENES = [
    { id: "ignite", from: 0, to: 4 },
    { id: "mark", from: 4, to: 8 },
    { id: "tagline", from: 8, to: 12 },
    { id: "hub", from: 12, to: 18 },
    { id: "ranked", from: 18, to: 23 },
    { id: "life", from: 23, to: 28 },
    { id: "social", from: 28, to: 32 },
    { id: "glory", from: 32, to: 36 },
    { id: "world", from: 36, to: 40 },
    { id: "build", from: 40, to: 43 },
    { id: "finale", from: 43, to: 48 },
  ];

  /** camera fly-throughs between scenes: [start, end] */
  const FLIGHTS = [[7.55, 8.15], [11.55, 12.15], [17.5, 18.1], [22.55, 23.15], [27.55, 28.15], [31.55, 32.15], [35.55, 36.15], [39.55, 40.15], [42.6, 43.2]];

  /** sound cues the picture is timed to: [time, kind, extra] */
  const CUES = [
    [0.0, "drone"],
    [0.8, "spark"],
    [1.5, "streak"],
    [3.4, "riser", 0.6],
    [4.0, "impact", 0.8],     // the trail closes into the mark
    [4.6, "letters"],         // wordmark letters (8 ticks)
    [6.5, "sheen"],
    [7.55, "fly"],
    [8.6, "word"],            // "Your"
    [9.0, "word"],            // "career."
    [9.6, "riser", 0.4],
    [10.0, "impact", 0.55],   // "Boosted."
    [11.55, "fly"],
    [12.3, "cards"],          // carousel cards land
    [14.0, "word"],
    [15.0, "word"],
    [17.5, "fly"],
    [18.0, "tunnel"],         // 8 emblems pass on the beats 18.5 .. 22
    [21.5, "riser", 0.5],
    [22.0, "impact", 0.7],    // Supersonic Legend
    [22.55, "fly"],
    [23.4, "rings"],
    [25.0, "word"],
    [25.5, "word"],
    [26.0, "word"],
    [27.55, "fly"],
    [28.4, "posts"],
    [31.55, "fly"],
    [32.3, "bells"],
    [34.0, "impact", 0.45],   // "Win it all."
    [35.55, "fly"],
    [36.3, "globe"],
    [37.5, "arcs"],
    [39.55, "fly"],
    [40.3, "typing"],
    [42.0, "tab"],
    [42.0, "riser", 1.0],
    [43.0, "impact", 1.0],    // final mark
    [44.0, "letters"],
    [45.0, "link"],
  ];

  const T = { BPM, BEAT, DURATION, SCENES, FLIGHTS, CUES };
  if (typeof module !== "undefined" && module.exports) module.exports = T;
  else root.TIMELINE = T;
})(this);
