#!/usr/bin/env node
/*
 * Generate MANIFEST.sha256 for the package.
 * Excludes .git, node_modules and MANIFEST.sha256 itself.
 * Usage: node tools/make-manifest.cjs
 */
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const skipDirs = new Set(['.git', 'node_modules']);
const skipFiles = new Set(['MANIFEST.sha256']);
const files = [];

function walk(dir, rel) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      walk(path.join(dir, entry.name), rel ? rel + '/' + entry.name : entry.name);
    } else if (entry.isFile()) {
      const relPath = rel ? rel + '/' + entry.name : entry.name;
      if (skipFiles.has(relPath)) continue;
      files.push(relPath);
    }
  }
}
walk(root, '');
files.sort((a, b) => a.localeCompare(b, 'en'));

const lines = files.map((rel) => {
  const data = fs.readFileSync(path.join(root, rel));
  const hash = crypto.createHash('sha256').update(data).digest('hex');
  return hash + '  ' + rel;
});
fs.writeFileSync(path.join(root, 'MANIFEST.sha256'), lines.join('\n') + '\n', 'utf8');
console.log('Wrote MANIFEST.sha256 with ' + files.length + ' entries');
