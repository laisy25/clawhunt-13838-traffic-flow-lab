#!/usr/bin/env node
/*
 * Render rubric.md from rubric.json.
 * Usage: node 04-rubric/render-rubric.cjs
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const dir = __dirname;
const data = JSON.parse(fs.readFileSync(path.join(dir, 'rubric.json'), 'utf8'));

const items = data.groups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.id, groupTitle: g.title })));
const critical = items.filter((i) => i.critical).length;

const lines = [];
lines.push('# 《交通流实验室》验收 rubric');
lines.push('');
lines.push('**题目：** ' + data.task);
lines.push('');
lines.push('> ' + data.referenceScore);
lines.push('');
lines.push('## 怎么用');
lines.push('');
lines.push('- 每项只判“是/否”，不评 1–5 分；标 **★** 的是 critical。');
lines.push('- 逐项复核时，建议先跑 `03-reference-solution/tests/engine.test.js` 与（如有 Chrome/Edge）`tests/run-browser-checks.mjs`，再按“复核方法”做人工检查。');
lines.push('- 共 **' + items.length + '** 项，其中 critical **' + critical + '** 项。');
lines.push('- **' + data.passRule + '**');
lines.push('- 参考成品逐项证据见 `05-verification/rubric-coverage.md`；构建/运行说明见 `03-reference-solution/README.md`。');
lines.push('');
lines.push('## 分组');
lines.push('');
lines.push('| 组 | 主题 | 项数 | 其中 critical |');
lines.push('| --- | --- | ---: | ---: |');
for (const group of data.groups) {
  lines.push('| ' + group.id + ' | ' + group.title + ' | ' + group.items.length + ' | ' +
    group.items.filter((i) => i.critical).length + ' |');
}
lines.push('');
for (const group of data.groups) {
  lines.push('## ' + group.id + '. ' + group.title);
  lines.push('');
  lines.push('| 编号 | 判定为“是”的条件 | 复核方法 |');
  lines.push('| --- | --- | --- |');
  for (const item of group.items) {
    const badge = item.critical ? '**' + item.id + ' ★**' : item.id;
    lines.push('| ' + badge + ' | ' + item.criterion.replace(/\|/g, '\\|') + ' | ' +
      item.method.replace(/\|/g, '\\|') + ' |');
  }
  lines.push('');
}
lines.push('## 简化检查清单（按页签）');
lines.push('');
lines.push('- [ ] 仿真：默认参数、五个预设、改参数重置、播放/暂停/单步/重置/速度、实时读数与信号卡片、键盘。');
lines.push('- [ ] 基本图：NS 与规则184 各运行一次、19 行、悬停、参考开关、CSV 20 行。');
lines.push('- [ ] 时空图：默认与信号各生成一次、切换密度/步数、PNG 导出。');
lines.push('- [ ] 校核：点击一次、8 项全部通过、总体通过、当前仿真步数不变。');
lines.push('- [ ] 链接：改一组参数后复制/刷新恢复；非法 hash 不崩。');
lines.push('- [ ] 响应式：1440、1024、390 三个宽度四个页签均无页面级横向滚动。');
lines.push('- [ ] 来源：README 的测试命令通过；SOURCES/许可证覆盖训练与改写；无外部资源；无真实数据/隐私。');
lines.push('');

fs.writeFileSync(path.join(dir, 'rubric.md'), lines.join('\n'), 'utf8');
console.log('Wrote 04-rubric/rubric.md: ' + items.length + ' items, ' + critical + ' critical');
if (items.length !== 55 || critical !== 40) {
  console.error('NOTE: item count changed; update passRule text (items=' + items.length + ', critical=' + critical + ')');
  process.exitCode = 1;
}
