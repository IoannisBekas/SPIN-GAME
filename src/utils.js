window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatMMSS(ms, ceilMode = true) {
    const sec = Math.max(0, ceilMode ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${pad2(mins)}:${pad2(rem)}`;
  }

  function formatPreciseTime(ms) {
    const clamped = Math.max(0, ms);
    const tenthsTotal = Math.round(clamped / 100);
    const mins = Math.floor(tenthsTotal / 600);
    const secs = Math.floor((tenthsTotal % 600) / 10);
    const tenths = tenthsTotal % 10;
    return `${pad2(mins)}:${pad2(secs)}.${tenths}`;
  }

  // Local-calendar day stamp, e.g. "2026-12-18"
  function dateStamp(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function stampToDate(stamp) {
    return new Date(`${stamp}T00:00:00`);
  }

  // Whole days from stamp a to stamp b (rounding absorbs DST hour shifts)
  function daysBetween(a, b) {
    return Math.round((stampToDate(b) - stampToDate(a)) / 86_400_000);
  }

  function shiftStamp(stamp, days) {
    const d = stampToDate(stamp);
    d.setDate(d.getDate() + days);
    return dateStamp(d);
  }

  function formatShortDate(d) {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function formatDateTime(ts) {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // FNV-1a 32-bit string hash, used to seed the daily board
  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Small deterministic PRNG: same seed, same sequence on every device
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng = Math.random) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  window.Schulte.util = {
    formatMMSS,
    formatPreciseTime,
    dateStamp,
    stampToDate,
    daysBetween,
    shiftStamp,
    formatShortDate,
    formatDateTime,
    hashString,
    mulberry32,
    shuffle,
  };
})();
