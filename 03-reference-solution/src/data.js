/*
 * Embedded copy of 02-inputs/presets.json, calibration-series.csv and
 * signal-reference.json. The app never fetches files, so it also runs from
 * file://. Regenerate with:
 *   node 03-reference-solution/tools/make-reference-data.cjs
 * Do not edit by hand; tests compare this file with the input files.
 */
(function (root) {
  'use strict';
  var data = {
  "schema": "traffic-flow-lab-inputs/1.0",
  "unit": {
    "cellLengthM": 6,
    "stepSeconds": 1,
    "density": "N / L（辆/格）",
    "flow": "测量窗内总行驶格数 / (L × 步数)（辆/步）",
    "speed": "测量窗内总行驶格数 / (N × 步数)（格/步）",
    "flowVehPerHour": "flowPerStep × 3600",
    "speedKmh": "speedCellsPerStep × 6 × 3.6",
    "densityVehPerKm": "density × 1000 / 6"
  },
  "model": {
    "name": "Nagel–Schreckenberg 单车道环形元胞自动机",
    "reference": "Nagel, K. & Schreckenberg, M. (1992). A cellular automaton model for freeway traffic. Journal de Physique I, 2(12), 2221–2229.",
    "rng": "mulberry32(seed >>> 0)，每个随机数由以下公式生成：a=(a+0x6D2B79F5)|0; t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; 输出((t^(t>>>14))>>>0)/4294967296",
    "init": "对 0..L-1 做部分 Fisher–Yates：第 i 步取 j=i+floor(rng()×(L−i)) 后交换；前 N 个格子为车辆位置并按升序排序；所有初始速度 = vmax。随机数流不因初始化结束而重置。",
    "rules": [
      "每步按位置升序对车辆做并行速度更新：v ← min(v+1, vmax)。",
      "前车净间距 gap = (前车位置 − 本车位置 + L) mod L − 1；v ← min(v, gap)。",
      "若信号为红且本车不在 0 号格：v ← min(v, L−1−本车位置)，即不得在本步进入 0 号格。",
      "每车每步消耗一个 rng()；若 rng() < p 则 v ← max(v−1, 0)（p=0 时也消耗随机数）。",
      "全部车辆并行移动 x ← (x+v) mod L；越过 L−1→0 记一次通过检测断面。",
      "信号相位：t（0 起始）满足 (t mod cycle) < green 为绿，否则为红；绿灯包含起点。",
      "更新后按位置升序保存车辆，位置与速度成对保留。"
    ],
    "measurement": "每个密度新建一次仿真（同一 seed）；先预热 warmup 步，再测量 measure 步。flow = Δ总行驶格数/(L×measure)，speed = Δ总行驶格数/(N×measure)。",
    "queueDefinition": "队列长度 = 位置在 [L−40, L−1] 内且速度为 0 的车辆数；平均排队为测量窗/运行期内的逐步平均。"
  },
  "defaults": {
    "length": 240,
    "density": 0.15,
    "vmax": 5,
    "p": 0.25,
    "seed": 20261229,
    "signal": {
      "enabled": false,
      "cycle": 60,
      "green": 30
    }
  },
  "presets": [
    {
      "id": "free",
      "name": "自由流",
      "note": "低密度，几乎无相互作用。",
      "density": 0.05,
      "vmax": 5,
      "p": 0.25,
      "seed": 20261229,
      "signal": {
        "enabled": false,
        "cycle": 60,
        "green": 30
      }
    },
    {
      "id": "critical",
      "name": "临界密度",
      "note": "默认场景：流量接近峰值，速度开始下降。",
      "density": 0.15,
      "vmax": 5,
      "p": 0.25,
      "seed": 20261229,
      "signal": {
        "enabled": false,
        "cycle": 60,
        "green": 30
      }
    },
    {
      "id": "jam",
      "name": "拥堵",
      "note": "高密度，走走停停并形成向后传播的拥堵波。",
      "density": 0.6,
      "vmax": 5,
      "p": 0.25,
      "seed": 20261229,
      "signal": {
        "enabled": false,
        "cycle": 60,
        "green": 30
      }
    },
    {
      "id": "rule184",
      "name": "规则 184",
      "note": "vmax=1、p=0 的确定性极限，可解析对照。",
      "density": 0.5,
      "vmax": 1,
      "p": 0,
      "seed": 20261229,
      "signal": {
        "enabled": false,
        "cycle": 60,
        "green": 30
      }
    },
    {
      "id": "signal",
      "name": "信号控制",
      "note": "0 号格设固定配时信号：周期 60 步，绿灯 30 步。",
      "density": 0.3,
      "vmax": 5,
      "p": 0.25,
      "seed": 20261229,
      "signal": {
        "enabled": true,
        "cycle": 60,
        "green": 30
      }
    }
  ],
  "sweeps": {
    "ns": {
      "length": 240,
      "vmax": 5,
      "p": 0.25,
      "seed": 20261229,
      "densities": [
        0.05,
        0.1,
        0.15,
        0.2,
        0.25,
        0.3,
        0.35,
        0.4,
        0.45,
        0.5,
        0.55,
        0.6,
        0.65,
        0.7,
        0.75,
        0.8,
        0.85,
        0.9,
        0.95
      ],
      "warmup": 300,
      "measure": 900
    },
    "rule184": {
      "length": 240,
      "vmax": 1,
      "p": 0,
      "seed": 20261229,
      "densities": [
        0.05,
        0.1,
        0.15,
        0.2,
        0.25,
        0.3,
        0.35,
        0.4,
        0.45,
        0.5,
        0.55,
        0.6,
        0.65,
        0.7,
        0.75,
        0.8,
        0.85,
        0.9,
        0.95
      ],
      "warmup": 300,
      "measure": 900
    }
  },
  "signalReference": {
    "length": 240,
    "density": 0.3,
    "vmax": 5,
    "p": 0.25,
    "seed": 20261229,
    "signal": {
      "enabled": true,
      "cycle": 60,
      "green": 30
    },
    "warmup": 300,
    "measure": 900
  },
  "ui": {
    "defaultPreset": "critical",
    "stepsPerSecondOptions": [
      5,
      10,
      20,
      40
    ],
    "defaultStepsPerSecond": 20,
    "queueWindowCells": 40,
    "spacetime": {
      "length": 240,
      "vmax": 5,
      "p": 0.25,
      "seed": 20261229,
      "warmup": 100,
      "steps": 480,
      "density": 0.35,
      "signal": {
        "enabled": false,
        "cycle": 60,
        "green": 30
      }
    }
  },
  "calibration": {
    "rule184": [
      {
        "density": 0.05,
        "vehicles": 12,
        "flowPerStep": 0.05,
        "flowVehPerHour": 180,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.05
      },
      {
        "density": 0.1,
        "vehicles": 24,
        "flowPerStep": 0.1,
        "flowVehPerHour": 360,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.1
      },
      {
        "density": 0.15,
        "vehicles": 36,
        "flowPerStep": 0.15,
        "flowVehPerHour": 540,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.15
      },
      {
        "density": 0.2,
        "vehicles": 48,
        "flowPerStep": 0.2,
        "flowVehPerHour": 720,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.2
      },
      {
        "density": 0.25,
        "vehicles": 60,
        "flowPerStep": 0.25,
        "flowVehPerHour": 900,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.25
      },
      {
        "density": 0.3,
        "vehicles": 72,
        "flowPerStep": 0.3,
        "flowVehPerHour": 1080,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.3
      },
      {
        "density": 0.35,
        "vehicles": 84,
        "flowPerStep": 0.35,
        "flowVehPerHour": 1260,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.35
      },
      {
        "density": 0.4,
        "vehicles": 96,
        "flowPerStep": 0.4,
        "flowVehPerHour": 1440,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.4
      },
      {
        "density": 0.45,
        "vehicles": 108,
        "flowPerStep": 0.45,
        "flowVehPerHour": 1620,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.45
      },
      {
        "density": 0.5,
        "vehicles": 120,
        "flowPerStep": 0.5,
        "flowVehPerHour": 1800,
        "meanSpeed": 1,
        "meanSpeedKmh": 21.6,
        "delayPercent": 0,
        "analytic": 0.5
      },
      {
        "density": 0.55,
        "vehicles": 132,
        "flowPerStep": 0.45,
        "flowVehPerHour": 1620,
        "meanSpeed": 0.81818182,
        "meanSpeedKmh": 17.6727,
        "delayPercent": 18.1818,
        "analytic": 0.45
      },
      {
        "density": 0.6,
        "vehicles": 144,
        "flowPerStep": 0.4,
        "flowVehPerHour": 1440,
        "meanSpeed": 0.66666667,
        "meanSpeedKmh": 14.4,
        "delayPercent": 33.3333,
        "analytic": 0.4
      },
      {
        "density": 0.65,
        "vehicles": 156,
        "flowPerStep": 0.35,
        "flowVehPerHour": 1260,
        "meanSpeed": 0.53846154,
        "meanSpeedKmh": 11.6308,
        "delayPercent": 46.1538,
        "analytic": 0.35
      },
      {
        "density": 0.7,
        "vehicles": 168,
        "flowPerStep": 0.3,
        "flowVehPerHour": 1080,
        "meanSpeed": 0.42857143,
        "meanSpeedKmh": 9.2571,
        "delayPercent": 57.1429,
        "analytic": 0.3
      },
      {
        "density": 0.75,
        "vehicles": 180,
        "flowPerStep": 0.25,
        "flowVehPerHour": 900,
        "meanSpeed": 0.33333333,
        "meanSpeedKmh": 7.2,
        "delayPercent": 66.6667,
        "analytic": 0.25
      },
      {
        "density": 0.8,
        "vehicles": 192,
        "flowPerStep": 0.2,
        "flowVehPerHour": 720,
        "meanSpeed": 0.25,
        "meanSpeedKmh": 5.4,
        "delayPercent": 75,
        "analytic": 0.2
      },
      {
        "density": 0.85,
        "vehicles": 204,
        "flowPerStep": 0.15,
        "flowVehPerHour": 540,
        "meanSpeed": 0.17647059,
        "meanSpeedKmh": 3.8118,
        "delayPercent": 82.3529,
        "analytic": 0.15
      },
      {
        "density": 0.9,
        "vehicles": 216,
        "flowPerStep": 0.1,
        "flowVehPerHour": 360,
        "meanSpeed": 0.11111111,
        "meanSpeedKmh": 2.4,
        "delayPercent": 88.8889,
        "analytic": 0.1
      },
      {
        "density": 0.95,
        "vehicles": 228,
        "flowPerStep": 0.05,
        "flowVehPerHour": 180,
        "meanSpeed": 0.05263158,
        "meanSpeedKmh": 1.1368,
        "delayPercent": 94.7368,
        "analytic": 0.05
      }
    ],
    "ns": [
      {
        "density": 0.05,
        "vehicles": 12,
        "flowPerStep": 0.23725,
        "flowVehPerHour": 854.1,
        "meanSpeed": 4.745,
        "meanSpeedKmh": 102.492,
        "delayPercent": 5.1,
        "analytic": null
      },
      {
        "density": 0.1,
        "vehicles": 24,
        "flowPerStep": 0.46971759,
        "flowVehPerHour": 1690.9833,
        "meanSpeed": 4.69717593,
        "meanSpeedKmh": 101.459,
        "delayPercent": 6.0565,
        "analytic": null
      },
      {
        "density": 0.15,
        "vehicles": 36,
        "flowPerStep": 0.49864815,
        "flowVehPerHour": 1795.1333,
        "meanSpeed": 3.32432099,
        "meanSpeedKmh": 71.8053,
        "delayPercent": 33.5136,
        "analytic": null
      },
      {
        "density": 0.2,
        "vehicles": 48,
        "flowPerStep": 0.48831019,
        "flowVehPerHour": 1757.9167,
        "meanSpeed": 2.44155093,
        "meanSpeedKmh": 52.7375,
        "delayPercent": 51.169,
        "analytic": null
      },
      {
        "density": 0.25,
        "vehicles": 60,
        "flowPerStep": 0.454625,
        "flowVehPerHour": 1636.65,
        "meanSpeed": 1.8185,
        "meanSpeedKmh": 39.2796,
        "delayPercent": 63.63,
        "analytic": null
      },
      {
        "density": 0.3,
        "vehicles": 72,
        "flowPerStep": 0.43834259,
        "flowVehPerHour": 1578.0333,
        "meanSpeed": 1.46114198,
        "meanSpeedKmh": 31.5607,
        "delayPercent": 70.7772,
        "analytic": null
      },
      {
        "density": 0.35,
        "vehicles": 84,
        "flowPerStep": 0.40586111,
        "flowVehPerHour": 1461.1,
        "meanSpeed": 1.15960317,
        "meanSpeedKmh": 25.0474,
        "delayPercent": 76.8079,
        "analytic": null
      },
      {
        "density": 0.4,
        "vehicles": 96,
        "flowPerStep": 0.38081481,
        "flowVehPerHour": 1370.9333,
        "meanSpeed": 0.95203704,
        "meanSpeedKmh": 20.564,
        "delayPercent": 80.9593,
        "analytic": null
      },
      {
        "density": 0.45,
        "vehicles": 108,
        "flowPerStep": 0.35413426,
        "flowVehPerHour": 1274.8833,
        "meanSpeed": 0.78696502,
        "meanSpeedKmh": 16.9984,
        "delayPercent": 84.2607,
        "analytic": null
      },
      {
        "density": 0.5,
        "vehicles": 120,
        "flowPerStep": 0.32341667,
        "flowVehPerHour": 1164.3,
        "meanSpeed": 0.64683333,
        "meanSpeedKmh": 13.9716,
        "delayPercent": 87.0633,
        "analytic": null
      },
      {
        "density": 0.55,
        "vehicles": 132,
        "flowPerStep": 0.29407407,
        "flowVehPerHour": 1058.6667,
        "meanSpeed": 0.53468013,
        "meanSpeedKmh": 11.5491,
        "delayPercent": 89.3064,
        "analytic": null
      },
      {
        "density": 0.6,
        "vehicles": 144,
        "flowPerStep": 0.26560648,
        "flowVehPerHour": 956.1833,
        "meanSpeed": 0.44267747,
        "meanSpeedKmh": 9.5618,
        "delayPercent": 91.1465,
        "analytic": null
      },
      {
        "density": 0.65,
        "vehicles": 156,
        "flowPerStep": 0.23495833,
        "flowVehPerHour": 845.85,
        "meanSpeed": 0.36147436,
        "meanSpeedKmh": 7.8078,
        "delayPercent": 92.7705,
        "analytic": null
      },
      {
        "density": 0.7,
        "vehicles": 168,
        "flowPerStep": 0.20418981,
        "flowVehPerHour": 735.0833,
        "meanSpeed": 0.29169974,
        "meanSpeedKmh": 6.3007,
        "delayPercent": 94.166,
        "analytic": null
      },
      {
        "density": 0.75,
        "vehicles": 180,
        "flowPerStep": 0.1742037,
        "flowVehPerHour": 627.1333,
        "meanSpeed": 0.2322716,
        "meanSpeedKmh": 5.0171,
        "delayPercent": 95.3546,
        "analytic": null
      },
      {
        "density": 0.8,
        "vehicles": 192,
        "flowPerStep": 0.14034722,
        "flowVehPerHour": 505.25,
        "meanSpeed": 0.17543403,
        "meanSpeedKmh": 3.7894,
        "delayPercent": 96.4913,
        "analytic": null
      },
      {
        "density": 0.85,
        "vehicles": 204,
        "flowPerStep": 0.10692593,
        "flowVehPerHour": 384.9333,
        "meanSpeed": 0.12579521,
        "meanSpeedKmh": 2.7172,
        "delayPercent": 97.4841,
        "analytic": null
      },
      {
        "density": 0.9,
        "vehicles": 216,
        "flowPerStep": 0.07226389,
        "flowVehPerHour": 260.15,
        "meanSpeed": 0.08029321,
        "meanSpeedKmh": 1.7343,
        "delayPercent": 98.3941,
        "analytic": null
      },
      {
        "density": 0.95,
        "vehicles": 228,
        "flowPerStep": 0.03714815,
        "flowVehPerHour": 133.7333,
        "meanSpeed": 0.03910331,
        "meanSpeedKmh": 0.8446,
        "delayPercent": 99.2179,
        "analytic": null
      }
    ]
  },
  "signalReferenceExpected": {
    "density": 0.3,
    "vehicles": 72,
    "flowPerStep": 0.25231944444444443,
    "flowVehPerHour": 908.3499999999999,
    "meanSpeed": 0.8410648148148148,
    "meanSpeedKmh": 18.166999999999998,
    "delayPercent": 83.1787037037037,
    "meanStopped": 45.29666666666667,
    "meanQueue": 17.801111111111112,
    "greenCrossings": 228,
    "redCrossings": 0,
    "greenSteps": 450,
    "redSteps": 450,
    "saturationFlowPerGreenStep": 0.5066666666666667,
    "saturationFlowVehPerHour": 1824.0000000000002
  },
  "signalReferenceTolerances": {
    "flowPerStep": 0.005,
    "meanSpeed": 0.005,
    "meanStopped": 0.05,
    "meanQueue": 0.05,
    "greenCrossings": 2,
    "redCrossings": 0,
    "greenSteps": 0,
    "saturationFlowPerGreenStep": 0.005
  },
  "generatedBy": "03-reference-solution/tools/make-reference-data.cjs",
  "generatedAt": "2026-12-29T08:41:56.075Z"
};
  if (typeof module === 'object' && module.exports) module.exports = data;
  if (root) root.TrafficData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this);
