# Circular Schulte Table — Train Your Brain

A zero-build, Tactile Minimalist Zen cognitive & peripheral vision training game built with HTML, CSS, Canvas, and Web Audio API.

## Features

- **5 Concentric Rings (1–60):** Uniformly spaced numbers (`6, 9, 12, 15, 18`) around a central red fixation target.
- **Smooth Alternating Rotation:** Rings rotate smoothly in alternating clockwise and counter-clockwise directions while keeping all numbers upright and readable (toggleable anytime).
- **Four Training Modes:**
  - **Classic:** `60s` countdown with `-2s` mistake penalty.
  - **Sprint:** Stopwatch (`MM:SS.t`) with no timeout (`+2s` mistake penalty) to beat your fastest run.
  - **Zen:** Calm, penalty-free practice with gentle rotation.
  - **Flow (Adaptive):** Ring rotation smoothly accelerates with unbroken streaks and awards `+2s FLOW` bonuses every 10 consecutive hits.
- **Dual Themes:** Switch seamlessly between **Midnight** and **Daylight** (`T` key or top bar toggle).
- **Studio Game Feel & Audio:** Synthesized Web Audio pentatonic combo chime, geometric hit ripples & micro-particles, breathing fixation ring, outer radial progress arc, Focus Shield pause overlay (`Space`), and mobile haptic feedback.
- **Peripheral Vision Analytics:** Post-game summary with Cognitive Grade, Accuracy %, Best Streak, Avg Pace, per-ring reaction speed breakdown (`R1 Inner` → `R5 Outer`), and `localStorage` personal best tracking.

## Run Locally

No build step or dependencies required — open `index.html` directly in any modern browser, or serve the folder with any static server:

```bash
npx serve .
```

## Shortcuts

- `Space` — Start / Pause / Resume
- `R` — Restart
- `T` — Toggle Midnight / Daylight theme
- `M` — Mute / Unmute audio
