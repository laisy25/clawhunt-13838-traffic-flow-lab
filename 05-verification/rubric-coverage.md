# Rubric 逐项自检与证据

本文件是参考成品的**自我核对**，不是第三方验收。判定均为“是/否”；这里记录 55 项自检证据。自动化证据来自：

- `05-verification/engine-results.json`：Node 测试 **81/81**（下文简称“引擎 B/C…”）。
- `05-verification/browser-results.json`：浏览器检查 **137/137**（下文简称“浏览器…”）。
- `05-verification/screenshots/`：8 张实际渲染截图。
- 源码与文档：`01-original-request.md`、`02-inputs/`、`03-reference-solution/`、`04-rubric/`、`SOURCES.md`、`LICENSE*`。

> 参考成品自检结果：**55/55 为是**（40 项 critical 全部为是）。这说明参考成品达到了 rubric 的参考线；不代表第三方已经验收。

| 编号 | 自检 | 证据 |
| --- | --- | --- |
| A1 ★ | 是 | 浏览器“index.html runs directly from file://”“simulation panel is the initial view”；`test-report.md` 第 6 节；直接双击与 HTTP 均实测 |
| A2 ★ | 是 | 浏览器“no resources come from another origin”（只列出同源 5 个资源）；源码无外部 URL/字库/CDN/统计；无 fetch |
| A3 ★ | 是 | `README.md`、`03-reference-solution/README.md`：运行方式、文件地图、模型口径、单位、测试命令、环境与边界 |
| A4 ★ | 是 | `tests/engine.test.js`：81/81；B 组规则184、C 组 NS 标定、D 组不变量/确定性、E 组信号、F 组扫描/单位/边界 |
| A5 | 是 | `tests/run-browser-checks.mjs`：137/137（Node ≥22 + Chrome 159 headless）；只在 Windows Chrome 159 上验证，其他浏览器未逐一测 |
| A6 ★ | 是 | 浏览器“no browser console errors or uncaught exceptions”（0）；整个套件覆盖改参、页签、扫描、校核、时空图、导出、深链、file:// |
| B1 ★ | 是 | 引擎 A/B/C 与截图；`presets.json` 的 `unit`；浏览器“default space-time meta”（L=240）与“critical preset vehicles”（N=36, ρ=0.150） |
| B2 ★ | 是 | 引擎 D“初始化位置唯一、有序、范围合法，初速均为 vmax”“同 seed 初始位置相同”“不同 seed 不同”；`model` 字段与 `engine.js` 注释 |
| B3 ★ | 是 | 引擎 B（规则184 23 项）与 C（NS 25 项）对随机流、更新顺序、饱和/拥堵行为的联合验证；`engine.js` 并行更新实现 |
| B4 ★ | 是 | 引擎 B 19 个点全部 ≤1e-9；浏览器“rule184 sweep matches min(rho, 1-rho)”与校核“规则 184（19 点）”；`verify-1440.png` |
| B5 ★ | 是 | 引擎 C 19 个点 vs CSV；浏览器“NS sweep matches calibration-series.csv”（最大 4.81e-9）；校核“NS 标定（19 点）” |
| B6 ★ | 是 | 引擎 C“逐点满足 q = ρ·v（测量定义一致）”；校核“q = ρ·v̄（38 点）”；浏览器“q = density * mean speed after 300 steps” |
| B7 ★ | 是 | 引擎 D“运行 1000 步期间每 100 步状态合法（4 种密度）”“每步车辆数守恒”；引擎 F“界面允许范围边界…” |
| B8 ★ | 是 | 引擎 D 同/异 seed 500 步哈希；校核“确定性（500 步）”；`verify-1440.png` 同 seed 4f1417ef = 4f1417ef，换 seed 2c71f2a9 |
| B9 ★ | 是 | 引擎 E“相位函数…”“测量窗内红灯期间无车辆通过检测断面”；校核“信号过车计数”绿 228 / 红 0 |
| B10 ★ | 是 | 引擎 E“信号场景标定：流量/速度/排队/停驶数”；校核“信号流量 / 平均速度”“信号停驶 / 平均排队”；`signal-reference.json` |
| B11 ★ | 是 | 引擎 E“绿灯饱和流 = 绿灯通过数 / 绿灯步数”“队列只统计断面之前 40 格内的停驶车辆”；校核“绿灯饱和流” |
| B12 | 是 | 引擎 C“q(ρ=0.30, p=0.10) > q(ρ=0.30, p=0.40)”（N=72）；对应界面以车辆数 72、p 0.10/0.40 可复现 |
| B13 | 是 | 引擎 C“q(ρ=0.20, vmax=5) > q(ρ=0.20, vmax=2)”（N=48） |
| B14 | 是 | 引擎 C“NS 基本图为单峰：峰值在 ρ∈[0.10,0.25]…”；浏览器峰值 ρ=0.15；`basic-ns-1440.png` |
| B15 | 是 | 引擎 E“有信号时流量低于无信号（ρ=0.3）”“有信号时平均排队高于无信号”；浏览器信号卡片显隐；`sim-signal-1440.png` |
| B16 ★ | 是 | 引擎 F“单位换算：q×3600、v×21.6…”“CSV 等”；浏览器 CSV 行、表格列；`calibration-series.csv` |
| B17 | 是 | 引擎 F“界面允许范围边界（N=1/240、vmax=1/6、p=0/0.5、信号 20/5 与 120/115）”；设置/归一化测试 |
| C1 ★ | 是 | 浏览器 5 个预设应用检查、预设按钮点击、critical 高亮、自定义配置提示；`presets.json` |
| C2 ★ | 是 | 浏览器 N/vmax/p/seed/信号/cycle/green 绑定、范围与 clamp；引擎 F 归一化/边界；`index.html` 控件范围 |
| C3 ★ | 是 | 浏览器播放/暂停按钮、单步按钮、重置按钮、speed select（40→20）、动画循环推进、单步后暂停 |
| C4 ★ | 是 | 浏览器“metric card shows N / L”“signal metrics become visible”“signal metrics hidden again…”；右栏截图 |
| C5 ★ | 是 | 浏览器自动 NS 扫描、rule184 扫描、CSV 行数、扫描模式按钮；校核 |
| C6 ★ | 是 | 浏览器图表非空、悬停提示改变画布、参考开关重绘、摘要 chip、aria 描述；`basic-ns-1440.png` |
| C7 ★ | 是 | 浏览器 19 行表、CSV 20 行、表头、首/末行；`renderSweepTable` 峰值行高亮；`basic-ns-1440.png` |
| C8 ★ | 是 | 浏览器默认时空图元数据、PNG 导出、重新生成（密度 0.5、信号开、240 步）；`spacetime-*.png` |
| C9 ★ | 是 | 浏览器校核按钮禁用/恢复、8 项全通过、8 行、当前仿真 120→120 不变；`verify-1440.png` |
| C10 ★ | 是 | 浏览器 hash 7 个参数；深链恢复 n/vmax/p/seed/sig/cycle/green/tab；剪贴板降级状态 |
| C11 | 是 | 浏览器空格切换两次、→ 单步、R 重置；“焦点在控件上不拦截”由 document keydown 的 `closest('input, select, textarea, button, a, summary')` 判断 |
| C12 ★ | 是 | 浏览器页签点击、aria-selected、面板显隐、左右方向键切换、返回后数据保留；`index.html` roles |
| C13 ★ | 是 | 浏览器“all form controls have labels”“canvas has an accessible role and label”“space-time aria…”；状态文本（copy/verify/st/sweep） |
| C14 | 是 | 浏览器扫描/校核按钮“计算中”禁用态；copy 失败降级；`sweepSummary` 空态与 `renderSweepTable` 空态代码；导出文件名区分 ns/rule184 |
| D1 ★ | 是 | `sim-critical-1440.png`、`sim-signal-1440.png`；`styles.css` 色板/字体与 `design-brief.md` 对照 |
| D2 ★ | 是 | 浏览器 12 个视口/页签溢出检查；`layout-1024x768.png`、`layout-390x844.png` |
| D3 ★ | 是 | `sim-critical-1440.png` / `sim-signal-1440.png`：椭圆路面、路缘、刻度、检测断面、信号灯文字、速度色、图例；`renderer.js` |
| D4 ★ | 是 | `basic-ns-1440.png`；浏览器图表悬停/参考开关/aria；轴、单位、图例、参考/解析均可见 |
| D5 ★ | 是 | `spacetime-1440.png` / `spacetime-signal-1440.png`；PNG 数据 URL >20,000 字符；画布内标题/参数/轴/色标 |
| D6 | 是 | `basic-ns-1440.png` 表格；CSS `caption`/sticky `th`/卡片滚动/等宽数字；`sweep-tbody` |
| D7 | 是 | `styles.css` `:focus-visible`、disabled/switch 状态；信号文字/速度数值/通过文字；可访问名称测试 |
| D8 | 是 | 1440/1024 截图与 `design-brief.md` 信息层级对照；无遮挡数据的装饰 |
| E1 ★ | 是 | 引擎 A 6/6；浏览器校核；`make-reference-data.cjs` 生成 `data.js`；`data.js` 与 CSV/JSON 逐项比较 |
| E2 ★ | 是 | `README.md`、`03-reference-solution/README.md` 命令；引擎 81/81、浏览器 137/137；`test-report.md` 记录环境/结果 |
| E3 | 是 | `engine.js` 无 DOM，`renderer.js` 只画图，`app.js` 管状态；`data.js` 由工具生成；关键更新顺序有注释；测试无调试输出 |
| E4 | 是 | 浏览器校核结果状态行显示约 0.3 s（`verify-1440.png`）；扫描自动运行在等待窗口内完成；运行中按钮显示“计算中…” |
| E5 | 是 | `03-reference-solution/README.md` “已知边界”；`test-report.md` 第 6 节；README 说明 Chrome 159 验证范围与 file:// 复制降级 |
| F1 ★ | 是 | `SOURCES.md` 第 3、5 节：Nagel & Schreckenberg 1992 + DOI、独立实现、未复制图表/正文、参考数据由脚本生成 |
| F2 ★ | 是 | `SOURCES.md` 第 4 节素材表（无第三方）；浏览器无外部资源；`index.html` favicon 为内联 data URI；无字体文件/库 |
| F3 ★ | 是 | `SOURCES.md` 第 4、7 节；数据文件均为合成标定值；无真实路段/个人数据/凭据；无存储/追踪/上报 |
| F4 ★ | 是 | `LICENSE-CODE` MIT、`LICENSE-CONTENT` CC0-1.0、`LICENSE.md` 明确 AI 训练/评测/改写；`SOURCES.md` 第 6 节 |
| F5 | 是 | `SOURCES.md` 第 1、2 节：原创合成、AI 制作、无真人署名、非真实委托；第 7 节未确认条件；README 明确非标定模型 |

## 复核备注

- 上表中的“浏览器…”均为 `browser-results.json` 中 `results[].name` 的实际检查名（中文名见文件）；“引擎…”为 `engine-results.json` 的 `group`/`name`。
- 视觉项（D1–D8）以截图人工复核为准；自动化只覆盖画布非空、aria、溢出与交互行为，不能替代审美判断。
- 若要把本表当作对外验收材料，请同时附上 `engine-results.json`、`browser-results.json` 与截图，并注明验证环境（Node 24.14 / Chrome 159 headless / Windows）与未验证范围。
