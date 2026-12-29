# 交通流实验室 —— B1 Visual Coding 题包

**B1 Visual Coding · 物理与工程仿真 · 交通流 · 中等（#04827）**
平台代发题目包 | ClawHunt 订单 #13838 | 四部分齐全、参考成品可运行、rubric 二值可判定、来源与授权说明完整。

> 本包为**原创合成教学题**，不是真实客户委托，也不是真人设计师/工程师制作；全部内容由 AI 代理制作，已如实披露。详见 [`SOURCES.md`](SOURCES.md)。代码 MIT，文档/图形/数据 CC0-1.0，明确允许 AI 训练、评测与改写。

## 这单交付了什么

一道完整的“交通流 · Visual Coding 物理与工程仿真 · 中等”题，放在一个仓库/目录中：

| 部分 | 位置 | 内容 |
| --- | --- | --- |
| 1. 原始需求 | [`01-original-request.md`](01-original-request.md) | 三轮演进：环形 NS 仿真 → 基本图与校核 → 信号/时空图/链接/无障碍 |
| 2. 输入素材 | [`02-inputs/`](02-inputs/) | 界面线框图、模型示意、设计说明、模型与预设 JSON、19+19 点标定 CSV、信号参考 JSON |
| 3. 参考成品 | [`03-reference-solution/`](03-reference-solution/) | 纯静态可运行网页（仿真/基本图/时空图/校核）、运行说明、81 项 Node 测试、137 项浏览器检查 |
| 4. 验收 rubric | [`04-rubric/`](04-rubric/) | 55 项二值条件（40 项 critical），覆盖视觉、功能、定量、来源合规；JSON + Markdown |
| 验证材料 | [`05-verification/`](05-verification/) | 原始测试结果、8 张截图、测试报告、rubric 逐项证据 |

## 对照客户的 5 条验收标准

| 客户验收标准 | 本包的对应物 | 怎么核对 |
| --- | --- | --- |
| 1. 四部分齐全，放一个目录/仓库 | 上表四部分 + `README`/`SOURCES`/`LICENSE` 均在同一个仓库 | 看目录树；`README` 第 2 节 |
| 2. 参考成品在干净环境启动运行，与需求逐条对应 | 纯前端零依赖；双击或本地服务器可开；`file://` 与 HTTP 都已实测 | `node 03-reference-solution/tests/engine.test.js` → 81/81；`run-browser-checks.mjs` → 137/137；截图见 `05-verification/screenshots/` |
| 3. rubric 对视觉、功能、定量结果有是/否条件 | 55 项，按 A–F 分组，每项只有“是/否”；★ critical；有明确达标线 | `04-rubric/rubric.md`；`rubric.json` 可程序读取 |
| 4. 素材来源与授权，覆盖训练并允许改写 | `SOURCES.md` 逐项来源/制作方式/权利状态；MIT + CC0；明确覆盖 AI 训练/评测/改写 | 读 `SOURCES.md` 第 1、6 节；`LICENSE.md` |
| 5. 属指定场景与题型，不与其他单重复 | B1 Visual Coding / 物理与工程仿真 / 交通流 / 中等；单车道环形 NS + 信号 + 基本图；题目与数据均为本单新作 | `01-original-request.md`；`02-inputs/presets.json`；无其他单内容混入 |

## 参考成品速览

- **模型**：单车道环形道路 `L=240`、1 格=6 m、1 步=1 s；Nagel–Schreckenberg 并行更新；`mulberry32` 唯一随机源；`vmax=5`、`p=0.25`、`seed=20261229` 为默认。
- **四个页签**：
  - 仿真：预设、车辆数/vmax/p/seed、固定配时信号、播放/暂停/单步/重置/速度、环形画布、实时读数；
  - 基本图：NS 与规则 184 各 19 点（预热 300 + 测量 900）、双轴图、参考/解析叠加、悬停、表、CSV；
  - 时空图：轨迹按速度着色，密度/步数/信号可调，PNG 导出；
  - 校核：8 项对表（规则 184、NS、q=ρv、信号流量/速度、停驶/排队、红绿过车、饱和流、确定性），不改变当前仿真。
