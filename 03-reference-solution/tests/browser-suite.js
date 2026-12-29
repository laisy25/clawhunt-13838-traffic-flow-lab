/*
 * Browser verification suite (injected into the page by run-browser-checks.mjs).
 * Returns { results: [{name, pass, detail}] } and does not throw.
 */
window.__runBrowserSuite = async function () {
  'use strict';
  const results = [];
  const A = window.LabApp;
  const E = window.TrafficEngine;
  const D = window.TrafficData;
  const R = window.TrafficRenderer;

  function rec(name, pass, detail) {
    results.push({
      name: name,
      pass: !!pass,
      detail: detail == null ? '' : String(detail)
    });
  }
  function ck(name, cond, detail) { rec(name, cond, detail); }
  function eq(name, actual, expected, detail) {
    const ok = actual === expected;
    rec(name, ok, ok ? (detail || '') : ('actual=' + actual + ' expected=' + expected + (detail ? ' ' + detail : '')));
  }
  function near(name, actual, expected, tol, detail) {
    const ok = Math.abs(actual - expected) <= tol;
    rec(name, ok, 'actual=' + actual + ' expected=' + expected + ' tol=' + tol + (detail ? ' ' + detail : ''));
  }
  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  async function waitFor(fn, timeoutMs) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeoutMs || 5000)) {
      try { if (fn()) return true; } catch (err) { /* keep waiting */ }
      await wait(50);
    }
    return false;
  }
  function nonEmpty(canvas) {
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 64) {
      if (data[i] + data[i + 1] + data[i + 2] > 90) count++;
    }
    return count;
  }
  function fire(el, type, Ctor) {
    const C = Ctor || Event;
    el.dispatchEvent(new C(type, { bubbles: true }));
  }

  // ---------------------------------------------------------------- boot
  ck('LabApp / engine / data / renderer are exposed', !!(A && E && D && R));
  ck('document is complete', document.readyState === 'complete');
  ck('page title names the lab', /交通流实验室/.test(document.title), document.title);
  ck('three canvases exist', document.querySelectorAll('canvas').length === 3,
    document.querySelectorAll('canvas').length);
  ck('all form controls have labels', Array.prototype.every.call(
    document.querySelectorAll('input, select'),
    function (el) { return (el.labels && el.labels.length > 0) || el.getAttribute('aria-label'); }
  ));
  ck('canvas has an accessible role and label',
    document.getElementById('ring-canvas').getAttribute('role') === 'img' &&
    /环形道路仿真/.test(document.getElementById('ring-canvas').getAttribute('aria-label') || ''));
  ck('no resources come from another origin', performance.getEntriesByType('resource').every(function (entry) {
    return entry.name.indexOf(location.origin) === 0 || entry.name.indexOf('data:') === 0;
  }), performance.getEntriesByType('resource').map(function (e) { return e.name; }).join(' | '));
  ck('footer states the licenses', /MIT/.test(document.querySelector('.page-footer').textContent) &&
    /CC0/.test(document.querySelector('.page-footer').textContent));
  eq('five preset buttons', document.querySelectorAll('#preset-grid .preset').length, 5);
  ck('simulation panel is the initial view',
    !document.getElementById('panel-sim').hidden &&
    document.getElementById('panel-basic').hidden &&
    document.getElementById('panel-spacetime').hidden &&
    document.getElementById('panel-verify').hidden);

  // ---------------------------------------------------------------- pause + reset
  A.setPaused(true);
  A.applyPreset('critical');
  await wait(40);
  let cfg = A.getConfig();
  eq('critical preset vehicles', cfg.vehicles, 36);
  eq('critical preset vmax', cfg.vmax, 5);
  eq('critical preset p', cfg.p, 0.25);
  eq('critical preset seed', cfg.seed, 20261229);
  ck('critical preset signal off', cfg.signal.enabled === false);
  eq('reset returns to step 0', A.getSnapshot().stepIndex, 0);
  ck('critical preset button is active',
    document.querySelector('.preset[data-preset-id="critical"]').getAttribute('aria-pressed') === 'true');
  ck('pause button text reflects paused state',
    document.getElementById('play-pause').textContent === '继续');
  ck('metric card shows N / L', /N = 36 \/ 240/.test(
    document.getElementById('live-density-sub').textContent));
  ck('N = 36 and density subtext', /0\.150/.test(
    document.getElementById('live-density-sub').textContent));

  A.runSteps(300);
  let snap = A.getSnapshot();
  eq('runSteps advances exactly 300 steps', snap.stepIndex, 300);
  ck('q = density * mean speed after 300 steps',
    Math.abs(snap.flowPerStep - snap.density * snap.meanSpeed) < 1e-9,
    snap.flowPerStep + ' vs ' + snap.density * snap.meanSpeed);
  ck('flow is finite and positive', snap.flowPerStep > 0 && isFinite(snap.flowPerStep));
  ck('time badge shows 300 steps', /300/.test(document.getElementById('sim-time').textContent));
  ck('ring canvas is not blank at 1440x900', nonEmpty(document.getElementById('ring-canvas')) > 300,
    nonEmpty(document.getElementById('ring-canvas')));

  // animation loop actually advances while playing
  A.setPaused(false);
  await wait(700);
  A.setPaused(true);
  ck('animation loop advances the simulation', A.getSnapshot().stepIndex > 300,
    A.getSnapshot().stepIndex);

  A.reset();
  eq('reset button / API returns to step 0', A.getSnapshot().stepIndex, 0);
  A.stepOnce();
  eq('single-step advances exactly 1', A.getSnapshot().stepIndex, 1);
  ck('single-step pauses the run', A.getState().paused === true);
  document.getElementById('reset-sim').click();
  await wait(20);
  eq('reset button click returns to step 0', A.getSnapshot().stepIndex, 0);
  document.getElementById('step-once').click();
  await wait(20);
  eq('step-once button click advances 1', A.getSnapshot().stepIndex, 1);

  const pauseButton = document.getElementById('play-pause');
  pauseButton.click();
  await wait(160);
  const afterResume = A.getState();
  pauseButton.click();
  await wait(20);
  ck('play button resumes and pause button pauses',
    afterResume.paused === false && A.getState().paused === true,
    'afterResume=' + afterResume.paused + ' now=' + A.getState().paused);

  const speedSelect = document.getElementById('speed');
  speedSelect.value = '40';
  fire(speedSelect, 'change');
  await wait(20);
  eq('speed select updates steps per second', A.getState().stepsPerSecond, 40);
  speedSelect.value = '20';
  fire(speedSelect, 'change');
  await wait(20);
  eq('speed select can return to 20', A.getState().stepsPerSecond, 20);

  // ---------------------------------------------------------------- presets
  const presetIds = ['free', 'critical', 'jam', 'rule184', 'signal'];
  for (const id of presetIds) {
    const ok = A.applyPreset(id);
    const p = D.presets.find(function (x) { return x.id === id; });
    const c = A.getConfig();
    const expectVehicles = Math.round(p.density * D.defaults.length);
    ck('preset ' + id + ' applies density/vehicles',
      ok && c.vehicles === expectVehicles && c.vmax === p.vmax &&
      Math.abs(c.p - p.p) < 1e-9 && c.seed === p.seed &&
      c.signal.enabled === p.signal.enabled &&
      c.signal.cycle === p.signal.cycle && c.signal.green === p.signal.green,
      JSON.stringify(c));
  }
  A.applyPreset('critical');
  document.querySelector('.preset[data-preset-id="free"]').click();
  await wait(20);
  eq('preset button click applies the free preset', A.getConfig().vehicles, 12);
  document.querySelector('.preset[data-preset-id="critical"]').click();
  await wait(20);
  eq('preset button click applies the critical preset', A.getConfig().vehicles, 36);

  // ---------------------------------------------------------------- UI bindings
  const elVehicles = document.getElementById('vehicles');
  elVehicles.value = '60';
  fire(elVehicles, 'input');
  await wait(20);
  eq('vehicles slider updates config', A.getConfig().vehicles, 60);
  eq('vehicles slider resets step', A.getSnapshot().stepIndex, 0);

  const elVmax = document.getElementById('vmax');
  elVmax.value = '4';
  fire(elVmax, 'input');
  await wait(20);
  eq('vmax slider updates config', A.getConfig().vmax, 4);
  ck('vmax output text uses km/h', /86 km\/h/.test(document.getElementById('vmax-kmh-out').textContent),
    document.getElementById('vmax-kmh-out').textContent);

  const elP = document.getElementById('p');
  elP.value = '0.10';
  fire(elP, 'input');
  await wait(20);
  near('p slider updates config', A.getConfig().p, 0.10, 1e-9);

  const elSeed = document.getElementById('seed');
  elSeed.value = '12345';
  fire(elSeed, 'change');
  await wait(20);
  eq('seed change updates config', A.getConfig().seed, 12345);

  const elSignal = document.getElementById('signal-enabled');
  elSignal.checked = true;
  fire(elSignal, 'change');
  await wait(20);
  ck('signal switch enables signal', A.getConfig().signal.enabled === true);
  ck('signal metrics become visible', document.getElementById('signal-metrics').hidden === false);
  ck('signal-off note is hidden', document.getElementById('signal-off-note').hidden === true);

  const elCycle = document.getElementById('cycle');
  elCycle.value = '40';
  fire(elCycle, 'input');
  await wait(20);
  eq('cycle slider updates config', A.getConfig().signal.cycle, 40);
  eq('green is clamped below cycle', A.getConfig().signal.green <= 35, true);

  const elGreen = document.getElementById('green');
  elGreen.value = '10';
  fire(elGreen, 'input');
  await wait(20);
  eq('green slider updates config', A.getConfig().signal.green, 10);
  ck('green fraction text updates', /25%/.test(document.getElementById('green-fraction').textContent),
    document.getElementById('green-fraction').textContent);

  A.runSteps(200);
  snap = A.getSnapshot();
  ck('signal run has queued vehicles', snap.meanQueue > 0, snap.meanQueue);
  ck('signal run has green crossings', snap.signal.greenCrossings > 0, snap.signal.greenCrossings);
  ck('red phase never has crossings', snap.signal.redCrossings === 0, snap.signal.redCrossings);
  ck('queue readout is numeric', /^[0-9.]+$/.test(document.getElementById('live-queue').textContent),
    document.getElementById('live-queue').textContent);
  ck('saturation readout is numeric', /^[0-9,]+$/.test(document.getElementById('live-sat').textContent),
    document.getElementById('live-sat').textContent);

  // switching back to a non-signal config hides the extra cards again
  A.applyPreset('critical');
  ck('signal metrics hidden again for non-signal preset',
    document.getElementById('signal-metrics').hidden === true &&
    document.getElementById('signal-off-note').hidden === false);

  // custom configuration is indicated
  A.setConfig({ vehicles: 48, vmax: 3, p: 0.5 });
  await wait(20);
  ck('custom config is labelled', /自定义配置/.test(document.getElementById('preset-note').textContent),
    document.getElementById('preset-note').textContent);
  ck('no preset is pressed for a custom config',
    Array.prototype.every.call(document.querySelectorAll('#preset-grid .preset'),
      function (b) { return b.getAttribute('aria-pressed') === 'false'; }));
  A.applyPreset('critical');

  // ---------------------------------------------------------------- keyboard
  document.body.focus();
  document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
  await wait(20);
  ck('space toggles pause', A.getState().paused === false);
  document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
  await wait(20);
  ck('space toggles pause back', A.getState().paused === true);
  const beforeArrow = A.getSnapshot().stepIndex;
  document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true }));
  await wait(20);
  eq('arrow-right advances one step', A.getSnapshot().stepIndex, beforeArrow + 1);
  document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r', bubbles: true }));
  await wait(20);
  eq('R resets the simulation', A.getSnapshot().stepIndex, 0);

  // ---------------------------------------------------------------- hash
  A.applyPreset('critical');
  A.updateHash();
  const hash = A.getHash();
  ck('hash carries all simulation parameters',
    /n=36/.test(hash) && /vmax=5/.test(hash) && /p=0\.25/.test(hash) &&
    /seed=20261229/.test(hash) && /sig=0/.test(hash) && /cycle=60/.test(hash) && /green=30/.test(hash),
    hash);
  document.getElementById('copy-link').click();
  await wait(250);
  ck('copy-link reports a status', document.getElementById('copy-status').textContent.length > 0,
    document.getElementById('copy-status').textContent);

  // ---------------------------------------------------------------- tabs
  document.getElementById('tab-basic').click();
  const autoSweep = await waitFor(function () {
    return A.getSweep().rows.length === 19 && !A.getSweep().running;
  }, 20000);
  ck('basic tab auto-runs the NS sweep', autoSweep, A.getSweep().rows.length);
  ck('basic tab is selected', document.getElementById('tab-basic').getAttribute('aria-selected') === 'true');
  ck('only the basic panel is shown',
    !document.getElementById('panel-basic').hidden &&
    document.getElementById('panel-sim').hidden &&
    document.getElementById('panel-spacetime').hidden &&
    document.getElementById('panel-verify').hidden);
  let sweep = A.getSweep();
  eq('NS sweep has 19 rows', sweep.rows.length, 19);
  eq('NS sweep reference rows', sweep.referenceRows.length, 19);
  let maxNsDiff = 0;
  sweep.rows.forEach(function (row, i) {
    maxNsDiff = Math.max(maxNsDiff, Math.abs(row.flowPerStep - D.calibration.ns[i].flowPerStep));
  });
  ck('NS sweep matches calibration-series.csv', maxNsDiff < 1e-6, maxNsDiff);
  ck('NS sweep peak is near density 0.15', Math.abs(
    sweep.rows.reduce(function (a, b) { return b.flowPerStep > a.flowPerStep ? b : a; }).density - 0.15) < 1e-9);
  eq('sweep table has 19 body rows', document.querySelectorAll('#sweep-tbody tr').length, 19);
  ck('sweep summary includes peak and residual',
    /峰值/.test(document.getElementById('sweep-summary').textContent) &&
    /残差/.test(document.getElementById('sweep-summary').textContent));
  ck('chart canvas is drawn', nonEmpty(document.getElementById('fd-chart')) > 300,
    nonEmpty(document.getElementById('fd-chart')));
  ck('chart has an accessible summary label',
    /19 个测点/.test(document.getElementById('fd-chart').getAttribute('aria-label') || ''));
  ck('chart height is reasonable', document.getElementById('fd-chart').getBoundingClientRect().height >= 300);

  document.getElementById('sweep-run').click();
  ck('scan button disables and shows a computing state while running',
    document.getElementById('sweep-run').disabled &&
    /计算中/.test(document.getElementById('sweep-run').textContent));
  const rerun = await waitFor(function () {
    return A.getSweep().rows.length === 19 && !A.getSweep().running;
  }, 20000);
  ck('scan button re-runs the sweep and restores controls', rerun);

  const csv = A.getSweepCsv();
  const csvLines = csv.trim().split(/\r?\n/);
  eq('CSV has header + 19 rows', csvLines.length, 20);
  ck('CSV header names flow and speed', /flow_per_step/.test(csvLines[0]) && /speed_cells_per_step/.test(csvLines[0]));
  ck('CSV first data row is density 0.05', /^0\.0500,12,/.test(csvLines[1]), csvLines[1]);
  ck('CSV last data row is density 0.95', /^0\.9500,228,/.test(csvLines[19]), csvLines[19]);

  const chart = document.getElementById('fd-chart');
  const chartBefore = chart.toDataURL();
  const box = chart.getBoundingClientRect();
  chart.dispatchEvent(new MouseEvent('mousemove', {
    bubbles: true,
    clientX: box.left + box.width * 0.42,
    clientY: box.top + box.height * 0.5
  }));
  await wait(60);
  const chartHover = chart.toDataURL();
  ck('hovering the chart adds a tooltip', chartHover !== chartBefore);
  chart.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
  await wait(60);

  const refBox = document.getElementById('sweep-reference');
  const chartWithRef = chart.toDataURL();
  refBox.checked = false;
  fire(refBox, 'change');
  await wait(60);
  ck('reference toggle redraws the chart', chart.toDataURL() !== chartWithRef);
  refBox.checked = true;
  fire(refBox, 'change');
  await wait(60);

  A.runSweep('rule184');
  await wait(80);
  sweep = A.getSweep();
  eq('rule184 sweep has 19 rows', sweep.rows.length, 19);
  let maxRuleDiff = 0;
  sweep.rows.forEach(function (row) {
    maxRuleDiff = Math.max(maxRuleDiff, Math.abs(row.flowPerStep - E.rule184Flow(row.density)));
  });
  ck('rule184 sweep matches min(rho, 1-rho)', maxRuleDiff < 1e-9, maxRuleDiff);
  eq('rule184 mode button is pressed',
    document.getElementById('sweep-mode-rule184').getAttribute('aria-pressed'), 'true');
  ck('rule184 summary mentions analytic comparison',
    /解析/.test(document.getElementById('sweep-summary').textContent));
  ck('rule184 table still has 19 rows', document.querySelectorAll('#sweep-tbody tr').length === 19);
  ck('CSV can be generated for rule184', A.getSweepCsv().trim().split(/\r?\n/).length === 20);

  document.getElementById('tab-sim').click();
  await wait(80);
  ck('sim tab becomes visible again',
    !document.getElementById('panel-sim').hidden &&
    document.getElementById('panel-basic').hidden);

  document.getElementById('tab-sim').dispatchEvent(new KeyboardEvent('keydown', {
    key: 'ArrowRight', code: 'ArrowRight', bubbles: true
  }));
  await wait(80);
  ck('arrow keys switch tabs', A.getState().tab === 'basic' &&
    document.getElementById('tab-basic').getAttribute('aria-selected') === 'true');
  document.getElementById('tab-sim').click();
  await wait(80);

  // ---------------------------------------------------------------- space-time
  document.getElementById('tab-spacetime').click();
  const stReady = await waitFor(function () { return A.getSpacetimeMeta() !== null; }, 8000);
  ck('space-time tab auto-generates a diagram', stReady);
  let stMeta = A.getSpacetimeMeta();
  ck('default space-time meta', stMeta && stMeta.steps === 480 && stMeta.signal.enabled === false &&
    stMeta.length === 240 && stMeta.vmax === 5, JSON.stringify(stMeta));
  ck('space-time status is populated', /已生成/.test(document.getElementById('st-status').textContent),
    document.getElementById('st-status').textContent);
  ck('space-time canvas is drawn', nonEmpty(document.getElementById('st-canvas')) > 400,
    nonEmpty(document.getElementById('st-canvas')));
  ck('space-time aria-label mentions steps', /记录 480 步/.test(
    document.getElementById('st-canvas').getAttribute('aria-label') || ''));
  const png = A.getSpacetimePng();
  ck('space-time PNG export is a non-trivial data URL', !!png && png.indexOf('data:image/png') === 0 && png.length > 20000,
    png ? png.length : 0);

  const stDensity = document.getElementById('st-density');
  stDensity.value = '0.5';
  fire(stDensity, 'input');
  eq('space-time density output updates', document.getElementById('st-density-out').textContent, '0.50');
  document.getElementById('st-signal').checked = true;
  document.getElementById('st-steps').value = '240';
  document.getElementById('st-generate').click();
  await wait(80);
  stMeta = A.getSpacetimeMeta();
  ck('space-time regenerates with chosen density/signal/steps',
    Math.abs(stMeta.density - 0.5) < 1e-9 && stMeta.signal.enabled === true && stMeta.steps === 240,
    JSON.stringify(stMeta));
  ck('space-time PNG regenerates', (A.getSpacetimePng() || '').length > 20000);

  document.getElementById('tab-sim').click();
  await wait(80);

  // ---------------------------------------------------------------- verification
  A.applyPreset('critical');
  A.runSteps(120);
  const stepBeforeVerify = A.getSnapshot().stepIndex;
  document.getElementById('tab-verify').click();
  await wait(60);
  ck('verify tab is selected', document.getElementById('tab-verify').getAttribute('aria-selected') === 'true');
  document.getElementById('verify-run').click();
  ck('verify button disables and shows a computing state while running',
    document.getElementById('verify-run').disabled &&
    /计算中/.test(document.getElementById('verify-status').textContent));
  const verified = await waitFor(function () {
    return A.getVerification() !== null && !document.getElementById('verify-run').disabled;
  }, 30000);
  ck('verify button runs the checks and re-enables itself', verified);
  const ver = A.getVerification();
  ck('all verification checks pass', ver && ver.allPass === true, ver ? (ver.passed + '/' + ver.total) : 'null');
  eq('eight checks are reported', ver.total, 8);
  ck('verification table has 8 rows', document.querySelectorAll('#verify-tbody tr').length === 8);
  ck('verification table has only passing verdicts',
    Array.prototype.every.call(document.querySelectorAll('#verify-tbody .verdict'),
      function (el) { return el.textContent === '通过'; }));
  ck('verification summary shows the overall pass',
    /通过/.test(document.getElementById('verify-summary').textContent) &&
    !/未通过/.test(document.getElementById('verify-summary').textContent));
  ck('verification status reports all passed',
    /全部通过/.test(document.getElementById('verify-status').textContent),
    document.getElementById('verify-status').textContent);
  ck('verification did not change the live simulation',
    A.getSnapshot().stepIndex === stepBeforeVerify,
    'before=' + stepBeforeVerify + ' after=' + A.getSnapshot().stepIndex);
  ck('verification rule184 max diff is tiny', ver.rule184MaxDiff < 1e-9, ver.rule184MaxDiff);
  ck('verification NS max diff is tiny', ver.nsMaxDiff < 1e-6, ver.nsMaxDiff);
  ck('verification signal flow matches', Math.abs(ver.signal.flowPerStep - D.signalReferenceExpected.flowPerStep) < 1e-9);
  ck('verification red crossings are zero', ver.signal.redCrossings === 0);
  ck('verification green crossings match', ver.signal.greenCrossings === D.signalReferenceExpected.greenCrossings);

  document.getElementById('tab-sim').click();
  await wait(80);
  A.setPaused(true);
  A.applyPreset('critical');
  A.runSteps(300);

  return { results: results };
};
