// 逐光 · RIFT RUNNER — 零依赖构建脚本（仅使用 Node.js 内置模块）
// 用法：node tools/build.mjs
// 产物：
//   game.js          —— 合并 src/ 下的原生脚本为单个经典脚本（file:// 直接可运行）
//   styles.css       —— 内嵌字体（base64），避免 file:// 下的字体跨域限制
//   standalone.html  —— 将 HTML / CSS / JS 全部内联的单文件版本，可单独拷贝运行

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const fontDir = path.join(root, 'assets', 'fonts');

const jsFiles = readdirSync(srcDir)
  .filter((f) => /^\d+-.*\.js$/.test(f))
  .sort();

const parts = jsFiles.map((f) => {
  const code = readFileSync(path.join(srcDir, f), 'utf8').replace(/\r\n/g, '\n');
  return `  /* ───────────── ${f} ───────────── */\n${code.trim()}\n`;
});

const banner = `/* ==========================================================================
   逐光 · RIFT RUNNER — 单文件游戏脚本（经典脚本，无模块、无第三方依赖）
   纯原生 JavaScript + Canvas 2D 软件 3D 渲染 + Web Audio API 实时合成音频。
   本文件由 src/ 源码合并生成；修改源码后运行 node tools/build.mjs 重新生成。
   直接双击 index.html 即可离线运行，无需构建或联网。
   ========================================================================== */`;

const gameJs = `${banner}\n(function () {\n  'use strict';\n\n${parts.join('\n')}})();\n`;
writeFileSync(path.join(root, 'game.js'), gameJs, 'utf8');

// 内嵌字体
const fontTokens = {
  __FONT_SMILEY__: 'SmileySans-Subset.woff2',
  __FONT_BARLOW_500__: 'BarlowCondensed-500.woff2',
  __FONT_BARLOW_600__: 'BarlowCondensed-600.woff2',
  __FONT_BARLOW_700__: 'BarlowCondensed-700.woff2',
  __FONT_BARLOW_800__: 'BarlowCondensed-800.woff2',
};
let css = readFileSync(path.join(srcDir, 'styles.css'), 'utf8').replace(/\r\n/g, '\n');
for (const [token, file] of Object.entries(fontTokens)) {
  const b64 = readFileSync(path.join(fontDir, file)).toString('base64');
  css = css.split(token).join(`data:font/woff2;base64,${b64}`);
}
const cssBanner = '/* 逐光 · RIFT RUNNER — 由 src/styles.css 生成，字体内嵌为 base64 */\n';
writeFileSync(path.join(root, 'styles.css'), cssBanner + css, 'utf8');

// 单文件版本
let html = readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
html = html.replace(
  '<link rel="stylesheet" href="styles.css">',
  `<style>\n${css}\n  </style>`
);
html = html.replace(
  '<script src="game.js"></script>',
  `<script>\n${gameJs}\n  </script>`
);
html = html.replace('<title>逐光 · RIFT RUNNER — 裂谷 3D 射击跑酷</title>', '<title>逐光 · RIFT RUNNER — 裂谷 3D 射击跑酷（单文件离线版）</title>');
writeFileSync(path.join(root, 'standalone.html'), html, 'utf8');

const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(1) + ' KB';
console.log('构建完成：');
console.log('  game.js        ', kb(gameJs));
console.log('  styles.css     ', kb(cssBanner + css));
console.log('  standalone.html', kb(html));
console.log('  脚本顺序       ', jsFiles.join(' → '));
