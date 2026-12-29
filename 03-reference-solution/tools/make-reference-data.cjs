#!/usr/bin/env node
/*
 * Regenerates the calibration data in 02-inputs/ and the embedded copy in
 * 03-reference-solution/src/data.js from the reference engine.
 *
 * Usage: node 03-reference-solution/tools/make-reference-data.cjs
 * Requires Node >= 18, no npm install.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../src/engine.js');

const solutionDir = path.resolve(__dirname, '..');
const projectRoot = path.resolve(solutionDir, '..');
const inputsDir = path.join(projectRoot, '02-inputs');
const presetsPath = path.join(inputsDir, 'presets.json');

const presets = JSON.parse(fs.readFileSync(presetsPath, 'utf8'));

function fmt(n, digits) {
  return Number(n).toFixed(digits);
}

function runSweep(series, config) {
  const result = Engine.sweep(config);
  return result.rows.map((row) => ({
    series,
    rho: row.density,
    vehicles: row.vehicles,
    flow_per_step: row.flowPerStep,
    flow_veh_per_hour: row.flowVehPerHour,
    speed_cells_per_step: row.meanSpeed,
    speed_km_per_hour: row.meanSpeedKmh,
    delay_percent: row.delayPercent,
    analytic_flow: row.analytic
  }));
}

const rule184Rows = runSweep('rule184', presets.sweeps.rule184);
const nsRows = runSweep('ns', presets.sweeps.ns);
const allRows = rule184Rows.concat(nsRows);

const header = 'series,rho,vehicles,flow_per_step,flow_veh_per_hour,speed_cells_per_step,speed_km_per_hour,delay_percent,analytic_flow';
const csvLines = [header];
for (const row of allRows) {
  csvLines.push([
    row.series,
    fmt(row.rho, 4),
    row.vehicles,
    fmt(row.flow_per_step, 8),
    fmt(row.flow_veh_per_hour, 4),
    fmt(row.speed_cells_per_step, 8),
    fmt(row.speed_km_per_hour, 4),
    fmt(row.delay_percent, 4),
    row.analytic_flow == null ? '' : fmt(row.analytic_flow, 8)
  ].join(','));
}
fs.writeFileSync(path.join(inputsDir, 'calibration-series.csv'), csvLines.join('\n') + '\n', 'utf8');

const sigCfg = presets.signalReference;
const sig = Engine.measure(sigCfg, { warmup: sigCfg.warmup, measure: sigCfg.measure });
const signalReference = {
  schema: 'traffic-flow-lab-signal-reference/1.0',
  config: {
    length: sigCfg.length,
    density: sigCfg.density,
    vmax: sigCfg.vmax,
    p: sigCfg.p,
    seed: sigCfg.seed,
    signal: sigCfg.signal
  },
  warmup: sigCfg.warmup,
  measure: sigCfg.measure,
  tolerances: {
    flowPerStep: 0.005,
    meanSpeed: 0.005,
    meanStopped: 0.05,
    meanQueue: 0.05,
    greenCrossings: 2,
    redCrossings: 0,
    greenSteps: 0,
    saturationFlowPerGreenStep: 0.005
  },
  expected: {
    density: sig.density,
    vehicles: sig.vehicles,
    flowPerStep: sig.flowPerStep,
    flowVehPerHour: sig.flowVehPerHour,
    meanSpeed: sig.meanSpeed,
    meanSpeedKmh: sig.meanSpeedKmh,
    delayPercent: sig.delayPercent,
    meanStopped: sig.meanStopped,
    meanQueue: sig.meanQueue,
    greenCrossings: sig.signal.greenCrossings,
    redCrossings: sig.signal.redCrossings,
    greenSteps: sig.signal.greenSteps,
    redSteps: sig.signal.redSteps,
    saturationFlowPerGreenStep: sig.signal.saturationFlowPerGreenStep,
    saturationFlowVehPerHour: sig.signal.saturationFlowVehPerHour
  },
  note: '以下数值由本单参考引擎按 presets.json 中 signalReference 配置、warmup=300、measure=900 计算（含初始化与每车每步随机数消耗顺序）。'
};
fs.writeFileSync(path.join(inputsDir, 'signal-reference.json'),
  JSON.stringify(signalReference, null, 2) + '\n', 'utf8');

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

const csvRows = readCsv(path.join(inputsDir, 'calibration-series.csv'));
const calibration = {
  rule184: csvRows.filter((r) => r.series === 'rule184').map((r) => ({
    density: Number(r.rho),
    vehicles: Number(r.vehicles),
    flowPerStep: Number(r.flow_per_step),
    flowVehPerHour: Number(r.flow_veh_per_hour),
    meanSpeed: Number(r.speed_cells_per_step),
    meanSpeedKmh: Number(r.speed_km_per_hour),
    delayPercent: Number(r.delay_percent),
    analytic: Number(r.analytic_flow)
  })),
  ns: csvRows.filter((r) => r.series === 'ns').map((r) => ({
    density: Number(r.rho),
    vehicles: Number(r.vehicles),
    flowPerStep: Number(r.flow_per_step),
    flowVehPerHour: Number(r.flow_veh_per_hour),
    meanSpeed: Number(r.speed_cells_per_step),
    meanSpeedKmh: Number(r.speed_km_per_hour),
    delayPercent: Number(r.delay_percent),
    analytic: null
  }))
};

const data = {
  schema: presets.schema,
  unit: presets.unit,
  model: presets.model,
  defaults: presets.defaults,
  presets: presets.presets,
  sweeps: presets.sweeps,
  signalReference: presets.signalReference,
  ui: presets.ui,
  calibration,
  signalReferenceExpected: signalReference.expected,
  signalReferenceTolerances: signalReference.tolerances,
  generatedBy: '03-reference-solution/tools/make-reference-data.cjs',
  generatedAt: new Date().toISOString()
};

const dataJs = `/*
 * Embedded copy of 02-inputs/presets.json, calibration-series.csv and
 * signal-reference.json. The app never fetches files, so it also runs from
 * file://. Regenerate with:
 *   node 03-reference-solution/tools/make-reference-data.cjs
 * Do not edit by hand; tests compare this file with the input files.
 */
(function (root) {
  'use strict';
  var data = ${JSON.stringify(data, null, 2)};
  if (typeof module === 'object' && module.exports) module.exports = data;
  if (root) root.TrafficData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
fs.writeFileSync(path.join(solutionDir, 'src', 'data.js'), dataJs, 'utf8');

console.log('rule184 rows:', rule184Rows.length, 'ns rows:', nsRows.length);
console.log('NS calibration:');
for (const row of nsRows) {
  console.log('  rho=' + row.rho.toFixed(2), 'q=' + row.flow_per_step.toFixed(6),
    'v=' + row.speed_cells_per_step.toFixed(6));
}
console.log('Signal:', JSON.stringify(signalReference.expected, null, 2));
console.log('Wrote 02-inputs/calibration-series.csv, 02-inputs/signal-reference.json, 03-reference-solution/src/data.js');