- **可核对数字**：
  - 规则 184 的 19 点与 `min(ρ,1−ρ)` 最大偏差 **5.55e-17** 辆/步；
  - NS 的 19 点与标定 CSV 最大偏差 **4.81e-9** 辆/步；峰值 ρ=0.15，q=0.498648 辆/步（1795 veh/h）；
  - 信号参考（ρ=0.30，60/30）：q=0.252319 辆/步、v̄=0.841065 格/步、平均停驶 45.30、平均排队 17.80、绿灯通过 228、红灯通过 0、饱和流 1824 veh/h；
  - 同 seed 500 步状态一致，换 seed 不一致。
- **质量**：81/81 Node 测试、137/137 浏览器检查；在 1440×900、1024×768、390×844 三个视口、四个页签均无页面级横向滚动；`file://` 直接打开与 HTTP 都已验证；无 console error。
- **依赖**：参考成品零运行时依赖。测试侧：Node ≥18（模型测试）；Node ≥22 + 本机 Chrome/Edge（浏览器检查）；无需 `npm install`。

## 快速开始

```bash
# 1) 看成品（任选一种）
node 03-reference-solution/serve.mjs     # http://127.0.0.1:8080/
# 或直接双击 03-reference-solution/index.html

# 2) 模型与数据契约（81 项）
node 03-reference-solution/tests/engine.test.js

# 3) 浏览器 / 响应式 / 深链 / file:// / 截图（137 项）
node 03-reference-solution/tests/run-browser-checks.mjs

# 4) 重新生成标定数据与嵌入副本
node 03-reference-solution/tools/make-reference-data.cjs

# 5) 由 rubric.json 重新渲染 rubric.md
node 04-rubric/render-rubric.cjs

# 6) 重新生成文件清单（任何文件改动后）
node tools/make-manifest.cjs
```

更详细的模型口径、测量定义、测试明细与已知边界见 [`03-reference-solution/README.md`](03-reference-solution/README.md)；测试环境与结果见 [`05-verification/test-report.md`](05-verification/test-report.md)。

## 目录树

```
.
├── 01-original-request.md          三轮原始需求
├── 02-inputs/
│   ├── reference-ui.svg            界面线框图（A–G 标注）
│   ├── model-rules.svg             模型与单位示意
│   ├── design-brief.md             版式、组件、交互、无障碍、数据绑定
│   ├── presets.json                模型口径/默认值/预设/扫描/信号参考（唯一来源）
│   ├── calibration-series.csv      19 个规则184 + 19 个 NS 参考点
│   └── signal-reference.json       信号参考结果与容差
├── 03-reference-solution/
│   ├── index.html / styles.css
│   ├── src/{engine,data,renderer,app}.js
│   ├── tests/{engine.test.js,browser-suite.js,run-browser-checks.mjs}
│   ├── tools/make-reference-data.cjs
│   ├── serve.mjs / package.json / README.md
├── 04-rubric/
│   ├── rubric.json / rubric.md / render-rubric.cjs
├── 05-verification/
│   ├── engine-results.json / browser-results.json
│   ├── test-report.md / rubric-coverage.md
│   └── screenshots/（8 张）
├── tools/make-manifest.cjs         重新生成文件清单
├── README.md / SOURCES.md / LICENSE.md
├── LICENSE-CODE（MIT） / LICENSE-CONTENT（CC0-1.0）
└── MANIFEST.sha256
```

## 适用范围与边界

- 本包是教学演示与评测数据用途，**不是**标定过的交通工程模型；不可用于道路设计、信号配时、安全评估或真实交通预测。
- 模型是单车道、周期边界、固定配时的元胞自动机；没有换道、匝道、多车道、连续时间跟驰或路网。
- 标定数据只适用于 `L=240` 的给定配置；引擎允许更大范围，但不要拿参考值去校验非标定配置。
- 浏览器自动化只在 Windows + Chrome 159 headless（Node 24.14）上跑过；其他现代浏览器通常可用，但未逐一验证。
- 本包由 AI 代理制作，不是真实客户委托，也没有真人设计师/工程师署名；来源条款风险已在 `SOURCES.md` 第 1 节如实披露。若买方要求“真实委托脱敏”或“真人从业者真实项目”，本包不满足该路径，不应被当作已满足。

## 许可

- 代码：`LICENSE-CODE`（MIT）
- 文档、图形、数据、rubric、验证材料：`LICENSE-CONTENT`（CC0-1.0）
- 统一说明：`LICENSE.md`
- 来源、AI 参与、引用与未确认条件：`SOURCES.md`

明确授权：可用于 AI 模型训练、评测与改写加工；代码保留 MIT 声明即可，CC0 内容无需署名。
