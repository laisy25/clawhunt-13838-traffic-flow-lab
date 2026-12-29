# 交通流实验室 —— 参考成品

《交通流实验室》是 B1 Visual Coding · 物理与工程仿真 · 交通流 · 中等（#04827）题包的参考实现。它是一个纯静态、离线可运行的交互式网页：单车道环形道路上的 Nagel–Schreckenberg 元胞自动机、基本图扫描、固定配时信号、时空图，以及与输入数据的自动校核。

- **运行方式**：直接双击 `index.html`，或在仓库根目录执行 `node 03-reference-solution/serve.mjs` 后打开 <http://127.0.0.1:8080/>。
- **零构建、零运行时依赖**：没有 npm 依赖、框架、外部字体、图片、图标库、CDN 或网络请求。
- **目标浏览器**：近期 Chrome / Edge / Firefox / Safari；实际自动化验证环境为 Windows + Node 24.14 + Chrome 159 headless。更老的浏览器未验证。
- **界面语言**：中文；`lang="zh-CN"`。

## 文件地图

```
index.html                 页面结构、四个页签、所有控件与可访问名称
styles.css                 深色控制室主题、三栏/两栏/单栏响应式
src/engine.js              模型核心（无 DOM；Node 与浏览器均可 require）
src/data.js                输入数据的嵌入副本（由 tools 脚本生成，不手工改）
src/renderer.js            Canvas 绘制：环形道路、基本图、时空图
src/app.js                 状态、控件、页签、扫描、导出、校核、URL hash
tests/engine.test.js       Node 自测（无依赖）
tests/browser-suite.js     浏览器交互/渲染检查（注入页面运行）
tests/run-browser-checks.mjs  起本地服务器、用 CDP 驱动无头 Chrome、截图与报告
tools/make-reference-data.cjs  由引擎重新生成 calibration/signal 数据与 data.js
serve.mjs                  无依赖的本地静态服务器（仅为方便）
package.json               仅放脚本入口，不需要 npm install
```

## 快速开始

```bash
# 1) 直接运行
node 03-reference-solution/serve.mjs
# 打开 http://127.0.0.1:8080/

# 2) 模型 / 数据契约 / 信号 / 不变量测试（Node >= 18）
node 03-reference-solution/tests/engine.test.js

# 3) 浏览器检查（Node >= 22 内置 WebSocket；本机 Chrome/Edge）
node 03-reference-solution/tests/run-browser-checks.mjs
# 可用 CHROME_PATH 指定浏览器；也可在 03-reference-solution 下执行 npm test / npm run test:browser

# 4) 重新生成参考数据（改了 presets.json 后）
node 03-reference-solution/tools/make-reference-data.cjs
```

测试结果写入 `05-verification/`：

- `engine-results.json`：**81/81** 通过。
- `browser-results.json`：**137/137** 通过（含 1440×900 / 1024×768 / 390×844 × 4 个页签的溢出检查、深链与 `file://`）。
- `screenshots/`：8 张实际渲染截图。
- 最新一次环境：Node v24.14.0，Chrome 159 headless（Windows），2026-12-29（见结果文件 timestamp）。

## 模型与单位

以下口径与 `../02-inputs/presets.json` 的 `model` 字段一致；不要自行改动随机流或更新顺序，否则无法复现参考数据。

- 单车道环形道路，`L = 240`，周期边界；1 格 = 6 m，1 步 = 1 s，环形长度 1.44 km。
- 车辆占据 1 格；位置为 `0..L-1` 整数。`N = round(ρL)`；初始速度均为 `vmax`。
- 随机源只有 `mulberry32(seed >>> 0)`；初始化用部分 Fisher–Yates 选 N 个格，升序；初始化后随机数流不重置。
- 每步按位置升序并行更新：
  1. `v ← min(v + 1, vmax)`；
  2. `v ← min(v, gap)`，`gap = (前车位置 − 本车位置 + L) mod L − 1`（只有一辆车时 `gap = L − 1`）；
  3. 仅当信号红且 `x > 0`：`v ← min(v, L − 1 − x)`，本步不得进入 0 号格；
  4. 每车每步消耗一个 `rng()`（`p = 0` 也消耗）；若 `rng() < p`，`v ← max(v − 1, 0)`；
  5. 并行移动 `x ← (x + v) mod L`；越过 `L−1 → 0` 记一次通过检测断面。
