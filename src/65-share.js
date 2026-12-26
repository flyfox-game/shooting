/* ==========================================================================
   逐光 · RIFT RUNNER — 战绩分享：分享文案与 1080×1440 战报海报绘制
   ========================================================================== */

const SITE_URL = 'https://shooting.lucumt.info';
const SHARE_CARD = { width: 1080, height: 1440 };

const SHARE_FONT_CN = '"Smiley Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
const SHARE_FONT_NUM = '"Barlow Condensed", "Arial Narrow", sans-serif';
const SHARE_FONT_MIX = '"Barlow Condensed", "Smiley Sans", sans-serif';

const SHARE_PALETTES = {
  day: {
    ink: '#120c09',
    inkRgb: [18, 12, 9],
    accent: '#ff6b2c',
    accentInk: '#1c0d06',
    accentText: '#ffb27c',
    paper: '#fff3e0',
    paperRgb: [255, 243, 224],
    gold: '#ffd166',
    goldInk: '#1e1405',
    fallbackTop: '#8a5636',
    fallbackBottom: '#2a1a12',
  },
  night: {
    ink: '#050817',
    inkRgb: [5, 8, 23],
    accent: '#3ee6ff',
    accentInk: '#031019',
    accentText: '#7cecff',
    paper: '#ecf7ff',
    paperRgb: [236, 247, 255],
    gold: '#ffd166',
    goldInk: '#1e1405',
    fallbackTop: '#1a2850',
    fallbackBottom: '#0a1026',
  },
};

function shareRgba(rgb, alpha) {
  return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
}

function shareFont(weight, size, family) {
  return weight + ' ' + size + 'px ' + family;
}

function sharePad2(n) {
  return String(n).padStart(2, '0');
}

/** 海报日期：YYYY.MM.DD */
function formatShareDate(ts) {
  const t = Number(ts);
  const d = new Date(Number.isFinite(t) && t > 0 ? t : Date.now());
  return d.getFullYear() + '.' + sharePad2(d.getMonth() + 1) + '.' + sharePad2(d.getDate());
}

/** 下载文件名中的日期：YYYYMMDD */
function formatShareStamp(ts) {
  const t = Number(ts);
  const d = new Date(Number.isFinite(t) && t > 0 ? t : Date.now());
  return String(d.getFullYear()) + sharePad2(d.getMonth() + 1) + sharePad2(d.getDate());
}

/**
 * 生成可复制的战绩文案。
 * payload: { stats, newRecord, entered, rank, url? }
 * stats 字段与 game.deathStats 一致：score / kills / cores / hits / distance / elapsed / difficulty
 */
function buildShareText(payload) {
  const p = payload || {};
  const s = p.stats || {};
  const d = DIFFICULTIES[s.difficulty] || DIFFICULTIES.medium;
  const score = Math.max(0, Math.round(Number(s.score) || 0));
  const kills = Math.max(0, Math.floor(Number(s.kills) || 0));
  const cores = Math.max(0, Math.floor(Number(s.cores) || 0));
  const hits = Math.max(0, Math.floor(Number(s.hits) || 0));
  const distance = Math.max(0, Math.round(Number(s.distance) || 0));
  const elapsed = Math.max(0, Number(s.elapsed) || 0);

  const lines = [];
  lines.push('【逐光 · RIFT RUNNER】我在「' + d.name + '」难度拿下 ' + score + ' 分！');
  lines.push(
    '击落恐龙 ' + kills + ' 只 · 回收星核 ' + cores + ' 枚 · 撞击障碍 ' + hits + ' 次 · ' +
    '飞行 ' + distance + ' m · 存活 ' + elapsed.toFixed(1) + ' s'
  );
  const marks = [];
  const rank = Math.floor(Number(p.rank) || 0);
  if (p.entered && rank > 0) marks.push('本地排行榜第 ' + rank + ' 名');
  if (p.newRecord) marks.push('刷新个人新纪录');
  if (marks.length) lines.push(marks.join(' · ') + '！');
  lines.push('来裂谷一决高下：' + (p.url || SITE_URL));
  return lines.join('\n');
}

// ───────────────────────── 海报绘制辅助 ─────────────────────────

