/*
 * Traffic Flow Lab — simulation engine (original work, MIT licensed).
 *
 * One-lane ring road, Nagel–Schreckenberg (1992) cellular automaton with an
 * optional fixed-time signal at cell 0. No DOM access; usable in the browser
 * (window.TrafficEngine) and in Node (require).
 *
 * Determinism contract (also stated in the task inputs):
 *   1. All random numbers come from mulberry32 seeded with `seed >>> 0`.
 *   2. Initial positions: partial Fisher–Yates over [0..L-1]; the first N cells
 *      after the shuffle are the occupied cells, sorted ascending. All initial
 *      velocities equal vmax.
 *   3. Parallel update, positions kept sorted ascending. Per step and per
 *      vehicle in that order:
 *        a) v = min(v + 1, vmax)
 *        b) v = min(v, gapToVehicleAhead)
 *        c) if signal is red and x > 0: v = min(v, L - 1 - x)
 *        d) draw one rng() value; if value < p: v = max(v - 1, 0)
 *      then every vehicle moves x = (x + v) mod L (crossings counted at L).
 *   4. Signal phase for step t (0-based): green iff (t mod cycle) < green.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TrafficEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CELL_LENGTH_M = 6;
  var STEP_SECONDS = 1;

  var DEFAULTS = {
    length: 240,
    density: 0.15,
    vmax: 5,
    p: 0.25,
    seed: 20261229,
    signal: { enabled: false, cycle: 60, green: 30 }
  };

  var LIMITS = {
    length: [40, 600],
    vmax: [1, 8],
    p: [0, 1],
    cycle: [6, 300],
    green: [1, 299],
    warmup: [0, 20000],
    measure: [1, 50000]
  };

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function int(v, fallback, lo, hi) {
    var n = isNum(v) ? Math.round(v) : fallback;
    return clamp(n, lo, hi);
  }

  /** mulberry32 — the single PRNG used everywhere in the reference solution. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeConfig(raw) {
    raw = raw || {};
    var length = int(raw.length, DEFAULTS.length, LIMITS.length[0], LIMITS.length[1]);
    var vmax = int(raw.vmax, DEFAULTS.vmax, LIMITS.vmax[0], LIMITS.vmax[1]);
    vmax = Math.min(vmax, length - 2);
    var p = clamp(isNum(Number(raw.p)) ? Number(raw.p) : DEFAULTS.p, 0, 1);
    var seed = isNum(Number(raw.seed)) ? (Number(raw.seed) >>> 0) : DEFAULTS.seed;
    var density = clamp(isNum(Number(raw.density)) ? Number(raw.density) : DEFAULTS.density, 0, 1);
    var vehicles = isNum(Number(raw.vehicles))
      ? int(Number(raw.vehicles), 0, 0, length)
      : Math.min(length, Math.max(0, Math.round(density * length)));
    density = vehicles / length;

    var s = raw.signal || {};
    var cycle = int(s.cycle, DEFAULTS.signal.cycle, LIMITS.cycle[0], LIMITS.cycle[1]);
    var green = int(s.green, Math.floor(cycle / 2), LIMITS.green[0], cycle - 1);

    return {
      length: length,
      vmax: vmax,
      p: p,
      seed: seed,
      density: density,
      vehicles: vehicles,
      signal: {
        enabled: !!s.enabled,
        cycle: cycle,
        green: green
      }
    };
  }

  function signalPhase(cfg, stepIndex) {
    if (!cfg.signal.enabled) return 'free';
    return (stepIndex % cfg.signal.cycle) < cfg.signal.green ? 'green' : 'red';
  }

  /** Create a simulation from a config, consuming the PRNG exactly as specified. */
  function createSimulation(raw) {
    var cfg = normalizeConfig(raw);
    var rng = mulberry32(cfg.seed);
    var cells = new Array(cfg.length);
    for (var i = 0; i < cfg.length; i++) cells[i] = i;
    for (var k = 0; k < cfg.vehicles; k++) {
      var j = k + Math.floor(rng() * (cfg.length - k));
      var tmp = cells[k];
      cells[k] = cells[j];
      cells[j] = tmp;
    }
    var positions = cells.slice(0, cfg.vehicles).sort(function (a, b) { return a - b; });
    var velocities = new Array(cfg.vehicles);
    for (var v = 0; v < cfg.vehicles; v++) velocities[v] = cfg.vmax;

    return {
      cfg: cfg,
      rng: rng,
      positions: positions,
      velocities: velocities,
      stepIndex: 0,
      totalDistance: 0,
      totalCrossed: 0,
      totalCrossedGreen: 0,
      totalCrossedRed: 0,
      totalStopped: 0,
      totalQueue: 0,
      totalGreenSteps: 0,
      totalRedSteps: 0
    };
  }

  /**
   * Advance one parallel update. Returns counts for the step. Mutates `sim`.
   * Pass `trace = true` to also receive per-vehicle moves (used by the
   * space-time diagram); the trace is omitted otherwise.
   */
  function step(sim, trace) {
    var cfg = sim.cfg;
    var L = cfg.length;
    var n = sim.positions.length;
    var positions = sim.positions;
    var velocities = sim.velocities;
    var phase = signalPhase(cfg, sim.stepIndex);
    var distance = 0;
    var crossed = 0;
    var crossedGreen = 0;
    var crossedRed = 0;
    var i;

    // 1) parallel velocity update, in ascending position order
    for (i = 0; i < n; i++) {
      var v = Math.min(velocities[i] + 1, cfg.vmax);
      var gap = n === 1
        ? L - 1
        : (positions[(i + 1) % n] - positions[i] + L) % L - 1;
      if (gap < v) v = gap;
      if (cfg.signal.enabled && phase === 'red' && positions[i] > 0) {
        var stopRoom = L - 1 - positions[i];
        if (stopRoom < v) v = stopRoom;
      }
      // One draw per vehicle per step, even when p === 0 (stream stability).
      if (sim.rng() < cfg.p) v = v > 0 ? v - 1 : 0;
      velocities[i] = v;
    }

    // 2) parallel move (positions and velocities were frozen above)
    var old = positions.slice();
    var moves = trace ? new Array(n) : null;
    // keep paired velocity array stable: velocities[i] belongs to old[i]
    for (i = 0; i < n; i++) {
      var vi = velocities[i];
      var nx = old[i] + vi;
      distance += vi;
      if (nx >= L) {
        crossed++;
        if (phase === 'green') crossedGreen++;
        if (phase === 'red') crossedRed++;
      }
      positions[i] = nx % L;
      if (moves) moves[i] = { from: old[i], to: nx % L, v: vi };
    }

    // 3) re-sort by position, carrying each vehicle's velocity
    var pairs = new Array(n);
    for (i = 0; i < n; i++) pairs[i] = { x: positions[i], v: velocities[i] };
    pairs.sort(function (a, b) { return a.x - b.x; });
    for (i = 0; i < n; i++) {
      positions[i] = pairs[i].x;
      velocities[i] = pairs[i].v;
    }

    // 4) bookkeeping
    var stopped = 0;
    var queue = 0;
    var queueWindowStart = Math.max(0, L - 40);
    for (i = 0; i < n; i++) {
      if (velocities[i] === 0) {
        stopped++;
        if (positions[i] >= queueWindowStart) queue++;
      }
    }
    sim.stepIndex++;
    sim.totalDistance += distance;
    sim.totalCrossed += crossed;
    sim.totalCrossedGreen += crossedGreen;
    sim.totalCrossedRed += crossedRed;
    sim.totalStopped += stopped;
    sim.totalQueue += queue;
    if (phase === 'green') sim.totalGreenSteps++;
    if (phase === 'red') sim.totalRedSteps++;

    return {
      phase: phase,
      distance: distance,
      crossed: crossed,
      crossedGreen: crossedGreen,
      crossedRed: crossedRed,
      stopped: stopped,
      queue: queue,
      moves: moves || undefined
    };
  }

  function snapshot(sim, windowSteps) {
    var cfg = sim.cfg;
    var steps = Math.max(1, windowSteps || sim.stepIndex);
    var L = cfg.length;
    var totalDistance = sim.totalDistance;
    var flowPerStep = totalDistance / (L * steps);
    var meanSpeed = cfg.vehicles > 0 ? totalDistance / (cfg.vehicles * steps) : 0;
    return {
      stepIndex: sim.stepIndex,
      length: L,
      vehicles: cfg.vehicles,
      density: cfg.vehicles / L,
      vmax: cfg.vmax,
      p: cfg.p,
      flowPerStep: flowPerStep,
      flowVehPerHour: flowPerStep * 3600,
      meanSpeed: meanSpeed,
      meanSpeedKmh: meanSpeed * CELL_LENGTH_M * 3.6,
      delayPercent: cfg.vmax > 0 ? (1 - meanSpeed / cfg.vmax) * 100 : 0,
      meanStopped: sim.totalStopped / steps,
      meanQueue: sim.totalQueue / steps,
      crossingRate: sim.totalCrossed / steps,
      signal: {
        enabled: cfg.signal.enabled,
        cycle: cfg.signal.cycle,
        green: cfg.signal.green,
        greenCrossings: sim.totalCrossedGreen,
        redCrossings: sim.totalCrossedRed,
        greenSteps: sim.totalGreenSteps,
        redSteps: sim.totalRedSteps
      }
    };
  }

  /**
   * Initialize, run `warmup` steps, then measure `measure` steps.
   * Returns measured aggregate metrics and the two window counts.
   */
  function measure(raw, options) {
    options = options || {};
    var cfg = normalizeConfig(raw);
    var warmup = int(options.warmup, 300, LIMITS.warmup[0], LIMITS.warmup[1]);
    var steps = int(options.measure, 900, LIMITS.measure[0], LIMITS.measure[1]);
    var sim = createSimulation(cfg);

    var i;
    for (i = 0; i < warmup; i++) step(sim);

    var d0 = sim.totalDistance;
    var c0 = sim.totalCrossed;
    var cg0 = sim.totalCrossedGreen;
    var cr0 = sim.totalCrossedRed;
    var st0 = sim.totalStopped;
    var q0 = sim.totalQueue;
    var gs0 = sim.totalGreenSteps;
    var rs0 = sim.totalRedSteps;

    for (i = 0; i < steps; i++) step(sim);

    var distance = sim.totalDistance - d0;
    var crossings = sim.totalCrossed - c0;
    var greenCrossings = sim.totalCrossedGreen - cg0;
    var redCrossings = sim.totalCrossedRed - cr0;
    var stoppedSum = sim.totalStopped - st0;
    var queueSum = sim.totalQueue - q0;
    var greenSteps = sim.totalGreenSteps - gs0;
    var redSteps = sim.totalRedSteps - rs0;
    var density = cfg.vehicles / cfg.length;
    var flow = distance / (cfg.length * steps);
    var meanSpeed = cfg.vehicles > 0 ? distance / (cfg.vehicles * steps) : 0;

    return {
      config: cfg,
      warmup: warmup,
      steps: steps,
      density: density,
      vehicles: cfg.vehicles,
      vmax: cfg.vmax,
      p: cfg.p,
      seed: cfg.seed,
      flowPerStep: flow,
      flowVehPerHour: flow * 3600,
      crossingRate: crossings / steps,
      meanSpeed: meanSpeed,
      meanSpeedCells: meanSpeed,
      meanSpeedKmh: meanSpeed * CELL_LENGTH_M * 3.6,
      delayPercent: cfg.vmax > 0 ? (1 - meanSpeed / cfg.vmax) * 100 : 0,
      meanStopped: stoppedSum / steps,
      meanQueue: queueSum / steps,
      signal: {
        enabled: cfg.signal.enabled,
        cycle: cfg.signal.cycle,
        green: cfg.signal.green,
        greenCrossings: greenCrossings,
        redCrossings: redCrossings,
        greenSteps: greenSteps,
        redSteps: redSteps,
        greenFraction: steps > 0 ? greenSteps / steps : 0,
        saturationFlowPerGreenStep: greenSteps > 0 ? greenCrossings / greenSteps : 0,
        saturationFlowVehPerHour: greenSteps > 0 ? (greenCrossings / greenSteps) * 3600 : 0
      },
      identityResidual: Math.abs(flow - density * meanSpeed)
    };
  }

  /** Analytic fundamental diagram of deterministic rule 184 (vmax=1, p=0). */
  function rule184Flow(density) {
    var r = clamp(density, 0, 1);
    return Math.min(r, 1 - r);
  }

  function sweepDensities(start, end, stepSize) {
    start = isNum(start) ? start : 0.05;
    end = isNum(end) ? end : 0.95;
    stepSize = isNum(stepSize) && stepSize > 0 ? stepSize : 0.05;
    var out = [];
    var count = Math.round((end - start) / stepSize);
    for (var i = 0; i <= count; i++) {
      var rho = Math.round((start + i * stepSize) * 1e9) / 1e9;
      if (rho >= 0 && rho <= 1) out.push(rho);
    }
    return out;
  }

  /**
   * Fundamental-diagram sweep. Each density gets a fresh simulation with the
   * same seed, warmup and measure windows. Deterministic.
   */
  function sweep(options) {
    options = options || {};
    var cfg = normalizeConfig(options);
    var warmup = int(options.warmup, 300, LIMITS.warmup[0], LIMITS.warmup[1]);
    var steps = int(options.measure, 900, LIMITS.measure[0], LIMITS.measure[1]);
    var densities = Array.isArray(options.densities) && options.densities.length
      ? options.densities.map(function (d) { return clamp(Number(d), 0, 1); })
      : sweepDensities(options.rhoStart, options.rhoEnd, options.rhoStep);
    var rows = [];
    for (var i = 0; i < densities.length; i++) {
      var m = measure({
        length: cfg.length,
        vmax: cfg.vmax,
        p: cfg.p,
        seed: cfg.seed,
        density: densities[i],
        signal: { enabled: false, cycle: cfg.signal.cycle, green: cfg.signal.green }
      }, { warmup: warmup, measure: steps });
      rows.push({
        density: m.density,
        vehicles: m.vehicles,
        flowPerStep: m.flowPerStep,
        flowVehPerHour: m.flowVehPerHour,
        meanSpeed: m.meanSpeed,
        meanSpeedKmh: m.meanSpeedKmh,
        delayPercent: m.delayPercent,
        analytic: cfg.vmax === 1 && cfg.p === 0 ? rule184Flow(m.density) : null
      });
    }
    return {
      config: cfg,
      warmup: warmup,
      measure: steps,
      rows: rows
    };
  }

  /** Stable FNV-1a hash of positions and velocities (for determinism checks). */
  function hashState(sim) {
    var text = sim.positions.join(',') + '|' + sim.velocities.join(',');
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function validateState(sim) {
    var cfg = sim.cfg;
    var errors = [];
    if (sim.positions.length !== cfg.vehicles) errors.push('vehicle count changed');
    if (sim.velocities.length !== cfg.vehicles) errors.push('velocity count changed');
    var seen = new Set();
    for (var i = 0; i < sim.positions.length; i++) {
      var x = sim.positions[i];
      if (!Number.isInteger(x) || x < 0 || x >= cfg.length) errors.push('position out of range: ' + x);
      if (seen.has(x)) errors.push('duplicate cell: ' + x);
      seen.add(x);
      var v = sim.velocities[i];
      if (!Number.isInteger(v) || v < 0 || v > cfg.vmax) errors.push('velocity out of range: ' + v);
      if (i > 0 && sim.positions[i] < sim.positions[i - 1]) errors.push('positions not sorted at ' + i);
    }
    return errors;
  }

  return {
    CELL_LENGTH_M: CELL_LENGTH_M,
    STEP_SECONDS: STEP_SECONDS,
    DEFAULTS: DEFAULTS,
    LIMITS: LIMITS,
    mulberry32: mulberry32,
    normalizeConfig: normalizeConfig,
    signalPhase: signalPhase,
    createSimulation: createSimulation,
    step: step,
    snapshot: snapshot,
    measure: measure,
    rule184Flow: rule184Flow,
    sweepDensities: sweepDensities,
    sweep: sweep,
    hashState: hashState,
    validateState: validateState
  };
});
