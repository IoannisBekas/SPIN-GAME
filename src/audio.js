window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  // Soothing C-major pentatonic frequencies spanning 2+ octaves (marimba/bell feel)
  const PENTATONIC = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.00, // G4
    440.00, // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.00, // A5
    1046.50, // C6
    1174.66, // D6
  ];

  class SoundEngine {
    constructor(initialMuted = false) {
      this.ctx = null;
      this.muted = initialMuted;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    isMuted() {
      return this.muted;
    }

    ensureContext() {
      if (this.muted) return null;
      try {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        return this.ctx;
      } catch {
        return null;
      }
    }

    vibrate(pattern) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(pattern);
        }
      } catch {
        // Ignore unsupported browsers
      }
    }

    playCorrect(streak = 1) {
      this.vibrate(10);
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      const noteIdx = Math.min(PENTATONIC.length - 1, Math.max(0, (streak - 1) % PENTATONIC.length));
      // Gently rise an octave step once streak crosses 12 for subtle euphoria
      const octaveBoost = streak > PENTATONIC.length ? 1.122 : 1.0;
      const freq = PENTATONIC[noteIdx] * octaveBoost;

      // Primary warm marimba-like sine fundamental
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.006, now + 0.05);

      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(0.145, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.26);

      // Gentle crystalline fifth/octave shimmer overtone
      const harmonic = audio.createOscillator();
      const harmGain = audio.createGain();
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, now);

      harmGain.gain.setValueAtTime(0.0005, now);
      harmGain.gain.linearRampToValueAtTime(0.032, now + 0.006);
      harmGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.11);

      harmonic.connect(harmGain);
      harmGain.connect(audio.destination);
      harmonic.start(now);
      harmonic.stop(now + 0.13);
    }

    playFlowBonus() {
      this.vibrate([12, 28, 16]);
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      const notes = [659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.055;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0008, start);
        gain.gain.linearRampToValueAtTime(0.09, start + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.32);

        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(start);
        osc.stop(start + 0.34);
      });
    }

    playWrong() {
      this.vibrate([22, 28, 22]);
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      // Soft muted ceramic knock (never harsh/jarring)
      const osc = audio.createOscillator();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(168, now);
      osc.frequency.exponentialRampToValueAtTime(98, now + 0.14);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.17, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    playUIClick() {
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.025);

      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }

    playWin() {
      this.vibrate([14, 38, 18, 38, 28]);
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      // Lush Monument-Valley major 9th arpeggio
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
      chord.forEach((freq, idx) => {
        const start = now + idx * 0.08;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0008, start);
        gain.gain.linearRampToValueAtTime(0.115, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.55);

        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(start);
        osc.stop(start + 0.58);
      });
    }

    playLose() {
      this.vibrate([30, 50, 30]);
      const audio = this.ensureContext();
      if (!audio) return;

      const now = audio.currentTime;
      const notes = [392.0, 329.63, 261.63];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.14;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0008, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.34);

        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    }
  }

  window.Schulte.SoundEngine = SoundEngine;
})();