function drawShareScene(ctx, scene, pal, w, sceneH) {
  let drawn = false;
  if (scene && scene.width > 0 && scene.height > 0) {
    try {
      const sw = scene.width;
      const sh = scene.height;
      const scale = Math.max(w / sw, sceneH / sh);
      const cw = w / scale;
      const ch = sceneH / scale;
      ctx.drawImage(scene, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, sceneH);
      drawn = true;
    } catch (e) {
      drawn = false;
    }
  }
  if (!drawn) {
    const g = ctx.createLinearGradient(0, 0, 0, sceneH);
    g.addColorStop(0, pal.fallbackTop);
    g.addColorStop(1, pal.fallbackBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, sceneH);
  }
  // 底部渐变融入墨色底
  const fadeStart = sceneH * 0.34;
  const fade = ctx.createLinearGradient(0, fadeStart, 0, sceneH);
  fade.addColorStop(0, shareRgba(pal.inkRgb, 0));
  fade.addColorStop(0.62, shareRgba(pal.inkRgb, 0.82));
  fade.addColorStop(1, shareRgba(pal.inkRgb, 1));
  ctx.fillStyle = fade;
  ctx.fillRect(0, fadeStart, w, sceneH - fadeStart);
  // 左侧与顶部压暗，保证品牌与标签可读
  const side = ctx.createLinearGradient(0, 0, 760, 0);
  side.addColorStop(0, shareRgba(pal.inkRgb, 0.68));
  side.addColorStop(1, shareRgba(pal.inkRgb, 0));
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 760, sceneH);
  const top = ctx.createLinearGradient(0, 0, 0, 190);
  top.addColorStop(0, shareRgba(pal.inkRgb, 0.45));
  top.addColorStop(1, shareRgba(pal.inkRgb, 0));
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, 190);
}

function drawShareBrand(ctx, pal) {
  // 横向切割的太阳圆盘
  ctx.save();
  ctx.beginPath();
  ctx.arc(92, 94, 27, 0, TAU);
  ctx.closePath();
  ctx.fillStyle = pal.accent;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = pal.ink;
  ctx.fillRect(58, 90, 68, 5);
  ctx.fillRect(64, 101, 56, 4);
  ctx.fillRect(72, 111, 40, 4);
  ctx.restore();

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = shareFont(400, 58, SHARE_FONT_CN);
  ctx.fillStyle = pal.paper;
  ctx.fillText('逐光', 136, 107);
  ctx.font = shareFont(700, 27, SHARE_FONT_NUM);
  ctx.fillStyle = pal.accentText;
  ctx.fillText('RIFT RUNNER', 139, 144);
  ctx.restore();
}

function drawShareDifficulty(ctx, pal, d, right, top) {
  const cnFont = shareFont(400, 31, SHARE_FONT_CN);
  const enFont = shareFont(700, 31, SHARE_FONT_NUM);
  ctx.save();
  ctx.font = cnFont;
  const wCn = ctx.measureText(d.name).width;
  ctx.font = enFont;
  const wEn = ctx.measureText(d.latin).width;
  const gap = 18;
  const padX = 26;
  const skew = 12;
  const h = 58;
  const w = Math.ceil(wCn + wEn + gap + padX * 2 + skew);
  const x = right - w;
  ctx.beginPath();
  ctx.moveTo(x + skew, top);
  ctx.lineTo(x + w, top);
  ctx.lineTo(x + w - skew, top + h);
  ctx.lineTo(x, top + h);
  ctx.closePath();
  ctx.fillStyle = shareRgba(pal.inkRgb, 0.72);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = shareRgba(pal.paperRgb, 0.34);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const ty = top + h / 2 + 2;
  const tx = x + padX + skew * 0.5;
  ctx.font = cnFont;
  ctx.fillStyle = pal.paper;
  ctx.fillText(d.name, tx, ty);
  ctx.font = enFont;
  ctx.fillStyle = pal.accentText;
  ctx.fillText(d.latin, tx + wCn + gap, ty);
  ctx.restore();
}

/** 右对齐的斜切标签，返回标签宽度 */
function drawShareTag(ctx, right, top, h, text, font, bg, color, padX, skew) {
  ctx.save();
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const w = Math.ceil(tw) + padX * 2 + skew;
  const x = right - w;
  ctx.beginPath();
  ctx.moveTo(x + skew, top);
  ctx.lineTo(x + w, top);
  ctx.lineTo(x + w - skew, top + h);
  ctx.lineTo(x, top + h);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + skew * 0.5, top + h / 2 + 1);
  ctx.restore();
  return w;
}

function fitShareScoreFont(ctx, text, maxW, maxPx, minPx) {
  let px = maxPx;
  while (px > minPx) {
    ctx.font = 'italic 800 ' + px + 'px ' + SHARE_FONT_NUM;
    if (ctx.measureText(text).width <= maxW) break;
    px -= 8;
  }
  return 'italic 800 ' + px + 'px ' + SHARE_FONT_NUM;
}

/**
 * 在 1080×1440 画布上绘制本局战报海报（用户返回后释放）。
 * payload: { stats, newRecord, entered, rank, date, theme, url? }
 * scene: 游戏主画布（#scene），可为 null / 空画布
 */
