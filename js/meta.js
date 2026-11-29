// Progression & engagement: Cup tournaments, Gauntlet runs, daily quests, daily gift, ball mastery.
// Everything here is opt-in from the menu; nothing pops up on its own.
(function () {
  const BB = window.BB;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const coin = (n) => '<span class="coin-ic"></span>' + n;
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const STAR_AT = [3, 10, 25];
  const STAR_REWARD = [50, 120, 250];

  const QUEST_POOL = [
    { id: 'win3', text: 'Finish 3 battles', goal: 3, reward: 80, ev: 'done' },
    { id: 'play5', text: 'Play 5 battles', goal: 5, reward: 60, ev: 'play' },
    { id: 'dmg800', text: 'Deal 800 total damage', goal: 800, reward: 70, ev: 'damage' },
    { id: 'big3', text: 'Land 3 hits of 15+ damage', goal: 3, reward: 90, ev: 'bighit' },
    { id: 'maps3', text: 'Battle on 3 different maps', goal: 3, reward: 70, ev: 'map' },
    { id: 'special2', text: 'Have a special ball win 2 battles', goal: 2, reward: 90, ev: 'specialwin' },
    { id: 'team2', text: 'Complete 2 team or Free For All battles', goal: 2, reward: 80, ev: 'teamwin' },
    { id: 'cup1', text: 'Play a Cup match', goal: 1, reward: 100, ev: 'cupwin' },
    { id: 'gaunt3', text: 'Reach stage 3 in the Gauntlet', goal: 3, reward: 110, ev: 'gauntlet', max: true },
    { id: 'gaunt6', text: 'Reach stage 6 in the Gauntlet', goal: 6, reward: 200, ev: 'gauntlet', max: true },
    { id: 'ko5', text: 'Knock out 5 balls', goal: 5, reward: 80, ev: 'ko' },
    { id: 'flawless', text: 'Finish a 1v1 where the winner has 75%+ HP left', goal: 1, reward: 120, ev: 'flawless' },
    { id: 'clutch', text: 'Finish a 1v1 where the winner has under 15% HP left', goal: 1, reward: 130, ev: 'clutch' },
    { id: 'blitz', text: 'Finish a battle in under 20 seconds', goal: 1, reward: 100, ev: 'blitz' },
    { id: 'epic', text: 'Play a battle that lasts 90+ seconds', goal: 1, reward: 90, ev: 'epic' },
    { id: 'variety3', text: 'Have 3 different balls win a battle', goal: 3, reward: 110, ev: 'winball', uniq: true },
    { id: 'parry10', text: 'Clash weapons 10 times', goal: 10, reward: 70, ev: 'parry' },
    { id: 'ffa1', text: 'Complete a Free For All', goal: 1, reward: 100, ev: 'ffawin' },
    { id: 'level1', text: 'Level up any ball\'s mastery', goal: 1, reward: 90, ev: 'levelup' },
    { id: 'dodge5', text: 'Make Kami dodge 5 attacks', goal: 5, reward: 90, ev: 'kamidodge' },
    { id: 'pvp1', text: 'Play a PvP series', goal: 1, reward: 120, ev: 'pvpplay', pvp: true },
    { id: 'pvpwin', text: 'Win a PvP series', goal: 1, reward: 180, ev: 'pvpwin', pvp: true },
  ];

  // Beginner quests: a one-time starter path (its own Quests tab, gone once finished).
  const BEGINNER = [
    { id: 'b1', text: 'Finish your first battle', goal: 1, reward: 50, ev: 'done' },
    { id: 'b2', text: 'Unlock a new ball', goal: 1, reward: 100, ev: 'unlock' },
    { id: 'b3', text: 'Claim a daily reward', goal: 1, reward: 100, ev: 'gift' },
    { id: 'b4', text: 'Play a team or Free For All battle', goal: 1, reward: 100, ev: 'teamwin' },
    { id: 'b5', text: 'Finish 5 battles', goal: 5, reward: 150, ev: 'done' },
    { id: 'b6', text: 'Play a Cup match', goal: 1, reward: 150, ev: 'cupwin' },
  ];
  const BEGINNER_PRIZE = 200; // + a Rare+ ball roll

  const M = (BB.meta = {
    data() {
      const s = BB.save.data;
      s.meta = s.meta || {};
      const m = s.meta;
      m.mastery = m.mastery || {};
      m.trophies = m.trophies || 0;
      m.gauntletBest = m.gauntletBest || 0;
      m.gift = m.gift || { day: '', streak: 0 };
      if (m.questDay !== today() || !Array.isArray(m.quests)) {
        m.questDay = today();
        const pvpOk = !!(BB.app && BB.app.pvpAvailable && BB.app.pvpAvailable());
        const pool = QUEST_POOL.filter((q) => !q.pvp || pvpOk);
        const r = BB.RNG(Date.now() & 0xffff);
        m.quests = [];
        while (m.quests.length < 3) { const q = pool.splice(Math.floor(r() * pool.length), 1)[0]; m.quests.push({ id: q.id, p: 0, claimed: false, maps: [] }); }
      }
      return m;
    },

    // ------------------------------------------------------------- tracking
    beg() {
      const m = M.data();
      if (!m.beg) m.beg = { q: {}, done: (BB.save.data.stats.battles || 0) >= 10 }; // veterans skip it
      for (const q of BEGINNER) m.beg.q[q.id] = m.beg.q[q.id] || { p: 0, c: false };
      return m.beg;
    },
    begActive() { return !M.beg().done; },
    begReady() { const g = M.beg(); return !g.done && (BEGINNER.some((q) => !g.q[q.id].c && g.q[q.id].p >= q.goal) || BEGINNER.every((q) => g.q[q.id].c)); },
    track(ev, val) {
      const m = M.data();
      if (M.begActive()) { const g = M.beg(); for (const q of BEGINNER) if (q.ev === ev && g.q[q.id].p < q.goal) g.q[q.id].p = Math.min(q.goal, g.q[q.id].p + (val || 1)); }
      for (const q of m.quests) {
        const def = QUEST_POOL.find((x) => x.id === q.id);
        if (!def || q.claimed || def.ev !== ev) continue;
        if (ev === 'map' || def.uniq) { q.maps = q.maps || []; if (!q.maps.includes(val)) { q.maps.push(val); q.p = q.maps.length; } }
        else if (def.max) q.p = Math.max(q.p, val);
        else q.p += val || 1;
        q.p = Math.min(q.p, def.goal);
      }
      M.refreshBadges();
    },

    afterBattle(sim, w) {
      const app = BB.app, mode = app.mode();
      if (app.event && app.event.spectate) return;
      M.track('play', 1);
      M.track('map', sim.map.id);
      const side = (app.event && app.event.mySide) || 0;
      const mine = sim.balls.filter((b) => b.main && b.team === side && !b.owner);
      // Quests are about finishing battles, not beating someone: in sandbox modes and the Cup
      // whichever ball wins counts (both sides are yours); in Gauntlet / PvP only your own does.
      const anyW = !app.event || app.event.kind === 'cup';
      const sandbox = !app.pvp && !app.event;
      if (w >= 0 || sandbox) M.track('done', 1);
      if (sandbox && (mode.teams[0].length > 1 || mode.teams.length > 2)) M.track('teamwin', 1);
      if (sandbox && mode.teams.length > 2) M.track('ffawin', 1);
      if (w >= 0 && (anyW || w === side)) {
        if (w === side) M.track('win', 1);
        const winners = sim.balls.filter((b) => b.main && !b.owner && b.team === w);
        if (winners.some((b) => b.def.cat === 'special')) M.track('specialwin', 1);
        if (sim.t < 20) M.track('blitz', 1);
        for (const b of winners) M.track('winball', b.def.id);
        if (winners.length === 1 && sim.balls.filter((b) => b.main && !b.owner).length === 2 && !winners[0].def.fixedHp && winners[0].alive) {
          const k = winners[0].hp / winners[0].maxHp;
          if (k >= 0.75) M.track('flawless', 1);
          if (k < 0.15) M.track('clutch', 1);
        }
      }
      if (sim.t >= 90) M.track('epic', 1);
      const kos = sim.balls.filter((b) => b.main && !b.owner && !b.alive && (anyW || b.team !== side)).length;
      if (kos) M.track('ko', kos);
      // Mastery XP goes only to the winning side (nobody on a draw). In sandbox battles and the Cup
      // both sides are yours, so whichever team wins earns it; in PvP / Gauntlet the other side is an
      // opponent, so only your own winning ball does.
      M.lastXP = [];
      const anySide = !app.event || app.event.kind === 'cup', mySide = (app.event && app.event.mySide) || 0;
      const seen = {};
      for (const b of sim.balls) {
        if (w < 0 || !b.main || b.owner || b.team !== w || (!anySide && b.team !== mySide)) continue;
        const id = b.def.id;
        if (!BB.ITEM[id] || BB.ITEM[id].cat === 'hidden' || !app.isOwned(id)) continue;
        const xp = M.matchReward(sim, 150);
        seen[id] = (seen[id] || 0) + xp;
      }
      for (const id in seen) M.lastXP.push(M.addXP(id, seen[id]));
      BB.save.write();
    },

    // Coins and XP both scale linearly with match length: the full amount at REWARD_T seconds or longer.
    REWARD_T: 100,
    matchReward(sim, max) { return Math.max(1, Math.round(max * Math.min(1, sim.t / M.REWARD_T))); },

    // ------------------------------------------------------------- mastery (per-ball XP, 10 levels, skins)
    MXP: [0, 60, 150, 280, 450, 670, 950, 1300, 1720, 2200],
    // Kami alone has 20 levels: 1-10 as usual, 11-20 are a long grind (coins each level, Tenshi at 20)
    MXP_KAMI: [0, 60, 150, 280, 450, 670, 950, 1300, 1720, 2200, 3500, 5500, 8000, 11500, 16000, 22000, 30000, 40000, 52000, 66000],
    table(id) { return id === 'kami' ? M.MXP_KAMI : M.MXP; },
    maxL(id) { return M.table(id).length; },
    skinsFor(id) {
      // Ball-specific skins replace the generic skin at their mastery level.
      const special = M.SKINS.filter((s) => s.only === id);
      const replacedLevels = new Set(special.map((s) => s.lvl));
      return M.SKINS.filter((s) => !s.only && !replacedLevels.has(s.lvl)).concat(special).sort((a, b) => a.lvl - b.lvl);
    },
    SKINS: [
      { id: 'classic', name: 'Classic', lvl: 1 },
      { id: 'shadow', name: 'Shadow', lvl: 4 },
      { id: 'dummy_ascended', name: 'D.U.M.M.Y.', lvl: 4, only: 'dummy' },
      { id: 'neon', name: 'Neon', lvl: 6 },
      { id: 'gold', name: 'Gold', lvl: 10 },
      { id: 'tenshi', name: 'Tenshi', lvl: 20, only: 'kami' },
    ],
    xpData() {
      const m = M.data();
      if (!m.mxp) {
        // migrate the old win-count mastery into XP
        m.mxp = {};
        for (const id in m.mastery) m.mxp[id] = (m.mastery[id] || 0) * 40;
      }
      m.skin = m.skin || {};
      return m;
    },
    xp(id) { return M.xpData().mxp[id] || 0; },
    level(id) { const x = M.xp(id), t = M.table(id); let l = 1; for (let k = 1; k < t.length; k++) if (x >= t[k]) l = k + 1; return l; },
    levelProgress(id) {
      const l = M.level(id), x = M.xp(id);
      if (l >= M.maxL(id)) return { l, cur: 1, need: 1, pct: 100 };
      const t = M.table(id), a = t[l - 1], b = t[l];
      return { l, cur: x - a, need: b - a, pct: Math.round(((x - a) / (b - a)) * 100) };
    },
    nextReward(id) {
      const l = M.level(id);
      const sk = M.skinsFor(id).find((s) => s.lvl > l);
      return sk ? sk.name + ' skin at Lv ' + sk.lvl : 'Fully mastered!';
    },
    addXP(id, amount) {
      const m = M.xpData();
      const before = M.level(id);
      m.mxp[id] = (m.mxp[id] || 0) + amount;
      const after = M.level(id);
      let coinsWon = 0;
      const skins = [];
      for (let l = before + 1; l <= after; l++) {
        coinsWon += 40 * l;
        const sk = M.skinsFor(id).find((s) => s.lvl === l);
        if (sk) skins.push(sk.name);
      }
      if (after > before) M.track('levelup', 1);
      if (coinsWon) {
        BB.save.data.coins += coinsWon;
      }
      return { id, xp: amount, from: before, to: after, coins: coinsWon, skins };
    },
    // legacy hooks (Cup champion, star counts)
    addMastery(id) { M.addXP(id, 40); },
    stars(id) { const l = M.level(id); return l >= 10 ? 3 : l >= 6 ? 2 : l >= 3 ? 1 : 0; },
    // levels only show in the ball's detail panel (mastery block), never on tiles or slot names
    starHtml() { return ''; },
    skinOf(id) { const m = M.xpData(); const s = m.skin[id]; return s && M.level(id) >= (M.SKINS.find((k) => k.id === s) || { lvl: 99 }).lvl ? s : 'classic'; },
    setSkin(id, sk) { M.xpData().skin[id] = sk; BB.save.write(); },

    masteryBlock(id) {
      const p = M.levelProgress(id), cur = M.skinOf(id);
      const skins = M.skinsFor(id).map((s) => {
        const ok = p.l >= s.lvl;
        return `<button class="skin${s.id === cur ? ' on' : ''}${ok ? '' : ' locked'}" data-skin="${s.id}" ${ok ? '' : 'disabled'}><i class="sw sw-${s.id}"></i><span>${s.name}</span>${ok ? '' : `<b>Lv${s.lvl}</b>`}</button>`;
      }).join('');
      return `<div class="mastery"><div class="m-top"><span class="mlv big${p.l >= M.maxL(id) ? ' max' : ''}">Lv${p.l}</span><div class="m-bar"><i style="width:${p.pct}%"></i><b>${p.l >= M.maxL(id) ? 'MASTERED' : p.cur + ' / ' + p.need + ' XP'}</b></div></div>
        <div class="m-next">${esc(M.nextReward(id))}</div><div class="skins">${skins}</div></div>`;
    },
    bindSkins(root, id, onChange) {
      root.querySelectorAll('.skin').forEach((b) => b.onclick = () => {
        if (b.disabled) return;
        BB.audio.play('click'); M.setSkin(id, b.dataset.skin);
        root.querySelectorAll('.skin').forEach((x) => x.classList.toggle('on', x === b));
        if (onChange) onChange();
      });
    },

    openMastery() {
      const owned = BB.ITEMS.filter((i) => i.cat !== 'hidden' && BB.save.data.unlocked[i.id]);
      owned.sort((a, b) => M.xp(b.id) - M.xp(a.id));
      const total = owned.reduce((n, i) => n + M.level(i.id), 0);
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, 'Ball Mastery');
        body.innerHTML += `<div class="f-s">Balls earn XP when they win for you: the longer the battle, the more XP (up to 150 at 100s+). Level up for coins and new skins.</div>
          <div class="q-stats"><div><b>${total}</b><span>Total levels</span></div><div><b>${owned.filter((i) => M.level(i.id) >= 10).length}</b><span>Mastered</span></div><div><b>${owned.filter((i) => M.level(i.id) >= 4).length}</b><span>Skins unlocked</span></div><div><b>${owned.length}</b><span>Balls owned</span></div></div>`;
        const list = document.createElement('div'); list.className = 'm-list';
        for (const it of owned) {
          const p = M.levelProgress(it.id);
          const row = document.createElement('button'); row.className = 'm-row';
          row.innerHTML = `<img src="${BB.icon(it.id)}" alt=""><div class="m-mid"><div class="m-name">${esc(it.name)}</div><div class="m-bar sm"><i style="width:${p.pct}%"></i></div></div><span class="mlv${p.l >= 10 ? ' max' : ''}">Lv${p.l}</span>`;
          row.onclick = () => { BB.audio.play('click'); M.openBallMastery(it.id); };
          list.appendChild(row);
        }
        body.appendChild(list);
      }, { width: '520px' });
    },
    openBallMastery(id) {
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, BB.ITEM[id].name + ' Mastery', { onX: () => M.openMastery() });
        body.innerHTML += `<div class="m-hero"><canvas class="m-prev" width="200" height="200"></canvas></div>` + M.masteryBlock(id);
        const draw = () => M.drawSkinPreview(body.querySelector('.m-prev'), id);
        M.bindSkins(body, id, draw);
        requestAnimationFrame(draw);
        // reward track: one card per level, coins + any skin it unlocks
        const lvNow = M.level(id);
        body.insertAdjacentHTML('beforeend', `<div class="section-t">Level rewards</div><div class="m-track${M.maxL(id) > 10 ? ' long' : ''}">${M.table(id).slice(1).map((_, k) => {
          const lv = k + 2, sk = M.skinsFor(id).find((x) => x.lvl === lv), st = lv <= lvNow ? 'got' : lv === lvNow + 1 ? 'next' : '';
          return `<div class="mt ${st}${lv > 10 ? ' hard' : ''}${sk && sk.only ? ' legend' : ''}"><em>Lv${lv}</em>${sk ? `<i class="sw sw-${sk.id}"></i><small>${sk.name}</small>` : '<i class="mt-coin"></i>'}<span>+${40 * lv}</span></div>`;
        }).join('')}</div>`);
      }, { width: '440px' });
    },
    drawSkinPreview(cv, id) {
      if (!cv) return;
      const sim = new BB.Sim({ seed: 1, map: 'classic', settings: { dmgNumbers: false }, teams: [[{ id, hp: 100, slot: 0 }], [{ id: 'dummy', hp: 100, slot: 1 }]] });
      const b = sim.balls[0]; b.x = 0; b.y = 0; b.w.angle = -0.8; sim.computeCaps(b);
      if (id === 'kami' && M.skinOf(id) === 'tenshi') { b.tenshi = true; b.ascended = true; sim.t = 1.2; }
      const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 200, 200);
      const reach = b.r + (b.w.len || 0) + 20, k = 90 / reach;
      ctx.setTransform(k, 0, 0, k, 100, 100);
      BB.drawBallArt(ctx, sim, b, 2.4, { dark: false });
    },

    refreshBadges() {
      if (!BB.save.data) return;
      const m = M.data();
      const claimable = m.quests.some((q) => !q.claimed && q.p >= QUEST_POOL.find((x) => x.id === q.id).goal);
      const ev = BB.season && BB.season.event();
      const qb = $('btnQuests'); if (qb) { qb.classList.toggle('ready', claimable || M.begReady() || !!(BB.season && BB.season.eventReady())); qb.classList.toggle('has-ev', !!ev); }
      if (BB.season) BB.season.refreshStrip();
      const gb = $('btnGift'); if (gb) gb.classList.toggle('ready', m.gift.day !== today() || M.playReady().length > 0);
    },

    // ------------------------------------------------------------- playtime rewards
    // Time spent in the game today (tab visible) unlocks coin milestones, up to 30 minutes.
    PLAYTIME: [[1, 50], [3, 75], [5, 100], [10, { t: 'ball', min: 'common' }], [15, 250], [20, 350], [30, 3000]], // 10 min: a Common+ ball
    playData() {
      const m = M.data();
      if (!m.play || m.play.day !== today()) m.play = { day: today(), secs: 0, got: [] };
      return m.play;
    },
    playReady() { const p = M.playData(); return M.PLAYTIME.map((x, i) => i).filter((i) => !p.got.includes(i) && p.secs >= M.PLAYTIME[i][0] * 60); },
    playTick() {
      if (!BB.save.data || document.hidden) return;
      const p = M.playData(), before = M.playReady().length;
      p.secs = Math.min(86400, p.secs + 1);
      if (p.secs % 15 === 0) BB.save.write();
      if (M.playReady().length !== before) M.refreshBadges();
    },
    fmtTime(s) { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); },

    // ------------------------------------------------------------- rewards (daily + playtime)
    // Rewards screen, two tabs. Daily: a 7-day track; missing a day resets the streak.
    claimGift(tab) {
      tab = tab || (M.data().gift.day === today() && M.playReady().length ? 'play' : 'daily');
      if (tab === 'play') return M.openPlaytime();
      const m = M.data();
      const REWARDS = [50, 75, 100, 150, 200, 250, 500];
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yesterday = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
      const claimedToday = m.gift.day === today();
      const keep = claimedToday || m.gift.day === yesterday;
      const streak = keep ? m.gift.streak : 0;          // days already claimed in this run
      const dayIdx = claimedToday ? (streak - 1) % 7 : streak % 7; // today's slot on the track
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, 'Rewards');
        M.rewardTabs(body, 'daily');
        const hasKing = BB.app.isOwned('king') && !BB.app.trials.king;
        body.appendChild(Object.assign(document.createElement('div'), { className: 'f-s', textContent: claimedToday ? 'Come back tomorrow for the next reward!' : hasKing ? 'Log in every day. Day 7 is a big one!' : 'Log in 7 days in a row to unlock the legendary King!' }));
        const btn = document.createElement('button'); // declared first: the highlighted day also claims
        const track = document.createElement('div');
        track.className = 'daily';
        REWARDS.forEach((r, k) => {
          const done = k < dayIdx || (claimedToday && k === dayIdx);
          const now = k === dayIdx && !claimedToday;
          const d = document.createElement('div');
          d.className = 'day' + (done ? ' done' : '') + (now ? ' now' : '') + (k === 6 ? ' big' : '');
          // Day 7 gives the King (daily-reward exclusive) until you own it, then 500 coins
          const king = k === 6 && !hasKing;
          d.innerHTML = king
            ? `<div class="day-n">Day 7</div><div class="day-ic king">${done ? BB.ICON.star : `<img src="${BB.icon('king', 64)}" alt="">`}</div><div class="day-r">KING</div>`
            : `<div class="day-n">Day ${k + 1}</div><div class="day-ic">${done ? BB.ICON.star : '<span class="coin-ic"></span>'}</div><div class="day-r">${r}</div>`;
          if (now) { d.style.cursor = 'pointer'; d.onclick = () => btn.click(); }
          track.appendChild(d);
        });
        body.appendChild(track);
        const foot = document.createElement('div'); foot.className = 'sh-foot';
        btn.className = 'btn ' + (claimedToday ? '' : 'primary');
        const kingDay = dayIdx === 6 && !hasKing;
        btn.innerHTML = claimedToday ? 'Claimed today' : kingDay ? 'Claim the King!' : 'Claim ' + coin(REWARDS[dayIdx]);
        btn.disabled = claimedToday;
        btn.onclick = () => {
          const amt = REWARDS[dayIdx];
          m.gift.streak = streak + 1; m.gift.day = today(); M.track('gift', 1);
          if (kingDay) { if (BB.season) BB.season.addXP(BB.season.XP.gift, 'Daily reward'); BB.save.data.unlocked.king = true; BB.save.write(); BB.audio.play('unlock'); M.claimGift('daily'); BB.ui.toast('The King is yours!'); BB.app.refreshMenu(); return; }
          BB.save.data.coins += amt; BB.save.write();
          BB.app.refreshCoins(); BB.audio.play('coin');
          if (BB.season) BB.season.addXP(BB.season.XP.gift, 'Daily reward');
          M.claimGift('daily');
          BB.ui.toast('+' + amt + ' coins!');
        };
        foot.appendChild(btn); M.playFoot(foot); sheet.appendChild(foot);
      }, { width: '520px', onClose: () => M.refreshBadges() });
    },
    rewardTabs(body, on) {
      const tabs = document.createElement('div'); tabs.className = 'tabs rw-tabs';
      for (const [k, n] of [['daily', 'Daily Rewards'], ['play', 'Playtime Rewards']]) {
        const t = document.createElement('button'); t.className = 'tab' + (k === on ? ' on' : '');
        const dot = k === 'play' ? M.playReady().length : M.data().gift.day !== today();
        t.innerHTML = n + (dot && k !== on ? '<i class="rw-dot"></i>' : '');
        t.onclick = () => { if (k === on) return; BB.audio.play('click'); BB.ui.onClose = null; BB.ui.close(); M.claimGift(k); };
        tabs.appendChild(t);
      }
      body.appendChild(tabs);
    },
    // small live "Playtime: m:ss" line at the bottom of the rewards screen
    playFoot(foot) {
      const pt = document.createElement('div'); pt.className = 'rw-time';
      const upd = () => { pt.innerHTML = 'Playtime today: <b>' + M.fmtTime(M.playData().secs) + '</b>'; };
      upd();
      const iv = setInterval(() => (pt.isConnected ? upd() : clearInterval(iv)), 1000);
      foot.classList.add('rw-foot'); foot.appendChild(pt);
    },
    openPlaytime() {
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, 'Rewards');
        M.rewardTabs(body, 'play');
        body.appendChild(Object.assign(document.createElement('div'), { className: 'f-s', textContent: 'Play today to unlock coins. Resets every day.' }));
        const list = document.createElement('div'); list.className = 'daily pt-track'; body.appendChild(list);
        const foot = document.createElement('div'); foot.className = 'sh-foot';
        const btn = document.createElement('button'); btn.className = 'btn';
        const claim = () => {
          const ready = M.playReady(); if (!ready.length) return;
          const p = M.playData(); let amt = 0; const got = [];
          for (const i of ready) {
            p.got.push(i); const r = M.PLAYTIME[i][1];
            if (typeof r === 'number') amt += r; else { const g = BB.season.grant(r); if (g) got.push(g); }
          }
          if (BB.season) BB.season.addXP(BB.season.XP.play * ready.length, 'Playtime reward');
          BB.save.data.coins += amt; BB.save.write(); BB.app.refreshCoins();
          if (got.length) { if (amt) got.push({ t: 'coins', n: amt }); BB.season.revealRolls(got, 'Playtime reward!'); }
          else { BB.audio.play('coin'); BB.ui.toast('+' + amt + ' coins!'); }
          render(); M.refreshBadges();
        };
        btn.onclick = claim;
        let sig = '';
        const render = () => {
          const p = M.playData(), ready = M.playReady(), s = JSON.stringify([ready, p.got, Math.floor(p.secs / 10)]);
          if (s === sig) return; sig = s;
          list.innerHTML = '';
          M.PLAYTIME.forEach(([min, c], i) => {
            const got = p.got.includes(i), now = ready.includes(i), big = i === M.PLAYTIME.length - 1;
            const d = document.createElement('div');
            d.className = 'day' + (got ? ' done' : '') + (now ? ' now' : '') + (big ? ' big' : '') + (min === 10 ? ' pt-hot' : '');
            const pct = Math.min(100, (p.secs / (min * 60)) * 100);
            const ball = typeof c !== 'number';
            d.innerHTML = `<div class="day-n">${min} min</div><div class="day-ic">${got ? BB.ICON.star : ball ? '<span class="rw-orb r-common pt-orb">?</span>' : '<span class="coin-ic"></span>'}</div><div class="day-r${ball ? ' pt-cp' : ''}">${ball ? 'Common+' : c}</div>${!got && !now ? `<div class="pt-bar"><i style="width:${pct}%"></i></div>` : ''}`;
            if (now) { d.style.cursor = 'pointer'; d.onclick = claim; }
            list.appendChild(d);
          });
          const amt = ready.reduce((n, i) => n + (typeof M.PLAYTIME[i][1] === 'number' ? M.PLAYTIME[i][1] : 0), 0), hasBall = ready.some((i) => typeof M.PLAYTIME[i][1] !== 'number');
          btn.className = 'btn' + (ready.length ? ' primary' : '');
          btn.disabled = !ready.length;
          const next = M.PLAYTIME.find(([min], i) => !p.got.includes(i) && p.secs < min * 60);
          btn.innerHTML = ready.length ? 'Claim ' + (amt ? coin(amt) : '') + (hasBall ? (amt ? ' + ' : '') + 'Common+ Ball' : '') : next ? 'Next reward in ' + M.fmtTime(next[0] * 60 - p.secs) : 'All claimed today!';
        };
        render();
        const iv = setInterval(() => {
          if (!list.isConnected) { clearInterval(iv); return; }
          render();
          const p = M.playData(), next = M.PLAYTIME.find(([min], i) => !p.got.includes(i) && p.secs < min * 60);
          if (btn.disabled && next) btn.innerHTML = 'Next reward in ' + M.fmtTime(next[0] * 60 - p.secs);
        }, 1000);
        foot.appendChild(btn); M.playFoot(foot); sheet.appendChild(foot);
      }, { width: '520px', onClose: () => M.refreshBadges() });
    },

    // ------------------------------------------------------------- quests
    // Quests screen, two tabs: Daily (3 new quests a day) and Event (limited-time event quests).
    openQuests(tab) {
      const m = M.data(), S = BB.season;
      // first visit during an event: the intro cinematic plays, then the Event tab opens
      if (S && S.needsIntro()) { S.playIntro(() => M.openQuests(tab || (M.begActive() ? 'beginner' : 'event'))); return; }
      tab = tab || (M.begActive() ? 'beginner' : 'daily');
      if (tab === 'beginner' && !M.begActive()) tab = 'daily';
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, 'Quests');
        const tabs = document.createElement('div'); tabs.className = 'tabs rw-tabs';
        for (const [k, n] of [...(M.begActive() ? [['beginner', 'Beginner']] : []), ['daily', 'Daily'], ['event', 'Event']]) {
          const t = document.createElement('button'); t.className = 'tab' + (k === tab ? ' on' : '') + (k === 'event' && S && S.event() ? ' ev-tab' : '');
          const dot = k === 'event' ? S && S.eventReady() : k === 'beginner' ? M.begReady() : M.dailyReady();
          t.innerHTML = n + (k === 'event' && S && S.event() ? ' <i class="ev-live">LIVE</i>' : '') + (dot && k !== tab ? '<i class="rw-dot"></i>' : '');
          t.onclick = () => { if (k === tab) return; BB.audio.play('click'); BB.ui.onClose = null; BB.ui.close(); M.openQuests(k); };
          tabs.appendChild(t);
        }
        body.appendChild(tabs);
        if (tab === 'event') { S.renderEvent(body, sheet); return; }
        if (tab === 'beginner') { M.renderBeginner(body); return; }
        body.appendChild(Object.assign(document.createElement('div'), { className: 'f-s', textContent: 'New quests every day. Progress counts in every mode.' }));
        for (const q of m.quests) {
          const def = QUEST_POOL.find((x) => x.id === q.id);
          const done = q.p >= def.goal;
          const row = document.createElement('div');
          row.className = 'quest' + (q.claimed ? ' claimed' : '');
          row.innerHTML = `<div class="q-main"><div class="q-t">${esc(def.text)}</div>
            <div class="q-bar"><i style="width:${(q.p / def.goal) * 100}%"></i><b>${Math.floor(q.p)} / ${def.goal}</b></div></div>`;
          const btn = document.createElement('button');
          btn.className = 'btn ' + (q.claimed ? '' : done ? 'green' : '');
          btn.innerHTML = q.claimed ? 'Done' : coin(def.reward);
          btn.disabled = q.claimed || !done;
          btn.onclick = () => {
            q.claimed = true; BB.save.data.coins += def.reward; BB.save.write();
            BB.audio.play('coin'); BB.app.refreshCoins();
            M.track('dailyq', 1); if (S) S.addXP(S.XP.daily, 'Daily quest');
            BB.ui.onClose = null; BB.ui.close(); M.openQuests('daily');
          };
          row.appendChild(btn);
          body.appendChild(row);
        }
        const st = document.createElement('div');
        st.className = 'q-stats';
        const owned = BB.ITEMS.filter((i) => BB.save.data.unlocked[i.id]).length;
        st.innerHTML = `<div><b>${owned}/${BB.ITEMS.length}</b><span>Balls</span></div><div><b>${m.trophies}</b><span>Cup trophies</span></div><div><b>${m.gauntletBest}</b><span>Best Gauntlet</span></div><div><b>${BB.save.data.stats.wins}</b><span>Wins</span></div>`;
        body.appendChild(st);
        const mb = document.createElement('button'); mb.className = 'btn primary'; mb.innerHTML = BB.ICON.star + ' Ball Mastery';
        mb.onclick = () => { BB.audio.play('click'); M.openMastery(); };
        body.appendChild(mb);
      }, { width: '520px', onClose: () => M.refreshBadges() });
    },
    questDef(id) { return QUEST_POOL.find((x) => x.id === id); },
    renderBeginner(body) {
      const g = M.beg(), done = BEGINNER.filter((q) => g.q[q.id].c).length, all = done === BEGINNER.length;
      body.appendChild(Object.assign(document.createElement('div'), { className: 'beg-hero', innerHTML: `<div class="beg-t">Beginner Quests</div><div class="beg-s">Finish them all for a <b>free Rare+ ball</b> and ${coin(BEGINNER_PRIZE)}</div><div class="ev-segs">${BEGINNER.map((q) => `<i class="${g.q[q.id].c ? 'on' : ''}"></i>`).join('')}</div>` }));
      BEGINNER.forEach((q, i) => {
        const st = g.q[q.id], ok = st.p >= q.goal;
        const row = document.createElement('div');
        row.className = 'quest ev-q' + (st.c ? ' claimed' : ok ? ' ready' : '');
        row.innerHTML = `<em class="ev-n">${st.c ? BB.ICON.check : i + 1}</em><div class="q-main"><div class="q-t">${esc(q.text)}</div><div class="q-bar"><i style="width:${(st.p / q.goal) * 100}%"></i><b>${Math.floor(st.p)} / ${q.goal}</b></div></div>`;
        const btn = document.createElement('button'); btn.className = 'btn ' + (st.c ? '' : ok ? 'green' : ''); btn.innerHTML = st.c ? 'Done' : coin(q.reward); btn.disabled = st.c || !ok;
        btn.onclick = () => { st.c = true; BB.save.data.coins += q.reward; BB.save.write(); BB.audio.play('coin'); BB.app.refreshCoins(); BB.ui.onClose = null; BB.ui.close(); M.openQuests('beginner'); };
        row.appendChild(btn); body.appendChild(row);
      });
      const fin = document.createElement('div'); fin.className = 'ev-final' + (all ? ' ready' : '');
      fin.innerHTML = `<span class="rw-orb r-rare pt-orb beg-orb">?</span><div class="q-main"><div class="q-t">Grand prize: a Rare+ ball + ${BEGINNER_PRIZE} coins</div><div class="ev-f-s">${done} / ${BEGINNER.length} quests claimed</div></div>`;
      const fb = document.createElement('button'); fb.className = 'btn ' + (all ? 'primary ev-claim' : ''); fb.textContent = 'Claim'; fb.disabled = !all;
      fb.onclick = () => {
        g.done = true; BB.save.data.coins += BEGINNER_PRIZE;
        const r = BB.season.grant({ t: 'ball', min: 'rare' }); BB.save.write(); BB.app.refreshCoins();
        BB.ui.onClose = null; BB.ui.close();
        BB.season.revealRolls([r, { t: 'coins', n: BEGINNER_PRIZE }], 'Beginner quests complete!');
        M.refreshBadges();
      };
      fin.appendChild(fb); body.appendChild(fin);
    },
    dailyReady() { return M.data().quests.some((q) => !q.claimed && q.p >= (QUEST_POOL.find((x) => x.id === q.id) || { goal: 1e9 }).goal); },

    // ------------------------------------------------------------- ball picker for events
    pickBall(title, sub, onPick) {
      let sel = BB.save.data.setup.slots[0].id;
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, title);
        body.appendChild(Object.assign(document.createElement('div'), { className: 'f-s', textContent: sub }));
        const grid = document.createElement('div');
        grid.className = 'grid';
        for (const it of BB.ITEMS.filter((i) => i.cat !== 'hidden' && BB.app.isOwned(i.id))) {
          const t = document.createElement('button');
          t.className = 'tile' + (it.id === sel ? ' sel' : '');
          t.innerHTML = `<img src="${BB.icon(it.id)}" alt=""><span class="t-n">${esc(it.name)}</span>${M.starHtml(it.id)}<span class="rar" style="background:${BB.RARITY[it.rarity].color}"></span>`;
          t.onclick = () => { BB.audio.play('click'); sel = it.id; grid.querySelectorAll('.tile').forEach((x) => x.classList.toggle('sel', x === t)); };
          grid.appendChild(t);
        }
        body.appendChild(grid);
        const foot = document.createElement('div');
        foot.className = 'sh-foot';
        const go = document.createElement('button');
        go.className = 'btn green'; go.textContent = 'Enter';
        go.onclick = () => { BB.audio.play('click'); BB.ui.onClose = null; BB.ui.close(); onPick(sel); };
        foot.appendChild(go);
        sheet.appendChild(foot);
      }, { width: '560px' });
    },

    randomFoes(n, exclude, rng) {
      const pool = BB.ITEMS.filter((i) => i.cat !== 'hidden' && i.id !== 'dummy' && i.rarity !== 'iridescent' && i.id !== exclude);
      const out = [];
      while (out.length < n) { const it = pool[Math.floor(rng() * pool.length)]; if (!out.includes(it.id)) out.push(it.id); }
      return out;
    },

    // ------------------------------------------------------------- Cup (8-ball bracket of your picks)
    // Pick 8 of your balls; they fight a knockout bracket. Watch each match or sim the rest.
    openCup() {
      M.pickN(8, 'Ball Cup', 'Pick 8 of your balls. They fight a knockout bracket until one champion is left!', (ids) => {
        const rng = BB.RNG((Math.random() * 1e9) | 0);
        for (let k = ids.length - 1; k > 0; k--) { const r = Math.floor(rng() * (k + 1)); [ids[k], ids[r]] = [ids[r], ids[k]]; }
        M.data().cupsPlayed = (M.data().cupsPlayed || 0) + 1; BB.save.write();
        M.cup = { rounds: [ids], round: 0, match: 0, rng, maps: ['classic', 'pillars', BB.MAPS[Math.floor(rng() * BB.MAPS.length)].id] };
        M.showBracket();
      });
    },

    showBracket(msg) {
      const c = M.cup;
      const names = ['Quarterfinal', 'Semifinal', 'Final', 'Champion'];
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, 'Ball Cup', { onX: () => { M.cup = null; BB.ui.close(); } });
        if (msg) body.appendChild(Object.assign(document.createElement('div'), { className: 'cup-msg', innerHTML: msg }));
        const br = document.createElement('div');
        br.className = 'bracket';
        const cur = c.done ? [] : c.rounds[c.round].slice(c.match * 2, c.match * 2 + 2);
        // one grid: a header row, then 8 rows; a round-r box spans 2^r rows and sits centred
        // between the two boxes that feed it
        let html = '';
        for (let r = 0; r < 4; r++) {
          html += `<div class="br-h" style="grid-column:${r + 1};grid-row:1">${names[r]}</div>`;
          const list = c.rounds[r] || [], span = 1 << r;
          for (let k = 0; k < (8 >> r); k++) {
            const id = list[k];
            const next = r === c.round && cur.includes(id) && Math.floor(k / 2) === c.match;
            html += `<div class="br-e${next ? ' me' : ''}${id ? '' : ' tbd'}" style="grid-column:${r + 1};grid-row:${2 + k * span} / span ${span}">${id ? `<img src="${BB.icon(id)}" alt=""><span>${esc(BB.ITEM[id].name)}</span>` : '<span>?</span>'}</div>`;
          }
        }
        br.innerHTML = html;
        body.appendChild(br);
        const foot = document.createElement('div');
        foot.className = 'sh-foot';
        if (c.done) {
          const ok = document.createElement('button'); ok.className = 'btn green'; ok.textContent = 'Back to menu';
          ok.onclick = () => { M.cup = null; BB.ui.onClose = null; BB.ui.close(); BB.app.toMenu(); };
          foot.appendChild(ok);
        } else {
          const [a, b] = cur;
          const go = document.createElement('button'); go.className = 'btn primary';
          go.innerHTML = `${BB.ICON.play} ${esc(BB.ITEM[a].name)} vs ${esc(BB.ITEM[b].name)}`;
          go.onclick = () => { BB.ui.onClose = null; BB.ui.close(); M.cupFight(a, b); };
          foot.append(go); // every Cup match is played out (no skipping: it paid out free coins)
        }
        sheet.appendChild(foot);
      }, { width: '640px', onClose: () => { if (!M.cup || M.cup.done) BB.app.toMenu(); } });
    },

    cupFight(a, b) {
      const c = M.cup, app = BB.app;
      app.event = {
        kind: 'cup', seed: (c.rng() * 2147483647) | 0, map: c.maps[c.round],
        teams: [[{ id: a, hp: 100, scale: 1, ov: {}, slot: 0 }], [{ id: b, hp: 100, scale: 1, ov: {}, slot: 1 }]],
        onOver: (w) => M.cupAdvance(w === 1 ? b : a),
      };
      app.startBattle();
    },

    cupChampionMsg() { const id = M.cup.rounds[3][0]; return `<b>${esc(BB.ITEM[id].name)}</b> is the champion! +${coin(100)}`; },

    cupAdvance(winner, silent) {
      const c = M.cup, app = BB.app;
      app.event = null;
      c.next = c.next || [];
      c.next.push(winner);
      c.match++;
      M.track('cupwin', 1);
      if (c.match * 2 >= c.rounds[c.round].length) {
        c.rounds.push(c.next); c.next = []; c.round++; c.match = 0;
        if (c.round === 3) {
          c.done = true;
          const m = M.data(); m.trophies++;
          M.addMastery(winner);
          BB.save.data.coins += 100; BB.save.write(); app.refreshCoins();
          BB.audio.play('win');
        }
      }
      if (!silent) M.showBracket(c.done ? M.cupChampionMsg() : `<b>${esc(BB.ITEM[winner].name)}</b> advances!`);
    },

    // ------------------------------------------------------------- PvP 3v3 series (live matchmaking)
    // Each side brings 3 different balls in a fixed order and all three rounds are played
    // (ball 1 vs ball 1, 2 vs 2, 3 vs 3); most round wins takes the series. Every fight is seeded
    // so it plays out identically on both screens.
    pvpData() {
      const m = M.data();
      m.pvp = m.pvp || { rating: 1000, w: 0, l: 0 };
      m.pvp.d = m.pvp.d || 0; m.pvp.hist = m.pvp.hist || []; m.pvp.sent = m.pvp.sent || []; m.pvp.seen = m.pvp.seen || [];
      return m.pvp;
    },
    RANKS: [[0, 'Bronze', '#d08a4a'], [1000, 'Silver', '#c9d1db'], [1125, 'Gold', '#ffd23f'], [1250, 'Diamond', '#7fe3ff'], [1400, 'Legend', '#ff6fd8']],
    rankOf(r) { let k = 0; M.RANKS.forEach((x, i) => { if (r >= x[0]) k = i; }); return k; },
    rankName(r) { return M.RANKS[M.rankOf(r)][1]; },
    rankHtml(r) { const k = M.rankOf(r); return `<span class="pvp-badge" style="--rc:${M.RANKS[k][2]}">${M.rankIcon(k)}${M.RANKS[k][1]}</span>`; },
    // A distinct emblem per rank: Bronze shield, Silver winged shield, Gold crowned shield, Diamond gem, Legend flaming crown.
    rankIcon(k) {
      const g = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
      const S = 'stroke="#111" stroke-width="3" stroke-linejoin="round"';
      const shield = 'M32 8l20 7v15c0 13-9 22-20 27-11-5-20-14-20-27V15z';
      const uid = 'rk' + k + '_' + Math.random().toString(36).slice(2, 7);
      const parts = [
        // Bronze
        `<defs>${g(uid, '#f0b27a', '#9c5b23')}</defs><path d="${shield}" fill="url(#${uid})" ${S}/><path d="M22 30l10 7 10-7" fill="none" stroke="#fff3e0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 30l10 7 10-7" fill="none" stroke="#111" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".35"/>`,
        // Silver: wings + double chevron
        `<defs>${g(uid, '#ffffff', '#8e9aa6')}</defs><path d="M12 22c-7 1-10 7-9 13 4-3 7-4 10-4M52 22c7 1 10 7 9 13-4-3-7-4-10-4" fill="#dfe6ec" ${S}/><path d="${shield}" fill="url(#${uid})" ${S}/><path d="M22 25l10 7 10-7M22 34l10 7 10-7" fill="none" stroke="#5f6b77" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`,
        // Gold: crown + star
        `<defs>${g(uid, '#fff1a8', '#d39a0b')}</defs><path d="M20 12l4-8 8 6 8-6 4 8z" fill="#ffd23f" ${S}/><path d="${shield}" fill="url(#${uid})" ${S}/><path d="M32 20l3.6 7.4 8 1.2-5.8 5.6 1.4 8L32 38.4l-7.2 3.8 1.4-8-5.8-5.6 8-1.2z" fill="#fff" ${S.replace('3', '2')}/>`,
        // Diamond: faceted gem
        `<defs>${g(uid, '#e6fbff', '#2bb7e6')}</defs><path d="M14 22l9-12h18l9 12-18 32z" fill="url(#${uid})" ${S}/><path d="M14 22h36M23 10l9 12 9-12M32 22v32M23 10l-1 12 10 32M41 10l1 12-10 32" fill="none" stroke="#111" stroke-width="1.6" opacity=".55"/><path d="M20 18l4-5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
        // Legend: flaming crown with a gem
        `<defs>${g(uid, '#ffd1f4', '#c2185b')}<linearGradient id="${uid}f" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff6fd8"/><stop offset="1" stop-color="#ffe066"/></linearGradient></defs><path d="M14 30c-2-8 4-12 4-20 5 4 6 8 6 12 2-6 6-10 8-16 2 6 6 10 8 16 0-4 1-8 6-12 0 8 6 12 4 20z" fill="url(#${uid}f)" ${S}/><path d="M12 30l6 22h28l6-22-10 8-10-12-10 12z" fill="url(#${uid})" ${S}/><circle cx="32" cy="42" r="5" fill="#7fe3ff" ${S.replace('3', '2.5')}/><path d="M18 52h28" stroke="#111" stroke-width="3"/>`,
      ];
      return `<svg class="rank-ic" viewBox="0 0 64 64">${parts[Math.max(0, Math.min(4, k))]}</svg>`;
    },
    cleanName(n) { return String(n || '').replace(/[^\w .-]/g, '').trim().slice(0, 16) || 'Rival'; },
    async myName() { return 'Player'; },
    validIds(ids) { return ids.length === 3 && new Set(ids).size === 3 && ids.every((id) => BB.ITEM[id] && BB.ITEM[id].cat !== 'hidden'); },
    validMaps(maps) { return maps.length === 3 && maps.every((m) => BB.MAP[m]); },

    pick3(title, sub, onDone) { M.pickN(3, title, sub, onDone, { pvp: true }); },
    pickN(N, title, sub, onDone, opts) {
      opts = opts || {};
      const sel = [];
      BB.ui.open((sheet) => {
        const body = BB.ui.head(sheet, title);
        body.appendChild(Object.assign(document.createElement('div'), { className: 'f-s', textContent: sub }));
        const squad = document.createElement('div'); squad.className = 'squad'; squad.style.gridTemplateColumns = 'repeat(' + Math.min(N, 4) + ', 1fr)';
        body.appendChild(squad);
        const grid = document.createElement('div'); grid.className = 'grid';
        const foot = document.createElement('div'); foot.className = 'sh-foot';
        const go = document.createElement('button'); go.className = 'btn green'; go.textContent = N === 3 ? 'Confirm squad' : 'Start the cup'; go.disabled = true;
        const draw = () => {
          squad.innerHTML = [...Array(N).keys()].map((k) => sel[k]
            ? `<button class="sq-s" data-k="${k}">${N === 3 ? `<em>Round ${k + 1}</em>` : ''}<img src="${BB.icon(sel[k])}" alt=""><span>${esc(BB.ITEM[sel[k]].name)}</span></button>`
            : `<div class="sq-s empty">${N === 3 ? `<em>Round ${k + 1}</em>` : ''}<span>${k + 1}</span></div>`).join('');
          squad.querySelectorAll('button.sq-s').forEach((b) => { b.onclick = () => { BB.audio.play('click'); sel.splice(Number(b.dataset.k), 1); draw(); }; });
          grid.querySelectorAll('.tile').forEach((t) => { const k = sel.indexOf(t.dataset.id); t.classList.toggle('sel', k >= 0); t.dataset.order = k >= 0 ? k + 1 : ''; t.classList.toggle('full', k < 0 && sel.length >= N); });
          go.disabled = sel.length !== N;
          go.textContent = sel.length === N ? (N === 3 ? 'Confirm squad' : 'Start the cup') : 'Pick ' + (N - sel.length) + ' more';
        };
        const roster = BB.ITEMS.filter((i) => i.cat !== 'hidden' && BB.app.isOwned(i.id));
        if (opts.pvp) {
          const rarityOrder = { common: 0, rare: 1, epic: 2, legendary: 3 };
          roster.sort((a, b) => (rarityOrder[a.rarity] ?? 99) - (rarityOrder[b.rarity] ?? 99) || BB.ITEMS.indexOf(a) - BB.ITEMS.indexOf(b));
        }
        for (const it of roster) {
          const t = document.createElement('button');
          t.className = 'tile'; t.dataset.id = it.id;
          t.innerHTML = `<img src="${BB.icon(it.id)}" alt=""><span class="t-n">${esc(it.name)}</span>${M.starHtml(it.id)}<span class="rar" style="background:${BB.RARITY[it.rarity].color}"></span>`;
          // tapping a picked ball removes it; the same ball can never be picked twice
          t.onclick = () => {
            BB.audio.play('click'); const k = sel.indexOf(it.id);
            if (k >= 0) sel.splice(k, 1); else if (sel.length < N) {
              sel.push(it.id);
              // PvP must play the same fight on both screens, so Kami always fights in its base form
              if (opts.pvp && it.id === 'kami' && M.skinOf('kami') === 'tenshi') BB.ui.toast('The Tenshi skin can\'t be used in PvP. Kami will fight in its base form.');
            }
            draw();
          };
          grid.appendChild(t);
        }
        body.appendChild(grid);
        go.onclick = () => { BB.audio.play('click'); BB.ui.onClose = null; BB.ui.close(); onDone(sel.slice()); };
        foot.appendChild(go); sheet.appendChild(foot);
        draw();
      }, { width: '600px' });
    },

    ownedCount() { return BB.ITEMS.filter((i) => i.cat !== 'hidden' && BB.app.isOwned(i.id)).length; },

    openPvp() {
      const pv = M.pvpData(), k = M.rankOf(pv.rating), next = M.RANKS[k + 1];
      // first visit: a short, skippable tutorial with demos, then the arena
      if (!pv.tutDone && BB.pvpTut) { BB.ui.onClose = null; BB.ui.close(); BB.pvpTut.open(() => M.openPvp()); return; }
      const lo = M.RANKS[k][0], pct = next ? Math.max(0, Math.min(100, ((pv.rating - lo) / (next[0] - lo)) * 100)) : 100;
      const games = pv.w + pv.d + pv.l, wr = games ? Math.round((pv.w / games) * 100) + '%' : '-';
      const squad = Array.isArray(pv.squad) && pv.squad.length === 3 ? pv.squad : null;
      BB.ui.open((sheet) => {
        sheet.classList.add('pvx-sheet');
        const body = BB.ui.head(sheet, 'PvP Arena');
        body.innerHTML += `
          <div class="pvx-hero" style="--rc:${M.RANKS[k][2]}">
            <div class="pvx-hon">Honour: <b>${M.honour()}</b> <span>(PvP will be disabled when below 25)</span></div>
            <div class="pvx-emblem">${M.rankIcon(k)}</div>
            <div class="pvx-info">
              <div class="pvx-rankname">${M.RANKS[k][1]}</div>
              <div class="pvx-rating">${pv.rating}<small>rating</small></div>
              <div class="pvx-bar"><i style="width:${pct}%"></i></div>
              <div class="pvx-next">${next ? `<b>${next[0] - pv.rating}</b> to ${next[1]}` : 'Top rank reached'}</div>
            </div>
          </div>
          <div class="pvx-rec"><div class="w"><b>${pv.w}</b><span>Won</span></div><div class="d"><b>${pv.d}</b><span>Drawn</span></div><div class="l"><b>${pv.l}</b><span>Lost</span></div><div><b>${wr}</b><span>Win rate</span></div></div>
          ${M.banLeft() ? `<div class="pvx-ban">PvP disabled for <b>${Math.ceil(M.banLeft() / 60)} min</b> for leaving matches early.</div>` : ''}
          <div class="pvx-quick">
            <div class="pvx-qh"><b>Quick Match</b><span class="pvx-live"><i></i>Play online now</span></div>
            <div class="pvx-squad">${[0, 1, 2].map((i) => `<div class="pvx-slot">${squad ? `<img src="${BB.icon(squad[i])}" alt="">` : '<span>?</span>'}<em>R${i + 1}</em></div>`).join('')}
              <button class="pvx-change">${squad ? 'Change' : 'Pick squad'}</button></div>
            <button class="pvx-find">${BB.ICON.swords}<span>Find a match</span></button>
          </div>
          ${pv.hist.length ? `<div class="section-t">Recent matches</div><div class="pvp-hist">${pv.hist.map((h) => `<div class="ph ${h.r > 0 ? 'w' : h.r < 0 ? 'l' : 'd'}"><span class="ph-r">${h.r > 0 ? 'WIN' : h.r < 0 ? 'LOSS' : 'DRAW'}</span><span class="ph-n">vs ${esc(h.n)}</span><b>${esc(h.s)}</b><small>${h.d >= 0 ? '+' : ''}${h.d}</small></div>`).join('')}</div>` : ''}
          <button class="pvx-help">? How PvP works</button>`;
        const away = () => { BB.audio.play('click'); BB.ui.onClose = null; BB.ui.close(); };
        body.querySelector('.pvx-find').onclick = () => { away(); BB.match.start(); };
        body.querySelector('.pvx-change').onclick = () => { away(); BB.match.start(true); };
        body.querySelector('.pvx-help').onclick = () => { away(); BB.pvpTut.open(() => M.openPvp()); };
      }, { width: '460px' });
    },

    mapVoteHost(s) { return !!(s && (s.bot || !s.flip)); },
    stopMapVote() { clearInterval(M._mvTimer); clearTimeout(M._mvBotTimer); clearInterval(M._mvRollIv); clearTimeout(M._mvRollEnd); },
    mapVote() {
      const s=M.series; if(!s||!s.live||s.spectate||s.mapVoteRound===s.round)return M.vsSplash();
      M.stopMapVote(); const r=s.round; s._mapVotePeerInbox=s._mapVotePeerInbox||{}; const old=s._mapVotePeerInbox[r]||{};
      const v=M._mapVoteState={s,r,mine:null,locked:false,foe:old.id||null,foeLocked:!!old.locked,left:10,at:performance.now(),done:false,sheet:null};
      BB.ui.open(el=>{ v.sheet=el;el.classList.add('vs-sheet','mv-sheet');
        el.innerHTML='<h2 class="mv-title">MAP VOTE · ROUND '+(r+1)+'</h2><p class="mv-sub">Lock your choice · 10-second timer</p><div class="mv-grid">'+BB.MAPS.map(m=>'<button class="mv-card" data-map="'+esc(m.id)+'"><canvas class="mv-preview"></canvas><b>'+esc(m.name)+'</b><small class="mv-votes"></small></button>').join('')+'</div><div class="mv-footer"><span id="mvStatus">Choose a map.</span><button class="btn primary" id="mvLock">LOCK VOTE</button><b id="mvClock">10.0s</b></div>';
        el.querySelectorAll('.mv-card').forEach((c,i)=>{c.onclick=()=>{if(v.done||v.locked)return;v.mine=c.dataset.map;if(s.send)s.send({t:'mapVote',r,id:v.mine,locked:false});M.refreshMapVote(v);};if(BB.app&&BB.app.drawMapPreview)BB.app.drawMapPreview(c.querySelector('canvas'),BB.MAPS[i].id);});
        el.querySelector('#mvLock').onclick=()=>{if(v.done||v.locked)return;if(!v.mine){BB.ui.toast('Choose a map first.');return;}v.locked=true;if(s.send)s.send({t:'mapVote',r,id:v.mine,locked:true});M.refreshMapVote(v);M.checkMapVote(v);}; M.refreshMapVote(v);
      },{width:'600px',onClose:()=>{if(!v.done){v.done=true;M.stopMapVote();}}});
      M._mvTimer=setInterval(()=>{if(M._mapVoteState!==v||v.done){M.stopMapVote();return;}v.left=Math.max(0,10-(performance.now()-v.at)/1000);if(v.left<=0){clearInterval(M._mvTimer);if(!v.locked){if(!v.mine)v.mine=BB.MAPS[Math.floor(Math.random()*BB.MAPS.length)].id;v.locked=true;if(s.send)s.send({t:'mapVote',r,id:v.mine,locked:true});M.refreshMapVote(v);M.checkMapVote(v);}if(!M.mapVoteHost(s)&&!v.done){const e=v.sheet&&v.sheet.querySelector('#mvStatus');if(e)e.textContent='Vote auto-locked · waiting for host…';}}else M.refreshMapVote(v);},100);
      if(s.bot){const rng=BB.RNG(((s.seed|0)^(r*0x45d9f3b))>>>0),id=BB.MAPS[Math.floor(rng()*BB.MAPS.length)].id;M._mvBotTimer=setTimeout(()=>{if(v.done)return;v.foe=id;v.foeLocked=true;s._mapVotePeerInbox[r]={id,locked:true};M.refreshMapVote(v);M.checkMapVote(v);},800);}
    },
    refreshMapVote(v) { if(!v||v.done||!v.sheet||!v.sheet.isConnected)return;v.sheet.querySelectorAll('.mv-card').forEach(c=>{const mine=c.dataset.map===v.mine,foe=c.dataset.map===v.foe;c.classList.toggle('you-vote',mine);c.classList.toggle('foe-vote',foe);c.classList.toggle('both-vote',mine&&foe);c.querySelector('.mv-votes').textContent=mine&&foe?'BOTH':mine?'YOU':foe?(v.foeLocked?'OPPONENT · LOCKED':'OPPONENT'):'';});const t=v.sheet.querySelector('#mvClock');if(t)t.textContent=v.left.toFixed(1)+'s';const st=v.sheet.querySelector('#mvStatus');if(st)st.textContent=v.locked?(v.foeLocked?'Votes locked · resolving…':'Locked · waiting for opponent…'):(v.foe?'Opponent vote visible · choose yours':'Choose a map.');const b=v.sheet.querySelector('#mvLock');if(b){b.disabled=v.locked;b.textContent=v.locked?'VOTE LOCKED':'LOCK VOTE';}},
    mapVotePeer(d) { const s=M.series;if(!s||!s.live||s.spectate||!d||!Number.isInteger(d.r)||d.r<0||d.r>2||!BB.MAP[d.id]||s.mapVoteRound===d.r||s._mapVoteResolvedRound===d.r)return;s._mapVotePeerInbox=s._mapVotePeerInbox||{};s._mapVotePeerInbox[d.r]={id:d.id,locked:!!d.locked};const v=M._mapVoteState;if(v&&v.s===s&&v.r===d.r&&!v.done){v.foe=d.id;v.foeLocked=!!d.locked;M.refreshMapVote(v);M.checkMapVote(v);}},
    checkMapVote(v) { if(v&&!v.done&&v.locked&&v.foeLocked&&M.mapVoteHost(v.s))M.resolveMapVote(v); },
    resolveMapVote(v) {
      if(!v||v.done||!M.mapVoteHost(v.s))return;
      const s=v.s,r=v.r;if(s._mapVoteResolvedRound===r)return;
      const choices=[v.mine,v.foe].filter((id,i,a)=>!!BB.MAP[id]&&a.indexOf(id)===i);
      if(!choices.length)choices.push(BB.MAPS[0].id);
      const rng=BB.RNG(((s.seed|0)^(r*0x45d9f3b)^0x6d617056)>>>0);
      const id=choices.length===1?choices[0]:choices[Math.floor(rng()*2)];
      v.done=true;s._mapVoteResolvedRound=r;M.stopMapVote();
      const d={t:'mapVoteResult',r,id,rolled:choices.length>1,choices};
      if(s.send)s.send(d);M.applyMapVoteResult(d);
    },
    applyMapVoteResult(d) {const s=M.series;if(!s||!s.live||s.spectate||!d||d.r!==s.round||!BB.MAP[d.id])return;clearTimeout(M._auto);M.stopMapVote();s.maps[d.r]=d.id;s.mapVoteRound=d.r;s._mapVoteResolvedRound=d.r;const v=M._mapVoteState;if(v&&v.r===d.r)v.done=true;if(d.rolled)return M.showMapRoll(s,d.id,d.r,d.choices);M._mapVoteState=null;BB.ui.onClose=null;BB.ui.close();M.vsSplash();},
    showMapRoll(s,id,r,choices) {
      const state=M._mapVoteState&&M._mapVoteState.s===s&&M._mapVoteState.r===r?M._mapVoteState:null;
      const candidateIds=[];
      const addCandidate=(mid)=>{if(BB.MAP[mid]&&!candidateIds.includes(mid)&&candidateIds.length<2)candidateIds.push(mid);};
      (Array.isArray(choices)?choices:[]).forEach(addCandidate);
      if(candidateIds.length<2&&state){addCandidate(state.mine);addCandidate(state.foe);}
      addCandidate(id);
      const rollMaps=candidateIds.map(mid=>BB.MAP[mid]);
      const v=state|| (M._mapVoteState={s,r,done:true,sheet:null});
      v.done=true;let el=v.sheet;
      const draw=node=>{
        el=v.sheet=node;node.classList.add('vs-sheet','mv-sheet');
        node.innerHTML='<h2 class="mv-title">MAP ROLL · ROUND '+(r+1)+'</h2><p class="mv-sub">No agreement · a 50/50 roll between your two choices!</p><div class="mv-roll-grid two-choice">'+rollMaps.map(m=>'<div class="mv-roll-card" data-map="'+esc(m.id)+'"><canvas class="mv-preview"></canvas><b>'+esc(m.name)+'</b></div>').join('')+'</div><div class="mv-roll-result">Rolling…</div>';
        node.querySelectorAll('.mv-roll-card').forEach((card,i)=>{if(BB.app&&BB.app.drawMapPreview)BB.app.drawMapPreview(card.querySelector('canvas'),rollMaps[i].id);});
      };
      if(el&&el.isConnected)draw(el);else BB.ui.open(draw,{width:'600px'});
      let n=0;M._mvRollIv=setInterval(()=>{
        if(!el||!el.isConnected)return;
        const a=Array.from(el.querySelectorAll('.mv-roll-card'));
        a.forEach((c,i)=>{c.classList.toggle('rolling',i===n%a.length);c.classList.remove('winner');});
        if(n%2===0)BB.audio.play('click');n++;
      },100);
      M._mvRollEnd=setTimeout(()=>{
        clearInterval(M._mvRollIv);if(!el||!el.isConnected||M.series!==s)return;
        el.querySelectorAll('.mv-roll-card').forEach(c=>{c.classList.remove('rolling');c.classList.toggle('winner',c.dataset.map===id);});
        const out=el.querySelector('.mv-roll-result');if(out)out.textContent=BB.MAP[id].name.toUpperCase()+'!';
        BB.audio.play('unlock');
        setTimeout(()=>{if(M.series!==s)return;M._mapVoteState=null;BB.ui.onClose=null;BB.ui.close();M.vsSplash();},650);
      },1900);
    },

    // both squads revealed side by side, round by round
    lineup() {
      const sr = M.series;
      BB.ui.open((sheet) => {
        sheet.classList.add('vs-sheet');
        sheet.innerHTML = `<div class="vs-round">LINEUP</div>
          <div class="lu-head"><span>${sr.spectate ? esc(sr.meName) : 'YOU'}</span><span></span><span>${esc(sr.foeName)}</span></div>
          <div class="lineup">${[0, 1, 2].map((k) => `<div class="lu-row" style="animation-delay:${k * 0.18}s">
            <div class="lu-b me"><img src="${BB.icon(sr.mine[k])}" alt=""><b style="color:${BB.itemColor(sr.mine[k])}">${esc(BB.ITEM[sr.mine[k]].name)}</b></div>
            <div class="lu-mid"><em>R${k + 1}</em><small>${sr.live && !sr.spectate ? 'MAP VOTE' : esc(BB.MAP[sr.maps[k]].name)}</small></div>
            <div class="lu-b foe"><b style="color:${BB.itemColor(sr.theirs[k])}">${esc(BB.ITEM[sr.theirs[k]].name)}</b><img src="${BB.icon(sr.theirs[k])}" alt=""></div></div>`).join('')}</div>`;
        const next = () => { clearTimeout(M._auto); if (M.series !== sr) return; BB.ui.onClose = null; BB.ui.close(); M.vsSplash(); };
        if (sr.live) { M._auto = setTimeout(next, 2600); sheet.insertAdjacentHTML('beforeend', '<div class="vs-auto"><i></i></div>'); return; } // live: no clicks
        const go = document.createElement('button'); go.className = 'btn primary vs-go'; go.innerHTML = BB.ICON.play + ' Start round 1';
        go.onclick = () => { BB.audio.play('click'); next(); };
        sheet.appendChild(go);
      }, { width: '560px', onClose: () => { if (!sr.live) M.series = null; } });
    },

    pips(sr, side) {
      return `<span class="pips">${[0, 1, 2].map((k) => { const r = sr.results[k]; const c = r === undefined ? '' : r === -1 ? 'd' : r === side ? 'w' : 'l'; return `<i class="${c}"></i>`; }).join('')}</span>`;
    },

    vsSplash() {
      const sr = M.series, k = sr.round;
      if (sr.live && !sr.spectate && sr.mapVoteRound !== sr.round) { M.mapVote(); return; }
      const a = sr.mine[k], b = sr.theirs[k], last = sr.results[k - 1];
      BB.ui.open((sheet) => {
        sheet.classList.add('vs-sheet');
        sheet.innerHTML = `${k > 0 ? `<div class="vs-last ${last === 0 ? 'w' : last === 1 ? 'l' : 'd'}">Round ${k}: ${last === 0 ? (sr.spectate ? esc(sr.meName) + ' wins' : 'You win') : last === 1 ? esc(sr.foeName) + ' wins' : 'Draw'}</div>` : ''}
          <div class="vs-round">ROUND ${k + 1} <small>of 3</small></div>
          <div class="vs-score">${M.pips(sr, 0)}<b>${sr.score[0]} - ${sr.score[1]}</b>${M.pips(sr, 1)}</div>
          <div class="vs-row"><div class="vs-side me"><img src="${BB.icon(a, 160)}" alt=""><b style="color:${BB.itemColor(a)}">${esc(BB.ITEM[a].name)}</b><i>${sr.spectate ? esc(sr.meName) : 'YOU'}</i></div>
          <div class="vs-x">VS</div>
          <div class="vs-side foe"><img src="${BB.icon(b, 160)}" alt=""><b style="color:${BB.itemColor(b)}">${esc(BB.ITEM[b].name)}</b><i>${esc(sr.foeName)}</i></div></div>
          <div class="vs-map">${esc(BB.MAP[sr.maps[k]].name)}</div>`;
        const fight = () => { clearTimeout(M._auto); if (M.series !== sr) return; BB.ui.onClose = null; BB.ui.close(); M.pvpFight(); };
        if (sr.live) { M._auto = setTimeout(fight, k > 0 ? 2400 : 1700); sheet.insertAdjacentHTML('beforeend', '<div class="vs-auto"><i></i></div>'); return; } // live: no clicks
        const go = document.createElement('button'); go.className = 'btn primary vs-go'; go.innerHTML = BB.ICON.play + ' Fight!';
        go.onclick = () => { BB.audio.play('start'); fight(); };
        sheet.appendChild(go);
      }, { width: '560px', onClose: () => { if (sr.live) return; M.series = null; BB.app.toMenu(); } });
    },

    pvpFight() {
      const sr = M.series, k = sr.round, app = BB.app;
      // live matches: the host's ball is always team 0 on both screens so the fights are identical
      const a = { id: sr.mine[k], hp: 100, scale: 1, ov: {} }, b = { id: sr.theirs[k], hp: 100, scale: 1, ov: {} };
      app.event = {
        kind: 'pvp3', spectate: !!sr.spectate, mySide: sr.flip ? 1 : 0, seed: (sr.seed + k * 7919) | 0, map: sr.maps[k],
        teams: sr.flip ? [[Object.assign(b, { slot: 0 })], [Object.assign(a, { slot: 1 })]] : [[Object.assign(a, { slot: 0 })], [Object.assign(b, { slot: 1 })]],
        onOver: (w) => M.pvpRound(w),
      };
      app.pvpLiveAim = !!(sr.live && !sr.spectate);
      app.startBattle();
      if (app.pvpLiveAim) BB.shoot.begin(sr); // both players aim, then the fight launches
    },

    pvpRound(w) {
      const sr = M.series, app = BB.app;
      app.event = null;
      if (!sr) { app.toMenu(); return; }
      if (sr.flip && w >= 0) w = 1 - w; // back to 'my' point of view
      sr.results.push(w);
      if (w === 0) sr.score[0]++; else if (w === 1) sr.score[1]++;
      sr.round++;
      // every round is played, even when the series is already decided
      if (sr.round < 3) { BB.audio.play(w === 0 ? 'win' : 'lose'); M.vsSplash(); return; }
      if (sr.live) BB.shoot.unlink(); // matchmaking link no longer needed
      M.clearLive();
      const pv = M.pvpData();
      const won = sr.score[0] > sr.score[1], draw = sr.score[0] === sr.score[1];
      const delta = M.applyRating(pv, sr.foeRating, won ? 1 : draw ? 0.5 : 0);
      M.track('pvpplay', 1); if (won) M.track('pvpwin', 1);
      if (sr.live) M.honourUp(5); // finishing a match earns honour back
      M.pushHist(pv, sr.foeName, sr.score[0] + '-' + sr.score[1], delta, won ? 1 : draw ? 0 : -1);
      const coinsWon = won ? 150 : draw ? 80 : 50;
      BB.save.data.coins += coinsWon; BB.save.write(); app.refreshCoins();
      BB.audio.play(won ? 'win' : 'lose');
      M.seriesEnd(sr, { won, draw, delta, coinsWon, title: sr.live ? 'Live match vs ' + esc(sr.foeName) : null });
    },

    // ------------------------------------------------------------- leaving live matches
    // A live series is recorded when it starts and cleared when it ends. If the game closes in
    // between, the next start counts it as a loss and costs 25 honour (starts at 100). Below 25,
    // PvP is disabled for 1 hour, after which honour comes back at 50. Finished matches add 5.
    markLive(sr) { const pv = M.pvpData(); pv.live = { foe: sr.foeRating, name: sr.foeName, t: Date.now() }; BB.save.write(); },
    clearLive() { const pv = M.pvpData(); if (pv.live) { delete pv.live; BB.save.write(); } },
    honour() { const pv = M.pvpData(); M.banLeft(); return pv.honour == null ? 100 : pv.honour; },
    honourUp(n) { const pv = M.pvpData(); pv.honour = Math.min(100, M.honour() + n); BB.save.write(); },
    checkAbandon() {
      const pv = M.pvpData();
      if (!pv.live) return;
      const L = pv.live; delete pv.live;
      M.pushHist(pv, L.name, 'left', M.applyRating(pv, L.foe, 0), -1);
      const prev = M.honour(), cur = Math.max(0, prev - 25);
      pv.honour = cur;
      if (cur < 25) pv.banUntil = Date.now() + 3600e3;
      BB.save.write();
      setTimeout(() => BB.ui.toast(`Honour dropped from ${prev} to ${cur}` + (cur < 25 ? '. PvP is disabled for 1 hour.' : ''), 4500), 1200);
    },
    banLeft() {
      const pv = M.pvpData(), left = Math.max(0, Math.ceil(((pv.banUntil || 0) - Date.now()) / 1000));
      if (!left && pv.banUntil) { delete pv.banUntil; if ((pv.honour == null ? 100 : pv.honour) < 50) pv.honour = 50; BB.save.write(); }
      return left;
    },

    applyRating(pv, foe, score) {
      const exp = 1 / (1 + Math.pow(10, (foe - pv.rating) / 400));
      const delta = Math.round(40 * (score - exp));
      pv.rating = Math.max(0, pv.rating + delta);
      if (score === 1) pv.w++; else if (score === 0) pv.l++; else pv.d++;
      return delta;
    },
    pushHist(pv, n, s, d, r) { pv.hist.unshift({ n, s, d, r }); pv.hist.length = Math.min(pv.hist.length, 5); },

    seriesEnd(sr, o) {
      const pv = M.pvpData();
      BB.ui.open((sheet) => {
        const body = document.createElement('div'); body.className = 'sh-body';
        body.innerHTML = `<div class="result"><div class="r-t" style="color:${o.won ? '#35d047' : o.draw ? '#ffd23f' : '#f0545a'}">${o.won ? 'Victory!' : o.draw ? 'Draw!' : 'Defeat'}</div>
          <div class="r-sub">${o.title || 'vs ' + esc(sr.foeName)} · <b>${sr.score[0]} - ${sr.score[1]}</b></div>
          <div class="series">${sr.results.map((r, i) => `<div class="se ${r === 0 ? 'w' : r === 1 ? 'l' : 'd'}"><img src="${BB.icon(sr.mine[i])}" alt=""><span>R${i + 1} · ${r === 0 ? 'WIN' : r === 1 ? 'LOSS' : 'DRAW'}<small>${esc(BB.MAP[sr.maps[i]].name)}</small></span><img src="${BB.icon(sr.theirs[i])}" alt=""></div>`).join('')}</div>
          <div class="pvp-rating">${pv.rating} <small class="${o.delta >= 0 ? 'up' : 'down'}">${o.delta >= 0 ? '+' : ''}${o.delta}</small></div>
          <div class="r-sub">${M.rankHtml(pv.rating)} · ${pv.w} W ${pv.d} D ${pv.l} L</div>
          ${o.coinsWon ? `<div class="r-coins">+${coin(o.coinsWon)}</div>` : ''}</div>`;
        sheet.appendChild(body);
        const foot = document.createElement('div'); foot.className = 'sh-foot pvp-foot';
        if (o.watch) {
          const wb = document.createElement('button'); wb.className = 'btn blue'; wb.innerHTML = BB.ICON.play + ' Watch the series';
          wb.onclick = () => { BB.audio.play('click'); BB.ui.onClose = null; BB.ui.close(); o.watch(); };
          foot.append(wb);
        }
        const re = document.createElement('button'); re.className = 'btn primary'; re.textContent = 'Find another';
        re.onclick = () => { BB.ui.onClose = null; BB.ui.close(); M.series = null; BB.app.toMenu(); BB.match.start(); };
        const ok = document.createElement('button'); ok.className = 'btn green'; ok.textContent = 'Menu';
        ok.onclick = () => { M.series = null; BB.ui.onClose = null; BB.ui.close(); BB.app.toMenu(); };
        foot.append(re, ok); sheet.appendChild(foot);
      }, { width: '460px', onClose: () => { M.series = null; BB.app.toMenu(); } });
    },

    // ------------------------------------------------------------- Gauntlet
    openGauntlet() {
      const best = M.data().gauntletBest;
      M.pickBall('Gauntlet', 'Fight wave after wave. Your HP carries over (you heal 25% between fights) and foes get tougher. Best: stage ' + best, (id) => {
        M.data().gauntletsPlayed = (M.data().gauntletsPlayed || 0) + 1; BB.save.write();
        M.gaunt = { me: id, hp: 100, stage: 1, rng: BB.RNG((Math.random() * 1e9) | 0), coins: 0 };
        M.gauntletNext();
      });
    },

    gauntletNext() {
      const g = M.gaunt, app = BB.app;
      const foe = M.randomFoes(1, g.me, g.rng)[0];
      const map = BB.MAPS[Math.floor(g.rng() * BB.MAPS.length)].id;
      g.foe = foe;
      app.event = {
        kind: 'gauntlet', seed: (g.rng() * 2147483647) | 0, map,
        teams: [[{ id: g.me, hp: 100, scale: 1, ov: {}, slot: 0 }], [{ id: foe, hp: 70 + g.stage * 15, scale: 1, ov: {}, slot: 1 }]],
        onOver: (w, sim) => M.gauntletResult(w, sim),
      };
      app.startBattle();
      // carry HP into the new fight
      const meBall = app.sim.balls.find((b) => b.team === 0 && b.main);
      if (!meBall.def.fixedHp) meBall.hp = Math.max(1, Math.round(g.hp));
      app.renderStats(app.sim, true);
      BB.ui.banner('STAGE ' + g.stage, 900);
    },

    gauntletResult(w, sim) {
      const g = M.gaunt, app = BB.app, m = M.data();
      app.event = null;
      const meBall = sim.balls.find((b) => b.team === 0 && b.main && b.def.id === g.me);
      if (w === 0) {
        const reward = 15 + g.stage * 10;
        g.coins += reward;
        BB.save.data.coins += reward;
        m.gauntletBest = Math.max(m.gauntletBest, g.stage);
        M.track('gauntlet', g.stage);
        g.hp = Math.min(100, (meBall ? meBall.hp : 1) + 25);
        g.stage++;
        BB.save.write(); app.refreshCoins(); BB.audio.play('win');
        M.gauntletCard(true, reward);
      } else {
        BB.save.write(); BB.audio.play('lose');
        M.gauntletCard(false, 0);
      }
    },

    gauntletCard(won, reward) {
      const g = M.gaunt, m = M.data();
      BB.ui.open((sheet) => {
        const body = document.createElement('div'); body.className = 'sh-body';
        body.innerHTML = `<div class="result"><div class="r-t" style="color:${won ? '#35d047' : '#f0545a'}">${won ? 'Stage ' + (g.stage - 1) + ' Cleared!' : 'Run Over'}</div>
          <img src="${BB.icon(g.me, 160)}" alt="">
          <div class="r-sub">${won ? 'HP carried over: ' + (BB.ITEM[g.me].fixedHp ? BB.ITEM[g.me].fixedHp + ' / ' + BB.ITEM[g.me].fixedHp : Math.ceil(g.hp) + ' / 100') : 'You reached stage ' + g.stage + ' · Best: ' + m.gauntletBest}</div>
          <div class="r-coins">+${coin(won ? reward : g.coins)}</div><div class="r-stats">${won ? 'Total this run: ' + g.coins + ' coins' : 'Coins this run'}</div></div>`;
        sheet.appendChild(body);
        const foot = document.createElement('div'); foot.className = 'sh-foot';
        if (won) {
          const next = document.createElement('button'); next.className = 'btn primary'; next.textContent = 'Next stage ▶';
          next.onclick = () => { BB.ui.onClose = null; BB.ui.close(); M.gauntletNext(); };
          const stop = document.createElement('button'); stop.className = 'btn'; stop.textContent = 'Cash out';
          stop.onclick = () => { M.gaunt = null; BB.ui.onClose = null; BB.ui.close(); BB.app.toMenu(); };
          foot.append(stop, next);
        } else {
          const ok = document.createElement('button'); ok.className = 'btn green'; ok.textContent = 'Back to menu';
          ok.onclick = () => { M.gaunt = null; BB.ui.onClose = null; BB.ui.close(); BB.app.toMenu(); };
          foot.appendChild(ok);
        }
        sheet.appendChild(foot);
      }, { width: '400px', onClose: () => { M.gaunt = null; BB.app.toMenu(); } });
    },
  });
})();
