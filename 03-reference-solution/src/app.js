/*
 * Traffic Flow Lab — application controller (original work, MIT licensed).
 * Plain JS, no framework, no network. Everything the page needs is embedded in
 * src/engine.js, src/data.js and src/renderer.js.
 */
(function () {
  'use strict';

  var Engine = window.TrafficEngine;
  var Data = window.TrafficData;
  var Renderer = window.TrafficRenderer;
  var TABS = ['sim', 'basic', 'spacetime', 'verify'];
  var DEFAULT_LENGTH = Data.defaults.length;

  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function fmtInt(v) {
    if (!isFinite(v)) return '0';
    return Math.round(v).toLocaleString('en-US');
  }
  function fmtFixed(v, digits) {
    return isFinite(v) ? Number(v).toFixed(digits) : '0';
  }
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function now() {
    return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
  }

  var els = {};
  [
    'preset-note', 'preset-grid', 'vehicles', 'vehicles-out', 'density-out', 'density-vehkm-out',
    'vmax', 'vmax-out', 'vmax-kmh-out', 'p', 'p-out', 'seed', 'signal-enabled', 'cycle',
    'cycle-out', 'green', 'green-out', 'green-fraction', 'play-pause', 'step-once', 'reset-sim',
    'speed', 'copy-link', 'copy-status', 'sim-status', 'sim-time', 'ring-canvas', 'legend-max',
    'live-flow', 'live-speed', 'live-speed-sub', 'live-density', 'live-density-sub', 'live-delay',
    'live-stopped', 'signal-metrics', 'live-queue', 'live-sat', 'signal-off-note',
    'fd-chart', 'sweep-mode-ns', 'sweep-mode-rule184', 'sweep-reference', 'sweep-run',
    'sweep-csv', 'sweep-summary', 'sweep-tbody', 'st-density', 'st-density-out', 'st-steps',
    'st-signal', 'st-generate', 'st-png', 'st-canvas', 'st-status', 'verify-run',
    'verify-status', 'verify-summary', 'verify-tbody', 'tab-sim', 'tab-basic', 'tab-spacetime',
    'tab-verify', 'panel-sim', 'panel-basic', 'panel-spacetime', 'panel-verify'
  ].forEach(function (id) { els[id] = $(id); });

  var state = {
    sim: null,
    paused: false,
    stepsPerSecond: Data.ui.defaultStepsPerSecond,
    presetId: Data.ui.defaultPreset,
    tab: 'sim',
    accum: 0,
    dirty: true,
    hoverIndex: -1,
    lastTs: 0,
    lastMetricsAt: 0,
    lastAriaAt: -1e9,
    sweep: {
      mode: 'ns',
      rows: [],
      referenceRows: [],
      showReference: true,
      running: false,
      params: null,
      ranAt: null
    },
    spacetime: {
      density: Data.ui.spacetime.density,
      signal: !!Data.ui.spacetime.signal.enabled,
      steps: Data.ui.spacetime.steps,
      image: null,
      meta: null
    },
    verification: null,
    verifyBusy: false
  };

  var hashTimer = 0;
  var resizeTimer = 0;

  function findPreset(id) {
    for (var i = 0; i < Data.presets.length; i++) {
      if (Data.presets[i].id === id) return Data.presets[i];
    }
    return null;
  }

  function clampUiConfig(raw) {
    raw = raw || {};
    var vehicles = raw.vehicles != null ? Number(raw.vehicles)
      : Math.round((raw.density != null ? Number(raw.density) : Data.defaults.density) * DEFAULT_LENGTH);
    if (!isFinite(vehicles)) vehicles = Math.round(Data.defaults.density * DEFAULT_LENGTH);
    vehicles = clamp(Math.round(vehicles), 1, DEFAULT_LENGTH);
    var vmax = Number(raw.vmax);
    if (!isFinite(vmax)) vmax = Data.defaults.vmax;
    vmax = clamp(Math.round(vmax), 1, 6);
    var p = Number(raw.p);
    if (!isFinite(p)) p = Data.defaults.p;
    p = clamp(Math.round(p * 100) / 100, 0, 0.5);
    var seed = Number(raw.seed);
    if (!isFinite(seed)) seed = Data.defaults.seed;
    seed = Math.max(0, Math.floor(seed)) >>> 0;
    var sig = raw.signal || {};
    var cycle = Math.round((Number(sig.cycle) || 60) / 5) * 5;
    cycle = clamp(cycle, 20, 120);
    var green = Math.round((Number(sig.green) || 30) / 5) * 5;
    green = clamp(green, 5, cycle - 5);
    return {
      length: DEFAULT_LENGTH,
      vehicles: vehicles,
      vmax: vmax,
      p: p,
      seed: seed,
      signal: { enabled: !!sig.enabled, cycle: cycle, green: green }
    };
  }

  function presetConfig(preset) {
    return clampUiConfig({
      vehicles: Math.round(preset.density * DEFAULT_LENGTH),
      vmax: preset.vmax,
      p: preset.p,
      seed: preset.seed,
      signal: clone(preset.signal)
    });
  }

  function currentConfig() {
    var c = state.sim.cfg;
    return {
      length: c.length,
      vehicles: c.vehicles,
      vmax: c.vmax,
      p: c.p,
      seed: c.seed,
      signal: { enabled: c.signal.enabled, cycle: c.signal.cycle, green: c.signal.green }
    };
  }

  function matchesPreset(cfg, preset) {
    var p = presetConfig(preset);
    return cfg.vehicles === p.vehicles && cfg.vmax === p.vmax &&
      Math.abs(cfg.p - p.p) < 1e-9 && cfg.seed === p.seed &&
      cfg.signal.enabled === p.signal.enabled &&
      cfg.signal.cycle === p.signal.cycle && cfg.signal.green === p.signal.green;
  }

  function matchPresetId(cfg) {
    for (var i = 0; i < Data.presets.length; i++) {
      if (matchesPreset(cfg, Data.presets[i])) return Data.presets[i].id;
    }
    return null;
  }

  function renderPresets() {
    els['preset-grid'].innerHTML = '';
    Data.presets.forEach(function (preset) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'preset';
      button.dataset.presetId = preset.id;
      button.setAttribute('aria-pressed', 'false');
      var strong = document.createElement('strong');
      strong.textContent = preset.name;
      button.appendChild(strong);
      button.title = preset.name + ' · ρ ' + preset.density.toFixed(2) +
        ' · vmax ' + preset.vmax + ' · p ' + preset.p +
        (preset.signal.enabled ? ' · 信号 60/30' : '');
      button.setAttribute('aria-label', preset.name + '，密度 ' + preset.density.toFixed(2) +
        '，最大速度 ' + preset.vmax + ' 格每步，随机减速概率 ' + preset.p +
        (preset.signal.enabled ? '，启用信号灯' : ''));
      button.addEventListener('click', function () {
        applyPresetById(preset.id);
      });
      els['preset-grid'].appendChild(button);
    });
  }

  function syncControls() {
    var cfg = state.sim.cfg;
    var sig = cfg.signal;
    els.vehicles.value = String(cfg.vehicles);
    els['vehicles-out'].textContent = String(cfg.vehicles);
    els['density-out'].textContent = (cfg.vehicles / cfg.length).toFixed(3);
    els['density-vehkm-out'].textContent = (cfg.vehicles / cfg.length * 1000 / 6).toFixed(1);
    els.vmax.value = String(cfg.vmax);
    els['vmax-out'].textContent = cfg.vmax + ' 格/步';
    els['vmax-kmh-out'].textContent = (cfg.vmax * 21.6).toFixed(0) + ' km/h';
    els.p.value = String(cfg.p);
    els['p-out'].textContent = cfg.p.toFixed(2);
    els.seed.value = String(cfg.seed);
    els['signal-enabled'].checked = sig.enabled;
    els.cycle.value = String(sig.cycle);
    els['cycle-out'].textContent = sig.cycle + ' 步';
    els.green.max = String(Math.max(5, sig.cycle - 5));
    els.green.value = String(Math.min(sig.green, sig.cycle - 5));
    els['green-out'].textContent = sig.green + ' 步';
    els['green-fraction'].textContent = '绿信比 ' + Math.round((sig.green / sig.cycle) * 100) + '%';
    els.cycle.disabled = !sig.enabled;
    els.green.disabled = !sig.enabled;
    els['legend-max'].textContent = (cfg.vmax * 21.6).toFixed(0) + ' km/h';

    var buttons = els['preset-grid'].querySelectorAll('.preset');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(buttons[i].dataset.presetId === state.presetId));
    }
    var active = findPreset(state.presetId);
    els['preset-note'].textContent = active ? active.name + ' · ' + active.note : '自定义配置';
  }

  function applyConfig(rawCfg, options) {
    options = options || {};
    var cfg = clampUiConfig(rawCfg);
    var norm = Engine.normalizeConfig(cfg);
    state.sim = Engine.createSimulation(norm);
    state.presetId = options.presetId !== undefined ? options.presetId : (matchPresetId(cfg) || 'custom');
    state.accum = 0;
    state.dirty = true;
    state.hoverIndex = -1;
    syncControls();
    updateMetrics();
    if (state.tab === 'sim') renderRing();
    scheduleHashUpdate();
  }

  function applyPresetById(id) {
    var preset = findPreset(id);
    if (!preset) return false;
    applyConfig(presetConfig(preset), { presetId: preset.id });
    return true;
  }

  function scheduleHashUpdate() {
    if (hashTimer) return;
    hashTimer = window.setTimeout(function () {
      hashTimer = 0;
      updateHash();
    }, 130);
  }

  function updateHash() {
    if (hashTimer) {
      window.clearTimeout(hashTimer);
      hashTimer = 0;
    }
    var params = new URLSearchParams();
    var cfg = state.sim.cfg;
    params.set('n', String(cfg.vehicles));
    params.set('vmax', String(cfg.vmax));
    params.set('p', String(cfg.p));
    params.set('seed', String(cfg.seed));
    params.set('sig', cfg.signal.enabled ? '1' : '0');
    params.set('cycle', String(cfg.signal.cycle));
    params.set('green', String(cfg.signal.green));
    if (state.tab !== 'sim') params.set('tab', state.tab);
    try {
      window.history.replaceState(null, '', '#' + params.toString());
    } catch (err) {
      /* file:// in some browsers: hash update is a convenience, not required */
    }
  }

  // ------------------------------------------------------------------ metrics
  function updateMetrics() {
    if (!state.sim) return;
    var sim = state.sim;
    var cfg = sim.cfg;
    var snap = Engine.snapshot(sim, sim.stepIndex);
    var stopped = 0;
    for (var i = 0; i < sim.velocities.length; i++) {
      if (sim.velocities[i] === 0) stopped++;
    }
    els['live-flow'].textContent = fmtInt(snap.flowVehPerHour);
    els['live-speed'].textContent = fmtFixed(snap.meanSpeedKmh, 1);
    els['live-speed-sub'].textContent = fmtFixed(snap.meanSpeed, 2) + ' 格/步';
    els['live-density'].textContent = fmtFixed(snap.density * 1000 / 6, 1);
    els['live-density-sub'].textContent = 'N = ' + snap.vehicles + ' / ' + snap.length + ' · ρ = ' + snap.density.toFixed(3);
    els['live-delay'].textContent = fmtFixed(snap.delayPercent, 1);
    els['live-stopped'].textContent = String(stopped);
    els['sim-time'].textContent = 't = ' + fmtInt(sim.stepIndex) + ' 步';
    els['sim-status'].textContent = state.paused ? '已暂停' : '运行中';
    els['sim-status'].className = 'badge ' + (state.paused ? 'paused' : 'running');
    els['play-pause'].textContent = state.paused ? '继续' : '暂停';

    var signalOn = cfg.signal.enabled;
    els['signal-metrics'].hidden = !signalOn;
    els['signal-off-note'].hidden = signalOn;
    if (signalOn) {
      els['live-queue'].textContent = fmtFixed(snap.meanQueue, 2);
      var sat = snap.signal.greenSteps > 0
        ? (snap.signal.greenCrossings / snap.signal.greenSteps) * 3600
        : 0;
      els['live-sat'].textContent = fmtInt(sat);
    }
    els['legend-max'].textContent = (cfg.vmax * 21.6).toFixed(0) + ' km/h';

    var t = now();
    if (t - state.lastAriaAt > 420) {
      state.lastAriaAt = t;
      var phase = signalOn
        ? (Engine.signalPhase(cfg, sim.stepIndex) === 'green' ? '绿灯' : '红灯')
        : '信号关闭';
      els['ring-canvas'].setAttribute('aria-label',
        '环形道路仿真：第 ' + sim.stepIndex + ' 步，' + cfg.vehicles + ' 辆车，平均速度 ' +
        fmtFixed(snap.meanSpeedKmh, 1) + ' 公里每小时，平均延误 ' + fmtFixed(snap.delayPercent, 1) +
        '%，' + phase + '。');
    }
  }

  // ------------------------------------------------------------------ simulation rendering / loop
  function renderRing() {
    if (state.tab !== 'sim') {
      state.dirty = true;
      return;
    }
    if (!els['ring-canvas'].offsetWidth) return;
    var cfg = state.sim.cfg;
    Renderer.drawRing(els['ring-canvas'], {
      cfg: cfg,
      positions: state.sim.positions,
      velocities: state.sim.velocities,
      stepIndex: state.sim.stepIndex,
      phase: Engine.signalPhase(cfg, state.sim.stepIndex)
    });
    state.dirty = false;
  }

  function advance(n) {
    var steps = Math.max(0, Math.floor(n || 0));
    for (var i = 0; i < steps; i++) Engine.step(state.sim);
    if (steps > 0) state.dirty = true;
    return steps;
  }

  function togglePause() {
    state.paused = !state.paused;
    state.accum = 0;
    updateMetrics();
  }

  function stepOnce() {
    state.paused = true;
    state.accum = 0;
    advance(1);
    updateMetrics();
    renderRing();
  }

  function resetSim() {
    applyConfig(currentConfig(), { presetId: state.presetId });
  }

  function runSteps(n) {
    var steps = advance(n);
    updateMetrics();
    renderRing();
    return steps;
  }

  function tick(ts) {
    if (!state.lastTs) state.lastTs = ts;
    var dt = (ts - state.lastTs) / 1000;
    state.lastTs = ts;
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.35) dt = 0.35;

    if (state.tab === 'sim' && !state.paused) {
      state.accum += dt * state.stepsPerSecond;
      var steps = Math.floor(state.accum);
      state.accum -= steps;
      if (steps > 0) {
        if (steps > 80) steps = 80;
        advance(steps);
      }
      var t = now();
      if (t - state.lastMetricsAt > 95) {
        state.lastMetricsAt = t;
        updateMetrics();
      }
      if (state.dirty) renderRing();
    } else {
      state.accum = 0;
    }
    window.requestAnimationFrame(tick);
  }

  function setSpeed(value) {
    var n = Number(value);
    if (!isFinite(n)) return;
    state.stepsPerSecond = clamp(Math.round(n), 1, 60);
    state.accum = 0;
  }

  // ------------------------------------------------------------------ tabs
  function setTab(tab, options) {
    options = options || {};
    if (TABS.indexOf(tab) < 0) tab = 'sim';
    state.tab = tab;
    TABS.forEach(function (id) {
      var selected = id === tab;
      var button = els['tab-' + id];
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      els['panel-' + id].hidden = !selected;
    });
    if (!options.skipHash) scheduleHashUpdate();
    if (tab === 'sim') {
      updateMetrics();
      window.requestAnimationFrame(function () {
        renderRing();
      });
    } else if (tab === 'basic') {
      if (!state.sweep.rows.length && !state.sweep.running) {
        runSweepAsync(state.sweep.mode);
      } else {
        window.requestAnimationFrame(function () {
          renderSweepChart();
        });
      }
    } else if (tab === 'spacetime') {
      if (!state.spacetime.image) {
        generateSpacetime({
          density: state.spacetime.density,
          signal: state.spacetime.signal,
          steps: state.spacetime.steps
        });
      }
      window.requestAnimationFrame(function () {
        renderSpaceTime();
      });
    }
  }

  // ------------------------------------------------------------------ basic diagram
  function updateSweepButtons() {
    var busy = state.sweep.running;
    els['sweep-run'].disabled = busy;
    els['sweep-mode-ns'].disabled = busy;
    els['sweep-mode-rule184'].disabled = busy;
    els['sweep-csv'].disabled = busy || !state.sweep.rows.length;
    els['sweep-run'].textContent = busy ? '计算中…' : '运行扫描';
  }

  function runSweep(mode) {
    mode = mode === 'rule184' ? 'rule184' : 'ns';
    var cfg = Data.sweeps[mode];
    var result = Engine.sweep({
      length: cfg.length,
      vmax: cfg.vmax,
      p: cfg.p,
      seed: cfg.seed,
      densities: cfg.densities.slice(),
      warmup: cfg.warmup,
      measure: cfg.measure
    });
    state.sweep.mode = mode;
    state.sweep.params = cfg;
    state.sweep.rows = result.rows;
    state.sweep.referenceRows = mode === 'rule184' ? Data.calibration.rule184 : Data.calibration.ns;
    state.sweep.ranAt = new Date().toISOString();
    els['sweep-mode-ns'].setAttribute('aria-pressed', String(mode === 'ns'));
    els['sweep-mode-rule184'].setAttribute('aria-pressed', String(mode === 'rule184'));
    renderSweepSummary();
    renderSweepTable();
    renderSweepChart();
    updateSweepButtons();
    return result;
  }

  function runSweepAsync(mode) {
    if (state.sweep.running) return;
    state.sweep.running = true;
    updateSweepButtons();
    els['sweep-summary'].innerHTML = '<span class="chip">计算中：19 个密度点 × 1200 步…</span>';
    window.setTimeout(function () {
      try {
        runSweep(mode);
      } finally {
        state.sweep.running = false;
        updateSweepButtons();
      }
    }, 30);
  }

  function renderSweepSummary() {
    var rows = state.sweep.rows;
    if (!rows.length) {
      els['sweep-summary'].innerHTML = '<span class="chip">尚未运行扫描</span>';
      return;
    }
    var peak = rows[0];
    var identityMax = 0;
    rows.forEach(function (r) {
      if (r.flowPerStep > peak.flowPerStep) peak = r;
      identityMax = Math.max(identityMax, Math.abs(r.flowPerStep - r.density * r.meanSpeed));
    });
    var refMax = 0;
    var ref = state.sweep.referenceRows || [];
    if (ref.length === rows.length) {
      rows.forEach(function (r, i) {
        refMax = Math.max(refMax, Math.abs(r.flowPerStep - ref[i].flowPerStep));
      });
    } else if (state.sweep.mode === 'rule184') {
      rows.forEach(function (r) {
        refMax = Math.max(refMax, Math.abs(r.flowPerStep - Engine.rule184Flow(r.density)));
      });
    }
    var chips = [
      '峰值 <strong>' + fmtInt(peak.flowVehPerHour) + '</strong> 辆/小时 @ ρ=' + peak.density.toFixed(2),
      '峰值速度 <strong>' + fmtFixed(peak.meanSpeedKmh, 1) + '</strong> km/h',
      (state.sweep.mode === 'rule184' ? '与解析最大偏差 ' : '与参考最大偏差 ') +
        '<strong>' + fmtFixed(refMax, 6) + '</strong> 辆/步',
      'q = ρ·v̄ 残差 <strong>' + identityMax.toExponential(2) + '</strong>',
      '<strong>' + rows.length + '</strong> 点 · 预热 ' + state.sweep.params.warmup +
        ' / 测量 ' + state.sweep.params.measure
    ];
    els['sweep-summary'].innerHTML = chips.map(function (text) {
      return '<span class="chip">' + text + '</span>';
    }).join('');
  }

  function renderSweepTable() {
    var rows = state.sweep.rows;
    var ref = state.sweep.referenceRows || [];
    if (!rows.length) {
      els['sweep-tbody'].innerHTML = '<tr><td colspan="7">尚未运行扫描</td></tr>';
      return;
    }
    var peakIndex = 0;
    rows.forEach(function (r, i) {
      if (r.flowPerStep > rows[peakIndex].flowPerStep) peakIndex = i;
    });
    var html = rows.map(function (r, i) {
      var reference = ref[i];
      var refq = reference
        ? reference.flowVehPerHour
        : (r.analytic != null ? r.analytic * 3600 : null);
      return '<tr' + (i === peakIndex ? ' class="peak"' : '') + '>' +
        '<td>' + r.density.toFixed(2) + '</td>' +
        '<td>' + r.vehicles + '</td>' +
        '<td>' + fmtFixed(r.density * 1000 / 6, 1) + '</td>' +
        '<td>' + fmtInt(r.flowVehPerHour) + '</td>' +
        '<td>' + fmtFixed(r.meanSpeedKmh, 1) + '</td>' +
        '<td>' + fmtFixed(r.delayPercent, 1) + '</td>' +
        '<td>' + (refq == null ? '—' : fmtInt(refq)) + '</td>' +
        '</tr>';
    }).join('');
    els['sweep-tbody'].innerHTML = html;
    els['fd-chart'].setAttribute('aria-label',
      '流量与速度对密度基本图，' + rows.length + ' 个测点，峰值流量 ' +
      fmtInt(rows[peakIndex].flowVehPerHour) + ' 辆每小时，出现在密度 ' + rows[peakIndex].density.toFixed(2) + '。');
  }

  function renderSweepChart() {
    if (state.tab !== 'basic' || !els['fd-chart'].offsetWidth) return;
    Renderer.drawFundamental(els['fd-chart'], {
      rows: state.sweep.rows,
      referenceRows: state.sweep.referenceRows,
      mode: state.sweep.mode,
      showReference: state.sweep.showReference,
      hoverIndex: state.hoverIndex
    });
  }

  function sweepCsvText() {
    var rows = state.sweep.rows;
    if (!rows.length) return '';
    var ref = state.sweep.referenceRows || [];
    var lines = ['density,vehicles,flow_per_step,flow_veh_per_hour,speed_cells_per_step,speed_km_per_hour,delay_percent,reference_flow_veh_per_hour'];
    rows.forEach(function (r, i) {
      var reference = ref[i];
      var refq = reference
        ? reference.flowVehPerHour
        : (r.analytic != null ? r.analytic * 3600 : null);
      lines.push([
        r.density.toFixed(4),
        r.vehicles,
        r.flowPerStep.toFixed(8),
        r.flowVehPerHour.toFixed(4),
        r.meanSpeed.toFixed(8),
        r.meanSpeedKmh.toFixed(4),
        r.delayPercent.toFixed(4),
        refq == null ? '' : Number(refq).toFixed(4)
      ].join(','));
    });
    return lines.join('\n') + '\n';
  }

  // ------------------------------------------------------------------ space-time
  function generateSpacetime(options) {
    options = options || {};
    var defaults = Data.ui.spacetime;
    var density = options.density != null ? Number(options.density) : state.spacetime.density;
    if (!isFinite(density)) density = defaults.density;
    density = clamp(Math.round(density * 20) / 20, 0.05, 0.9);
    var steps = options.steps != null ? Number(options.steps) : state.spacetime.steps;
    if (steps !== 240 && steps !== 480 && steps !== 720) steps = 480;
    var signal = options.signal != null ? !!options.signal : state.spacetime.signal;
    var cfg = {
      length: defaults.length,
      density: density,
      vmax: defaults.vmax,
      p: defaults.p,
      seed: defaults.seed,
      signal: {
        enabled: signal,
        cycle: defaults.signal.cycle,
        green: defaults.signal.green
      }
    };
    var img = Renderer.buildSpaceTime(cfg, { steps: steps, warmup: defaults.warmup });
    state.spacetime.density = density;
    state.spacetime.signal = signal;
    state.spacetime.steps = steps;
    state.spacetime.image = img;
    state.spacetime.meta = img.meta;

    els['st-density'].value = String(density);
    els['st-density-out'].textContent = density.toFixed(2);
    els['st-steps'].value = String(steps);
    els['st-signal'].checked = signal;
    els['st-status'].textContent = '已生成：ρ = ' + img.meta.density.toFixed(3) +
      '（N = ' + img.meta.vehicles + ' 辆）· 记录 ' + img.meta.steps + ' 步 · 信号：' +
      (signal ? '开（绿 ' + defaults.signal.green + ' / 周期 ' + defaults.signal.cycle + '）' : '关') + '。';
    els['st-canvas'].setAttribute('aria-label',
      '交通流时空图：密度 ' + img.meta.density.toFixed(2) + '，' + img.meta.vehicles +
      ' 辆车，记录 ' + img.meta.steps + ' 步，信号' + (signal ? '开启' : '关闭') + '。');
    if (state.tab === 'spacetime') {
      renderSpaceTime();
    }
    return img.meta;
  }

  function renderSpaceTime() {
    if (state.tab !== 'spacetime') return;
    if (!state.spacetime.image || !els['st-canvas'].offsetWidth) return;
    Renderer.drawSpaceTime(els['st-canvas'], state.spacetime.image, state.spacetime.meta);
  }

  // ------------------------------------------------------------------ verification
  function placeholderVerification() {
    els['verify-summary'].innerHTML = [
      '<div class="summary-card"><div class="summary-label">规则 184 最大偏差</div><div class="summary-value">—</div><div class="summary-sub">容差 ≤ 1e-6 辆/步</div></div>',
      '<div class="summary-card"><div class="summary-label">NS 标定最大偏差</div><div class="summary-value">—</div><div class="summary-sub">容差 ≤ 0.005 辆/步</div></div>',
      '<div class="summary-card"><div class="summary-label">信号流量</div><div class="summary-value">—</div><div class="summary-sub">期望 0.2523 辆/步</div></div>',
      '<div class="summary-card"><div class="summary-label">总体判定</div><div class="summary-value">待运行</div><div class="summary-sub">8 项校核</div></div>'
    ].join('');
    els['verify-tbody'].innerHTML = '<tr><td colspan="5">尚未运行校核</td></tr>';
  }

  function runVerification() {
    var t0 = now();
    var checks = [];

    var r184 = Engine.sweep({
      length: Data.sweeps.rule184.length,
      vmax: Data.sweeps.rule184.vmax,
      p: Data.sweeps.rule184.p,
      seed: Data.sweeps.rule184.seed,
      densities: Data.sweeps.rule184.densities.slice(),
      warmup: Data.sweeps.rule184.warmup,
      measure: Data.sweeps.rule184.measure
    });
    var r184Max = 0;
    r184.rows.forEach(function (row) {
      r184Max = Math.max(r184Max, Math.abs(row.flowPerStep - Engine.rule184Flow(row.density)));
    });
    checks.push({
      name: '规则 184（19 点）',
      expected: 'min(ρ, 1−ρ)',
      measured: '最大偏差 ' + r184Max.toExponential(2) + ' 辆/步',
      tolerance: '≤ 1e-6',
      pass: r184Max <= 1e-6
    });

    var ns = Engine.sweep({
      length: Data.sweeps.ns.length,
      vmax: Data.sweeps.ns.vmax,
      p: Data.sweeps.ns.p,
      seed: Data.sweeps.ns.seed,
      densities: Data.sweeps.ns.densities.slice(),
      warmup: Data.sweeps.ns.warmup,
      measure: Data.sweeps.ns.measure
    });
    var nsMax = 0;
    var identityMax = 0;
    ns.rows.forEach(function (row, i) {
      nsMax = Math.max(nsMax, Math.abs(row.flowPerStep - Data.calibration.ns[i].flowPerStep));
      identityMax = Math.max(identityMax, Math.abs(row.flowPerStep - row.density * row.meanSpeed));
    });
    checks.push({
      name: 'NS 标定（19 点）',
      expected: 'calibration-series.csv',
      measured: '最大偏差 ' + nsMax.toFixed(6) + ' 辆/步',
      tolerance: '≤ 0.005',
      pass: nsMax <= 0.005
    });
    checks.push({
      name: 'q = ρ·v̄（38 点）',
      expected: '残差 0',
      measured: '最大残差 ' + identityMax.toExponential(2),
      tolerance: '≤ 1e-9',
      pass: identityMax <= 1e-9
    });

    var sigRef = Data.signalReference;
    var sig = Engine.measure({
      length: sigRef.length,
      density: sigRef.density,
      vmax: sigRef.vmax,
      p: sigRef.p,
      seed: sigRef.seed,
      signal: clone(sigRef.signal)
    }, { warmup: sigRef.warmup, measure: sigRef.measure });
    var se = Data.signalReferenceExpected;
    var tol = Data.signalReferenceTolerances;
    var dFlow = Math.abs(sig.flowPerStep - se.flowPerStep);
    var dSpeed = Math.abs(sig.meanSpeed - se.meanSpeed);
    var dStopped = Math.abs(sig.meanStopped - se.meanStopped);
    var dQueue = Math.abs(sig.meanQueue - se.meanQueue);
    var satDiff = Math.abs(sig.signal.saturationFlowPerGreenStep - se.saturationFlowPerGreenStep);
    checks.push({
      name: '信号流量 / 平均速度',
      expected: 'q=' + se.flowPerStep.toFixed(4) + '，v̄=' + se.meanSpeed.toFixed(6) + ' 格/步',
      measured: 'q=' + sig.flowPerStep.toFixed(4) + '，v̄=' + sig.meanSpeed.toFixed(6),
      tolerance: 'Δq ≤ ' + tol.flowPerStep + '，Δv ≤ ' + tol.meanSpeed,
      pass: dFlow <= tol.flowPerStep && dSpeed <= tol.meanSpeed
    });
    checks.push({
      name: '信号停驶 / 平均排队',
      expected: se.meanStopped.toFixed(2) + ' 辆 / ' + se.meanQueue.toFixed(2) + ' 辆',
      measured: sig.meanStopped.toFixed(2) + ' 辆 / ' + sig.meanQueue.toFixed(2) + ' 辆',
      tolerance: 'Δ ≤ ' + tol.meanStopped + ' / ' + tol.meanQueue,
      pass: dStopped <= tol.meanStopped && dQueue <= tol.meanQueue
    });
    checks.push({
      name: '信号过车计数',
      expected: '绿 ' + se.greenCrossings + ' / 红 ' + se.redCrossings,
      measured: '绿 ' + sig.signal.greenCrossings + ' / 红 ' + sig.signal.redCrossings,
      tolerance: '绿 ±' + tol.greenCrossings + '，红 = ' + tol.redCrossings,
      pass: Math.abs(sig.signal.greenCrossings - se.greenCrossings) <= tol.greenCrossings &&
        sig.signal.redCrossings === tol.redCrossings
    });
    checks.push({
      name: '绿灯饱和流',
      expected: fmtInt(se.saturationFlowVehPerHour) + ' 辆/小时',
      measured: fmtInt(sig.signal.saturationFlowVehPerHour) + ' 辆/小时',
      tolerance: 'Δ ≤ ' + tol.saturationFlowPerGreenStep + ' 辆/绿步',
      pass: satDiff <= tol.saturationFlowPerGreenStep
    });

    var detCfg = {
      length: 240, density: 0.3, vmax: 5, p: 0.25, seed: 42,
      signal: { enabled: false, cycle: 60, green: 30 }
    };
    var simA = Engine.createSimulation(detCfg);
    var simB = Engine.createSimulation(detCfg);
    var simC = Engine.createSimulation({
      length: 240, density: 0.3, vmax: 5, p: 0.25, seed: 43,
      signal: { enabled: false, cycle: 60, green: 30 }
    });
    for (var i = 0; i < 500; i++) {
      Engine.step(simA);
      Engine.step(simB);
      Engine.step(simC);
    }
    var hA = Engine.hashState(simA);
    var hB = Engine.hashState(simB);
    var hC = Engine.hashState(simC);
    checks.push({
      name: '确定性（500 步）',
      expected: '同 seed 同哈希；换 seed 异哈希',
      measured: '同 seed ' + hA + (hA === hB ? ' = ' : ' ≠ ') + hB + '；换 seed ' + hC,
      tolerance: '严格一致',
      pass: hA === hB && hA !== hC
    });

    var allPass = checks.every(function (c) { return c.pass; });
    var passed = checks.filter(function (c) { return c.pass; }).length;
    var result = {
      timestamp: new Date().toISOString(),
      durationMs: now() - t0,
      total: checks.length,
      passed: passed,
      allPass: allPass,
      checks: checks,
      rule184MaxDiff: r184Max,
      nsMaxDiff: nsMax,
      identityMaxResidual: identityMax,
      signal: {
        flowPerStep: sig.flowPerStep,
        meanSpeed: sig.meanSpeed,
        meanStopped: sig.meanStopped,
        meanQueue: sig.meanQueue,
        greenCrossings: sig.signal.greenCrossings,
        redCrossings: sig.signal.redCrossings,
        greenSteps: sig.signal.greenSteps,
        saturationFlowPerGreenStep: sig.signal.saturationFlowPerGreenStep
      }
    };
    state.verification = result;
    renderVerification();
    return result;
  }

  function renderVerification() {
    var v = state.verification;
    if (!v) {
      placeholderVerification();
      return;
    }
    var cardClass = function (ok) { return 'summary-value ' + (ok ? 'pass' : 'fail'); };
    var flowCheck = v.checks[3];
    els['verify-summary'].innerHTML = [
      '<div class="summary-card"><div class="summary-label">规则 184 最大偏差</div><div class="summary-value ' + (v.rule184MaxDiff <= 1e-6 ? 'pass' : 'fail') + '">' +
        v.rule184MaxDiff.toExponential(2) + '</div><div class="summary-sub">容差 ≤ 1e-6 辆/步</div></div>',
      '<div class="summary-card"><div class="summary-label">NS 标定最大偏差</div><div class="summary-value ' + (v.nsMaxDiff <= 0.005 ? 'pass' : 'fail') + '">' +
        v.nsMaxDiff.toFixed(6) + '</div><div class="summary-sub">容差 ≤ 0.005 辆/步</div></div>',
      '<div class="summary-card"><div class="summary-label">信号流量</div><div class="summary-value ' + cardClass(flowCheck.pass) + '">' +
        v.signal.flowPerStep.toFixed(4) + ' <small>辆/步</small></div><div class="summary-sub">期望 0.2523 辆/步</div></div>',
      '<div class="summary-card"><div class="summary-label">总体判定</div><div class="summary-value ' + (v.allPass ? 'pass' : 'fail') + '">' +
        (v.allPass ? '通过' : '未通过') + '</div><div class="summary-sub">' + v.passed + ' / ' + v.total + ' 项通过</div></div>'
    ].join('');
    var html = v.checks.map(function (c) {
      return '<tr>' +
        '<td>' + c.name + '</td>' +
        '<td>' + c.expected + '</td>' +
        '<td>' + c.measured + '</td>' +
        '<td>' + c.tolerance + '</td>' +
        '<td><span class="verdict ' + (c.pass ? 'pass' : 'fail') + '">' + (c.pass ? '通过' : '未通过') + '</span></td>' +
        '</tr>';
    }).join('');
    els['verify-tbody'].innerHTML = html;
    els['verify-status'].textContent = (v.allPass ? '全部通过' : '存在未通过项') +
      ' · ' + fmtFixed(v.durationMs, 0) + ' ms · ' + v.passed + '/' + v.total;
  }

  // ------------------------------------------------------------------ downloads
  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function downloadDataUrl(filename, dataUrl) {
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function copySceneLink() {
    updateHash();
    var url = window.location.href;
    var done = function (ok) {
      els['copy-status'].textContent = ok
        ? '已复制当前场景链接（含参数）'
        : '参数已写入地址栏；请手动复制地址栏链接';
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
    } else {
      done(false);
    }
  }

  // ------------------------------------------------------------------ events
  function onConfigChange(update, presetId) {
    var cfg = currentConfig();
    update(cfg);
    applyConfig(cfg, { presetId: presetId !== undefined ? presetId : (matchPresetId(clampUiConfig(cfg)) || 'custom') });
  }

  function bindEvents() {
    els.vehicles.addEventListener('input', function () {
      var cfg = currentConfig();
      cfg.vehicles = clamp(parseInt(els.vehicles.value, 10) || cfg.vehicles, 1, DEFAULT_LENGTH);
      applyConfig(cfg, { presetId: matchPresetId(clampUiConfig(cfg)) || 'custom' });
    });
    els.vmax.addEventListener('input', function () {
      onConfigChange(function (cfg) { cfg.vmax = Number(els.vmax.value); });
    });
    els.p.addEventListener('input', function () {
      onConfigChange(function (cfg) { cfg.p = Number(els.p.value); });
    });
    els.seed.addEventListener('change', function () {
      var value = Number(els.seed.value);
      if (!isFinite(value) || value < 0) value = 0;
      onConfigChange(function (cfg) { cfg.seed = Math.floor(value) >>> 0; });
    });
    els['signal-enabled'].addEventListener('change', function () {
      onConfigChange(function (cfg) { cfg.signal.enabled = els['signal-enabled'].checked; });
    });
    els.cycle.addEventListener('input', function () {
      onConfigChange(function (cfg) {
        cfg.signal.cycle = Number(els.cycle.value);
        cfg.signal.green = Math.min(cfg.signal.green, Number(els.cycle.value) - 5);
        if (cfg.signal.green < 5) cfg.signal.green = 5;
      });
    });
    els.green.addEventListener('input', function () {
      onConfigChange(function (cfg) {
        cfg.signal.green = Math.min(Number(els.green.value), cfg.signal.cycle - 5);
        if (cfg.signal.green < 5) cfg.signal.green = 5;
      });
    });

    els['play-pause'].addEventListener('click', togglePause);
    els['step-once'].addEventListener('click', stepOnce);
    els['reset-sim'].addEventListener('click', resetSim);
    els.speed.addEventListener('change', function () { setSpeed(els.speed.value); });
    els['copy-link'].addEventListener('click', copySceneLink);

    TABS.forEach(function (id) {
      var button = els['tab-' + id];
      button.addEventListener('click', function () { setTab(id); });
      button.addEventListener('keydown', function (event) {
        var index = TABS.indexOf(id);
        var next = null;
        if (event.key === 'ArrowRight') next = TABS[(index + 1) % TABS.length];
        else if (event.key === 'ArrowLeft') next = TABS[(index - 1 + TABS.length) % TABS.length];
        else if (event.key === 'Home') next = TABS[0];
        else if (event.key === 'End') next = TABS[TABS.length - 1];
        if (next) {
          event.preventDefault();
          setTab(next);
          els['tab-' + next].focus();
        }
      });
    });

    document.addEventListener('keydown', function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('input, select, textarea, button, a, summary, [contenteditable="true"]')) return;
      if (state.tab !== 'sim') return;
      if (event.code === 'Space') {
        event.preventDefault();
        togglePause();
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        stepOnce();
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        resetSim();
      }
    });

    els['sweep-mode-ns'].addEventListener('click', function () { runSweepAsync('ns'); });
    els['sweep-mode-rule184'].addEventListener('click', function () { runSweepAsync('rule184'); });
    els['sweep-run'].addEventListener('click', function () { runSweepAsync(state.sweep.mode); });
    els['sweep-reference'].addEventListener('change', function () {
      state.sweep.showReference = els['sweep-reference'].checked;
      renderSweepChart();
    });
    els['sweep-csv'].addEventListener('click', function () {
      if (!state.sweep.rows.length) runSweep(state.sweep.mode);
      var csv = sweepCsvText();
      if (!csv) return;
      downloadText('traffic-fundamental-diagram-' + state.sweep.mode + '.csv', csv, 'text/csv;charset=utf-8');
    });

    var hover = function (event) {
      if (!state.sweep.rows.length) return;
      var rect = els['fd-chart'].getBoundingClientRect();
      var x = event.clientX - rect.left;
      var y = event.clientY - rect.top;
      var left = 58, right = 56, top = 40, bottom = 44;
      if (x < left || x > rect.width - right || y < top || y > rect.height - bottom) {
        if (state.hoverIndex !== -1) {
          state.hoverIndex = -1;
          renderSweepChart();
        }
        return;
      }
      var rho = (x - left) / (rect.width - left - right);
      var best = 0;
      var bestDiff = Infinity;
      state.sweep.rows.forEach(function (row, i) {
        var diff = Math.abs(row.density - rho);
        if (diff < bestDiff) { bestDiff = diff; best = i; }
      });
      if (best !== state.hoverIndex) {
        state.hoverIndex = best;
        renderSweepChart();
      }
    };
    els['fd-chart'].addEventListener('mousemove', hover);
    els['fd-chart'].addEventListener('mouseleave', function () {
      if (state.hoverIndex !== -1) {
        state.hoverIndex = -1;
        renderSweepChart();
      }
    });

    els['st-density'].addEventListener('input', function () {
      els['st-density-out'].textContent = Number(els['st-density'].value).toFixed(2);
    });
    els['st-generate'].addEventListener('click', function () {
      generateSpacetime({
        density: Number(els['st-density'].value),
        signal: els['st-signal'].checked,
        steps: Number(els['st-steps'].value)
      });
    });
    els['st-png'].addEventListener('click', function () {
      if (!state.spacetime.image) {
        generateSpacetime({
          density: Number(els['st-density'].value),
          signal: els['st-signal'].checked,
          steps: Number(els['st-steps'].value)
        });
      }
      if (state.tab === 'spacetime') renderSpaceTime();
      var dataUrl = els['st-canvas'].toDataURL('image/png');
      downloadDataUrl('traffic-space-time.png', dataUrl);
    });

    els['verify-run'].addEventListener('click', function () {
      if (state.verifyBusy) return;
      state.verifyBusy = true;
      els['verify-run'].disabled = true;
      els['verify-status'].textContent = '计算中：两组 19 点扫描 + 信号测量 + 确定性检查…';
      window.setTimeout(function () {
        try {
          runVerification();
        } finally {
          state.verifyBusy = false;
          els['verify-run'].disabled = false;
        }
      }, 30);
    });

    window.addEventListener('resize', function () {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        resizeTimer = 0;
        if (state.tab === 'sim') renderRing();
        else if (state.tab === 'basic') renderSweepChart();
        else if (state.tab === 'spacetime') renderSpaceTime();
      }, 110);
    });
  }

  // ------------------------------------------------------------------ hash
  function parseHash() {
    var out = { hasConfig: false, cfg: null, tab: 'sim' };
    var raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw) return out;
    var params = new URLSearchParams(raw);
    var defaultPreset = findPreset(Data.ui.defaultPreset) || Data.presets[0];
    var cfg = presetConfig(defaultPreset);
    var keys = ['n', 'rho', 'vmax', 'p', 'seed', 'sig', 'cycle', 'green'];
    var has = keys.some(function (key) { return params.has(key); });
    if (has) {
      out.hasConfig = true;
      if (params.has('n')) cfg.vehicles = Number(params.get('n'));
      else if (params.has('rho')) cfg.vehicles = Math.round(Number(params.get('rho')) * DEFAULT_LENGTH);
      if (params.has('vmax')) cfg.vmax = Number(params.get('vmax'));
      if (params.has('p')) cfg.p = Number(params.get('p'));
      if (params.has('seed')) cfg.seed = Number(params.get('seed'));
      if (params.has('sig')) cfg.signal.enabled = params.get('sig') !== '0';
      if (params.has('cycle')) cfg.signal.cycle = Number(params.get('cycle'));
      if (params.has('green')) cfg.signal.green = Number(params.get('green'));
      out.cfg = clampUiConfig(cfg);
    }
    var tab = params.get('tab');
    if (tab && TABS.indexOf(tab) >= 0) out.tab = tab;
    return out;
  }

  // ------------------------------------------------------------------ init
  function init() {
    renderPresets();
    state.stepsPerSecond = Data.ui.defaultStepsPerSecond;
    els.speed.value = String(state.stepsPerSecond);
    els['sweep-reference'].checked = state.sweep.showReference;
    els['st-density'].value = String(state.spacetime.density);
    els['st-density-out'].textContent = state.spacetime.density.toFixed(2);
    els['st-steps'].value = String(state.spacetime.steps);
    els['st-signal'].checked = state.spacetime.signal;

    var parsed = parseHash();
    var initialPreset = findPreset(Data.ui.defaultPreset) || Data.presets[0];
    var cfg = parsed.hasConfig ? parsed.cfg : presetConfig(initialPreset);
    var presetId = parsed.hasConfig ? (matchPresetId(cfg) || 'custom') : initialPreset.id;
    state.paused = false;
    applyConfig(cfg, { presetId: presetId });
    bindEvents();
    placeholderVerification();
    renderSweepSummary();
    renderSweepTable();
    updateSweepButtons();

    setTab(parsed.tab, { skipHash: true });
    updateHash();
    window.requestAnimationFrame(tick);
    window.__appReady = true;
  }

  window.LabApp = {
    getEngine: function () { return Engine; },
    getData: function () { return Data; },
    getSnapshot: function () { return Engine.snapshot(state.sim, state.sim.stepIndex); },
    getConfig: function () { return currentConfig(); },
    getState: function () {
      return {
        paused: state.paused,
        tab: state.tab,
        presetId: state.presetId,
        stepsPerSecond: state.stepsPerSecond,
        config: currentConfig(),
        stepIndex: state.sim.stepIndex,
        vehicles: state.sim.positions.length,
        sweep: {
          mode: state.sweep.mode,
          rows: state.sweep.rows.length,
          running: state.sweep.running,
          showReference: state.sweep.showReference
        },
        spacetime: state.spacetime.meta ? clone(state.spacetime.meta) : null,
        verification: state.verification
      };
    },
    applyPreset: applyPresetById,
    setConfig: function (partial) {
      var cfg = currentConfig();
      if (partial) {
        if (partial.vehicles != null) cfg.vehicles = partial.vehicles;
        if (partial.density != null) cfg.vehicles = Math.round(partial.density * cfg.length);
        if (partial.vmax != null) cfg.vmax = partial.vmax;
        if (partial.p != null) cfg.p = partial.p;
        if (partial.seed != null) cfg.seed = partial.seed;
        if (partial.signal) {
          cfg.signal.enabled = partial.signal.enabled != null ? partial.signal.enabled : cfg.signal.enabled;
          cfg.signal.cycle = partial.signal.cycle != null ? partial.signal.cycle : cfg.signal.cycle;
          cfg.signal.green = partial.signal.green != null ? partial.signal.green : cfg.signal.green;
        }
      }
      var clamped = clampUiConfig(cfg);
      applyConfig(clamped, { presetId: matchPresetId(clamped) || 'custom' });
      return currentConfig();
    },
    reset: resetSim,
    setPaused: function (paused) {
      state.paused = !!paused;
      state.accum = 0;
      updateMetrics();
    },
    togglePause: togglePause,
    stepOnce: stepOnce,
    runSteps: runSteps,
    setSpeed: setSpeed,
    setTab: setTab,
    runSweep: runSweep,
    runSweepAsync: runSweepAsync,
    getSweep: function () {
      return {
        mode: state.sweep.mode,
        rows: clone(state.sweep.rows),
        referenceRows: clone(state.sweep.referenceRows),
        running: state.sweep.running
      };
    },
    getSweepCsv: sweepCsvText,
    generateSpacetime: generateSpacetime,
    getSpacetimeMeta: function () {
      return state.spacetime.meta ? clone(state.spacetime.meta) : null;
    },
    getSpacetimePng: function () {
      if (!state.spacetime.image) return null;
      if (state.tab === 'spacetime') renderSpaceTime();
      return els['st-canvas'].offsetWidth ? els['st-canvas'].toDataURL('image/png') : null;
    },
    runVerification: runVerification,
    getVerification: function () { return state.verification; },
    updateHash: updateHash,
    getHash: function () { return window.location.hash; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
