window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  const STORAGE_KEY = 'schulte_studio_v1';

  const DEFAULT_DATA = {
    theme: 'midnight',
    muted: false,
    rotateEnabled: true,
    lastMode: 'classic',
    bests: {
      classic: null, // { won: bool, timeMs: number, found: number, accuracy: number }
      sprint: null,  // { won: true, timeMs: number, accuracy: number }
      zen: null,     // { won: true, timeMs: number, accuracy: number }
      flow: null,    // { won: bool, timeMs: number, found: number, bestStreak: number }
    },
    sessionsPlayed: 0,
    dailyStreak: 0,
    lastPlayedDate: null,
  };

  function todayStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_DATA),
        ...parsed,
        bests: {
          ...DEFAULT_DATA.bests,
          ...(parsed.bests || {}),
        },
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  function saveData(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore private-mode storage quota failures
    }
  }

  class StorageManager {
    constructor() {
      this.data = loadData();
    }

    get(key) {
      return this.data[key];
    }

    set(key, value) {
      this.data[key] = value;
      saveData(this.data);
    }

    getBest(modeId) {
      return this.data.bests[modeId] || null;
    }

    recordSession(modeId, result) {
      // Update daily streak
      const today = todayStamp();
      if (this.data.lastPlayedDate !== today) {
        if (this.data.lastPlayedDate) {
          const prev = new Date(this.data.lastPlayedDate + 'T00:00:00');
          const curr = new Date(today + 'T00:00:00');
          const diffDays = Math.round((curr - prev) / 86_400_000);
          this.data.dailyStreak = diffDays === 1 ? this.data.dailyStreak + 1 : 1;
        } else {
          this.data.dailyStreak = 1;
        }
        this.data.lastPlayedDate = today;
      }
      this.data.sessionsPlayed += 1;

      const prevBest = this.data.bests[modeId];
      let isNewBest = false;

      if (!prevBest) {
        isNewBest = result.found > 0;
      } else if (result.won && !prevBest.won) {
        isNewBest = true;
      } else if (result.won && prevBest.won) {
        isNewBest = result.timeMs < prevBest.timeMs;
      } else if (!result.won && !prevBest.won) {
        isNewBest = result.found > prevBest.found;
      }

      if (isNewBest) {
        this.data.bests[modeId] = {
          won: result.won,
          timeMs: result.timeMs,
          found: result.found,
          accuracy: result.accuracy,
          bestStreak: result.bestStreak,
        };
      }

      saveData(this.data);
      return isNewBest;
    }
  }

  window.Schulte.StorageManager = StorageManager;
})();
