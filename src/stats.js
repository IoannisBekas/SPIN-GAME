window.Schulte = window.Schulte || {};

(() => {
  'use strict';

  const { MODES, MODE_ORDER, BOARDS, util } = window.Schulte;
  const { formatPreciseTime, dateStamp, shiftStamp, stampToDate, formatShortDate, formatDateTime } = util;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const CHART_RUNS = 30;
  const LIST_RUNS = 10;
  const STRIP_DAYS = 14;
  const CHART_HEIGHT = 168;

  const GRADE_TONES = { 'S+': 'gold', S: 'gold', A: 'win', B: 'win', ZEN: 'zen', TIME: 'lose' };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    return node;
  }

  // Round tick step to 1 / 2 / 2.5 / 5 x 10^n
  function niceStep(range, targetTicks) {
    const raw = range / targetTicks;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const norm = raw / mag;
    const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return step * mag;
  }

  function stepDecimals(step) {
    if (step >= 1) return 0;
    return Math.abs(step * 10 - Math.round(step * 10)) < 1e-9 ? 1 : 2;
  }

  function runResultText(run) {
    return run.won ? formatPreciseTime(run.timeMs) : `${run.found} / ${run.total}`;
  }

  class StatsView {
    constructor({ storage, sfx }) {
      this.storage = storage;
      this.sfx = sfx;

      this.modal = document.getElementById('stats-modal');
      this.summaryEl = document.getElementById('stats-summary');
      this.dailyStripEl = document.getElementById('stats-daily-strip');
      this.dailyAxisEl = document.getElementById('stats-daily-axis');
      this.dailyCaptionEl = document.getElementById('stats-daily-caption');
      this.modeChipsEl = document.getElementById('stats-mode-chips');
      this.boardChipsEl = document.getElementById('stats-board-chips');
      this.chartEl = document.getElementById('stats-chart');
      this.chartSummaryEl = document.getElementById('stats-chart-summary');
      this.runsEl = document.getElementById('stats-runs');
      this.runsCaptionEl = document.getElementById('stats-runs-caption');
      this.closeBtn = document.getElementById('close-stats-btn');
      this.closeX = document.getElementById('close-stats-x');

      this.filter = { mode: 'classic', board: 'standard' };
      this.chart = null;

      const close = () => {
        this.sfx.playUIClick();
        this.close();
      };
      this.closeBtn.addEventListener('click', close);
      this.closeX.addEventListener('click', close);
      this.modal.addEventListener('click', (e) => {
        if (e.target === this.modal) this.close();
      });
      window.addEventListener('resize', () => {
        if (this.isOpen()) this.renderChart();
      });
    }

    isOpen() {
      return !this.modal.hidden;
    }

    open(modeId, boardId) {
      const mode = MODES[modeId] || MODES.classic;
      this.filter = { mode: mode.id, board: mode.fixedBoard || boardId };
      this.modal.hidden = false;
      this.render();
      this.closeX.focus();
    }

    close() {
      this.modal.hidden = true;
    }

    render() {
      this.renderSummary();
      this.renderDaily();
      this.renderFilters();
      this.renderChart();
      this.renderRuns();
    }

    // --- Summary tiles ---
    renderSummary() {
      const s = this.storage;
      const tiles = [
        ['Sessions', s.get('sessionsPlayed') || 0],
        ['Day streak', s.getPlayStreak()],
        ['Numbers found', s.get('totalFound') || 0],
        ['Dailies done', s.getDailyCount()],
      ];
      this.summaryEl.textContent = '';
      tiles.forEach(([label, value]) => {
        const tile = el('div', 'metric-tile');
        tile.append(el('span', 'metric-label', label), el('span', 'metric-value', value.toLocaleString()));
        this.summaryEl.appendChild(tile);
      });
    }

    // --- Daily challenge strip (last 14 days) ---
    renderDaily() {
      const today = dateStamp();
      this.dailyStripEl.textContent = '';
      for (let i = STRIP_DAYS - 1; i >= 0; i--) {
        const stamp = shiftStamp(today, -i);
        const rec = this.storage.getDaily(stamp);
        const cell = el('span', 'daily-cell');
        cell.classList.toggle('is-done', Boolean(rec));
        cell.classList.toggle('is-today', i === 0);
        const label = `${formatShortDate(stampToDate(stamp))}: ${rec ? `done in ${formatPreciseTime(rec.bestMs)}` : 'not done'}`;
        cell.setAttribute('role', 'img');
        cell.setAttribute('aria-label', label);
        cell.title = label;
        this.dailyStripEl.appendChild(cell);
      }

      this.dailyAxisEl.textContent = '';
      this.dailyAxisEl.append(
        el('span', '', formatShortDate(stampToDate(shiftStamp(today, -(STRIP_DAYS - 1))))),
        el('span', '', 'Today')
      );

      const streak = this.storage.getDailyStreak();
      this.dailyCaptionEl.textContent = `STREAK ${streak} ${streak === 1 ? 'DAY' : 'DAYS'}`;
    }

    // --- Mode / board filter chips ---
    renderFilters() {
      this.modeChipsEl.textContent = '';
      MODE_ORDER.forEach((id) => {
        const chip = el('button', 'chip', MODES[id].label);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(this.filter.mode === id));
        chip.addEventListener('click', () => {
          if (this.filter.mode === id) return;
          this.sfx.playUIClick();
          this.filter.mode = id;
          if (MODES[id].fixedBoard) this.filter.board = MODES[id].fixedBoard;
          this.renderFilters();
          this.renderChart();
          this.renderRuns();
        });
        this.modeChipsEl.appendChild(chip);
      });

      this.boardChipsEl.textContent = '';
      const locked = Boolean(MODES[this.filter.mode].fixedBoard);
      Object.values(BOARDS).forEach((board) => {
        const chip = el('button', 'chip', `${board.label} numbers`);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(this.filter.board === board.id));
        chip.disabled = locked && this.filter.board !== board.id;
        chip.addEventListener('click', () => {
          if (this.filter.board === board.id || locked) return;
          this.sfx.playUIClick();
          this.filter.board = board.id;
          this.renderFilters();
          this.renderChart();
          this.renderRuns();
        });
        this.boardChipsEl.appendChild(chip);
      });
    }

    getRuns() {
      const { mode, board } = this.filter;
      return this.storage.getHistory().filter((r) => r.mode === mode && r.board === board);
    }

    // --- Pace trend line chart (seconds per number, lower is better) ---
    renderChart() {
      const mode = MODES[this.filter.mode];
      const board = BOARDS[this.filter.board];
      const allRuns = this.getRuns();
      const runs = allRuns.filter((r) => typeof r.paceMs === 'number' && r.found > 0).slice(-CHART_RUNS);

      this.chartEl.textContent = '';
      this.chart = null;
      this.renderChartSummary(allRuns);

      if (runs.length < 2) {
        const msg = runs.length === 0
          ? `No ${mode.label} runs on the ${board.total}-number board yet.`
          : 'One run so far. Play another to see your trend.';
        this.chartEl.appendChild(el('p', 'chart-empty', msg));
        return;
      }

      const width = Math.max(260, this.chartEl.clientWidth || 360);
      const height = CHART_HEIGHT;
      const pad = { l: 40, r: 12, t: 20, b: 24 };
      const plotW = width - pad.l - pad.r;
      const plotH = height - pad.t - pad.b;

      const vals = runs.map((r) => r.paceMs / 1000);
      let lo = Math.min(...vals);
      let hi = Math.max(...vals);
      if (hi - lo < 0.1) {
        lo -= 0.05;
        hi += 0.05;
      }
      const step = niceStep(hi - lo, 3);
      const yMin = Math.max(0, Math.floor(lo / step) * step);
      const yMax = Math.ceil(hi / step) * step;
      const decimals = stepDecimals(step);

      const xAt = (i) => pad.l + (runs.length === 1 ? plotW / 2 : (i / (runs.length - 1)) * plotW);
      const yAt = (v) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * plotH;

      const bestVal = Math.min(...vals);
      const bestIdx = vals.lastIndexOf(bestVal);
      const lastIdx = vals.length - 1;
      const lastVal = vals[lastIdx];

      const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${height}`,
        width,
        height,
        role: 'img',
        tabindex: 0,
        'aria-label': `Pace over your last ${runs.length} ${mode.label} runs: best ${bestVal.toFixed(2)} seconds per number, latest ${lastVal.toFixed(2)}. Use left and right arrow keys to step through runs.`,
      });

      // Gridlines + y ticks
      for (let v = yMin; v <= yMax + 1e-9; v += step) {
        const y = Math.round(yAt(v)) + 0.5;
        svg.appendChild(svgEl('line', { class: 'chart-grid', x1: pad.l, x2: width - pad.r, y1: y, y2: y }));
        const tick = svgEl('text', { class: 'chart-tick', x: pad.l - 8, y: y + 3.5, 'text-anchor': 'end' });
        tick.textContent = `${v.toFixed(decimals)}s`;
        svg.appendChild(tick);
      }

      // Area wash + line
      const pts = vals.map((v, i) => [xAt(i), yAt(v)]);
      const linePath = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      const baseY = height - pad.b;
      svg.appendChild(svgEl('path', {
        class: 'chart-area',
        d: `${linePath} L${pts[lastIdx][0].toFixed(1)},${baseY} L${pts[0][0].toFixed(1)},${baseY} Z`,
      }));

      // Best-pace reference line (under the data line)
      const bestY = yAt(bestVal);
      svg.appendChild(svgEl('line', { class: 'chart-ref', x1: pad.l, x2: width - pad.r, y1: bestY, y2: bestY }));

      svg.appendChild(svgEl('path', { class: 'chart-line', d: linePath }));

      const refLabel = svgEl('text', { class: 'chart-ref-label', x: width - pad.r, y: bestY + 13, 'text-anchor': 'end' });
      refLabel.textContent = `Best ${bestVal.toFixed(2)}s`;

      // Latest value labelled at the line end, unless it would collide with the best label
      const lastX = pts[lastIdx][0];
      const lastY = pts[lastIdx][1];
      if (bestIdx !== lastIdx && Math.abs(lastY - bestY) > 18) {
        const endLabel = svgEl('text', { class: 'chart-end-label', x: lastX - 8, y: lastY - 9, 'text-anchor': 'end' });
        endLabel.textContent = `${lastVal.toFixed(2)}s`;
        svg.appendChild(endLabel);
      }
      svg.appendChild(refLabel);

      // End dot (and best dot if it's elsewhere)
      if (bestIdx !== lastIdx) {
        svg.appendChild(svgEl('circle', { class: 'chart-dot', cx: pts[bestIdx][0], cy: pts[bestIdx][1], r: 4 }));
      }
      svg.appendChild(svgEl('circle', { class: 'chart-dot', cx: lastX, cy: lastY, r: 4 }));

      // X labels: oldest and newest run dates
      const first = svgEl('text', { class: 'chart-tick', x: pad.l, y: height - 6, 'text-anchor': 'start' });
      first.textContent = formatShortDate(new Date(runs[0].at));
      const last = svgEl('text', { class: 'chart-tick', x: width - pad.r, y: height - 6, 'text-anchor': 'end' });
      last.textContent = dateStamp(new Date(runs[lastIdx].at)) === dateStamp() ? 'Today' : formatShortDate(new Date(runs[lastIdx].at));
      svg.append(first, last);

      // Hover layer: crosshair snaps to the nearest run
      const crosshair = svgEl('line', { class: 'chart-crosshair', y1: pad.t - 6, y2: baseY, visibility: 'hidden' });
      const activeDot = svgEl('circle', { class: 'chart-dot chart-dot--active', r: 5, visibility: 'hidden' });
      const hit = svgEl('rect', { class: 'chart-hit', x: pad.l - 10, y: 0, width: plotW + 20, height });
      svg.append(crosshair, activeDot, hit);

      const tooltip = el('div', 'chart-tooltip');
      tooltip.hidden = true;
      tooltip.setAttribute('aria-hidden', 'true');

      this.chartEl.append(svg, tooltip);
      this.chart = { svg, runs, vals, pts, crosshair, activeDot, tooltip, width, activeIndex: -1 };

      const indexFromEvent = (e) => {
        const rect = svg.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * width;
        const rel = (x - pad.l) / plotW;
        return Math.max(0, Math.min(runs.length - 1, Math.round(rel * (runs.length - 1))));
      };

      hit.addEventListener('pointermove', (e) => this.showPoint(indexFromEvent(e)));
      hit.addEventListener('pointerdown', (e) => this.showPoint(indexFromEvent(e)));
      hit.addEventListener('pointerleave', () => this.hidePoint());
      svg.addEventListener('focus', () => this.showPoint(lastIdx));
      svg.addEventListener('blur', () => this.hidePoint());
      svg.addEventListener('keydown', (e) => {
        if (!this.chart) return;
        let i = this.chart.activeIndex < 0 ? lastIdx : this.chart.activeIndex;
        if (e.key === 'ArrowLeft') i -= 1;
        else if (e.key === 'ArrowRight') i += 1;
        else if (e.key === 'Home') i = 0;
        else if (e.key === 'End') i = lastIdx;
        else return;
        e.preventDefault();
        e.stopPropagation();
        this.showPoint(Math.max(0, Math.min(lastIdx, i)));
      });
    }

    showPoint(i) {
      const c = this.chart;
      if (!c) return;
      c.activeIndex = i;
      const [x, y] = c.pts[i];
      const run = c.runs[i];

      c.crosshair.setAttribute('x1', x);
      c.crosshair.setAttribute('x2', x);
      c.crosshair.setAttribute('visibility', 'visible');
      c.activeDot.setAttribute('cx', x);
      c.activeDot.setAttribute('cy', y);
      c.activeDot.setAttribute('visibility', 'visible');

      const tip = c.tooltip;
      tip.textContent = '';
      const valueLine = el('div', 'chart-tooltip-value');
      valueLine.append(el('span', 'chart-key'), el('strong', '', `${c.vals[i].toFixed(2)}s`), el('span', '', ' per number'));
      tip.append(
        valueLine,
        el('span', '', `${run.won ? 'Cleared in' : 'Reached'} ${runResultText(run)} · ${run.accuracy}% accuracy`),
        el('span', 'chart-tooltip-meta', `Run ${i + 1} of ${c.runs.length} · ${formatDateTime(run.at)}`)
      );
      tip.hidden = false;

      // Sit beside the crosshair (right side, flipping left near the edge) so the point stays visible
      const scale = c.svg.getBoundingClientRect().width / c.width || 1;
      const px = x * scale;
      const tipW = tip.offsetWidth;
      const boxW = this.chartEl.clientWidth;
      let left = px + 12;
      if (left + tipW > boxW) left = px - 12 - tipW;
      tip.style.left = `${Math.max(0, left)}px`;
    }

    hidePoint() {
      const c = this.chart;
      if (!c) return;
      c.activeIndex = -1;
      c.crosshair.setAttribute('visibility', 'hidden');
      c.activeDot.setAttribute('visibility', 'hidden');
      c.tooltip.hidden = true;
    }

    renderChartSummary(runs) {
      if (!runs.length) {
        this.chartSummaryEl.textContent = '';
        return;
      }
      const wins = runs.filter((r) => r.won);
      const parts = [];
      if (wins.length) {
        parts.push(`Best time ${formatPreciseTime(Math.min(...wins.map((r) => r.timeMs)))}`);
      } else {
        const bestFound = Math.max(...runs.map((r) => r.found));
        parts.push(`Most found ${bestFound} / ${runs[0].total}`);
      }
      parts.push(`${runs.length} ${runs.length === 1 ? 'run' : 'runs'}`);
      const avgAcc = Math.round(runs.reduce((a, r) => a + r.accuracy, 0) / runs.length);
      parts.push(`avg accuracy ${avgAcc}%`);
      this.chartSummaryEl.textContent = parts.join(' · ');
    }

    // --- Recent runs (the chart's data as a list) ---
    renderRuns() {
      const runs = this.getRuns();
      this.runsEl.textContent = '';
      this.runsCaptionEl.textContent = runs.length ? `LATEST ${Math.min(LIST_RUNS, runs.length)} OF ${runs.length}` : '';

      if (!runs.length) {
        this.runsEl.appendChild(el('li', 'run-empty', 'Finished runs will show up here.'));
        return;
      }

      runs.slice(-LIST_RUNS).reverse().forEach((run) => {
        const row = el('li', 'run-row');

        const tone = GRADE_TONES[run.grade] || 'win';
        const grade = el('span', `run-grade grade-badge--${tone}`, run.grade || '—');

        const main = el('span', 'run-main');
        main.append(el('strong', '', runResultText(run)), el('span', 'run-sub', formatDateTime(run.at)));

        const pace = el('span', 'run-stat');
        pace.append(
          document.createTextNode(typeof run.paceMs === 'number' ? `${(run.paceMs / 1000).toFixed(2)}s` : '—'),
          el('span', 'run-sub', 'pace')
        );

        const acc = el('span', 'run-stat');
        acc.append(document.createTextNode(`${run.accuracy}%`), el('span', 'run-sub', 'accuracy'));

        row.append(grade, main, pace, acc);
        this.runsEl.appendChild(row);
      });
    }
  }

  window.Schulte.StatsView = StatsView;
})();
