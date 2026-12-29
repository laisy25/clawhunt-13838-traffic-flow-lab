/*
 * Traffic Flow Lab — canvas renderer (original work, MIT licensed).
 * No external images, fonts or libraries. Uses window.TrafficEngine.
 */
(function (root) {
  'use strict';

  var Engine = root.TrafficEngine;
  var FONT = '"Segoe UI", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
  var MONO = '"Cascadia Mono", "SFMono-Regular", Consolas, monospace';
  var BG = '#09111a';
  var STOPS = [
    [0, [255, 90, 95]],
    [0.5, [255, 184, 77]],
    [1, [67, 209, 122]]
  ];

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function speedRgb(v, vmax) {
    var t = vmax > 0 ? clamp(v / vmax, 0, 1) : 0;
    var i;
    for (i = 1; i < STOPS.length; i++) {
      if (t <= STOPS[i][0]) {
        var a = STOPS[i - 1];
        var b = STOPS[i];
        var u = (t - a[0]) / (b[0] - a[0] || 1);
        return [
          Math.round(a[1][0] + (b[1][0] - a[1][0]) * u),
          Math.round(a[1][1] + (b[1][1] - a[1][1]) * u),
          Math.round(a[1][2] + (b[1][2] - a[1][2]) * u)
        ];
      }
    }
    return STOPS[STOPS.length - 1][1].slice();
  }

  function speedCss(v, vmax) {
    var rgb = speedRgb(v, vmax);
    return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }

  function prepCanvas(canvas) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(root.devicePixelRatio || 1, 2.5);
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    var pw = Math.max(1, Math.round(w * dpr));
    var ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h, dpr: dpr };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function dot(ctx, x, y, r, color, alpha, ring) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    if (ring) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = ring;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ ring
  function drawRing(canvas, model) {
    var c = prepCanvas(canvas);
    var ctx = c.ctx, w = c.w, h = c.h;
    var cfg = model.cfg;
    var L = cfg.length;
    var n = model.positions.length;
    var vmax = cfg.vmax;

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);

    // faint dot texture
    ctx.fillStyle = 'rgba(112, 160, 188, 0.12)';
    for (var gx = 18; gx < w; gx += 26) {
      for (var gy = 18; gy < h; gy += 26) {
        ctx.beginPath();
        ctx.arc(gx, gy, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    var cy = h * 0.535;
    var rx = Math.max(60, w * 0.385);
    var ry = Math.max(38, h * 0.295);
    var cx = w / 2;
    var roadW = clamp(h * 0.068, 24, 42);

    // soft vignette around the ring
    var glow = ctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.2, cx, cy, Math.max(rx, ry) * 1.1);
    glow.addColorStop(0, 'rgba(44, 90, 112, 0.16)');
    glow.addColorStop(1, 'rgba(9, 17, 26, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // shoulder, asphalt, edge lines
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#070e15';
    ctx.lineWidth = roadW + 12;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#172431';
    ctx.lineWidth = roadW;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#3c566d';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + roadW / 2 - 1.2, ry + roadW / 2 - 1.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2, rx - roadW / 2 + 1.2), Math.max(2, ry - roadW / 2 + 1.2), 0, 0, Math.PI * 2);
    ctx.stroke();

    // cell ticks every 30 cells
    ctx.strokeStyle = 'rgba(116, 154, 182, 0.35)';
    ctx.lineWidth = 1;
    for (var cell = 0; cell < L; cell += 30) {
      var ta = -Math.PI / 2 + (Math.PI * 2 * cell) / L;
      var ca = Math.cos(ta), sa = Math.sin(ta);
      var ix = cx + (rx - roadW / 2 + 2) * ca;
      var iy = cy + (ry - roadW / 2 + 2) * sa;
      var ox = cx + (rx + roadW / 2 - 2) * ca;
      var oy = cy + (ry + roadW / 2 - 2) * sa;
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ox, oy);
      ctx.stroke();
    }

    // detector at cell 0 (top of the ring)
    var detTop = cy - ry - roadW / 2 + 3;
    var detBottom = cy - ry + roadW / 2 - 3;
    ctx.strokeStyle = 'rgba(77, 208, 225, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(cx, detTop);
    ctx.lineTo(cx, detBottom);
    ctx.stroke();
    ctx.setLineDash([]);

    // vehicles
    var cellPx = (Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)))) / L;
    var carLen = clamp(cellPx * 0.95, 4.5, 13);
    var carW = clamp(cellPx * 1.65, 7.5, 17);
    for (var i = 0; i < n; i++) {
      var theta = -Math.PI / 2 + (Math.PI * 2 * model.positions[i]) / L;
      var px = cx + rx * Math.cos(theta);
      var py = cy + ry * Math.sin(theta);
      var rot = Math.atan2(ry * Math.cos(theta), -rx * Math.sin(theta));
      var color = speedCss(model.velocities[i], vmax);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      if (model.velocities[i] === 0) {
        ctx.shadowColor = 'rgba(255, 90, 95, 0.5)';
        ctx.shadowBlur = 6;
      }
      ctx.fillStyle = color;
      roundRectPath(ctx, -carLen / 2, -carW / 2, carLen, carW, Math.min(3.2, carW / 2));
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = 'rgba(7, 13, 19, 0.38)';
      roundRectPath(ctx, carLen * 0.05, -carW / 2 + 2, Math.max(1.2, carLen * 0.28), Math.max(1, carW - 4), 1.4);
      ctx.fill();
      ctx.restore();
    }

    // signal head above the detector
    var sigX = cx;
    var sigOffset = clamp(h * 0.062, 16, 34);
    var sigY = Math.max(24, cy - ry - roadW / 2 - sigOffset);
    var phase = model.phase || 'free';
    var signalEnabled = !!cfg.signal.enabled;
    ctx.fillStyle = '#0b1620';
    ctx.strokeStyle = '#243b4e';
    ctx.lineWidth = 1;
    roundRectPath(ctx, sigX - 10, sigY - 15, 20, 34, 7);
    ctx.fill();
    ctx.stroke();
    var greenOn = signalEnabled && phase === 'green';
    var redOn = signalEnabled && phase === 'red';
    ctx.beginPath();
    ctx.arc(sigX, sigY - 5, 4, 0, Math.PI * 2);
    ctx.fillStyle = redOn ? '#ff5a5f' : 'rgba(255, 90, 95, 0.22)';
    ctx.fill();
    if (redOn) {
      ctx.shadowColor = 'rgba(255, 90, 95, 0.85)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    }
    ctx.beginPath();
    ctx.arc(sigX, sigY + 8, 4, 0, Math.PI * 2);
    ctx.fillStyle = greenOn ? '#43d17a' : 'rgba(67, 209, 122, 0.22)';
    ctx.fill();
    if (greenOn) {
      ctx.shadowColor = 'rgba(67, 209, 122, 0.85)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    }

    ctx.font = '10px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = signalEnabled
      ? (phase === 'green' ? 'rgba(160, 240, 195, 0.95)' : 'rgba(255, 160, 160, 0.95)')
      : 'rgba(130, 155, 176, 0.8)';
    ctx.fillText(signalEnabled ? (phase === 'green' ? '绿灯' : '红灯') : '信号关闭', sigX + 34, sigY - 2);

    // corner readouts
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '10px ' + MONO;
    ctx.fillStyle = 'rgba(150, 180, 202, 0.72)';
    ctx.fillText('N = ' + n + ' / ' + L + '    ρ = ' + (n / L).toFixed(3), 14, 20);
    ctx.textAlign = 'right';
    ctx.fillText('vmax = ' + vmax + ' 格/步', w - 14, 20);
    ctx.textAlign = 'left';

    // detector label
    ctx.font = '9.5px ' + FONT;
    ctx.fillStyle = 'rgba(105, 192, 207, 0.8)';
    ctx.textAlign = 'center';
    ctx.fillText('检测断面 0', cx, detBottom + 12);
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------------ fundamental diagram
  function niceCeil(value, candidates) {
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i] >= value) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  function drawFundamental(canvas, model) {
    var c = prepCanvas(canvas);
    var ctx = c.ctx, w = c.w, h = c.h;
    var rows = model.rows || [];
    var refRows = model.referenceRows || [];
    var mode = model.mode || 'ns';
    var showRef = model.showReference !== false;
    var hoverIndex = model.hoverIndex == null ? -1 : model.hoverIndex;

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);

    var m = { left: 58, right: 56, top: 40, bottom: 44 };
    var pw = w - m.left - m.right;
    var ph = h - m.top - m.bottom;
    if (pw < 80 || ph < 80) return;

    var maxQ = 0, maxV = 0;
    rows.forEach(function (r) {
      if (r.flowVehPerHour > maxQ) maxQ = r.flowVehPerHour;
      if (r.meanSpeedKmh > maxV) maxV = r.meanSpeedKmh;
    });
    if (showRef) {
      refRows.forEach(function (r) {
        var q = r.flowVehPerHour != null ? r.flowVehPerHour : r.flowPerStep * 3600;
        var v = r.meanSpeedKmh != null ? r.meanSpeedKmh : r.meanSpeed * 21.6;
        if (q > maxQ) maxQ = q;
        if (v > maxV) maxV = v;
      });
    }
    var qMax = niceCeil(Math.max(100, maxQ * 1.08), [500, 1000, 1500, 2000, 2500, 3000]);
    var vMax = niceCeil(Math.max(10, maxV * 1.1), [24, 48, 72, 96, 120, 144, 168, 192]);

    function X(rho) { return m.left + clamp(rho, 0, 1) * pw; }
    function YQ(q) { return m.top + ph * (1 - clamp(q / qMax, 0, 1)); }
    function YV(v) { return m.top + ph * (1 - clamp(v / vMax, 0, 1)); }

    // plot background
    ctx.fillStyle = 'rgba(7, 14, 21, 0.55)';
    ctx.fillRect(m.left, m.top, pw, ph);

    // grid
    ctx.strokeStyle = 'rgba(70, 101, 127, 0.22)';
    ctx.lineWidth = 1;
    ctx.font = '9.5px ' + MONO;
    ctx.fillStyle = 'rgba(145, 173, 196, 0.8)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var i = 0; i <= 4; i++) {
      var yq = m.top + ph * (i / 4);
      ctx.beginPath();
      ctx.moveTo(m.left, yq);
      ctx.lineTo(m.left + pw, yq);
      ctx.stroke();
      ctx.fillStyle = 'rgba(145, 173, 196, 0.8)';
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(qMax * (1 - i / 4))), m.left - 8, yq);
      // right axis speed labels
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 196, 110, 0.8)';
      ctx.fillText(String(Math.round(vMax * (1 - i / 4))), m.left + pw + 8, yq);
    }
    ctx.fillStyle = 'rgba(145, 173, 196, 0.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var j = 0; j <= 5; j++) {
      var rho = j / 5;
      var x = X(rho);
      ctx.strokeStyle = 'rgba(70, 101, 127, 0.16)';
      ctx.beginPath();
      ctx.moveTo(x, m.top);
      ctx.lineTo(x, m.top + ph);
      ctx.stroke();
      ctx.fillStyle = 'rgba(145, 173, 196, 0.8)';
      ctx.fillText(rho.toFixed(1), x, m.top + ph + 7);
    }

    // axis lines
    ctx.strokeStyle = 'rgba(126, 158, 185, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(m.left, m.top);
    ctx.lineTo(m.left, m.top + ph);
    ctx.lineTo(m.left + pw, m.top + ph);
    ctx.stroke();

    // axis titles
    ctx.save();
    ctx.translate(16, m.top + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = '10px ' + FONT;
    ctx.fillStyle = 'rgba(135, 190, 205, 0.9)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('流量 q（辆/小时）', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(w - 14, m.top + ph / 2);
    ctx.rotate(Math.PI / 2);
    ctx.font = '10px ' + FONT;
    ctx.fillStyle = 'rgba(255, 196, 110, 0.9)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('平均速度（km/h）', 0, 0);
    ctx.restore();
    ctx.font = '10px ' + FONT;
    ctx.fillStyle = 'rgba(145, 173, 196, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('密度 ρ（辆/格）', m.left + pw / 2, h - 18);

    if (!rows.length) {
      ctx.font = '12px ' + FONT;
      ctx.fillStyle = 'rgba(145, 173, 196, 0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('点击“运行扫描”生成 19 个密度点', m.left + pw / 2, m.top + ph / 2);
      return;
    }

    // reference / analytic
    if (showRef && refRows.length) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(225, 238, 248, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      refRows.forEach(function (r, idx) {
        var q = r.flowVehPerHour != null ? r.flowVehPerHour : r.flowPerStep * 3600;
        if (idx === 0) ctx.moveTo(X(r.density), YQ(q));
        else ctx.lineTo(X(r.density), YQ(q));
      });
      ctx.stroke();
      ctx.restore();
      if (mode === 'rule184') {
        ctx.save();
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var k = 0; k <= 100; k++) {
          var rr = k / 100;
          var qq = Engine.rule184Flow(rr) * 3600;
          if (k === 0) ctx.moveTo(X(rr), YQ(qq));
          else ctx.lineTo(X(rr), YQ(qq));
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // measured speed (amber)
    ctx.strokeStyle = 'rgba(255, 184, 77, 0.9)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    rows.forEach(function (r, idx) {
      var y = YV(r.meanSpeedKmh);
      if (idx === 0) ctx.moveTo(X(r.density), y);
      else ctx.lineTo(X(r.density), y);
    });
    ctx.stroke();
    rows.forEach(function (r) {
      dot(ctx, X(r.density), YV(r.meanSpeedKmh), 2.6, '#ffb84d', 1);
    });

    // measured flow (cyan)
    ctx.strokeStyle = '#4dd0e1';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    rows.forEach(function (r, idx) {
      var y = YQ(r.flowVehPerHour);
      if (idx === 0) ctx.moveTo(X(r.density), y);
      else ctx.lineTo(X(r.density), y);
    });
    ctx.stroke();
    rows.forEach(function (r) {
      dot(ctx, X(r.density), YQ(r.flowVehPerHour), 3.2, '#4dd0e1', 1);
    });

    // reference hollow markers
    if (showRef) {
      refRows.forEach(function (r) {
        var q = r.flowVehPerHour != null ? r.flowVehPerHour : r.flowPerStep * 3600;
        var v = r.meanSpeedKmh != null ? r.meanSpeedKmh : r.meanSpeed * 21.6;
        dot(ctx, X(r.density), YQ(q), 5, null, 0.85, 'rgba(255, 255, 255, 0.75)');
        dot(ctx, X(r.density), YV(v), 4, null, 0.7, 'rgba(255, 197, 115, 0.75)');
      });
    }

    // legend
    var lx = m.left + 10, ly = m.top + 10;
    ctx.fillStyle = 'rgba(7, 14, 21, 0.82)';
    ctx.strokeStyle = 'rgba(37, 62, 84, 0.9)';
    roundRectPath(ctx, lx, ly, 150, showRef ? 62 : 44, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = '9.5px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#4dd0e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx + 8, ly + 12);
    ctx.lineTo(lx + 24, ly + 12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(200, 220, 236, 0.9)';
    ctx.fillText('测量流量 q', lx + 30, ly + 12);
    ctx.strokeStyle = '#ffb84d';
    ctx.beginPath();
    ctx.moveTo(lx + 8, ly + 28);
    ctx.lineTo(lx + 24, ly + 28);
    ctx.stroke();
    ctx.fillStyle = 'rgba(200, 220, 236, 0.9)';
    ctx.fillText('测量速度 v̄', lx + 30, ly + 28);
    if (showRef) {
      ctx.strokeStyle = 'rgba(235, 245, 255, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(lx + 8, ly + 44);
      ctx.lineTo(lx + 24, ly + 44);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(200, 220, 236, 0.9)';
      ctx.fillText(mode === 'rule184' ? '参考 / 解析' : '参考值', lx + 30, ly + 44);
    }

    // hover guide + tooltip
    if (hoverIndex >= 0 && hoverIndex < rows.length) {
      var row = rows[hoverIndex];
      var hx = X(row.density);
      ctx.strokeStyle = 'rgba(235, 246, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, m.top);
      ctx.lineTo(hx, m.top + ph);
      ctx.stroke();

      var lines = [
        'ρ = ' + row.density.toFixed(2) + '（' + row.vehicles + ' 辆）',
        'q = ' + Math.round(row.flowVehPerHour).toLocaleString('en-US') + ' 辆/小时',
        'v̄ = ' + row.meanSpeedKmh.toFixed(1) + ' km/h',
        '延误 = ' + row.delayPercent.toFixed(1) + '%'
      ];
      ctx.font = '10px ' + MONO;
      var tw = 0;
      lines.forEach(function (line) { tw = Math.max(tw, ctx.measureText(line).width); });
      var boxW = tw + 18, boxH = lines.length * 14 + 12;
      var bx = hx + 12;
      if (bx + boxW > m.left + pw - 4) bx = hx - boxW - 12;
      var by = m.top + 8;
      ctx.fillStyle = 'rgba(7, 14, 21, 0.96)';
      ctx.strokeStyle = 'rgba(77, 208, 225, 0.35)';
      roundRectPath(ctx, bx, by, boxW, boxH, 7);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(218, 234, 247, 0.95)';
      lines.forEach(function (line, li) {
        ctx.fillText(line, bx + 9, by + 14 + li * 14);
      });
    }
  }

  // ------------------------------------------------------------------ space-time
  function buildSpaceTime(config, options) {
    options = options || {};
    var steps = Math.max(1, Math.round(options.steps || 480));
    var warmup = Math.max(0, Math.round(options.warmup == null ? 100 : options.warmup));
    var sim = Engine.createSimulation(config);
    var i, t;
    for (i = 0; i < warmup; i++) Engine.step(sim);
    var L = sim.cfg.length;
    var bg = [9, 17, 26, 255];
    var data = new Uint8ClampedArray(L * steps * 4);
    for (i = 0; i < data.length; i += 4) {
      data[i] = bg[0];
      data[i + 1] = bg[1];
      data[i + 2] = bg[2];
      data[i + 3] = 255;
    }
    function paint(cell, row, rgb) {
      if (cell < 0 || cell >= L || row < 0 || row >= steps) return;
      var p = (row * L + cell) * 4;
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    }
    for (t = 0; t < steps; t++) {
      var result = Engine.step(sim, true);
      var moves = result.moves || [];
      for (i = 0; i < moves.length; i++) {
        var move = moves[i];
        var rgb = speedRgb(move.v, sim.cfg.vmax);
        for (var d = 0; d <= move.v; d++) {
          paint((move.from + d) % L, t, rgb);
        }
      }
    }
    return {
      width: L,
      height: steps,
      data: data,
      meta: {
        length: L,
        density: sim.cfg.vehicles / L,
        vehicles: sim.cfg.vehicles,
        vmax: sim.cfg.vmax,
        p: sim.cfg.p,
        seed: sim.cfg.seed,
        warmup: warmup,
        steps: steps,
        signal: {
          enabled: sim.cfg.signal.enabled,
          cycle: sim.cfg.signal.cycle,
          green: sim.cfg.signal.green
        }
      }
    };
  }

  function drawSpaceTime(canvas, img, meta) {
    var c = prepCanvas(canvas);
    var ctx = c.ctx, w = c.w, h = c.h;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);

    var m = { left: 56, right: 20, top: 54, bottom: 42 };
    var pw = w - m.left - m.right;
    var ph = h - m.top - m.bottom;
    if (pw < 80 || ph < 80) return;

    // titles
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 12px ' + FONT;
    ctx.fillStyle = 'rgba(220, 238, 250, 0.95)';
    ctx.fillText('交通流时空图 · L = ' + meta.length + ' 格（' + (meta.length * 6 / 1000).toFixed(2) + ' km）', 16, 21);
    ctx.font = '10px ' + MONO;
    ctx.fillStyle = 'rgba(135, 165, 190, 0.9)';
    var second = w >= 640
      ? 'ρ = ' + meta.density.toFixed(3) + ' · N = ' + meta.vehicles + ' · vmax = ' + meta.vmax +
        ' · p = ' + meta.p + ' · seed = ' + meta.seed + ' · 预热 ' + meta.warmup + ' 步 · 记录 ' + meta.steps + ' 步 · 信号：' +
        (meta.signal.enabled ? '开（' + meta.signal.green + '/' + meta.signal.cycle + '）' : '关')
      : 'ρ = ' + meta.density.toFixed(3) + ' · N = ' + meta.vehicles + ' · 记录 ' + meta.steps + ' 步';
    ctx.fillText(second, 16, 38);

    // color bar
    if (w >= 640) {
      var cw = 118, ch = 7, cbx = w - cw - 20, cby = 15;
      var grad = ctx.createLinearGradient(cbx, 0, cbx + cw, 0);
      grad.addColorStop(0, 'rgb(255,90,95)');
      grad.addColorStop(0.5, 'rgb(255,184,77)');
      grad.addColorStop(1, 'rgb(67,209,122)');
      ctx.fillStyle = grad;
      roundRectPath(ctx, cbx, cby, cw, ch, 3.5);
      ctx.fill();
      ctx.font = '9px ' + MONO;
      ctx.fillStyle = 'rgba(150, 178, 200, 0.9)';
      ctx.textAlign = 'left';
      ctx.fillText('0', cbx - 10, cby + 7);
      ctx.textAlign = 'right';
      ctx.fillText((meta.vmax * 21.6).toFixed(0) + ' km/h', cbx + cw + 3, cby + 7);
    }

    // draw the image
    if (img && img.width > 0 && img.height > 0) {
      var off = document.createElement('canvas');
      off.width = img.width;
      off.height = img.height;
      var octx = off.getContext('2d');
      var imageData = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
      octx.putImageData(imageData, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, img.width, img.height, m.left, m.top, pw, ph);
    }

    // axes
    ctx.strokeStyle = 'rgba(126, 158, 185, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(m.left, m.top, pw, ph);

    ctx.font = '9.5px ' + MONO;
    ctx.fillStyle = 'rgba(150, 178, 200, 0.9)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var cell = 0; cell <= meta.length; cell += 60) {
      var x = m.left + (cell / meta.length) * pw;
      ctx.strokeStyle = 'rgba(126, 158, 185, 0.3)';
      ctx.beginPath();
      ctx.moveTo(x, m.top + ph);
      ctx.lineTo(x, m.top + ph + 4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(150, 178, 200, 0.9)';
      ctx.fillText(String(cell), x, m.top + ph + 7);
    }
    ctx.font = '10px ' + FONT;
    ctx.fillStyle = 'rgba(145, 173, 196, 0.85)';
    ctx.fillText('格位（1 格 = 6 m）', m.left + pw / 2, m.top + ph + 22);

    ctx.font = '9.5px ' + MONO;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var ySteps = [0, Math.round(meta.steps / 2), meta.steps];
    ySteps.forEach(function (s) {
      var y = m.top + (s / meta.steps) * ph;
      ctx.strokeStyle = 'rgba(126, 158, 185, 0.3)';
      ctx.beginPath();
      ctx.moveTo(m.left - 4, y);
      ctx.lineTo(m.left, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(150, 178, 200, 0.9)';
      ctx.fillText(String(s), m.left - 8, y);
    });
    ctx.save();
    ctx.translate(15, m.top + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = '10px ' + FONT;
    ctx.fillStyle = 'rgba(145, 173, 196, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('时间（步，向下）', 0, 0);
    ctx.restore();
  }

  root.TrafficRenderer = {
    speedRgb: speedRgb,
    speedCss: speedCss,
    drawRing: drawRing,
    drawFundamental: drawFundamental,
    buildSpaceTime: buildSpaceTime,
    drawSpaceTime: drawSpaceTime
  };
})(typeof window !== 'undefined' ? window : globalThis);
