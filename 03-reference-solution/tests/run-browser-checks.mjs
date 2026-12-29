#!/usr/bin/env node
/*
 * Browser verification for Traffic Flow Lab.
 *
 * Requires Node >= 22 (global WebSocket) and a local Chrome/Edge.
 * Starts a temporary static server on 127.0.0.1, drives headless Chrome over
 * the DevTools protocol, runs tests/browser-suite.js, captures screenshots,
 * checks responsive overflow, deep links and file:// loading, and writes
 * 05-verification/browser-results.json.
 *
 * Run from the repository root:
 *   node 03-reference-solution/tests/run-browser-checks.mjs
 * Override the browser with CHROME_PATH=/path/to/chrome.
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const solutionRoot = path.resolve(__dirname, '..');
const verificationDir = path.resolve(__dirname, '..', '..', '05-verification');
const screenshotDir = path.join(verificationDir, 'screenshots');
fs.mkdirSync(screenshotDir, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChrome() {
  const env = process.env.CHROME_PATH;
  const candidates = env ? [env] : [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium'
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.csv': 'text/csv; charset=utf-8',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8'
};

function startServer(root) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        let pathname = decodeURIComponent(url.pathname);
        if (pathname === '/') pathname = '/index.html';
        const filePath = path.resolve(root, '.' + pathname);
        if (!filePath.startsWith(root + path.sep) && filePath !== root) {
          res.writeHead(403); res.end('forbidden'); return;
        }
        fs.readFile(filePath, (err, data) => {
          if (err) {
            res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
            res.end('not found');
            return;
          }
          res.writeHead(200, {
            'content-type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
            'cache-control': 'no-store'
          });
          res.end(data);
        });
      } catch (err) {
        res.writeHead(500); res.end('server error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function waitForJson(url, tries = 120) {
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) return response.json();
    } catch { /* not ready yet */ }
    await sleep(150);
  }
  throw new Error('Chrome DevTools endpoint did not become ready: ' + url);
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (pending) {
          this.pending.delete(message.id);
          if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
          else pending.resolve(message.result);
        }
      } else {
        this.listeners.forEach((fn) => fn(message));
      }
    };
  }
  on(fn) { this.listeners.push(fn); }
  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression, awaitPromise = true) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue: true
    });
    if (result.exceptionDetails) {
      throw new Error('Page exception: ' + JSON.stringify(result.exceptionDetails).slice(0, 2500));
    }
    return result.result ? result.result.value : undefined;
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const chromePath = findChrome();
if (!chromePath) {
  console.error('No Chrome/Edge found. Set CHROME_PATH to a Chromium-based browser executable.');
  process.exit(2);
}

let chrome;
let cdp;
let serverHandle;
let profile;

const suiteResults = [];
const viewportChecks = [];
const screenshots = [];
const consoleErrors = [];

function addCheck(list, name, pass, detail) {
  list.push({ name, pass: !!pass, detail: detail == null ? '' : String(detail) });
}

