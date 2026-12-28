// The three moods, 60 frames each (3 seconds at 20 fps). The site plays each one there and
// back, slowing down at both ends, so a mood may end anywhere: it never jumps to its start.
export const FRAMES = 60;
export const MOODS = ['idle', 'think', 'talk'];

const wave = (v, turns, from = 0) => Math.sin((v * turns + from) * Math.PI * 2);

// Per mood: how the figure stands when v of the mood (0 to 1) has passed.
// tilt: nod, turn and lean of the head; hands: how far each hand is lifted.
export const POSE = {
  // Breathes and looks about.
  idle: (v) => ({ tilt: [0.04 * wave(v, 1.3), 0.13 + 0.19 * wave(v, 0.85), 0.08 * wave(v, 0.7)], look: [0, 0], up: 0.022 * wave(v, 1.5), mouth: 0, hands: [0, 0] }),
  // Bends over the laptop and types.
  think: (v) => ({ tilt: [0.055 + 0.02 * wave(v, 1.6), 0.16 - 0.19 * wave(v, 0.9), -0.05 + 0.085 * wave(v, 0.6)], look: [0, -0.25], up: -0.01 + 0.008 * wave(v, 3), mouth: 0, hands: [0, 1].map((i) => 0.075 * Math.max(0, wave(v, 7, i * 0.4))) }),
  // Looks up, nods with its words and lifts a hand.
  talk: (v) => ({ tilt: [-0.05 + 0.055 * wave(v, 2.2), 0.14 + 0.16 * wave(v, 0.9, 0.06), 0.1 * wave(v, 1.25)], look: [0, 0.15], up: 0.02 + 0.02 * wave(v, 2.2, 0.2), mouth: Math.abs(wave(v, 5.5)) * (0.8 + 0.2 * wave(v, 2.3, 0.16)), hands: [0.3 * Math.max(0, wave(v, 1.1)) ** 2, 0] }),
};

// Frames in which it blinks: how open the eyes are.
const BLINK = [0.918, 0.489, 0.06, 0.489, 0.918], BLINKS = { idle: 34, think: 40, talk: 44 };
export const openAt = (mood, i) => BLINK[i - BLINKS[mood]] ?? 1;

// The still pictures: the frame the site starts from (mascot.js MOODS, siswa-motion.ts STILL).
export const STILLS = { 'siswa-mascot-still': ['idle', 0], 'mascot-idle': ['idle', 0], 'mascot-think': ['think', 18], 'mascot-look': ['think', 36], 'mascot-talk': ['talk', 36] };
