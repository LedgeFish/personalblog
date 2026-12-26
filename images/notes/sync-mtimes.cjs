#!/usr/bin/env node
/*
 * 把随笔 HTML 文件的真实修改时间写回 index.html 的 data-mtime。
 * 用法：node images/notes/sync-mtimes.cjs
 * 新增或修改 images/notes/ 里的文章后运行一次，首页随笔便签就会按最新修改时间排序。
 */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const indexFile = path.join(root, 'index.html');
let html = fs.readFileSync(indexFile, 'utf8');
let changed = 0;
const missing = [];
html = html.replace(/<a\b[^>]*\bclass="[^"]*\bpost-item\b[^"]*"[^>]*>/g, (tag) => {
  const href = tag.match(/\bhref="([^"]+)"/);
  const mtime = tag.match(/\bdata-mtime="(\d+)"/);
  if (!href || !mtime) return tag;
  const file = path.join(root, href[1].split('#')[0]);
  try {
    const ms = Math.round(fs.statSync(file).mtimeMs);
    if (String(ms) !== mtime[1]) changed++;
    return tag.replace(/\bdata-mtime="\d+"/, 'data-mtime="' + ms + '"');
  } catch (err) {
    missing.push(href[1]);
    return tag;
  }
});
fs.writeFileSync(indexFile, html);
console.log('mtime synced: ' + changed + ' changed');
if (missing.length) console.warn('missing files: ' + missing.join(', '));