function renderShareCard(ctx, payload, scene) {
  const W = SHARE_CARD.width;
  const H = SHARE_CARD.height;
  const SCENE_H = 760;
  const p = payload || {};
  const s = p.stats || {};
  const pal = p.theme === 'night' ? SHARE_PALETTES.night : SHARE_PALETTES.day;
  const d = DIFFICULTIES[s.difficulty] || DIFFICULTIES.medium;
  const score = Math.max(0, Math.round(Number(s.score) || 0));
  const kills = Math.max(0, Math.floor(Number(s.kills) || 0));
  const cores = Math.max(0, Math.floor(Number(s.cores) || 0));
  const hits = Math.max(0, Math.floor(Number(s.hits) || 0));
  const distance = Math.max(0, Math.round(Number(s.distance) || 0));
  const elapsed = Math.max(0, Number(s.elapsed) || 0);
  const rank = Math.floor(Number(p.rank) || 0);
  const left = 64;
  const right = W - 64;

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // 1) 墨色底 + 顶部场景
  ctx.fillStyle = pal.ink;
  ctx.fillRect(0, 0, W, H);
  drawShareScene(ctx, scene, pal, W, SCENE_H);
  drawShareBrand(ctx, pal);
  drawShareDifficulty(ctx, pal, d, right, 64);

  // 2) 标题区
  ctx.fillStyle = pal.accent;
  ctx.fillRect(left, 772, 7, 40);
  ctx.font = shareFont(400, 38, SHARE_FONT_CN);
  ctx.fillStyle = pal.accentText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('任务终止 · 裂谷战绩', left + 24, 806);

  ctx.font = shareFont(400, 31, SHARE_FONT_CN);
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.62);
  ctx.fillText('最终得分', left, 868);

  // 3) 超大分数（位数多时自动缩小）
  const scoreText = String(score);
  ctx.font = fitShareScoreFont(ctx, scoreText, 620, 260, 150);
  ctx.fillStyle = pal.paper;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(scoreText, left - 6, 1082);

  // 4) 标签：新纪录（金）/ 本地排行榜名次（强调色）
  let tagTop = 884;
  const tagFont = shareFont(400, 31, SHARE_FONT_CN);
  if (p.newRecord) {
    drawShareTag(ctx, right, tagTop, 52, '新纪录', tagFont, pal.gold, pal.goldInk, 22, 12);
    tagTop += 66;
  }
  if (p.entered && rank > 0) {
    drawShareTag(ctx, right, tagTop, 52, '本地排行榜 第 ' + rank + ' 名', tagFont, pal.accent, pal.accentInk, 22, 12);
  }

  // 5) 六项统计（3 列 × 2 行，与结束界面一致）
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.2);
  ctx.fillRect(left, 1118, right - left, 2);

  const cells = [
    ['击落恐龙', String(kills)],
    ['回收星核', String(cores)],
    ['撞击障碍', String(hits)],
    ['飞行里程', distance + ' m'],
    ['存活时间', elapsed.toFixed(1) + ' s'],
    ['航程难度', d.name],
  ];
  const colW = (right - left) / 3;
  const labelFont = shareFont(400, 28, SHARE_FONT_CN);
  for (let i = 0; i < cells.length; i++) {
    const col = i % 3;
    const row = i < 3 ? 0 : 1;
    const x = left + col * colW;
    const labelY = row === 0 ? 1162 : 1276;
    const valueY = row === 0 ? 1220 : 1334;
    ctx.font = labelFont;
    ctx.fillStyle = shareRgba(pal.paperRgb, 0.6);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(cells[i][0], x, labelY);
    ctx.font = shareFont(700, 58, SHARE_FONT_MIX);
    ctx.fillStyle = pal.paper;
    ctx.fillText(cells[i][1], x, valueY);
  }

  // 6) 页脚
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.2);
  ctx.fillRect(left, 1356, right - left, 2);

  const dateStr = formatShareDate(p.date);
  ctx.font = shareFont(400, 26, SHARE_FONT_CN);
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.78);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('逐光 · RIFT RUNNER', left, 1400);
  const brandW = ctx.measureText('逐光 · RIFT RUNNER').width;
  ctx.font = shareFont(600, 26, SHARE_FONT_NUM);
  ctx.fillStyle = shareRgba(pal.paperRgb, 0.5);
  ctx.fillText(dateStr, left + brandW + 18, 1400);

  const host = String(p.url || SITE_URL).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  ctx.font = shareFont(700, 30, SHARE_FONT_NUM);
  ctx.fillStyle = pal.accent;
  ctx.textAlign = 'right';
  ctx.fillText(host, right, 1400);
  ctx.textAlign = 'left';

  // 7) 底部整宽强调色装饰条
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, H - 14, W, 14);

  ctx.restore();
}
