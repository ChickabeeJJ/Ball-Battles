// Draws one 1920x1080 tournament frame inside the game page (so BB.drawIcon gives real ball icons).
// Left panel (x 80..688) is either filled later by the fight video or shows a title card.
// window.drawBracket({ week, rounds, current: [round, match] | null, stage, card: [lines] | null, champion })
window.drawBracket = (o) => {
  const W = 1920, H = 1080, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const INK = '#1d1d22', CREAM = '#fbf3e6';
  const RC = { common: '#8a8f98', rare: '#3f8cff', epic: '#a64dff', legendary: '#ffb000', iridescent: '#ff4fa8' };
  const font = (px) => `${px}px "Anton", Impact, sans-serif`;
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#fbf3e6'); gr.addColorStop(1, '#efe2cc');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // left panel frame
  g.fillStyle = '#e6d6bb'; g.fillRect(70, 0, 628, H); g.fillStyle = INK; g.fillRect(70, 0, 4, H); g.fillRect(694, 0, 4, H);
  if (o.card) {
    g.fillStyle = INK; g.fillRect(74, 0, 620, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    o.card.forEach((ln, i) => { g.fillStyle = i === 0 ? '#ffd23f' : '#ffffff'; g.font = font(i === 0 ? 92 : 56); g.fillText(ln, 384, H / 2 - (o.card.length - 1) * 55 + i * 110, 560); });
    if (o.champion) { BB.drawIcon(g, o.champion, 384, H / 2 + 230, 220); }
  }
  // header
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = INK; g.font = font(64);
  g.fillText('WEEKLY TOURNAMENT', 750, 92);
  g.fillStyle = '#e03a3a'; g.font = font(40); g.fillText(`#${o.week}  ·  ${o.stage}`, 752, 146);
  g.fillStyle = '#7a6a52'; g.font = font(28); g.textAlign = 'right'; g.fillText('BALLVSBALL.VERCEL.APP', 1880, 92);
  // bracket: 16 -> 8 -> 4 -> 2 -> 1
  const colX = [750, 975, 1200, 1425, 1650], top = 190, bottom = 1060, slotH = (bottom - top) / 16;
  const yOf = (r, i) => top + slotH * (Math.pow(2, r) * (i + 0.5));
  const entry = (r, i, id, state, hl) => {
    const x = colX[r], y = yOf(r, i), w = 205, h = 46;
    g.fillStyle = hl ? '#ffd23f' : state === 'lost' ? '#e9dfcc' : '#ffffff';
    g.strokeStyle = INK; g.lineWidth = hl ? 5 : 3;
    g.beginPath(); g.roundRect(x, y - h / 2, w, h, 10); g.fill(); g.stroke();
    if (!id) { g.fillStyle = '#b9ab92'; g.font = font(26); g.textAlign = 'center'; g.fillText('?', x + w / 2, y + 10); return; }
    const it = BB.ITEM[id];
    g.globalAlpha = state === 'lost' ? 0.45 : 1;
    try { BB.drawIcon(g, id, x + 25, y, 34); } catch {}
    g.fillStyle = state === 'lost' ? '#8a7f6e' : (RC[it.rarity] === RC.common ? INK : RC[it.rarity]);
    g.font = font(it.name.length > 10 ? 22 : 26); g.textAlign = 'left'; g.fillText(it.name.toUpperCase(), x + 50, y + 9, w - 58);
    if (state === 'lost') { g.strokeStyle = '#8a7f6e'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 48, y); g.lineTo(x + w - 10, y); g.stroke(); }
    g.globalAlpha = 1;
  };
  // connector lines
  g.strokeStyle = '#b9ab92'; g.lineWidth = 3;
  for (let r = 0; r < 4; r++) for (let i = 0; i < 16 >> r; i += 2) {
    const x1 = colX[r] + 205, xm = colX[r + 1] - 10, y1 = yOf(r, i), y2 = yOf(r, i + 1), ym = yOf(r + 1, i / 2);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + 8, y1); g.lineTo(x1 + 8, y2); g.lineTo(x1, y2); g.moveTo(x1 + 8, ym); g.lineTo(xm, ym); g.stroke();
  }
  // entries: rounds[r] = [{ a, b, winner | null }], shown up to the current match
  for (let r = 0; r < 5; r++) {
    const n = 16 >> r;
    for (let i = 0; i < n; i++) {
      let id = null, state = 'open';
      if (r === 0) id = o.rounds[0][i >> 1][i & 1 ? 'b' : 'a'];
      else { const prev = o.rounds[r - 1] && o.rounds[r - 1][i]; if (prev && prev.winner) id = prev.winner; }
      const m = o.rounds[r] && o.rounds[r][i >> 1];
      if (id && m && m.winner) state = m.winner === id ? 'won' : 'lost';
      const hl = o.current && o.current[0] === r && o.current[1] === (i >> 1) && r < 4;
      if (r === 4) { if (id) { g.fillStyle = '#ffd23f'; g.font = font(30); g.textAlign = 'center'; g.fillText('CHAMPION', colX[4] + 102, yOf(4, 0) - 50); } entry(4, 0, id, 'won', !!id); }
      else entry(r, i, id, state, hl);
    }
  }
  return c.toDataURL('image/png');
};