- 移动后按位置升序保存位置与速度。
- 信号相位：对步号 `t`（从 0 开始），`t mod cycle < green` 为绿，否则为红（绿灯含起点）。
- 排队：位置在 `[L−40, L−1]` 且速度为 0 的车辆数；平均排队为测量/运行期内的逐步平均。
- 饱和流：绿灯通过检测断面的车辆数 / 绿灯步数，换算为辆/小时。

学习/调参时请注意：`p` 的效应是降低自由流速度并诱发走走停停；`vmax` 提高会提高自由流流量但也改变临界密度；信号会在高密度下造成排队回溢。参考场景的数值只用于教学对表，不是真实路段精度。

## 测量与关键数值

测量窗口：每个密度独立仿真；同一 seed；预热 300 步，测量 900 步。

```
flowPerStep = Δ总行驶格数 / (L × 测量步数)
meanSpeed   = Δ总行驶格数 / (N × 测量步数)
q(辆/小时)  = flowPerStep × 3600
v(km/h)     = meanSpeed × 21.6
密度(辆/km) = ρ × 1000 / 6
q = ρ × meanSpeed（周期边界恒等式）
```

参考数据（完整 19 点见 `../02-inputs/calibration-series.csv`）：

| 场景 | 结果 |
| --- | --- |
| 规则 184（vmax=1, p=0）19 点 | 与 `min(ρ,1−ρ)` 最大绝对偏差 **5.55e-17** 辆/步；ρ=0.5 时 q=0.5 |
| NS（vmax=5, p=0.25, seed=20261229） | 峰值 ρ=0.15，q=0.498648 辆/步（1795 veh/h），v̄=3.324321 格/步（71.8 km/h）；ρ=0.95 时 q=0.037148 |
| NS 19 点与 CSV 最大偏差 | **4.81e-9** 辆/步（实现与参考值一致） |
| 信号参考场景（ρ=0.30, 60/30） | q=0.252319 辆/步（908.35 veh/h），v̄=0.841065 格/步（18.17 km/h），平均停驶 45.30，平均排队 17.80，绿灯通过 228，红灯通过 0，饱和流 0.506667 辆/绿步（1824 veh/h） |
| 确定性 | 同 seed 500 步状态哈希相同；换 seed 后不同（验证时的哈希示例：`4f1417ef` vs `2c71f2a9`） |
| 无信号 vs 有信号（ρ=0.30） | 无信号 q=0.438343，有信号 q=0.252319；平均排队 4.96 → 17.80 |

## 界面与行为

四个页签：

1. **仿真**：五个预设；车辆数、vmax、p、seed、信号开关/周期/绿灯；播放/暂停、单步、重置、速度四档；环形画布（椭圆路面、检测断面、信号灯、速度着色车辆、图例）；实时读数（流量、速度、密度、延误、停驶；有信号时排队与饱和流）；模型口径折叠说明。
2. **基本图**：NS / 规则 184 两种扫描；19 个密度点；流量与速度双轴图、参考/解析叠加、悬停提示；摘要 chip；19 行表；CSV 导出。首次进入自动跑 NS 扫描。
3. **时空图**：固定 vmax=5、p=0.25、seed=20261229；密度、步数（240/480/720）、信号（60/30）可调；预热 100 步；轨迹按速度着色；标题、参数、坐标轴、色标都画在 Canvas 内；PNG 导出。
4. **校核**：一键跑 8 项（规则 184、NS 标定、q=ρv、信号流量/速度、停驶/排队、红绿过车计数、饱和流、确定性），逐项显示期望/实测/容差/判定；总体通过/未通过。校核使用独立仿真，不改变当前仿真状态。

状态与链接：

