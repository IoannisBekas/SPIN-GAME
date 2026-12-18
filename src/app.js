window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  const { THEMES, MODES, SoundEngine, StorageManager, BoardRenderer } = window.Schulte;

  const TOTAL_NUMBERS = 60;
  const RING_COUNTS = [6, 9, 12, 15, 18];
  const BASE_RING_SPEEDS = [0.22, -0.175, 0.14, -0.112, 0.092];

  // --- DOM References ---
  const rootEl = document.documentElement;
  const canvas = document.getElementById('game-canvas');
  const boardContainer = document.getElementById('board-container');
  const pauseOverlay = document.getElementById('pause-overlay');
  const resumeBtn = document.getElementById('resume-btn');
  const pauseRestartBtn = document.getElementById('pause-restart-btn');

  const modeTabs = Array.from(document.querySelectorAll('.mode-tab'));
  const modeIndicator = document.getElementById('mode-indicator');
  const modeDescEl = document.getElementById('mode-desc');

  const progressStatEl = document.getElementById('stat-progress');
  const streakPillEl = document.getElementById('streak-pill');
  const streakValueEl = document.getElementById('streak-value');
  const speedBadgeEl = document.getElementById('speed-badge');
  const bestStatEl = document.getElementById('stat-best');

  const timerDisplay = document.getElementById('timer-display');
  const timerToast = document.getElementById('timer-toast');

  const startRestartBtn = document.getElementById('start-restart-btn');
  const startRestartLabel = document.getElementById('start-restart-label');
  const pauseBtn = document.getElementById('pause-btn');
  const rotateToggle = document.getElementById('rotate-toggle');

  const soundBtn = document.getElementById('sound-btn');
  const themeBtn = document.getElementById('theme-btn');
  const guideBtn = document.getElementById('guide-btn');

  // Result Modal
  const resultModal = document.getElementById('result-modal');
  const resultGradeEl = document.getElementById('result-grade');
  const resultTitleEl = document.getElementById('result-title');
  const resultSubtitleEl = document.getElementById('result-subtitle');
  const resultNewBestEl = document.getElementById('result-new-best');
  const resultPrimaryLabel = document.getElementById('result-primary-label');
  const resultPrimaryValue = document.getElementById('result-primary-value');
  const resultAccuracyEl = document.getElementById('result-accuracy');
  const resultStreakEl = document.getElementById('result-streak');
  const resultPaceEl = document.getElementById('result-pace');
  const ringBarsEl = document.getElementById('ring-bars');
  const insightTextEl = document.getElementById('insight-text');
  const playAgainBtn = document.getElementById('play-again-btn');
  const closeResultBtn = document.getElementById('close-result-btn');

  // Guide Modal
  const guideModal = document.getElementById('guide-modal');
  const closeGuideBtn = document.getElementById('close-guide-btn');

  // --- Subsystems ---
  const storage = new StorageManager();
  const sfx = new SoundEngine(storage.get('muted'));
  const renderer = new BoardRenderer(canvas);

  // --- State ---
  const state = {
    totalNumbers: TOTAL_NUMBERS,
    modeId: MODES[storage.get('lastMode')] ? storage.get('lastMode') : 'classic',
    themeId: THEMES[storage.get('theme')] ? storage.get('theme') : 'midnight',
    status: 'idle', // 'idle' | 'playing' | 'paused' | 'won' | 'lost'
    targetNumber: 1,
    foundCount: 0,
    totalClicks: 0,
    wrongClicks: 0,
    streak: 0,
    bestStreak: 0,
    clockMs: 60_000, // countdown remaining (classic/flow) or elapsed (sprint/zen)
    activePlayMs: 0, // true unpaused active duration
    rotateEnabled: Boolean(storage.get('rotateEnabled')),
    speedMult: 1.0,
    targetSpeedMult: 1.0,
    ringAngles: [0, 0, 0, 0, 0],
    rings: [],
    ringTimings: [[], [], [], [], []],
    lastHitAt: 0,
    hoveredCell: null,
    targetPopAt: 0,
    boardSpawnAt: 0,
    lastFrameTime: 0,
  };

  let timerFlashTimeout = null;

  // --- Utilities ---
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function absAngleDiff(a, b) {
    let diff = (a - b) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  function formatMMSS(ms, ceilMode = true) {
    const sec = Math.max(0, ceilMode ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function formatPreciseTime(ms) {
    const clamped = Math.max(0, ms);
    const tenthsTotal = Math.round(clamped / 100);
    const mins = Math.floor(tenthsTotal / 600);
    const secs = Math.floor((tenthsTotal % 600) / 10);
    const tenths = tenthsTotal % 10;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  function getMode() {
    return MODES[state.modeId];
  }

  function getTheme() {
    return THEMES[state.themeId];
  }

  // --- Theme & Top Bar Sync ---
  function applyTheme(themeId, silent = false) {
    if (!THEMES[themeId]) return;
    state.themeId = themeId;
    rootEl.dataset.theme = themeId;
    storage.set('theme', themeId);
    themeBtn.setAttribute(
      'aria-label',
      themeId === 'midnight' ? 'Switch to Daylight theme' : 'Switch to Midnight theme'
    );
    themeBtn.title = themeId === 'midnight' ? 'Daylight theme (T)' : 'Midnight theme (T)';
    if (!silent) sfx.playUIClick();
  }

  function applySoundUI() {
    const muted = sfx.isMuted();
    soundBtn.classList.toggle('is-muted', muted);
    soundBtn.setAttribute('aria-pressed', String(!muted));
    soundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    soundBtn.title = muted ? 'Unmute sound (M)' : 'Mute sound (M)';
  }

  function updateModeIndicator() {
    const idx = modeTabs.findIndex((t) => t.dataset.mode === state.modeId);
    if (idx < 0 || !modeIndicator) return;
    modeIndicator.style.setProperty('--mode-index', String(idx));
  }

  function updateModeUI() {
    const mode = getMode();
    modeTabs.forEach((tab) => {
      const active = tab.dataset.mode === state.modeId;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    modeDescEl.textContent = mode.shortDesc;
    updateModeIndicator();
    updateBestUI();
  }

  function updateBestUI() {
    const best = storage.getBest(state.modeId);
    if (!best) {
      bestStatEl.textContent = '—';
      return;
    }
    if (best.won) {
      bestStatEl.textContent = formatPreciseTime(best.timeMs);
    } else {
      bestStatEl.textContent = `${best.found}/${TOTAL_NUMBERS}`;
    }
  }

  function updateTelemetryUI() {
    progressStatEl.textContent = `${state.foundCount} / ${TOTAL_NUMBERS}`;

    const showStreak = state.streak >= 2;
    streakPillEl.classList.toggle('is-visible', showStreak);
    streakPillEl.classList.toggle('is-flow', state.streak >= 8);
    streakValueEl.textContent = state.streak >= 8
      ? `FLOW ×${state.streak}`
      : `STREAK ${state.streak}`;

    const mode = getMode();
    if (mode.adaptive && state.status === 'playing') {
      speedBadgeEl.hidden = false;
      speedBadgeEl.textContent = `${state.speedMult.toFixed(1)}×`;
    } else {
      speedBadgeEl.hidden = true;
    }
  }

  function updateTimerUI() {
    const mode = getMode();
    if (mode.timerType === 'countdown') {
      timerDisplay.textContent = formatMMSS(state.clockMs, true);
      const isWarning = state.status === 'playing' && state.clockMs > 0 && state.clockMs <= 10_000;
      timerDisplay.classList.toggle('is-warning', isWarning);
    } else if (mode.timerType === 'stopwatch') {
      timerDisplay.textContent = formatPreciseTime(state.clockMs);
      timerDisplay.classList.remove('is-warning');
    } else {
      // Zen mode: calm MM:SS elapsed
      timerDisplay.textContent = formatMMSS(state.clockMs, false);
      timerDisplay.classList.remove('is-warning');
    }
  }

  function updateControlsUI() {
    const isPlaying = state.status === 'playing';
    const isPaused = state.status === 'paused';

    startRestartLabel.textContent = state.status === 'idle' ? 'Start' : 'Restart';
    pauseBtn.disabled = !(isPlaying || isPaused);
    pauseBtn.setAttribute('aria-label', isPaused ? 'Resume game' : 'Pause game');
    pauseBtn.title = isPaused ? 'Resume (Space)' : 'Pause (Space)';
    pauseBtn.classList.toggle('is-paused-active', isPaused);

    boardContainer.classList.toggle('is-paused', isPaused);
    pauseOverlay.hidden = !isPaused;
  }

  function showTimerToast(text, kind = 'penalty') {
    timerToast.textContent = text;
    timerToast.classList.remove('is-visible', 'timer-toast--penalty', 'timer-toast--bonus');
    void timerToast.offsetWidth;
    timerToast.classList.add('is-visible', kind === 'bonus' ? 'timer-toast--bonus' : 'timer-toast--penalty');

    timerDisplay.classList.remove('is-penalized', 'is-bonused');
    timerDisplay.classList.add(kind === 'bonus' ? 'is-bonused' : 'is-penalized');
    clearTimeout(timerFlashTimeout);
    timerFlashTimeout = setTimeout(() => {
      timerDisplay.classList.remove('is-penalized', 'is-bonused');
    }, 340);
  }

  function triggerBoardShake() {
    boardContainer.classList.remove('is-shaking');
    void boardContainer.offsetWidth;
    boardContainer.classList.add('is-shaking');
  }

  // --- Board Generation ---
  function generateBoard() {
    const numbers = Array.from({ length: TOTAL_NUMBERS }, (_, i) => i + 1);
    shuffle(numbers);

    state.rings = [];
    state.ringAngles = [0, 0, 0, 0, 0];
    state.hoveredCell = null;
    state.boardSpawnAt = performance.now();
    renderer.clearEffects();

    let cursor = 0;
    RING_COUNTS.forEach((count, ringIndex) => {
      const step = (Math.PI * 2) / count;
      const phaseOffset = -Math.PI / 2 + (ringIndex % 2 === 1 ? step * 0.5 : 0);
      const ringCells = [];

      for (let slot = 0; slot < count; slot++) {
        ringCells.push({
          value: numbers[cursor++],
          ringIndex,
          slot,
          baseAngle: phaseOffset + slot * step,
          found: false,
          foundAt: 0,
          wrongAt: 0,
        });
      }
      state.rings.push(ringCells);
    });
  }

  // --- Lifecycle Transitions ---
  function resetState(startImmediately = false) {
    const mode = getMode();
    resultModal.hidden = true;

    state.status = startImmediately ? 'playing' : 'idle';
    state.targetNumber = 1;
    state.foundCount = 0;
    state.totalClicks = 0;
    state.wrongClicks = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.clockMs = mode.initialMs;
    state.activePlayMs = 0;
    state.speedMult = mode.baseSpeedMult;
    state.targetSpeedMult = mode.baseSpeedMult;
    state.ringTimings = [[], [], [], [], []];
    state.lastHitAt = performance.now();
    state.targetPopAt = startImmediately ? performance.now() : 0;

    generateBoard();
    updateTimerUI();
    updateTelemetryUI();
    updateControlsUI();
    updateBestUI();
  }

  function beginPlayingCurrentBoard() {
    sfx.ensureContext();
    resultModal.hidden = true;
    state.status = 'playing';
    state.lastHitAt = performance.now();
    state.targetPopAt = performance.now();
    updateTimerUI();
    updateTelemetryUI();
    updateControlsUI();
  }

  function togglePause() {
    if (state.status === 'playing') {
      state.status = 'paused';
      state.hoveredCell = null;
      canvas.style.cursor = 'default';
      sfx.playUIClick();
      updateControlsUI();
    } else if (state.status === 'paused') {
      state.status = 'playing';
      state.lastHitAt = performance.now();
      sfx.playUIClick();
      updateControlsUI();
    }
  }

  // --- Analytics & Post-Game Modal ---
  function computeGrade(won, completionMs, accuracy, modeId) {
    if (!won) return { label: 'TIME', tone: 'lose' };
    if (modeId === 'zen') return { label: 'ZEN', tone: 'zen' };
    if (completionMs <= 38_000 && accuracy >= 95) return { label: 'S+', tone: 'gold' };
    if (completionMs <= 46_000 && accuracy >= 90) return { label: 'S', tone: 'gold' };
    if (completionMs <= 55_000 && accuracy >= 82) return { label: 'A', tone: 'win' };
    return { label: 'B', tone: 'win' };
  }

  function buildSpecialistInsight(ringAvgs, accuracy, won, foundCount) {
    if (foundCount < 5) {
      return 'Anchor your gaze gently on the red center number and let your peripheral vision spot digits across the rings.';
    }

    const innerVals = [ringAvgs[0], ringAvgs[1]].filter((v) => v !== null);
    const outerVals = [ringAvgs[3], ringAvgs[4]].filter((v) => v !== null);
    const innerAvg = innerVals.length ? innerVals.reduce((a, b) => a + b, 0) / innerVals.length : null;
    const outerAvg = outerVals.length ? outerVals.reduce((a, b) => a + b, 0) / outerVals.length : null;

    if (innerAvg && outerAvg) {
      const ratio = outerAvg / innerAvg;
      if (ratio <= 1.15 && accuracy >= 92) {
        return 'Exceptional peripheral balance — your outer-ring recognition matched your central focus speed.';
      }
      if (ratio >= 1.32) {
        const diffSec = ((outerAvg - innerAvg) / 1000).toFixed(2);
        return `Outer rings averaged +${diffSec}s slower than inner rings — soften your central gaze to widen peripheral awareness.`;
      }
    }

    if (accuracy < 84) {
      return 'Slow your tap rhythm slightly on crowded rings — steady accuracy builds unbroken streaks faster than rushing.';
    }
    if (won && accuracy >= 96) {
      return 'Sharp selective attention — clean visual filtering with nearly zero distractor errors.';
    }
    return 'Consistent scanning cadence across all 5 rings — try Adaptive Flow mode to push peripheral speed further.';
  }

  function openResultModal(won) {
    const mode = getMode();
    const completionMs = mode.timerType === 'countdown'
      ? Math.max(0, mode.initialMs - state.clockMs)
      : state.clockMs;

    const accuracy = state.totalClicks > 0
      ? Math.round((state.foundCount / state.totalClicks) * 100)
      : 100;

    const avgPaceSec = state.foundCount > 0
      ? (state.activePlayMs / state.foundCount / 1000).toFixed(2)
      : '—';

    const isNewBest = storage.recordSession(state.modeId, {
      won,
      timeMs: completionMs,
      found: state.foundCount,
      accuracy,
      bestStreak: state.bestStreak,
    });
    updateBestUI();

    const grade = computeGrade(won, completionMs, accuracy, state.modeId);
    resultGradeEl.textContent = grade.label;
    resultGradeEl.className = `grade-badge grade-badge--${grade.tone}`;

    if (won) {
      resultTitleEl.textContent = mode.id === 'zen' ? 'Session Complete' : 'You Win!';
      resultSubtitleEl.textContent = `All ${TOTAL_NUMBERS} numbers cleared in ${mode.label} mode.`;
      resultPrimaryLabel.textContent = 'Completion Time';
      resultPrimaryValue.textContent = formatPreciseTime(completionMs);
    } else {
      resultTitleEl.textContent = "Time's Up!";
      resultSubtitleEl.textContent = `You reached ${state.foundCount} of ${TOTAL_NUMBERS} in ${mode.label} mode.`;
      resultPrimaryLabel.textContent = 'Numbers Found';
      resultPrimaryValue.textContent = `${state.foundCount} / ${TOTAL_NUMBERS}`;
    }

    resultNewBestEl.hidden = !isNewBest;
    resultAccuracyEl.textContent = `${accuracy}%`;
    resultStreakEl.textContent = String(state.bestStreak);
    resultPaceEl.textContent = avgPaceSec === '—' ? '—' : `${avgPaceSec}s`;

    // Build 5-ring peripheral reaction-time breakdown bars
    const ringAvgs = state.ringTimings.map((list) =>
      list.length ? list.reduce((a, b) => a + b, 0) / list.length : null
    );
    const maxAvg = Math.max(400, ...ringAvgs.filter((v) => v !== null));

    ringBarsEl.innerHTML = '';
    ringAvgs.forEach((avg, idx) => {
      const row = document.createElement('div');
      row.className = 'ring-bar-row';

      const label = document.createElement('span');
      label.className = 'ring-bar-label';
      label.textContent = idx === 0 ? 'R1 Inner' : idx === 4 ? 'R5 Outer' : `Ring ${idx + 1}`;

      const track = document.createElement('div');
      track.className = 'ring-bar-track';

      const fill = document.createElement('div');
      fill.className = 'ring-bar-fill';
      const pct = avg !== null ? Math.max(10, Math.round((avg / maxAvg) * 100)) : 0;
      fill.style.width = `${pct}%`;

      const val = document.createElement('span');
      val.className = 'ring-bar-val';
      val.textContent = avg !== null ? `${(avg / 1000).toFixed(2)}s` : '—';

      track.appendChild(fill);
      row.append(label, track, val);
      ringBarsEl.appendChild(row);
    });

    insightTextEl.textContent = buildSpecialistInsight(ringAvgs, accuracy, won, state.foundCount);

    resultModal.hidden = false;
    playAgainBtn.focus();
  }

  function endGameWin() {
    state.status = 'won';
    state.hoveredCell = null;
    canvas.style.cursor = 'default';
    updateTimerUI();
    updateTelemetryUI();
    updateControlsUI();
    sfx.playWin();
    renderer.spawnFlowPulse(performance.now());

    setTimeout(() => {
      if (state.status === 'won') {
        openResultModal(true);
      }
    }, 340);
  }

  function endGameLose() {
    state.status = 'lost';
    state.clockMs = 0;
    state.hoveredCell = null;
    canvas.style.cursor = 'default';
    updateTimerUI();
    updateTelemetryUI();
    updateControlsUI();
    sfx.playLose();
    openResultModal(false);
  }

  // --- Polar Hit-Testing & Selection ---
  function getCellAtClientPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    const { cx, cy, centerR, outerR, dr } = renderer.layout;
    const dx = px - cx;
    const dy = py - cy;
    const dist = Math.hypot(dx, dy);

    if (dist < centerR || dist > outerR) {
      return null;
    }

    const ringIndex = Math.min(RING_COUNTS.length - 1, Math.max(0, Math.floor((dist - centerR) / dr)));
    const clickAngle = Math.atan2(dy, dx);
    const ringAngle = state.ringAngles[ringIndex];
    const ringCells = state.rings[ringIndex];

    let bestCell = null;
    let bestDiff = Infinity;

    for (let i = 0; i < ringCells.length; i++) {
      const cell = ringCells[i];
      const cellAngle = cell.baseAngle + ringAngle;
      const diff = absAngleDiff(clickAngle, cellAngle);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestCell = cell;
      }
    }
    return bestCell;
  }

  function handleCellSelect(cell, now) {
    if (!cell || cell.found) return;
    if (state.status === 'paused' || state.status === 'won' || state.status === 'lost') return;

    if (state.status === 'idle') {
      beginPlayingCurrentBoard();
    }

    const mode = getMode();
    state.totalClicks += 1;

    if (cell.value === state.targetNumber) {
      cell.found = true;
      cell.foundAt = now;

      const reactionMs = Math.max(80, Math.min(15_000, now - state.lastHitAt));
      state.ringTimings[cell.ringIndex].push(reactionMs);
      state.lastHitAt = now;

      state.foundCount += 1;
      state.streak += 1;
      if (state.streak > state.bestStreak) {
        state.bestStreak = state.streak;
      }

      // Adaptive Flow speed progression & streak bonus
      if (mode.adaptive) {
        state.targetSpeedMult = Math.min(2.15, mode.baseSpeedMult + state.streak * 0.065);
        if (
          mode.streakBonusEvery > 0 &&
          state.streak % mode.streakBonusEvery === 0 &&
          state.foundCount < TOTAL_NUMBERS
        ) {
          state.clockMs += mode.streakBonusMs;
          showTimerToast('+2s FLOW', 'bonus');
          sfx.playFlowBonus();
          renderer.spawnFlowPulse(now);
        } else {
          sfx.playCorrect(state.streak);
        }
      } else {
        sfx.playCorrect(state.streak);
      }

      renderer.spawnHitEffect(cell, state.ringAngles, now, state.streak);

      if (state.foundCount >= TOTAL_NUMBERS) {
        endGameWin();
      } else {
        state.targetNumber += 1;
        state.targetPopAt = now;
        updateTelemetryUI();
        updateTimerUI();
      }
    } else {
      cell.wrongAt = now;
      state.wrongClicks += 1;
      state.streak = 0;

      if (mode.adaptive) {
        state.targetSpeedMult = Math.max(mode.baseSpeedMult, state.targetSpeedMult - 0.3);
      }

      sfx.playWrong();
      renderer.spawnWrongEffect(cell, state.ringAngles, now);

      if (mode.penaltyMs > 0) {
        triggerBoardShake();
        if (mode.timerType === 'countdown') {
          state.clockMs = Math.max(0, state.clockMs - mode.penaltyMs);
          showTimerToast('-2s', 'penalty');
        } else if (mode.timerType === 'stopwatch') {
          state.clockMs += mode.penaltyMs;
          showTimerToast('+2s', 'penalty');
        }
      }

      updateTelemetryUI();
      updateTimerUI();

      if (mode.timerType === 'countdown' && state.clockMs <= 0) {
        endGameLose();
      }
    }
  }

  // --- Main Animation Loop ---
  function tick(now) {
    if (!state.lastFrameTime) {
      state.lastFrameTime = now;
    }
    const dtMs = Math.min(100, Math.max(0, now - state.lastFrameTime));
    const dtSec = dtMs / 1000;
    state.lastFrameTime = now;

    const mode = getMode();

    // Smoothly interpolate rotation speed multiplier (Adaptive Flow)
    state.speedMult += (state.targetSpeedMult - state.speedMult) * (1 - Math.exp(-3.5 * dtSec));

    if (state.status === 'playing') {
      state.activePlayMs += dtMs;

      if (mode.timerType === 'countdown') {
        state.clockMs = Math.max(0, state.clockMs - dtMs);
        updateTimerUI();
        if (state.clockMs <= 0) {
          endGameLose();
        }
      } else {
        state.clockMs += dtMs;
        updateTimerUI();
      }

      if (mode.adaptive) {
        speedBadgeEl.textContent = `${state.speedMult.toFixed(1)}×`;
      }
    }

    // Smooth alternating rotation (gentle ambient rotation in idle, full mode speed when playing)
    if (state.rotateEnabled && (state.status === 'playing' || state.status === 'idle')) {
      const mult = state.status === 'idle' ? mode.baseSpeedMult * 0.55 : state.speedMult;
      for (let i = 0; i < state.ringAngles.length; i++) {
        state.ringAngles[i] = (state.ringAngles[i] + BASE_RING_SPEEDS[i] * mult * dtSec) % (Math.PI * 2);
      }
    }

    renderer.render(state, getTheme(), now, dtSec);
    requestAnimationFrame(tick);
  }

  // --- Event Binding ---
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.status === 'paused' || state.status === 'won' || state.status === 'lost') return;
    const cell = getCellAtClientPoint(e.clientX, e.clientY);
    if (cell) {
      handleCellSelect(cell, performance.now());
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (state.status !== 'idle' && state.status !== 'playing') {
      state.hoveredCell = null;
      canvas.style.cursor = 'default';
      return;
    }
    const cell = getCellAtClientPoint(e.clientX, e.clientY);
    if (cell && !cell.found) {
      state.hoveredCell = cell;
      canvas.style.cursor = 'pointer';
    } else {
      state.hoveredCell = null;
      canvas.style.cursor = 'default';
    }
  });

  canvas.addEventListener('pointerleave', () => {
    state.hoveredCell = null;
    canvas.style.cursor = 'default';
  });

  modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const nextMode = tab.dataset.mode;
      if (!MODES[nextMode] || nextMode === state.modeId) return;
      sfx.playUIClick();
      state.modeId = nextMode;
      storage.set('lastMode', nextMode);
      updateModeUI();
      resetState(false);
    });
  });

  startRestartBtn.addEventListener('click', () => {
    sfx.playUIClick();
    if (state.status === 'idle') {
      beginPlayingCurrentBoard();
    } else {
      resetState(true);
    }
  });

  pauseBtn.addEventListener('click', togglePause);
  resumeBtn.addEventListener('click', togglePause);
  pauseRestartBtn.addEventListener('click', () => {
    sfx.playUIClick();
    resetState(true);
  });

  rotateToggle.addEventListener('change', () => {
    state.rotateEnabled = rotateToggle.checked;
    storage.set('rotateEnabled', state.rotateEnabled);
    sfx.playUIClick();
  });

  soundBtn.addEventListener('click', () => {
    const nextMuted = !sfx.isMuted();
    sfx.setMuted(nextMuted);
    storage.set('muted', nextMuted);
    applySoundUI();
    if (!nextMuted) sfx.playUIClick();
  });

  themeBtn.addEventListener('click', () => {
    applyTheme(state.themeId === 'midnight' ? 'daylight' : 'midnight');
  });

  guideBtn.addEventListener('click', () => {
    sfx.playUIClick();
    if (state.status === 'playing') {
      togglePause();
    }
    guideModal.hidden = false;
    closeGuideBtn.focus();
  });

  closeGuideBtn.addEventListener('click', () => {
    sfx.playUIClick();
    guideModal.hidden = true;
  });

  guideModal.addEventListener('click', (e) => {
    if (e.target === guideModal) {
      guideModal.hidden = true;
    }
  });

  playAgainBtn.addEventListener('click', () => {
    sfx.playUIClick();
    resetState(true);
  });

  closeResultBtn.addEventListener('click', () => {
    sfx.playUIClick();
    resultModal.hidden = true;
    resetState(false);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === 'Escape') {
      if (!guideModal.hidden) {
        guideModal.hidden = true;
        return;
      }
      if (!resultModal.hidden) {
        resultModal.hidden = true;
        resetState(false);
        return;
      }
      if (state.status === 'paused') {
        togglePause();
      }
      return;
    }

    if (!guideModal.hidden || !resultModal.hidden) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (state.status === 'idle') {
        sfx.playUIClick();
        beginPlayingCurrentBoard();
      } else if (state.status === 'playing' || state.status === 'paused') {
        togglePause();
      }
    } else if (e.key === 'r' || e.key === 'R') {
      sfx.playUIClick();
      resetState(true);
    } else if (e.key === 't' || e.key === 'T') {
      applyTheme(state.themeId === 'midnight' ? 'daylight' : 'midnight');
    } else if (e.key === 'm' || e.key === 'M') {
      const nextMuted = !sfx.isMuted();
      sfx.setMuted(nextMuted);
      storage.set('muted', nextMuted);
      applySoundUI();
      if (!nextMuted) sfx.playUIClick();
    }
  });

  // Responsive resizing
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => {
      renderer.resize();
    });
    observer.observe(boardContainer);
  }
  window.addEventListener('resize', () => {
    renderer.resize();
  });

  // --- Boot ---
  rotateToggle.checked = state.rotateEnabled;
  applyTheme(state.themeId, true);
  applySoundUI();
  updateModeUI();
  renderer.resize();
  resetState(false);
  requestAnimationFrame(tick);
})();
