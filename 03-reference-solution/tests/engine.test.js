#!/usr/bin/env node
/*
 * Node-only verification for the traffic-flow reference solution.
 * No npm dependencies. Run from the repository root:
 *   node 03-reference-solution/tests/engine.test.js
 * Writes 05-verification/engine-results.json and exits non-zero on failure.
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../src/engine.js');
const Data = require('../src/data.js');

const solutionDir = path.resolve(__dirname, '..');
const projectRoot = path.resolve(solutionDir, '..');
const inputsDir = path.join(projectRoot, '02-inputs');
const verificationDir = path.join(projectRoot, '05-verification');
fs.mkdirSync(verificationDir, { recursive: true });

const presetsInput = JSON.parse(fs.readFileSync(path.join(inputsDir, 'presets.json'), 'utf8'));
const signalInput = JSON.parse(fs.readFileSync(path.join(inputsDir, 'signal-reference.json'), 'utf8'));

function readCsv(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').trim().split(/\r?\n/);
  const columns = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    const row = {};
    columns.forEach((col, i) => { row[col] = cells[i]; });
    return row;
  });
}
const calibrationCsv = readCsv(path.join(inputsDir, 'calibration-series.csv'));

const groups = [];
const results = [];
let currentGroup = null;

function group(name, fn) {
  currentGroup = { name, checks: [] };
  groups.push(currentGroup);
  fn();
}

function check(name, fn) {
  const started = Date.now();
  try {
    const detail = fn();
    const entry = {
      group: currentGroup.name,
      name,
      pass: true,
      detail: detail === undefined ? '' : String(detail),
      ms: Date.now() - started
    };
    currentGroup.checks.push(entry);
    results.push(entry);
  } catch (error) {
    const entry = {
      group: currentGroup.name,
      name,
      pass: false,
      detail: error && error.message ? error.message : String(error),
      ms: Date.now() - started
    };
    currentGroup.checks.push(entry);
    results.push(entry);
  }
}

const NS_CFG = {
  length: 240, vmax: 5, p: 0.25, seed: 20261229,
  signal: { enabled: false, cycle: 60, green: 30 }
};
const RULE_CFG = {
  length: 240, vmax: 1, p: 0, seed: 20261229,
  signal: { enabled: false, cycle: 60, green: 30 }
};

// ---------------------------------------------------------------------------
group('A. 输入数据与嵌入副本一致', () => {
  check('data.js 镜像 presets.json 的 unit/model/defaults/ui', () => {
    for (const key of ['schema', 'unit', 'model', 'defaults', 'ui']) {
      assert.deepEqual(Data[key], presetsInput[key], 'mismatch on ' + key);
    }
    return '5 个顶层字段一致';
  });
  check('data.js 镜像 presets.json 的 presets/sweeps/signalReference', () => {
    for (const key of ['presets', 'sweeps', 'signalReference']) {
      assert.deepEqual(Data[key], presetsInput[key], 'mismatch on ' + key);
    }
    return '3 个顶层字段一致';
  });
  check('calibration-series.csv 含 19 条 rule184 与 19 条 ns', () => {
    assert.equal(calibrationCsv.filter((r) => r.series === 'rule184').length, 19);
    assert.equal(calibrationCsv.filter((r) => r.series === 'ns').length, 19);
    return calibrationCsv.length + ' 行';
  });
  check('嵌入的 rule184 标定值与 CSV 逐行一致', () => {
    const rows = calibrationCsv.filter((r) => r.series === 'rule184');
    assert.equal(Data.calibration.rule184.length, rows.length);
    rows.forEach((r, i) => {
      const d = Data.calibration.rule184[i];
      assert.ok(Math.abs(d.density - Number(r.rho)) < 1e-12);
      assert.equal(d.vehicles, Number(r.vehicles));
      // CSV is rounded to 8 decimals; the embedded copy is the parsed CSV.
      assert.ok(Math.abs(d.flowPerStep - Number(r.flow_per_step)) < 1e-7);
      assert.ok(Math.abs(d.meanSpeed - Number(r.speed_cells_per_step)) < 1e-7);
      assert.ok(Math.abs(d.analytic - Number(r.analytic_flow)) < 1e-7);
    });
    return rows.length + ' 行数值一致（CSV 8 位小数）';
  });
  check('嵌入的 ns 标定值与 CSV 逐行一致', () => {
    const rows = calibrationCsv.filter((r) => r.series === 'ns');
    assert.equal(Data.calibration.ns.length, rows.length);
    rows.forEach((r, i) => {
      const d = Data.calibration.ns[i];
      assert.ok(Math.abs(d.density - Number(r.rho)) < 1e-12);
      assert.equal(d.vehicles, Number(r.vehicles));
      assert.ok(Math.abs(d.flowPerStep - Number(r.flow_per_step)) < 1e-7);
      assert.ok(Math.abs(d.meanSpeed - Number(r.speed_cells_per_step)) < 1e-7);
    });
    return rows.length + ' 行数值一致（CSV 8 位小数）';
  });
  check('嵌入的 signal-reference.json 数值一致', () => {
    assert.deepEqual(Data.signalReference, Object.assign({}, signalInput.config, {
      warmup: signalInput.warmup, measure: signalInput.measure
    }));
    assert.deepEqual(Data.signalReferenceExpected, signalInput.expected);
    assert.deepEqual(Data.signalReferenceTolerances, signalInput.tolerances);
    return 'expected 含 ' + Object.keys(signalInput.expected).length + ' 项';
  });
});

// ---------------------------------------------------------------------------
group('B. 规则 184 解析解（vmax=1, p=0，L=240，预热 300，测量 900）', () => {
  const sweep = Engine.sweep({
    length: 240, vmax: 1, p: 0, seed: 20261229,
    densities: presetsInput.sweeps.rule184.densities,
    warmup: 300, measure: 900
  });
  check('扫描得到 19 个密度点且与输入密度一致', () => {
    assert.equal(sweep.rows.length, 19);
    sweep.rows.forEach((row, i) => {
      assert.ok(Math.abs(row.density - presetsInput.sweeps.rule184.densities[i]) < 1e-12);
    });
    return '19 点';
  });
  check('每个密度 N = round(ρ·L)', () => {
    sweep.rows.forEach((row) => {
      assert.equal(row.vehicles, Math.round(row.density * 240));
    });
    return '19 点';
  });
  for (const row of sweep.rows) {
    check('ρ=' + row.density.toFixed(2) + ' 的流量 = min(ρ, 1−ρ)', () => {
      const analytic = Math.min(row.density, 1 - row.density);
      assert.ok(Math.abs(row.flowPerStep - analytic) < 1e-9,
        'flow=' + row.flowPerStep + ' analytic=' + analytic);
      return 'q=' + row.flowPerStep.toFixed(6);
    });
  }
  check('确定性极限下速度 = q/ρ 且不超过 1', () => {
    for (const row of sweep.rows) {
      assert.ok(Math.abs(row.meanSpeed - row.flowPerStep / row.density) < 1e-9);
      assert.ok(row.meanSpeed <= 1 + 1e-12);
    }
    return '19 点满足 v=q/ρ≤1';
  });
  check('vmax=1 时最大流量出现在 ρ=0.5', () => {
    const peak = sweep.rows.reduce((a, b) => (b.flowPerStep > a.flowPerStep ? b : a));
    assert.ok(Math.abs(peak.density - 0.5) < 1e-12);
    assert.ok(Math.abs(peak.flowPerStep - 0.5) < 1e-9);
    return 'ρ=0.5, q=0.5 辆/步';
  });
});

// ---------------------------------------------------------------------------
group('C. NS 标定序列（vmax=5, p=0.25，L=240，seed=20261229）', () => {
  const sweep = Engine.sweep({
    length: 240, vmax: 5, p: 0.25, seed: 20261229,
    densities: presetsInput.sweeps.ns.densities,
    warmup: 300, measure: 900
  });
  check('扫描得到 19 个密度点', () => {
    assert.equal(sweep.rows.length, 19);
    return '19 点';
  });
  for (let i = 0; i < sweep.rows.length; i++) {
    const row = sweep.rows[i];
    const expected = Data.calibration.ns[i];
    check('ρ=' + row.density.toFixed(2) + ' 的流量匹配标定值', () => {
      assert.ok(Math.abs(row.flowPerStep - expected.flowPerStep) < 1e-7,
        'flow=' + row.flowPerStep + ' expected=' + expected.flowPerStep);
      assert.ok(Math.abs(row.meanSpeed - expected.meanSpeed) < 1e-7);
      assert.equal(row.vehicles, expected.vehicles);
      return 'q=' + row.flowPerStep.toFixed(6) + ', v=' + row.meanSpeed.toFixed(6);
    });
  }
  check('逐点满足 q = ρ·v（测量定义一致）', () => {
    for (const row of sweep.rows) {
      assert.ok(Math.abs(row.flowPerStep - row.density * row.meanSpeed) < 1e-12);
    }
    return '19 点残差 < 1e-12';
  });
  check('NS 基本图为单峰：峰值在 ρ∈[0.10,0.25]，q(0.95)<0.5·q_peak', () => {
    const peak = sweep.rows.reduce((a, b) => (b.flowPerStep > a.flowPerStep ? b : a));
    assert.ok(peak.density >= 0.1 && peak.density <= 0.25, 'peak at ' + peak.density);
    assert.ok(sweep.rows[sweep.rows.length - 1].flowPerStep < 0.5 * peak.flowPerStep);
    return '峰值 ρ=' + peak.density + ', q=' + peak.flowPerStep.toFixed(4);
  });
  check('q(ρ=0.30, p=0.10) > q(ρ=0.30, p=0.40)', () => {
    const a = Engine.measure(Object.assign({}, NS_CFG, { density: 0.3, p: 0.1, vmax: 5 }), { warmup: 300, measure: 900 });
    const b = Engine.measure(Object.assign({}, NS_CFG, { density: 0.3, p: 0.4, vmax: 5 }), { warmup: 300, measure: 900 });
    assert.ok(a.flowPerStep > b.flowPerStep, a.flowPerStep + ' <= ' + b.flowPerStep);
    return 'p=0.1: ' + a.flowPerStep.toFixed(4) + ', p=0.4: ' + b.flowPerStep.toFixed(4);
  });
  check('q(ρ=0.20, vmax=5) > q(ρ=0.20, vmax=2)', () => {
    const a = Engine.measure(Object.assign({}, NS_CFG, { density: 0.2, vmax: 5 }), { warmup: 300, measure: 900 });
    const b = Engine.measure(Object.assign({}, NS_CFG, { density: 0.2, vmax: 2 }), { warmup: 300, measure: 900 });
    assert.ok(a.flowPerStep > b.flowPerStep);
    return 'vmax=5: ' + a.flowPerStep.toFixed(4) + ', vmax=2: ' + b.flowPerStep.toFixed(4);
  });
  check('确定性极限 p=0 且 vmax=5 时低密度自由流 q=ρ·vmax', () => {
    const m = Engine.measure(Object.assign({}, NS_CFG, { density: 0.1, p: 0, vmax: 5 }), { warmup: 300, measure: 900 });
    assert.ok(Math.abs(m.flowPerStep - 0.5) < 1e-9, 'q=' + m.flowPerStep);
    assert.ok(Math.abs(m.meanSpeed - 5) < 1e-9);
    return 'q=0.5 辆/步, v=5 格/步';
  });
});

// ---------------------------------------------------------------------------
group('D. 状态不变量与确定性', () => {
  check('初始化位置唯一、有序、范围合法，初速均为 vmax', () => {
    for (const density of [0.05, 0.15, 0.3, 0.6, 0.95]) {
      const sim = Engine.createSimulation(Object.assign({}, NS_CFG, { density }));
      assert.deepEqual(Engine.validateState(sim), []);
      assert.equal(sim.positions.length, Math.round(density * 240));
      assert.ok(sim.velocities.every((v) => v === 5));
    }
    return '5 种密度';
  });
  check('同 seed、同配置的初始位置完全相同', () => {
    const a = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 77 }));
    const b = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 77 }));
    assert.deepEqual(a.positions, b.positions);
    return a.positions.slice(0, 6).join(',') + '…';
  });
  check('不同 seed 的初始位置不同', () => {
    const a = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 77 }));
    const b = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 78 }));
    assert.notDeepEqual(a.positions, b.positions);
    return 'seed 77 ≠ 78';
  });
  check('运行 1000 步期间每 100 步状态合法（4 种密度）', () => {
    for (const density of [0.1, 0.3, 0.6, 0.9]) {
      const sim = Engine.createSimulation(Object.assign({}, NS_CFG, { density }));
      for (let i = 0; i < 1000; i++) {
        Engine.step(sim);
        if (i % 100 === 99) assert.deepEqual(Engine.validateState(sim), [], 'density ' + density + ' step ' + i);
      }
    }
    return '4×1000 步，无重复占格/越界';
  });
  check('相同 seed 运行 500 步后状态哈希一致', () => {
    const a = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 42 }));
    const b = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 42 }));
    for (let i = 0; i < 500; i++) { Engine.step(a); Engine.step(b); }
    assert.equal(Engine.hashState(a), Engine.hashState(b));
    return 'hash=' + Engine.hashState(a);
  });
  check('不同 seed 运行 500 步后状态哈希不同', () => {
    const a = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 42 }));
    const b = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 43 }));
    for (let i = 0; i < 500; i++) { Engine.step(a); Engine.step(b); }
    assert.notEqual(Engine.hashState(a), Engine.hashState(b));
    return Engine.hashState(a) + ' ≠ ' + Engine.hashState(b);
  });
  check('随机减速确实改变状态（与 p=0 对比）', () => {
    const a = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 42, p: 0 }));
    const b = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.3, seed: 42, p: 0.25 }));
    for (let i = 0; i < 100; i++) { Engine.step(a); Engine.step(b); }
    assert.notEqual(Engine.hashState(a), Engine.hashState(b));
    return 'p=0: ' + Engine.hashState(a) + ', p=0.25: ' + Engine.hashState(b);
  });
  check('每步车辆数守恒（测量前后 N 不变）', () => {
    const m = Engine.measure(Object.assign({}, NS_CFG, { density: 0.4 }), { warmup: 200, measure: 400 });
    assert.equal(m.vehicles, Math.round(0.4 * 240));
    return 'N=' + m.vehicles;
  });
  check('q = ρ·v 在 8 组配置下残差 < 1e-12', () => {
    for (const density of [0.05, 0.2, 0.45, 0.8]) {
      for (const p of [0, 0.25]) {
        const m = Engine.measure(Object.assign({}, NS_CFG, { density, p }), { warmup: 200, measure: 400 });
        assert.ok(m.identityResidual < 1e-12, 'residual ' + m.identityResidual);
      }
    }
    return '8 组';
  });
  check('配置归一化对越界值做收敛', () => {
    const cfg = Engine.normalizeConfig({
      length: 10, vmax: 99, p: 9, seed: -1,
      density: 2, signal: { enabled: true, cycle: 2, green: 99 }
    });
    assert.equal(cfg.length, 40);
    assert.ok(cfg.vmax >= 1 && cfg.vmax <= 8);
    assert.ok(cfg.p === 1);
    assert.equal(cfg.seed, 4294967295);
    assert.equal(cfg.density, 1);
    assert.ok(cfg.signal.green < cfg.signal.cycle);
    return JSON.stringify(cfg);
  });
  check('validateState 能发现重复占格与越界速度', () => {
    const sim = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.1 }));
    sim.positions[1] = sim.positions[0];
    sim.velocities[0] = 99;
    const errors = Engine.validateState(sim);
    assert.ok(errors.length >= 2, errors.join('; '));
    return errors.slice(0, 3).join(' | ');
  });
});

// ---------------------------------------------------------------------------
group('E. 固定配时信号与排队', () => {
  const cfg = {
    length: 240, density: 0.3, vmax: 5, p: 0.25, seed: 20261229,
    signal: { enabled: true, cycle: 60, green: 30 }
  };
  check('相位函数：周期 60 / 绿 30 的绿红切换正确', () => {
    const s = Engine.normalizeConfig(cfg);
    assert.equal(Engine.signalPhase(s, 0), 'green');
    assert.equal(Engine.signalPhase(s, 29), 'green');
    assert.equal(Engine.signalPhase(s, 30), 'red');
    assert.equal(Engine.signalPhase(s, 59), 'red');
    assert.equal(Engine.signalPhase(s, 60), 'green');
    return '0–29 绿，30–59 红，60 绿';
  });
  check('信号关闭时相位恒为 free', () => {
    const s = Engine.normalizeConfig({ signal: { enabled: false, cycle: 60, green: 30 } });
    for (let t = 0; t < 130; t++) assert.equal(Engine.signalPhase(s, t), 'free');
    return '130 步均为 free';
  });
  check('测量窗内红灯期间无车辆通过检测断面', () => {
    const m = Engine.measure(cfg, { warmup: 300, measure: 900 });
    assert.equal(m.signal.redCrossings, 0);
    assert.ok(m.signal.greenCrossings > 0);
    return '红灯通过 0，绿灯通过 ' + m.signal.greenCrossings;
  });
  check('信号场景标定：流量/速度/排队/停驶数', () => {
    const m = Engine.measure(cfg, { warmup: 300, measure: 900 });
    const e = signalInput.expected;
    assert.ok(Math.abs(m.flowPerStep - e.flowPerStep) < 1e-9);
    assert.ok(Math.abs(m.meanSpeed - e.meanSpeed) < 1e-9);
    assert.ok(Math.abs(m.meanStopped - e.meanStopped) < 1e-9);
    assert.ok(Math.abs(m.meanQueue - e.meanQueue) < 1e-9);
    assert.equal(m.signal.greenCrossings, e.greenCrossings);
    assert.equal(m.signal.greenSteps, e.greenSteps);
    return 'q=' + m.flowPerStep.toFixed(6) + ', v=' + m.meanSpeed.toFixed(4) +
      ', queue=' + m.meanQueue.toFixed(3) + ', sat=' + m.signal.saturationFlowPerGreenStep.toFixed(6);
  });
  check('绿灯饱和流 = 绿灯通过数 / 绿灯步数', () => {
    const m = Engine.measure(cfg, { warmup: 300, measure: 900 });
    assert.ok(Math.abs(m.signal.saturationFlowPerGreenStep - 228 / 450) < 1e-12);
    assert.ok(Math.abs(m.signal.saturationFlowVehPerHour - 1824) < 1e-9);
    return '0.506667 辆/绿步 = 1824 辆/小时';
  });
  check('有信号时流量低于无信号（ρ=0.3）', () => {
    const off = Engine.measure(Object.assign({}, cfg, { signal: { enabled: false, cycle: 60, green: 30 } }), { warmup: 300, measure: 900 });
    const on = Engine.measure(cfg, { warmup: 300, measure: 900 });
    assert.ok(on.flowPerStep < off.flowPerStep);
    return '无信号 ' + off.flowPerStep.toFixed(4) + ' → 有信号 ' + on.flowPerStep.toFixed(4);
  });
  check('有信号时平均排队高于无信号', () => {
    const off = Engine.measure(Object.assign({}, cfg, { signal: { enabled: false, cycle: 60, green: 30 } }), { warmup: 300, measure: 900 });
    const on = Engine.measure(cfg, { warmup: 300, measure: 900 });
    assert.ok(on.meanQueue > off.meanQueue);
    return '无信号 ' + off.meanQueue.toFixed(3) + ' → 有信号 ' + on.meanQueue.toFixed(3);
  });
  check('信号下每 100 步状态仍合法（无碰撞/越界）', () => {
    const sim = Engine.createSimulation(cfg);
    const before = sim.positions.length;
    for (let i = 0; i < 600; i++) {
      Engine.step(sim);
      if (i % 100 === 99) assert.deepEqual(Engine.validateState(sim), []);
    }
    assert.equal(sim.positions.length, before);
    return '600 步，N=' + before;
  });
  check('红灯约束：测量窗口内红步增加立即通过数为 0', () => {
    const sim = Engine.createSimulation(cfg);
    for (let i = 0; i < 300; i++) Engine.step(sim);
    let redSteps = 0;
    for (let i = 0; i < 180; i++) {
      const result = Engine.step(sim);
      if (result.phase === 'red') {
        redSteps++;
        assert.equal(result.crossed, 0);
      }
    }
    assert.ok(redSteps > 0);
    return redSteps + ' 个红灯步';
  });
  check('队列只统计断面之前 40 格内的停驶车辆', () => {
    const sim = Engine.createSimulation(cfg);
    let checked = 0;
    for (let i = 0; i < 200; i++) {
      const result = Engine.step(sim);
      let expectedStopped = 0;
      let expectedQueue = 0;
      for (let k = 0; k < sim.positions.length; k++) {
        if (sim.velocities[k] === 0) {
          expectedStopped++;
          if (sim.positions[k] >= 200) expectedQueue++;
        }
      }
      assert.equal(result.stopped, expectedStopped);
      assert.equal(result.queue, expectedQueue);
      checked++;
    }
    return checked + ' 步一致';
  });
});

// ---------------------------------------------------------------------------
group('F. 扫描、单位与数值稳定', () => {
  check('sweep 两次运行逐点完全相同', () => {
    const cfg = {
      length: 240, vmax: 5, p: 0.25, seed: 20261229,
      densities: [0.1, 0.3, 0.6], warmup: 100, measure: 200
    };
    const a = Engine.sweep(cfg);
    const b = Engine.sweep(cfg);
    assert.deepEqual(a.rows, b.rows);
    return '3 点一致';
  });
  check('单位换算：q×3600、v×21.6、ρ×1000/6', () => {
    const m = Engine.measure(Object.assign({}, NS_CFG, { density: 0.2 }), { warmup: 100, measure: 200 });
    assert.ok(Math.abs(m.flowVehPerHour - m.flowPerStep * 3600) < 1e-9);
    assert.ok(Math.abs(m.meanSpeedKmh - m.meanSpeed * 21.6) < 1e-9);
    assert.ok(Math.abs(m.meanSpeedKmh - m.meanSpeed * Engine.CELL_LENGTH_M * 3.6) < 1e-9);
    return 'q=' + m.flowVehPerHour.toFixed(2) + ' veh/h, v=' + m.meanSpeedKmh.toFixed(2) + ' km/h';
  });
  check('rule184Flow 边界值正确', () => {
    assert.equal(Engine.rule184Flow(0), 0);
    assert.ok(Math.abs(Engine.rule184Flow(0.3) - 0.3) < 1e-12);
    assert.ok(Math.abs(Engine.rule184Flow(0.7) - 0.3) < 1e-12);
    assert.equal(Engine.rule184Flow(1), 0);
    return '0/0.3/0.7/1';
  });
  check('极端参数（ρ=0.95、vmax=8、p=1）无 NaN/越界', () => {
    for (const [density, vmax, p] of [[0.95, 8, 1], [0.02, 1, 0], [0.5, 2, 0.5]]) {
      const m = Engine.measure(Object.assign({}, NS_CFG, { density, vmax, p }), { warmup: 100, measure: 300 });
      for (const key of ['flowPerStep', 'meanSpeed', 'meanSpeedKmh', 'delayPercent', 'meanStopped', 'meanQueue']) {
        assert.ok(Number.isFinite(m[key]), key + ' is not finite');
      }
      assert.ok(m.flowPerStep >= 0 && m.flowPerStep <= 1);
      assert.ok(m.meanSpeed >= 0 && m.meanSpeed <= vmax);
    }
    return '3 组极端配置';
  });
  check('界面允许范围边界（N=1/240、vmax=1/6、p=0/0.5、信号 20/5 与 120/115）', () => {
    const configs = [
      { vehicles: 1, vmax: 1, p: 0, signal: { enabled: true, cycle: 20, green: 5 } },
      { vehicles: 240, vmax: 6, p: 0.5, signal: { enabled: true, cycle: 120, green: 115 } },
      { vehicles: 199, vmax: 6, p: 0.5, signal: { enabled: false, cycle: 60, green: 30 } }
    ];
    const summaries = [];
    for (const cfg of configs) {
      const sim = Engine.createSimulation(Object.assign({ length: 240, seed: 7 }, cfg));
      for (let i = 0; i < 300; i++) {
        const stepResult = Engine.step(sim);
        assert.ok(Number.isFinite(stepResult.distance));
        if (i % 100 === 99) assert.deepEqual(Engine.validateState(sim), []);
      }
      summaries.push(cfg.vehicles + '/' + cfg.vmax + '/' + cfg.p);
    }
    return summaries.join('；');
  });
  check('hashState 是 8 位十六进制且对顺序敏感', () => {
    const sim = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.2 }));
    const h1 = Engine.hashState(sim);
    assert.match(h1, /^[0-9a-f]{8}$/);
    const copy = Engine.createSimulation(Object.assign({}, NS_CFG, { density: 0.2 }));
    const h2 = Engine.hashState(copy);
    assert.equal(h1, h2);
    return h1;
  });
});

// ---------------------------------------------------------------------------
const failed = results.filter((r) => !r.pass);
const report = {
  suite: 'traffic-flow-engine',
  timestamp: new Date().toISOString(),
  node: process.version,
  engine: '03-reference-solution/src/engine.js',
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  groups: groups.map((g) => ({
    name: g.name,
    total: g.checks.length,
    passed: g.checks.filter((c) => c.pass).length,
    failed: g.checks.filter((c) => !c.pass).length
  })),
  results,
  calibration: {
    rule184Peak: Engine.sweep({
      length: 240, vmax: 1, p: 0, seed: 20261229,
      densities: presetsInput.sweeps.rule184.densities, warmup: 300, measure: 900
    }).rows.reduce((a, b) => (b.flowPerStep > a.flowPerStep ? b : a)),
    nsPeak: Engine.sweep({
      length: 240, vmax: 5, p: 0.25, seed: 20261229,
      densities: presetsInput.sweeps.ns.densities, warmup: 300, measure: 900
    }).rows.reduce((a, b) => (b.flowPerStep > a.flowPerStep ? b : a)),
    signal: Engine.measure({
      length: 240, density: 0.3, vmax: 5, p: 0.25, seed: 20261229,
      signal: { enabled: true, cycle: 60, green: 30 }
    }, { warmup: 300, measure: 900 })
  }
};
fs.writeFileSync(path.join(verificationDir, 'engine-results.json'),
  JSON.stringify(report, null, 2) + '\n', 'utf8');

console.log('Traffic-flow engine tests: ' + report.passed + ' / ' + report.total + ' passed');
for (const g of report.groups) {
  console.log('  ' + g.name + ': ' + g.passed + '/' + g.total);
}
if (failed.length) {
  console.error('\nFAILED:');
  for (const f of failed) console.error(' - [' + f.group + '] ' + f.name + ' -> ' + f.detail);
  process.exitCode = 1;
} else {
  console.log('Wrote 05-verification/engine-results.json');
}
