window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  const { dateStamp, daysBetween, shiftStamp } = window.Schulte.util;

  const STORAGE_KEY = 'schulte_studio_v1';
  const HISTORY_LIMIT = 500;

  const DEFAULT_DATA = {
    theme: 'midnight',
    muted: false,
    rotateEnabled: true,
    lastMode: 'classic',
    board: 'standard',
    // Personal bests keyed by bestKey(mode, board):
    // { won: bool, timeMs: number, found: number, accuracy: number, bestStreak: number }
    bests: {},
    // Finished runs, oldest first:
    // { at, mode, board, won, timeMs, found, total, accuracy, bestStreak, paceMs, grade }
    history: [],
    // Daily challenge results by local day: { 'YYYY-MM-DD': { bestMs, accuracy, completions } }
    daily: {},
    sessionsPlayed: 0,
    totalFound: 0,
    dailyStreak: 0,
    lastPlayedDate: null,
  };

  // The standard board keeps the plain mode id so bests saved before board sizes existed still count.
  function bestKey(modeId, boardId) {
    return boardId === 'standard' ? modeId : `${modeId}:${boardId}`;
  }

  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_DATA),
        ...parsed,
        bests: isPlainObject(parsed.bests) ? { ...parsed.bests } : {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
        daily: isPlainObject(parsed.daily) ? parsed.daily : {},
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

    static bestKey(modeId, boardId) {
      return bestKey(modeId, boardId);
    }

    get(key) {
      return this.data[key];
    }

    set(key, value) {
      this.data[key] = value;
      saveData(this.data);
    }

    getBest(key) {
      return this.data.bests[key] || null;
    }

    getHistory() {
      return this.data.history;
    }

    getDaily(stamp) {
      const rec = this.data.daily[stamp];
      return rec && typeof rec.bestMs === 'number' ? rec : null;
    }

    getDailyCount() {
      return Object.keys(this.data.daily).filter((k) => this.getDaily(k)).length;
    }

    // Consecutive days with a finished daily challenge, ending today (or yesterday if today is still open)
    getDailyStreak() {
      let cursor = dateStamp();
      if (!this.getDaily(cursor)) cursor = shiftStamp(cursor, -1);
      let streak = 0;
      while (this.getDaily(cursor)) {
        streak += 1;
        cursor = shiftStamp(cursor, -1);
      }
      return streak;
    }

    // Consecutive days played; drops to 0 once a whole day is missed
    getPlayStreak() {
      const last = this.data.lastPlayedDate;
      if (!last) return 0;
      return daysBetween(last, dateStamp()) <= 1 ? this.data.dailyStreak : 0;
    }

    /**
     * Save a finished run and return whether it set a new best.
     * For the daily challenge, "best" means today's best time.
     */
    recordSession(run) {
      const today = dateStamp();
      if (this.data.lastPlayedDate !== today) {
        if (this.data.lastPlayedDate) {
          const diffDays = daysBetween(this.data.lastPlayedDate, today);
          this.data.dailyStreak = diffDays === 1 ? this.data.dailyStreak + 1 : 1;
        } else {
          this.data.dailyStreak = 1;
        }
        this.data.lastPlayedDate = today;
      }
      this.data.sessionsPlayed += 1;
      this.data.totalFound += run.found;

      this.data.history.push({
        at: Date.now(),
        mode: run.mode,
        board: run.board,
        won: run.won,
        timeMs: Math.round(run.timeMs),
        found: run.found,
        total: run.total,
        accuracy: run.accuracy,
        bestStreak: run.bestStreak,
        paceMs: run.paceMs,
        grade: run.grade,
      });
      if (this.data.history.length > HISTORY_LIMIT) {
        this.data.history.splice(0, this.data.history.length - HISTORY_LIMIT);
      }

      let isNewBest = false;

      if (run.mode === 'daily') {
        if (run.won) {
          const stamp = run.day || today;
          const prev = this.data.daily[stamp] || { bestMs: null, accuracy: null, completions: 0 };
          prev.completions = (prev.completions || 0) + 1;
          if (typeof prev.bestMs !== 'number' || run.timeMs < prev.bestMs) {
            prev.bestMs = Math.round(run.timeMs);
            prev.accuracy = run.accuracy;
            isNewBest = true;
          }
          this.data.daily[stamp] = prev;
        }
        saveData(this.data);
        return isNewBest;
      }

      const key = bestKey(run.mode, run.board);
      const prevBest = this.data.bests[key];

      if (!prevBest) {
        isNewBest = run.found > 0;
      } else if (run.won && !prevBest.won) {
        isNewBest = true;
      } else if (run.won && prevBest.won) {
        isNewBest = run.timeMs < prevBest.timeMs;
      } else if (!run.won && !prevBest.won) {
        isNewBest = run.found > prevBest.found;
      }

      if (isNewBest) {
        this.data.bests[key] = {
          won: run.won,
          timeMs: Math.round(run.timeMs),
          found: run.found,
          accuracy: run.accuracy,
          bestStreak: run.bestStreak,
        };
      }

      saveData(this.data);
      return isNewBest;
    }
  }

  window.Schulte.StorageManager = StorageManager;
})();
