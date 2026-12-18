# Circular Schulte Table — Train Your Brain

A zero-build, Tactile Minimalist Zen cognitive & peripheral vision training game built with HTML, CSS, Canvas, and Web Audio API.

## Features

- **Concentric Rings around a red fixation target**, in three board sizes:
  - **25** — 3 rings (`5, 8, 12`), a gentle warm-up.
  - **60** — 5 rings (`6, 9, 12, 15, 18`), the standard board.
  - **80** — 6 rings (`6, 9, 12, 15, 18, 20`), for a wider visual field.
- **Smooth Alternating Rotation:** Rings rotate smoothly in alternating clockwise and counter-clockwise directions while keeping all numbers upright and readable (toggleable anytime).
- **Six Training Modes** (countdowns scale with the board: 1 second per number):
  - **Classic:** Countdown with `-2s` mistake penalty.
  - **Sprint:** Stopwatch (`MM:SS.t`) with no timeout (`+2s` mistake penalty) to beat your fastest run.
  - **Zen:** Calm, penalty-free practice with gentle rotation.
  - **Flow (Adaptive):** Ring rotation smoothly accelerates with unbroken streaks and awards `+2s FLOW` bonuses every 10 consecutive hits.
  - **Reverse:** Count down from the highest number to 1.
  - **Red/Black:** Half the numbers are red. Alternate black ascending with red descending (black 1, red 30, black 2, red 29, …), a Gorbov-style switching drill.
- **Daily Challenge:** One board per day, the same for every player (seeded from the date), on the standard 60 board with a stopwatch. Your best time for the day shows on the Daily button.
- **Stats & History:** Sessions, day streak, numbers found, dailies completed, a 14-day daily-challenge strip, a pace-trend chart (seconds per number) for any mode and board, and your recent runs.
- **Dual Themes:** Switch seamlessly between **Midnight** and **Daylight** (`T` key or top bar toggle).
- **Studio Game Feel & Audio:** Synthesized Web Audio pentatonic combo chime, geometric hit ripples & micro-particles, breathing fixation ring, outer radial progress arc, Focus Shield pause overlay (`Space`), and mobile haptic feedback.
- **Peripheral Vision Analytics:** Post-game summary with Cognitive Grade, Accuracy %, Best Streak, Avg Pace, per-ring reaction speed breakdown (`R1 Inner` → outer ring), and `localStorage` personal bests per mode and board size.

## Run Locally

No build step or dependencies required — open `index.html` directly in any modern browser, or serve the folder with any static server:

```bash
npx serve .
```

## Shortcuts

- `Space` — Start / Pause / Resume
- `R` — Restart
- `S` — Stats & history
- `D` — Daily challenge on / off
- `T` — Toggle Midnight / Daylight theme
- `M` — Mute / Unmute audio
