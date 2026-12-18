window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  const {
    THEMES,
    MODES,
    BOARDS,
    SoundEngine,
    StorageManager,
    BoardRenderer,
    StatsView,
    util,
  } = window.Schulte;
  const {
    formatMMSS,
    formatPreciseTime,
    dateStamp,
    stampToDate,
    formatShortDate,
    hashString,
    mulberry32,
    shuffle,
  } = util;
  const bestKey = StorageManager.bestKey;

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

  const boardPicker = document.getElementById('board-picker');
  const boardBtns = Array.from(document.querySelectorAll('.board-btn'));
  const dailyBtn = document.getElementById('daily-btn');
  const dailyLabelEl = document.getElementById('daily-label');
  const dailyMetaEl = document.getElementById('daily-meta');

  const progressStatEl = document.getElementById('stat-progress');
  const streakPillEl = document.getElementById('streak-pill');
  const streakValueEl = document.getElementById('streak-value');
  const speedBadgeEl = document.getElementById('speed-badge');
  const bestLabelEl = document.getElementById('stat-best-label');
  const bestStatEl = document.getElementById('stat-best');

  const timerDisplay = document.getElementById('timer-display');
  const timerToast = document.getElementById('timer-toast');

  const startRestartBtn = document.getElementById('start-restart-btn');
  const startRestartLabel = document.getElementById('start-restart-label');
  const pauseBtn = document.getElementById('pause-btn');
  const rotateToggle = document.getElementById('rotate-toggle');

  const statsBtn = document.getElementById('stats-btn');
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
  const stats = new StatsView({ storage, sfx });

  function savedRegularMode() {
    const id = storage.get('lastMode');
    return MODES[id] && id !== 'daily' ? id : 'classic';
  }

  // --- State ---
  const state = {
    modeId: savedRegularMode(),
    boardId: BOARDS[storage.get('board')] ? storage.get('board') : 'standard',
    themeId: THEMES[storage.get('theme')] ? storage.get('theme') : 'midnight',
    status: 'idle', // 'idle' | 'playing' | 'paused' | 'won' | 'lost'
    totalNumbers: 60,
    sequence: [], // targets in the order they must be tapped: { value, color }
    seqIndex: 0,
    target: null,
    boardStamp: dateStamp(), // day the board was dealt (daily challenge results file under it)
    foundCount: 0,
    totalClicks: 0,
    wrongClicks: 0,
    streak: 0,
    bestStreak: 0,
    clockMs: 0, // countdown remaining (countdown modes) or elapsed (stopwatch/zen)
    activePlayMs: 0, // true unpaused active duration
    penaltyMs: 0, // miss penalties applied this run
    rotateEnabled: Boolean(storage.get('rotateEnabled')),
    speedMult: 1.0,
    targetSpeedMult: 1.0,
    ringAngles: [],
    ringSpeeds: [],
    rings: [],
    ringTimings: [],
    lastHitAt: 0,
    hoveredCell: null,
    targetPopAt: 0,
    boardSpawnAt: 0,
    lastFrameTime: 0,
  };

  let timerFlashTimeout = null;

  // --- Utilities ---
  function absAngleDiff(a, b) {
    let diff = (a - b) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  function getMode() {
    return MODES[state.modeId];
  }

  function getBoard() {
    const mode = getMode();
    return BOARDS[mode.fixedBoard || state.boardId];
  }

  function getTheme() {
    return THEMES[state.themeId];
  }

  function initialClockMs(mode, board) {
    return mode.timerType === 'countdown' ? board.total * mode.secondsPerNumber * 1000 : 0;
  }

  function targetKey(t) {
    return `${t.color || ''}${t.value}`;
  }

  function buildSequence(order, total) {
    if (order === 'desc') {
      return Array.from({ length: total }, (_, i) => ({ value: total - i, color: null }));
    }
    if (order === 'duo') {
      // Gorbov-style: black 1, red R, black 2, red R-1, ...
      const black = Math.ceil(total / 2);
      const red = Math.floor(total / 2);
      const seq = [];
      for (let i = 0; i < black; i++) {
        seq.push({ value: i + 1, color: 'black' });
        if (i < red) seq.push({ value: red - i, color: 'red' });
      }
      return seq;
    }
    return Array.from({ length: total }, (_, i) => ({ value: i + 1, color: null }));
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

  function toggleMute() {
    const nextMuted = !sfx.isMuted();
    sfx.setMuted(nextMuted);
    storage.set('muted', nextMuted);
    applySoundUI();
    if (!nextMuted) sfx.playUIClick();
  }

  function applySoundUI() {
    const muted = sfx.isMuted();
    soundBtn.classList.toggle('is-muted', muted);
    soundBtn.setAttribute('aria-pressed', String(!muted));
    soundBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    soundBtn.title = muted ? 'Unmute sound (M)' : 'Mute sound (M)';
  }

  // The sliding highlight follows the active tab wherever the grid places it (one row or two)
  function updateModeIndicator() {
    if (!modeIndicator) return;
    const active = modeTabs.find((t) => t.dataset.mode === state.modeId);
    if (!active) {
      modeIndicator.classList.add('is-hidden');
      return;
    }
    modeIndicator.classList.remove('is-hidden');
    modeIndicator.style.width = `${active.offsetWidth}px`;
    modeIndicator.style.height = `${active.offsetHeight}px`;
    modeIndicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
    if (!modeIndicator.classList.contains('is-ready')) {
      // Skip the slide on first placement
      requestAnimationFrame(() => modeIndicator.classList.add('is-ready'));
    }
  }

  function updateModeUI() {
    const mode = getMode();
    const board = getBoard();

    modeTabs.forEach((tab) => {
      const active = tab.dataset.mode === state.modeId;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    modeDescEl.textContent = mode.describe(board);

    const locked = Boolean(mode.fixedBoard);
    boardBtns.forEach((btn) => {
      const active = btn.dataset.board === board.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
      btn.disabled = locked && !active;
    });
    boardPicker.classList.toggle('is-locked', locked);
    boardPicker.title = locked ? 'The daily challenge always uses the 60-number board' : '';

    canvas.setAttribute(
      'aria-label',
      `Circular Schulte Table with ${board.total} numbers on ${board.ringCounts.length} concentric rings`
    );

    updateModeIndicator();
    updateDailyUI();
    updateBestUI();
  }

  function updateDailyUI() {
    const isDaily = state.modeId === 'daily';
    dailyBtn.classList.toggle('is-active', isDaily);
    dailyBtn.setAttribute('aria-pressed', String(isDaily));
    dailyLabelEl.textContent = `Daily · ${formatShortDate(new Date())}`;

    const rec = storage.getDaily(dateStamp());
    dailyBtn.classList.toggle('is-done', Boolean(rec));
    dailyMetaEl.hidden = !rec;
    dailyMetaEl.textContent = rec ? `✓ ${formatPreciseTime(rec.bestMs)}` : '';
    dailyBtn.title = rec
      ? `Daily challenge done today in ${formatPreciseTime(rec.bestMs)} (D)`
      : 'Daily challenge: same board for everyone today (D)';
  }

  function updateBestUI() {
    const mode = getMode();
    const board = getBoard();

    if (mode.id === 'daily') {
      bestLabelEl.textContent = 'TODAY';
      const rec = storage.getDaily(dateStamp());
      bestStatEl.textContent = rec ? formatPreciseTime(rec.bestMs) : '—';
      return;
    }

    bestLabelEl.textContent = 'BEST';
    const best = storage.getBest(bestKey(mode.id, board.id));
    if (!best) {
      bestStatEl.textContent = '—';
    } else if (best.won) {
      bestStatEl.textContent = formatPreciseTime(best.timeMs);
    } else {
      bestStatEl.textContent = `${best.found}/${board.total}`;
    }
  }

  function updateTelemetryUI() {
    progressStatEl.textContent = `${state.foundCount} / ${state.totalNumbers}`;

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
    const mode = getMode();
    const board = getBoard();

    state.boardStamp = dateStamp();
    // The daily board is shuffled from a seed built from the local date, so everyone gets the same layout
    const rng = mode.seeded
      ? mulberry32(hashString(`spin-game-daily:${state.boardStamp}`))
      : Math.random;

    state.sequence = buildSequence(mode.order, board.total);
    state.seqIndex = 0;
    state.target = state.sequence[0];
    state.totalNumbers = board.total;
    state.ringSpeeds = board.ringSpeeds.slice();
    state.ringAngles = board.ringCounts.map(() => 0);
    state.ringTimings = board.ringCounts.map(() => []);
    state.rings = [];
    state.hoveredCell = null;
    state.boardSpawnAt = performance.now();

    if (renderer.ringCount !== board.ringCounts.length) {
      renderer.setRingCount(board.ringCounts.length);
    }
    renderer.clearEffects();

    const tokens = shuffle(state.sequence.slice(), rng);
    let cursor = 0;
    board.ringCounts.forEach((count, ringIndex) => {
      const step = (Math.PI * 2) / count;
      const phaseOffset = -Math.PI / 2 + (ringIndex % 2 === 1 ? step * 0.5 : 0);
      const ringCells = [];

      for (let slot = 0; slot < count; slot++) {
        const token = tokens[cursor++];
        ringCells.push({
          value: token.value,
          color: token.color,
          key: targetKey(token),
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
    const board = getBoard();
    resultModal.hidden = true;

    state.status = startImmediately ? 'playing' : 'idle';
    state.foundCount = 0;
    state.totalClicks = 0;
    state.wrongClicks = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.clockMs = initialClockMs(mode, board);
    state.activePlayMs = 0;
    state.penaltyMs = 0;
    state.speedMult = mode.baseSpeedMult;
    state.targetSpeedMult = mode.baseSpeedMult;
    state.lastHitAt = performance.now();
    state.targetPopAt = startImmediately ? performance.now() : 0;

    generateBoard();
    updateTimerUI();
    updateTelemetryUI();
    updateControlsUI();
    updateDailyUI();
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

  function switchMode(nextMode) {
    if (!MODES[nextMode] || nextMode === state.modeId) return;
    sfx.playUIClick();
    state.modeId = nextMode;
    if (nextMode !== 'daily') storage.set('lastMode', nextMode);
    updateModeUI();
    resetState(false);
  }

  function toggleDaily() {
    switchMode(state.modeId === 'daily' ? savedRegularMode() : 'daily');
  }

  function switchBoard(nextBoard) {
    if (!BOARDS[nextBoard] || getMode().fixedBoard || nextBoard === state.boardId) return;
    sfx.playUIClick();
    state.boardId = nextBoard;
    storage.set('board', nextBoard);
    updateModeUI();
    resetState(false);
  }

  function openStats() {
    sfx.playUIClick();
    if (state.status === 'playing') {
      togglePause();
    }
    stats.open(state.modeId, getBoard().id);
  }

  // --- Analytics & Post-Game Modal ---
  function computeGrade(won, completionMs, accuracy, mode, board) {
    if (!won) return { label: 'TIME', tone: 'lose' };
    if (mode.id === 'zen') return { label: 'ZEN', tone: 'zen' };
    // Thresholds were tuned on the 60-number board; scale them to board size and mode difficulty
    const scale = (board.total / 60) * (mode.gradeScale || 1);
    if (completionMs <= 38_000 * scale && accuracy >= 95) return { label: 'S+', tone: 'gold' };
    if (completionMs <= 46_000 * scale && accuracy >= 90) return { label: 'S', tone: 'gold' };
    if (completionMs <= 55_000 * scale && accuracy >= 82) return { label: 'A', tone: 'win' };
    return { label: 'B', tone: 'win' };
  }

  function buildSpecialistInsight(ringAvgs, accuracy, won, foundCount) {
    if (foundCount < 5) {
      return 'Anchor your gaze gently on the red center number and let your peripheral vision spot digits across the rings.';
    }

    // Compare the innermost and outermost ~40% of rings
    const n = ringAvgs.length;
    const k = Math.max(1, Math.floor(n * 0.4));
    const innerVals = ringAvgs.slice(0, k).filter((v) => v !== null);
    const outerVals = ringAvgs.slice(n - k).filter((v) => v !== null);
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
    return `Consistent scanning cadence across all ${n} rings — try Adaptive Flow mode to push peripheral speed further.`;
  }

  function ringLabel(idx, count) {
    if (idx === 0) return 'R1 Inner';
    if (idx === count - 1) return `R${count} Outer`;
    return `Ring ${idx + 1}`;
  }

  function openResultModal(won) {
    const mode = getMode();
    const board = getBoard();

    // Real time taken plus miss penalties. (Flow's +2s streak bonuses extend the countdown
    // but must not shorten the recorded time.)
    const completionMs = state.activePlayMs + state.penaltyMs;

    const accuracy = state.totalClicks > 0
      ? Math.round((state.foundCount / state.totalClicks) * 100)
      : 100;

    const paceMs = state.foundCount > 0 ? state.activePlayMs / state.foundCount : null;
    const grade = computeGrade(won, completionMs, accuracy, mode, board);

    const isNewBest = storage.recordSession({
      mode: mode.id,
      board: board.id,
      day: state.boardStamp,
      won,
      timeMs: completionMs,
      found: state.foundCount,
      total: board.total,
      accuracy,
      bestStreak: state.bestStreak,
      paceMs: paceMs !== null ? Math.round(paceMs) : null,
      grade: grade.label,
    });
    updateBestUI();
    updateDailyUI();

    resultGradeEl.textContent = grade.label;
    resultGradeEl.className = `grade-badge grade-badge--${grade.tone}`;

    if (won) {
      if (mode.id === 'daily') {
        resultTitleEl.textContent = 'Daily Complete!';
        resultSubtitleEl.textContent = `Today's board (${formatShortDate(stampToDate(state.boardStamp))}) cleared. Come back tomorrow for a new one.`;
      } else {
        resultTitleEl.textContent = mode.id === 'zen' ? 'Session Complete' : 'You Win!';
        resultSubtitleEl.textContent = `All ${board.total} numbers cleared · ${mode.label} mode · ${board.name} board.`;
      }
      resultPrimaryLabel.textContent = 'Completion Time';
      resultPrimaryValue.textContent = formatPreciseTime(completionMs);
    } else {
      resultTitleEl.textContent = "Time's Up!";
      resultSubtitleEl.textContent = `You reached ${state.foundCount} of ${board.total} · ${mode.label} mode · ${board.name} board.`;
      resultPrimaryLabel.textContent = 'Numbers Found';
      resultPrimaryValue.textContent = `${state.foundCount} / ${board.total}`;
    }

    resultNewBestEl.textContent = mode.id === 'daily' ? "TODAY'S BEST" : 'NEW BEST';
    resultNewBestEl.hidden = !isNewBest;
    resultAccuracyEl.textContent = `${accuracy}%`;
    resultStreakEl.textContent = String(state.bestStreak);
    resultPaceEl.textContent = paceMs !== null ? `${(paceMs / 1000).toFixed(2)}s` : '—';

    // Per-ring peripheral reaction-time breakdown bars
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
      label.textContent = ringLabel(idx, ringAvgs.length);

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

    if (dist < centerR || dist > outerR || !state.rings.length) {
      return null;
    }

    const ringIndex = Math.min(state.rings.length - 1, Math.max(0, Math.floor((dist - centerR) / dr)));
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

    if (cell.key === targetKey(state.target)) {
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
          state.foundCount < state.totalNumbers
        ) {
          state.clockMs += mode.streakBonusMs;
          showTimerToast(`+${mode.streakBonusMs / 1000}s FLOW`, 'bonus');
          sfx.playFlowBonus();
          renderer.spawnFlowPulse(now);
        } else {
          sfx.playCorrect(state.streak);
        }
      } else {
        sfx.playCorrect(state.streak);
      }

      renderer.spawnHitEffect(cell, state.ringAngles, now, state.streak);

      if (state.foundCount >= state.totalNumbers) {
        endGameWin();
      } else {
        state.seqIndex += 1;
        state.target = state.sequence[state.seqIndex];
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
        state.penaltyMs += mode.penaltyMs;
        const secs = mode.penaltyMs / 1000;
        if (mode.timerType === 'countdown') {
          state.clockMs = Math.max(0, state.clockMs - mode.penaltyMs);
          showTimerToast(`-${secs}s`, 'penalty');
        } else if (mode.timerType === 'stopwatch') {
          state.clockMs += mode.penaltyMs;
          showTimerToast(`+${secs}s`, 'penalty');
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
        state.ringAngles[i] = (state.ringAngles[i] + state.ringSpeeds[i] * mult * dtSec) % (Math.PI * 2);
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
    tab.addEventListener('click', () => switchMode(tab.dataset.mode));
  });

  boardBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchBoard(btn.dataset.board));
  });

  dailyBtn.addEventListener('click', toggleDaily);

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

  statsBtn.addEventListener('click', openStats);
  soundBtn.addEventListener('click', toggleMute);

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
      if (stats.isOpen()) {
        stats.close();
        return;
      }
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

    if (!guideModal.hidden || !resultModal.hidden || stats.isOpen()) return;

    const key = e.key.toLowerCase();
    if (e.code === 'Space') {
      e.preventDefault();
      if (state.status === 'idle') {
        sfx.playUIClick();
        beginPlayingCurrentBoard();
      } else if (state.status === 'playing' || state.status === 'paused') {
        togglePause();
      }
    } else if (key === 'r') {
      sfx.playUIClick();
      resetState(true);
    } else if (key === 't') {
      applyTheme(state.themeId === 'midnight' ? 'daylight' : 'midnight');
    } else if (key === 'm') {
      toggleMute();
    } else if (key === 's') {
      openStats();
    } else if (key === 'd') {
      toggleDaily();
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
    updateModeIndicator();
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(updateModeIndicator);
  }

  // --- Boot ---
  rotateToggle.checked = state.rotateEnabled;
  applyTheme(state.themeId, true);
  applySoundUI();
  renderer.resize();
  updateModeUI();
  resetState(false);
  requestAnimationFrame(tick);
})();