try {
  const { server, port: httpPort } = await startServer(solutionRoot);
  serverHandle = server;

  const cdpPort = 9300 + Math.floor(Math.random() * 500);
  profile = path.join(os.tmpdir(), 'traffic-lab-browser-check-' + Date.now());
  chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--disable-extensions',
    '--no-first-run',
    '--hide-scrollbars',
    '--remote-debugging-port=' + cdpPort,
    '--user-data-dir=' + profile,
    '--window-size=1440,900',
    '--force-device-scale-factor=1',
    'about:blank'
  ], { stdio: 'ignore' });

  const targets = await waitForJson('http://127.0.0.1:' + cdpPort + '/json/list');
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('No page target found in Chrome');
  cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
  });

  cdp.on((message) => {
    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails;
      consoleErrors.push('exception: ' + (details.text || '') + ' ' +
        ((details.exception && details.exception.description) || ''));
    }
    if (message.method === 'Runtime.consoleAPICalled' &&
        (message.params.type === 'error' || message.params.type === 'assert')) {
      consoleErrors.push('console.' + message.params.type + ': ' +
        message.params.args.map((arg) => arg.value || arg.description || '').join(' '));
    }
    if (message.method === 'Log.entryAdded' && message.params.entry &&
        message.params.entry.level === 'error') {
      consoleErrors.push('log: ' + message.params.entry.text);
    }
  });

  const appUrl = 'http://127.0.0.1:' + httpPort + '/index.html';
  await cdp.send('Page.navigate', { url: appUrl });

  async function waitForApp(label) {
    for (let i = 0; i < 160; i++) {
      try {
        const ready = await cdp.evaluate(
          '!!(window.LabApp && window.__appReady && document.readyState === "complete")', false);
        if (ready) return;
      } catch { /* keep polling */ }
      await sleep(120);
    }
    throw new Error('App did not finish loading' + (label ? ' (' + label + ')' : ''));
  }
  await waitForApp('http');
  await sleep(300);

  async function setViewport(width, height) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 700
    });
    await sleep(320);
  }

  async function screenshot(name) {
    const image = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(screenshotDir, name), Buffer.from(image.data, 'base64'));
    screenshots.push(name);
  }

  async function call(expression) {
    const value = await cdp.evaluate(expression, true);
    await sleep(160);
    return value;
  }

  // ---------------------------------------------------------------- main suite
  console.log('Loaded ' + appUrl);
  console.log('Running browser-suite.js ...');
  const suiteSource = fs.readFileSync(path.join(__dirname, 'browser-suite.js'), 'utf8');
  await cdp.evaluate(suiteSource, false);
  const outcome = await cdp.evaluate('window.__runBrowserSuite()', true);
  if (!outcome || !Array.isArray(outcome.results)) {
    throw new Error('browser-suite returned no results: ' + JSON.stringify(outcome));
  }
  suiteResults.push(...outcome.results);

  // ---------------------------------------------------------------- screenshots (1440x900)
  await setViewport(1440, 900);
  await call('window.LabApp.setTab("sim"); window.LabApp.setPaused(true); window.LabApp.applyPreset("critical"); window.LabApp.runSteps(300);');
  await screenshot('sim-critical-1440.png');

  await call('window.LabApp.applyPreset("signal"); window.LabApp.runSteps(420);');
  await screenshot('sim-signal-1440.png');

  await call('window.LabApp.setTab("basic"); window.LabApp.runSweep("ns");');
  await screenshot('basic-ns-1440.png');

  await call('window.LabApp.setTab("spacetime"); window.LabApp.generateSpacetime({density:0.35, signal:false, steps:480});');
  await screenshot('spacetime-1440.png');

  await call('window.LabApp.generateSpacetime({density:0.35, signal:true, steps:480});');
  await screenshot('spacetime-signal-1440.png');

  await call('window.LabApp.setTab("verify");');
  await screenshot('verify-1440.png');

  // ---------------------------------------------------------------- responsive overflow
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
    await setViewport(width, height);
    for (const tab of ['sim', 'basic', 'spacetime', 'verify']) {
      await call('window.LabApp.setTab("' + tab + '"); window.LabApp.updateHash();');
      const metrics = JSON.parse(await cdp.evaluate(`JSON.stringify((function () {
        return {
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          docScrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          activeTab: (document.querySelector('.tab[aria-selected="true"]') || {}).textContent,
          panelScrollWidth: (document.querySelector('.panel-view:not([hidden])') || {}).scrollWidth
        };
      })())`, false));
      const ok = metrics.docScrollWidth <= metrics.innerWidth + 1 &&
        metrics.bodyScrollWidth <= metrics.innerWidth + 1;
      addCheck(viewportChecks, width + 'x' + height + ' / ' + tab + ': no horizontal overflow', ok,
        JSON.stringify(metrics));
      if (width === 1024 && tab === 'sim') await screenshot('layout-1024x768.png');
      if (width === 390 && tab === 'sim') await screenshot('layout-390x844.png');
    }
    if (width !== 1440) {
      await setViewport(1440, 900);
    }
  }
  await setViewport(1440, 900);

  // ---------------------------------------------------------------- deep link
  const deepUrl = appUrl + '#n=72&vmax=4&p=0.1&seed=7&sig=1&cycle=40&green=20&tab=verify';
  const preDeepErrorCount = consoleErrors.length;
  // A fragment-only change would be a same-document navigation and would not
  // re-run the app; go through about:blank to force a real reload.
  await cdp.send('Page.navigate', { url: 'about:blank' });
  await sleep(150);
  await cdp.send('Page.navigate', { url: deepUrl });
  await waitForApp('deep link');
  await sleep(250);
  const deep = JSON.parse(await cdp.evaluate(`JSON.stringify({
    config: window.LabApp.getConfig(),
    tab: window.LabApp.getState().tab,
    hash: window.location.hash
  })`, false));
  addCheck(viewportChecks, 'deep link restores every parameter', (
    deep.config.vehicles === 72 && deep.config.vmax === 4 &&
    Math.abs(deep.config.p - 0.1) < 1e-9 && deep.config.seed === 7 &&
    deep.config.signal.enabled === true && deep.config.signal.cycle === 40 &&
    deep.config.signal.green === 20 && deep.tab === 'verify'
  ), JSON.stringify(deep));
  addCheck(viewportChecks, 'deep link does not log errors',
    consoleErrors.length === preDeepErrorCount, consoleErrors.slice(preDeepErrorCount).join(' | '));

  // ---------------------------------------------------------------- file:// load
  const fileUrl = pathToFileURL(path.join(solutionRoot, 'index.html')).href;
  const preFileErrorCount = consoleErrors.length;
  await cdp.send('Page.navigate', { url: fileUrl });
  await waitForApp('file://');
  await sleep(250);
  const fileState = JSON.parse(await cdp.evaluate(`JSON.stringify({
    config: window.LabApp.getConfig(),
    tab: window.LabApp.getState().tab,
    vehicles: window.LabApp.getConfig().vehicles
  })`, false));
  addCheck(viewportChecks, 'index.html runs directly from file://', fileState.tab === 'sim' &&
    fileState.vehicles === 36, JSON.stringify(fileState));
  addCheck(viewportChecks, 'file:// load does not log errors',
    consoleErrors.length === preFileErrorCount, consoleErrors.slice(preFileErrorCount).join(' | '));

  // ---------------------------------------------------------------- console
  addCheck(viewportChecks, 'no browser console errors or uncaught exceptions',
    consoleErrors.length === 0, consoleErrors.slice(0, 12).join(' | '));

  const failed = suiteResults.concat(viewportChecks).filter((check) => !check.pass);
  const total = suiteResults.length + viewportChecks.length;
  const userAgent = await cdp.evaluate('navigator.userAgent', false);
  const report = {
    suite: 'traffic-flow-browser',
    timestamp: new Date().toISOString(),
    node: process.version,
    browser: chromePath,
    userAgent,
    url: appUrl,
    total,
    passed: total - failed.length,
    failed: failed.length,
    suiteChecks: suiteResults.length,
    viewportChecks: viewportChecks.length,
    results: suiteResults.concat(viewportChecks),
    consoleErrors,
    deepLink: deep,
    fileLoad: fileState,
    screenshots
  };
  fs.writeFileSync(path.join(verificationDir, 'browser-results.json'),
    JSON.stringify(report, null, 2) + '\n', 'utf8');

  console.log('Browser checks: ' + report.passed + ' / ' + report.total + ' passed');
  if (failed.length) {
    console.error('FAILED checks:');
    for (const check of failed) console.error(' - ' + check.name + (check.detail ? ' -> ' + check.detail : ''));
  }
  if (consoleErrors.length) {
    console.error('Console errors: ' + consoleErrors.slice(0, 8).join(' | '));
  }
  console.log('Screenshots: ' + screenshots.join(', '));
  console.log('Wrote 05-verification/browser-results.json');
  if (failed.length) process.exitCode = 1;
} catch (err) {
  console.error('browser check run failed:', err && err.stack ? err.stack : err);
  process.exitCode = 2;
} finally {
  if (cdp) cdp.close();
  if (chrome) {
    try { chrome.kill(); } catch { /* ignore */ }
  }
  if (serverHandle) {
    try { serverHandle.close(); } catch { /* ignore */ }
  }
  if (profile) {
    await sleep(450);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}