- 参数改变会立即以新参数从第 0 步重建仿真（暂停状态保持）。
- 读数面板是“自复位/换参起累计”，包含初始瞬态；稳态对表请使用基本图/校核（预热 300 + 测量 900）。
- URL hash 写入 `n,vmax,p,seed,sig,cycle,green`，非仿真页另含 `tab`；合法参数被收敛到界面范围。
- 空格暂停/继续、→ 单步、`R` 重置；焦点在输入控件上时不拦截。
- 页签 `role=tablist/tab/tabpanel`，`aria-selected` 与 `aria-controls`；点击与左右方向键切换。

## 数据与一致性

- `../02-inputs/presets.json` 是模型、默认值、预设、扫描与信号参考的唯一来源；`calibration-series.csv` 与 `signal-reference.json` 是标定数据。
- 网页运行时不 `fetch`（`file://` 下会被浏览器拦截）；`src/data.js` 是输入数据的嵌入副本，由 `tools/make-reference-data.cjs` 生成。
- `tests/engine.test.js` 逐项比较 `data.js` 与三份输入文件；若只改输入文件而不重新生成 `data.js`，测试会失败。
- `src/engine.js` 无 DOM 依赖，可在 Node 中直接运行；`engine.test.js` 的规则 184 对照、NS 标定、信号指标、确定性检查都直接调用它。

## 测试与证据

```text
node 03-reference-solution/tests/engine.test.js
  Traffic-flow engine tests: 81 / 81 passed
  分组：数据契约 6；规则184 23；NS 标定 25；不变量与确定性 11；信号与排队 10；扫描/单位/边界 6

node 03-reference-solution/tests/run-browser-checks.mjs
  Browser checks: 137 / 137 passed
  含：DOM/API 启动、控件与预设、键盘、页签、扫描、CSV、图表悬停/参考切换、
  时空图与 PNG、校核 8 项、URL 深链、file:// 直接打开、无控制台错误、
  1440/1024/390 × 4 个页签无水平溢出。
```

- `05-verification/engine-results.json`：逐项检查明细与标定摘要。
- `05-verification/browser-results.json`：逐项检查、视口数据、深链、`file://` 状态、截图清单。
- `05-verification/screenshots/`：`sim-critical-1440.png`、`sim-signal-1440.png`、`basic-ns-1440.png`、`spacetime-1440.png`、`spacetime-signal-1440.png`、`verify-1440.png`、`layout-1024x768.png`、`layout-390x844.png`。
- `05-verification/test-report.md` 与 `rubric-coverage.md`：复现说明与 55 条 rubric 的逐项证据。

浏览器检查脚本要求 Node ≥ 22（用内置 WebSocket 直连 CDP）和本机 Chrome/Edge；可用环境变量 `CHROME_PATH` 指定浏览器。它启动一个只监听 127.0.0.1 的临时服务器，不访问外网。模型测试只需要 Node ≥ 18。

## 已知边界

- 单车道、周期边界、元胞 6 m / 步 1 s、固定配时；没有换道、匝道、多车道、连续时间跟驰、行人或路网。模型是教学简化，不是标定过的真实路段模型。
- 随机减速在车辆间独立同分布；不模拟驾驶员异质性、反应时间或天气。
- 实时读数自复位起累计；要与标定对比必须使用对应的预热/测量窗口，而不是看瞬时或初始瞬态。
- UI 允许 `vmax 1–6`、`p 0–0.50`、车辆 1–240、周期 20–120（步长 5）、绿灯 5–周期−5（步长 5）；引擎本身允许 `vmax 1–8`、`p 0–1`、`L 40–600`，但标定数据只对默认 `L=240` 配置适用。
- 显示值四舍五入；判定使用未舍入值（例如流量显示整数 veh/h、速度 1 位小数）。
- 只在 Windows + Chrome 159 headless 上做过自动化浏览器验证；其他 Chromium 版本/系统未逐一验证。`file://` 下的剪贴板可能不可用，此时按钮会更新地址栏并提示手动复制。
- 无移动端专用布局之外的特殊优化；390×844 无水平溢出，但页面需要纵向滚动。

## 许可

- 代码：MIT（仓库根 `../../LICENSE-CODE`）。
- 文档、图形、数据、验证材料：CC0-1.0（`../../LICENSE-CONTENT`）。
- 完整授权与来源说明：`../../SOURCES.md`、`../../LICENSE.md`。明确允许 AI 模型训练、评测与改写加工。
