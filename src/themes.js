window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  const THEMES = {
    midnight: {
      id: 'midnight',
      boardGlow: 'rgba(2, 8, 22, 0.56)',
      ringFills: ['#242E58', '#1D274D', '#172042', '#121B38', '#0D1530', '#0A112A'],
      ringStroke: 'rgba(166, 206, 255, 0.27)',
      centerRingStroke: 'rgba(196, 224, 255, 0.42)',
      centerGradInner: '#3E4A82',
      centerGradOuter: '#2A3360',
      fixationRing: 'rgba(186, 218, 255, 0.34)',
      numberText: '#F4F7FC',
      numberDimmed: 'rgba(148, 178, 220, 0.17)',
      hoverHalo: 'rgba(140, 194, 255, 0.15)',
      targetText: '#FF4646',
      targetGlow: 'rgba(255, 70, 70, 0.34)',
      winCheck: '#34D399',
      winGlow: 'rgba(52, 211, 153, 0.42)',
      hitText: '#34D399',
      hitHalo: 'rgba(52, 211, 153, 0.34)',
      hitRipple: 'rgba(52, 211, 153, 0.72)',
      hitParticle: '#6EE7B7',
      wrongText: '#FB7185',
      wrongHalo: 'rgba(244, 63, 94, 0.36)',
      wrongRipple: 'rgba(251, 113, 133, 0.72)',
      progressTrack: 'rgba(166, 206, 255, 0.12)',
      progressStart: '#60A5FA',
      progressEnd: '#34D399',
      flowAura: 'rgba(251, 191, 36, 0.26)',
      flowArc: '#FBBF24',
      duoRed: '#FF6B6B',
      duoBlackGlow: 'rgba(186, 218, 255, 0.28)',
    },
    daylight: {
      id: 'daylight',
      boardGlow: 'rgba(42, 35, 25, 0.12)',
      ringFills: ['#E9E6DE', '#EFECE5', '#F3F1EB', '#F7F5F0', '#FBF9F5', '#FDFCF9'],
      ringStroke: 'rgba(72, 82, 104, 0.18)',
      centerRingStroke: 'rgba(72, 82, 104, 0.30)',
      centerGradInner: '#E8ECF5',
      centerGradOuter: '#D8DFEE',
      fixationRing: 'rgba(72, 88, 128, 0.24)',
      numberText: '#1C2436',
      numberDimmed: 'rgba(100, 110, 130, 0.22)',
      hoverHalo: 'rgba(59, 130, 246, 0.11)',
      targetText: '#DC2626',
      targetGlow: 'rgba(220, 38, 38, 0.18)',
      winCheck: '#059669',
      winGlow: 'rgba(5, 150, 105, 0.24)',
      hitText: '#059669',
      hitHalo: 'rgba(16, 185, 129, 0.22)',
      hitRipple: 'rgba(16, 185, 129, 0.58)',
      hitParticle: '#10B981',
      wrongText: '#E11D48',
      wrongHalo: 'rgba(225, 29, 72, 0.20)',
      wrongRipple: 'rgba(225, 29, 72, 0.52)',
      progressTrack: 'rgba(72, 82, 104, 0.10)',
      progressStart: '#2563EB',
      progressEnd: '#059669',
      flowAura: 'rgba(217, 119, 6, 0.18)',
      flowArc: '#D97706',
      duoRed: '#D12C2C',
      duoBlackGlow: 'rgba(28, 36, 54, 0.14)',
    },
  };

  // Board sizes. Ring counts grow ~3 per ring so numbers stay evenly spaced.
  const RING_SPEEDS = [0.22, -0.175, 0.14, -0.112, 0.092, -0.074];

  const BOARDS = {
    small: {
      id: 'small',
      label: '25',
      name: 'Small',
      ringCounts: [5, 8, 12],
    },
    standard: {
      id: 'standard',
      label: '60',
      name: 'Standard',
      ringCounts: [6, 9, 12, 15, 18],
    },
    large: {
      id: 'large',
      label: '80',
      name: 'Large',
      ringCounts: [6, 9, 12, 15, 18, 20],
    },
  };

  Object.values(BOARDS).forEach((board) => {
    board.total = board.ringCounts.reduce((a, b) => a + b, 0);
    board.ringSpeeds = RING_SPEEDS.slice(0, board.ringCounts.length);
  });

  // Game modes.
  // timerType: 'countdown' (secondsPerNumber x board size), 'stopwatch', or 'zen'
  // order: 'asc' (1 -> N), 'desc' (N -> 1), or 'duo' (black ascending / red descending, alternating)
  const MODES = {
    classic: {
      id: 'classic',
      label: 'Classic',
      timerType: 'countdown',
      secondsPerNumber: 1,
      penaltyMs: 2_000,
      baseSpeedMult: 1.0,
      adaptive: false,
      streakBonusEvery: 0,
      streakBonusMs: 0,
      order: 'asc',
      gradeScale: 1,
      describe: (board) => `${board.total}s countdown · -2s miss penalty`,
    },
    sprint: {
      id: 'sprint',
      label: 'Sprint',
      timerType: 'stopwatch',
      secondsPerNumber: 0,
      penaltyMs: 2_000,
      baseSpeedMult: 1.0,
      adaptive: false,
      streakBonusEvery: 0,
      streakBonusMs: 0,
      order: 'asc',
      gradeScale: 1,
      describe: () => 'No timeout · beat your best time (+2s miss)',
    },
    zen: {
      id: 'zen',
      label: 'Zen',
      timerType: 'zen',
      secondsPerNumber: 0,
      penaltyMs: 0,
      baseSpeedMult: 0.62,
      adaptive: false,
      streakBonusEvery: 0,
      streakBonusMs: 0,
      order: 'asc',
      gradeScale: 1,
      describe: () => 'Calm practice · no penalties · pure focus',
    },
    flow: {
      id: 'flow',
      label: 'Flow',
      timerType: 'countdown',
      secondsPerNumber: 1,
      penaltyMs: 2_000,
      baseSpeedMult: 0.85,
      adaptive: true,
      streakBonusEvery: 10,
      streakBonusMs: 2_000,
      order: 'asc',
      gradeScale: 1,
      describe: (board) => `${board.total}s · adaptive speed · +2s every 10 streak`,
    },
    reverse: {
      id: 'reverse',
      label: 'Reverse',
      timerType: 'countdown',
      secondsPerNumber: 1,
      penaltyMs: 2_000,
      baseSpeedMult: 1.0,
      adaptive: false,
      streakBonusEvery: 0,
      streakBonusMs: 0,
      order: 'desc',
      gradeScale: 1,
      describe: (board) => `Count down ${board.total} → 1 · ${board.total}s · -2s miss`,
    },
    duo: {
      id: 'duo',
      label: 'Red/Black',
      timerType: 'stopwatch',
      secondsPerNumber: 0,
      penaltyMs: 2_000,
      baseSpeedMult: 0.85,
      adaptive: false,
      streakBonusEvery: 0,
      streakBonusMs: 0,
      order: 'duo',
      gradeScale: 1.8,
      describe: (board) => {
        const black = Math.ceil(board.total / 2);
        const red = Math.floor(board.total / 2);
        return `Alternate black 1→${black} with red ${red}→1 · +2s miss`;
      },
    },
    daily: {
      id: 'daily',
      label: 'Daily',
      timerType: 'stopwatch',
      secondsPerNumber: 0,
      penaltyMs: 2_000,
      baseSpeedMult: 1.0,
      adaptive: false,
      streakBonusEvery: 0,
      streakBonusMs: 0,
      order: 'asc',
      gradeScale: 1,
      seeded: true,
      fixedBoard: 'standard',
      describe: () => 'Same board for everyone today · stopwatch · +2s miss',
    },
  };

  // Display order for mode pickers (Daily has its own button in the game UI)
  const MODE_ORDER = ['classic', 'sprint', 'zen', 'flow', 'reverse', 'duo', 'daily'];

  window.Schulte.THEMES = THEMES;
  window.Schulte.MODES = MODES;
  window.Schulte.MODE_ORDER = MODE_ORDER;
  window.Schulte.BOARDS = BOARDS;
})();
