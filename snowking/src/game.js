(function (global) {
  const W = 450;
  const H = 800;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const danmakuCanvas = document.getElementById('danmaku-layer');
  const dCtx = danmakuCanvas ? danmakuCanvas.getContext('2d') : ctx;

  // UI elements
  const IS_DEBUG = new URLSearchParams(window.location.search).get('debug') === '1';
  const stageWrap = document.getElementById('stage-wrap');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayEnd = document.getElementById('overlay-end');
  const btnStart = document.getElementById('btn-start');
  const btnRetry = document.getElementById('btn-retry');
  const btnSkip = document.getElementById('btn-skip');
  const btnMute = document.getElementById('btn-mute');
  const btnDebugToggle = document.getElementById('btn-debug-toggle');
  const debugBar = document.getElementById('debug-bar');
  const actionPads = document.getElementById('action-pads');
  const btnUlt = document.getElementById('btn-ult');
  const ultPctEl = document.getElementById('ult-pct');
  const copySourceNoteEl = document.getElementById('copy-source-note');

  if (IS_DEBUG) {
    btnDebugToggle.classList.remove('hidden');
    copySourceNoteEl.classList.remove('hidden');
  }

  // High-DPI setup
  function setupCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (danmakuCanvas && dCtx !== ctx) {
      danmakuCanvas.width = W * dpr;
      danmakuCanvas.height = H * dpr;
      dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  setupCanvas();
  window.addEventListener('resize', setupCanvas);

  // Starfield for space transition
  const stars = Array.from({ length: 70 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 0.8 + Math.random() * 2,
    speed: 35 + Math.random() * 90
  }));

  // Cloud layer for ascent transition
  const clouds = Array.from({ length: 10 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    w: 90 + Math.random() * 90,
    h: 34 + Math.random() * 24,
    speed: 65 + Math.random() * 55
  }));

  // Input state
  const keys = {};
  const pointer = { active: false, id: null, lastX: 0, lastY: 0, targetX: W / 2, targetY: H - 140 };

  function clearInputs() {
    for (const k of Object.keys(keys)) keys[k] = false;
    pointer.active = false;
    pointer.id = null;
  }

  // Entity caps to keep mobile Canvas smooth during peak chaos
  const MAX_PARTICLES = 220;
  const MAX_ENEMY_BULLETS = 220;
  const MAX_PLAYER_BULLETS = 200;
  const MAX_DANMAKU = 28;
  const MAX_DANMAKU_QUEUE = 36;

  // Game state
  const state = {
    mode: 'TITLE', // TITLE | INTRO | INTRO_LAUNCH | ASCENT | BOSS | ENDING_WIN | ENDING_LOSE
    time: 0,
    phaseTime: 0,
    comicPanel: 1,
    comicPanelAge: 0,
    ascentTime: 0,
    ascentDuration: 30,
    score: 0,
    scoreMult: 1,
    pickedTrio: null, // 'lujiazui' | 'fulushou' | null
    damageTaken: 0, // 0 = 无伤
    endingOverride: null, // debug preview override: 'zhengzhou' | 'shanghai' | null
    homeruns: 0,
    enemiesDefeated: 0,
    hitstop: 0,
    shake: 0,
    banner: null, // { title, sub, timer, maxTimer }
    bannerQueue: [], // queued banners so newer toasts never overwrite active ones
    danmaku: [], // active right-to-left scrolling comments
    danmakuQueue: [], // staggered pending comments { text, color, size, delay }
    particles: [],
    confetti: [],
    player: null,
    playerBullets: [],
    enemyBullets: [],
    enemies: [],
    pickups: [],
    gates: [],
    boss: null,
    cannon: null, // { state: 'charge'|'fire', timer }
    scriptFlags: {},
    spawnTimer: 0,
    endCardShown: false
  };

  function resetGame() {
    state.time = 0;
    state.phaseTime = 0;
    state.comicPanel = 1;
    state.comicPanelAge = 0;
    state.ascentTime = 0;
    state.score = 0;
    state.scoreMult = 1;
    state.pickedTrio = null;
    state.damageTaken = 0;
    state.endingOverride = null;
    state.homeruns = 0;
    state.enemiesDefeated = 0;
    state.hitstop = 0;
    state.shake = 0;
    state.banner = null;
    state.bannerQueue = [];
    state.danmaku = [];
    state.danmakuQueue = [];
    state.particles = [];
    state.confetti = [];
    state.playerBullets = [];
    state.enemyBullets = [];
    state.enemies = [];
    state.pickups = [];
    state.gates = [];
    state.boss = null;
    state.cannon = null;
    state.scriptFlags = {};
    state.spawnTimer = 0.6;
    state.endCardShown = false;
    clearInputs();
    pointer.targetX = W / 2;
    pointer.targetY = H - 140;

    state.player = {
      x: W / 2,
      y: H - 140,
      vx: 0,
      vy: 0,
      tiltAngle: 0,
      afterimages: [],
      w: 48,
      h: 64,
      speed: 310,
      hp: 5,
      maxHp: 5,
      shield: 0,
      invuln: 0,
      fireLevel: 1,
      fireCd: 0,
      cantonTimer: 0,
      swingAnim: 0,
      swingAutoCd: 0,
      fulushouTimer: 0,
      lujiazuiTimer: 0,
      whiskTimer: 0,
      cctvTimer: 0,
      ultCharge: 0 // 0..100
    };
  }

  function applyCopyToDOM() {
    const C = global.CopyStore;
    document.title = C.get('ui_title');
    document.getElementById('text-title').textContent = C.get('ui_title');
    document.getElementById('text-subtitle').textContent = C.get('ui_subtitle');
    btnStart.textContent = C.get('ui_start_btn');
    document.getElementById('text-tip-mobile').textContent = C.get('ui_tip_mobile');
    document.getElementById('text-tip-pc').textContent = C.get('ui_tip_pc');
    document.getElementById('label-ult').textContent = C.get('ui_btn_ult');
    btnSkip.textContent = C.get('ui_skip');
    if (IS_DEBUG) {
      copySourceNoteEl.textContent =
        C.source === 'data/copy.txt'
          ? '文案源：data/copy.txt（修改保存后刷新即生效）'
          : '文案源：内置默认（通过本地 HTTP 打开可实时读取 data/copy.txt）';
    }
  }

  function showBanner(title, sub, duration = 2.6) {
    const dur = Math.max(3.6, duration * 1.4);
    const item = { title, sub, timer: dur, maxTimer: dur };
    // Avoid queuing an identical consecutive banner
    const last = state.bannerQueue.length ? state.bannerQueue[state.bannerQueue.length - 1] : state.banner;
    if (last && last.title === title && last.sub === sub) return;
    if (!state.banner) {
      state.banner = item;
    } else if (state.bannerQueue.length < 5) {
      state.bannerQueue.push(item);
    }
  }

  // --- Bilibili-style Right-to-Left Scrolling Danmaku Engine ---
  const DANMAKU_LANES = [108, 136, 164, 192, 220, 248, 276, 304, 332, 360, 388];
  const DANMAKU_PALETTE = ['#ffffff', '#ffffff', '#ffd166', '#38e8ff', '#ff8fab', '#b7ff9e'];

  function pickDanmakuLane() {
    let bestLane = 0;
    let bestRightEdge = Infinity;
    const laneCount = DANMAKU_LANES.length;
    const startOffset = Math.floor(Math.random() * laneCount);
    for (let step = 0; step < laneCount; step++) {
      const idx = (startOffset + step) % laneCount;
      let maxRight = -999;
      for (const d of state.danmaku) {
        if (d.lane === idx) {
          const r = d.x + d.width;
          if (r > maxRight) maxRight = r;
        }
      }
      if (maxRight < W - 24) return idx;
      if (maxRight < bestRightEdge) {
        bestRightEdge = maxRight;
        bestLane = idx;
      }
    }
    return bestLane;
  }

  function pushDanmaku(text, color = null, size = null) {
    if (!text) return;
    if (state.danmaku.length >= MAX_DANMAKU) {
      state.danmaku.shift();
    }
    const fontSize = size || (14 + Math.floor(Math.random() * 5));
    const chosenColor = color || DANMAKU_PALETTE[Math.floor(Math.random() * DANMAKU_PALETTE.length)];
    ctx.save();
    ctx.font = `700 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const width = ctx.measureText(text).width;
    ctx.restore();

    const lane = pickDanmakuLane();
    const speed = 122 + Math.random() * 72 + Math.min(40, width * 0.14);
    state.danmaku.push({
      text,
      color: chosenColor,
      size: fontSize,
      lane,
      y: DANMAKU_LANES[lane] + (Math.random() * 4 - 2),
      x: W + 16 + Math.random() * 28,
      width,
      speed
    });
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function spawnDanmakuWave(prefix, opts = {}) {
    const C = global.CopyStore;
    const mainList = shuffleArray(C.getList(prefix));
    const count = Math.min(opts.count || mainList.length, mainList.length);
    const lines = mainList.slice(0, count);

    const hypeCount = opts.hype || 0;
    if (hypeCount > 0) {
      const hypes = shuffleArray(C.getList('dm_hype_')).slice(0, hypeCount);
      lines.push(...hypes);
    }

    const finalLines = shuffleArray(lines);
    const interval = opts.interval || 0.22;
    const baseDelay = opts.baseDelay || 0;
    const accentColor = opts.accentColor || null;

    finalLines.forEach((text, i) => {
      if (state.danmakuQueue.length >= MAX_DANMAKU_QUEUE) return;
      const useAccent = accentColor && i === 0;
      state.danmakuQueue.push({
        text,
        color: useAccent ? accentColor : null,
        size: useAccent ? 18 : null,
        delay: baseDelay + i * interval + Math.random() * 0.12
      });
    });
  }

  function pushParticle(pt) {
    if (state.particles.length >= MAX_PARTICLES) return;
    state.particles.push(pt);
  }

  function pushEnemyBullet(b) {
    if (state.enemyBullets.length >= MAX_ENEMY_BULLETS) return;
    state.enemyBullets.push(b);
  }

  function pushPlayerBullet(b) {
    if (state.playerBullets.length >= MAX_PLAYER_BULLETS) return;
    state.playerBullets.push(b);
  }

  function spawnParticles(x, y, color, count = 12, speed = 150) {
    const avail = MAX_PARTICLES - state.particles.length;
    const n = Math.min(count, avail);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.3 + Math.random() * 0.9);
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 2 + Math.random() * 4,
        color,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7
      });
    }
  }

  function spawnPickup(type, x = 80 + Math.random() * (W - 160), y = -40) {
    state.pickups.push({
      type, // 'canton' | 'cctv'
      x,
      y,
      w: type === 'canton' ? 36 : 64,
      h: type === 'canton' ? 86 : 64,
      vy: 118
    });
    const C = global.CopyStore;
    if (type === 'canton') {
      showBanner(C.get('banner_canton_title'), C.get('banner_canton_sub'), 2.4);
    } else if (type === 'cctv') {
      showBanner(C.get('banner_cctv_title'), C.get('banner_cctv_sub'), 2.4);
    }
  }

  function spawnDualGates() {
    const C = global.CopyStore;
    showBanner(C.get('banner_gates_title'), C.get('banner_gates_sub'), 2.6);
    state.gates = [
      { side: 'left', type: 'qiuku', x: W * 0.27, y: -90, w: 165, h: 96, vy: 135, used: false },
      { side: 'right', type: 'coin', x: W * 0.73, y: -90, w: 165, h: 96, vy: 135, used: false }
    ];
  }

  function spawnTrioGates() {
    const C = global.CopyStore;
    showBanner(C.get('banner_gates2_title'), C.get('banner_gates2_sub'), 2.8);
    state.gates = [
      { side: 'left', type: 'lujiazui', x: W * 0.27, y: -96, w: 174, h: 102, vy: 122, used: false },
      { side: 'right', type: 'fulushou_gate', x: W * 0.73, y: -96, w: 174, h: 102, vy: 122, used: false }
    ];
  }

  function activateFulushouTrio() {
    const p = state.player;
    const C = global.CopyStore;
    p.fulushouTimer = 11.0;
    p.hp = Math.min(p.maxHp, p.hp + 1);
    p.shield = Math.min(2, p.shield + 1);
    let converted = 0;
    for (let j = state.enemyBullets.length - 1; j >= 0; j--) {
      if (!state.enemyBullets[j].reflectable) {
        const eb = state.enemyBullets[j];
        spawnParticles(eb.x, eb.y, '#ffd166', 4, 90);
        state.enemyBullets.splice(j, 1);
        converted++;
      }
    }
    state.score += Math.round(converted * 50 * state.scoreMult);
    global.SoundFX.fulushou();
    showBanner(C.get('banner_fulushou_title'), C.get('banner_fulushou_sub'), 2.6);
    spawnDanmakuWave('dm_fulushou_', { count: 7, hype: 2, interval: 0.2, accentColor: '#ffd166' });
  }

  function activateLujiazuiTrio() {
    const p = state.player;
    const C = global.CopyStore;
    // 1. Jin Mao (Syringe): heal +2 HP + 9s overclocked rapid fire
    p.lujiazuiTimer = 9.0;
    p.hp = Math.min(p.maxHp, p.hp + 2);
    p.shield = Math.min(2, p.shield + 1);
    // 2. Shanghai Tower (Egg Whisk): 5s spinning vortex ahead of player
    p.whiskTimer = 5.0;
    // 3. SWFC (Bottle Opener): giant piercing armor-break projectile!
    const targetX = state.boss ? state.boss.x : p.x;
    const targetY = state.boss ? state.boss.y : 100;
    const ang = Math.atan2(targetY - p.y, targetX - p.x);
    state.playerBullets.push({
      x: p.x,
      y: p.y - 36,
      vx: Math.cos(ang) * 460,
      vy: Math.sin(ang) * 460,
      r: 34,
      damage: 58,
      kind: 'opener'
    });
    state.shake = 7;
    global.SoundFX.lujiazui();
    showBanner(C.get('banner_lujiazui_title'), C.get('banner_lujiazui_sub'), 2.8);
    spawnDanmakuWave('dm_lujiazui_', { count: 7, hype: 2, interval: 0.19, accentColor: '#72efdd' });
  }

  function enterBossPhase() {
    state.mode = 'BOSS';
    state.phaseTime = 0;
    state.enemies = [];
    state.gates = [];
    state.boss = {
      x: W / 2,
      y: -160,
      targetY: 170,
      w: 164,
      h: 270,
      hp: 420,
      maxHp: 420,
      phase: 1,
      moveDir: 1,
      shootCd: 1.4,
      orbCd: 2.2,
      laserState: 'idle', // idle | warn | fire
      laserTimer: 3.4,
      laserX: W / 2,
      cantonDropCd: 2.0,
      flsDroppedP3: false,
      flash: 0
    };
    const C = global.CopyStore;
    global.SoundFX.setBgmTempo(1.12);
    showBanner(C.get('boss_appear'), C.get('boss_p1_say'), 3.2);
    spawnDanmakuWave('dm_boss_', { count: 6, hype: 2, interval: 0.22, accentColor: '#ff8fab' });
  }

  function triggerSwing() {
    const p = state.player;
    if (!p || p.cantonTimer <= 0) return;
    p.swingAnim = 0.28;
    p.swingAutoCd = 0.72;
    global.SoundFX.swing();

    // Deflect zone in front of snowman
    const hitR = 112;
    let reflectedAny = false;

    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const b = state.enemyBullets[i];
      const dx = b.x - p.x;
      const dy = b.y - (p.y - 34);
      if (Math.hypot(dx, dy) <= hitR) {
        if (b.reflectable) {
          // HOMERUN! Send orb flying straight into Boss!
          state.enemyBullets.splice(i, 1);
          const targetX = state.boss ? state.boss.x : W / 2;
          const targetY = state.boss ? state.boss.y : 120;
          const angle = Math.atan2(targetY - b.y, targetX - b.x);
          state.playerBullets.push({
            x: b.x,
            y: b.y,
            vx: Math.cos(angle) * 680,
            vy: Math.sin(angle) * 680,
            r: 18,
            damage: 34,
            kind: 'homerun'
          });
          reflectedAny = true;
          state.homeruns++;
          state.score += Math.round(500 * state.scoreMult);
          p.ultCharge = Math.min(100, p.ultCharge + 18);
          spawnParticles(b.x, b.y, '#38e8ff', 18, 220);
        } else {
          // Clear normal enemy bullets
          state.enemyBullets.splice(i, 1);
          spawnParticles(b.x, b.y, '#90e0ef', 5, 100);
        }
      }
    }

    // Also bash close enemies
    for (const e of state.enemies) {
      if (Math.hypot(e.x - p.x, e.y - (p.y - 30)) <= hitR) {
        e.hp -= 12;
        e.flash = 0.12;
        spawnParticles(e.x, e.y, '#38e8ff', 10, 160);
      }
    }

    if (reflectedAny) {
      state.hitstop = 0.08;
      state.shake = 10;
      global.SoundFX.homerun();
      spawnDanmakuWave('dm_homerun_', { count: 4, hype: 1, interval: 0.16, accentColor: '#38e8ff' });
    }
  }

  function triggerUlt() {
    const p = state.player;
    if (!p || p.ultCharge < 100 || state.cannon) return;
    if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') return;
    p.ultCharge = 0;
    state.cannon = { state: 'charge', timer: 1.0, toastFired: false };
    const C = global.CopyStore;
    showBanner(C.get('banner_guangxi_title'), C.get('banner_guangxi_sub'), 2.6);
    spawnDanmakuWave('dm_cannon_', { count: 9, hype: 3, interval: 0.17, accentColor: '#ffd166' });
    global.SoundFX.cannonCharge();
  }

  function startVictory() {
    state.mode = 'ENDING_WIN';
    state.phaseTime = 0;
    state.hitstop = 0;
    state.enemyBullets = [];
    state.playerBullets = [];
    state.enemies = [];
    state.pickups = [];
    state.gates = [];
    state.particles = [];
    state.banner = null;
    state.bannerQueue = [];
    state.danmakuQueue = [];
    state.cannon = null;
    state.banner = null;
    state.bannerQueue = [];
    state.endCardShown = false;
    state.scriptFlags.winDmFired = false;
    state.scriptFlags.towerPlanted = false;
    clearInputs();
    overlayEnd.classList.add('hidden');
    actionPads.classList.add('hidden');
    btnSkip.classList.add('hidden');
    state.shake = 12;
    global.SoundFX.setBgmTempo(1.0);
    global.SoundFX.victory();

    // Confetti burst
    state.confetti = Array.from({ length: 65 }, () => ({
      x: Math.random() * W,
      y: -20 - Math.random() * 240,
      vx: -40 + Math.random() * 80,
      vy: 70 + Math.random() * 130,
      color: ['#ffd166', '#ff3b5c', '#38e8ff', '#52b788', '#ffffff'][Math.floor(Math.random() * 5)],
      size: 4 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2
    }));
  }

  function startLose() {
    state.mode = 'ENDING_LOSE';
    state.phaseTime = 0;
    state.hitstop = 0;
    clearInputs();
    global.SoundFX.stopBgm();
    actionPads.classList.add('hidden');
    btnSkip.classList.add('hidden');
    const C = global.CopyStore;
    overlayEnd.classList.remove('end-transparent');
    document.getElementById('end-badge').textContent = '营救中断';
    document.getElementById('end-title').textContent = C.get('end_lose_title');
    document.getElementById('end-sub').textContent = C.get('end_lose_sub');
    document.getElementById('btn-retry').textContent = C.get('end_lose_retry');
    renderStats();
    overlayEnd.classList.remove('hidden');
  }

  function renderStats() {
    document.getElementById('end-stats').innerHTML = `
      <div class="stat-box"><div class="stat-val">${state.score}</div><div class="stat-key">营救得分</div></div>
      <div class="stat-box"><div class="stat-val">${state.homeruns}</div><div class="stat-key">广州塔本垒打</div></div>
      <div class="stat-box"><div class="stat-val">${state.enemiesDefeated}</div><div class="stat-key">击退外星怪</div></div>
    `;
  }

  function isHiddenZhengzhouEnding() {
    if (state.endingOverride) return state.endingOverride === 'zhengzhou';
    return state.pickedTrio === 'fulushou' && state.damageTaken === 0;
  }

  function showVictoryOverlay() {
    if (state.endCardShown) return;
    state.endCardShown = true;
    const C = global.CopyStore;
    const isHiddenZZ = isHiddenZhengzhouEnding();
    overlayEnd.classList.add('end-transparent');
    document.getElementById('end-badge').textContent = C.get(isHiddenZZ ? 'end_win_badge_zz' : 'end_win_badge_sh');
    document.getElementById('end-title').textContent = C.get(isHiddenZZ ? 'end_win_title_zz' : 'end_win_title_sh');
    document.getElementById('end-sub').textContent = C.get(isHiddenZZ ? 'end_win_2_zz' : 'end_win_2_sh');
    document.getElementById('btn-retry').textContent = C.get('end_win_retry');
    renderStats();
    overlayEnd.classList.remove('hidden');
  }

  function damagePlayer() {
    const p = state.player;
    if (!p || p.invuln > 0) return;
    if (p.shield > 0) {
      p.shield--;
      p.invuln = 1.0;
      state.shake = 6;
      spawnParticles(p.x, p.y, '#ffd166', 14, 150);
      pushDanmaku('护盾稳稳挡住了一击！', '#ffd166', 16);
      global.SoundFX.hit();
      return;
    }
    p.hp--;
    state.damageTaken++;
    p.invuln = 1.25;
    state.shake = 9;
    spawnParticles(p.x, p.y, '#ffffff', 16, 180);
    spawnDanmakuWave('dm_hit_', { count: 3, interval: 0.18, accentColor: '#ff8fab' });
    global.SoundFX.hit();
    if (p.hp <= 0) {
      startLose();
    }
  }

  function startPlay() {
    global.SoundFX.unlock();
    resetGame();
    overlayTitle.classList.add('hidden');
    overlayEnd.classList.add('hidden');
    state.mode = 'INTRO';
    state.comicPanel = 1; // 1..4 visible panels
    state.comicPanelAge = 0;
    btnSkip.classList.remove('hidden');
    actionPads.classList.add('hidden');
    global.SoundFX.setBgmTempo(1.0);
    global.SoundFX.startBgm('yeshanghai', {
      restart: true,
      onEnded: () => {
        if (state.mode === 'INTRO' && state.comicPanel === 1) {
          advanceComicPanel();
        }
      }
    });
  }

  function advanceComicPanel() {
    if (state.mode !== 'INTRO') return;
    if (state.comicPanel < 4) {
      state.comicPanel++;
      state.comicPanelAge = 0;
      if (state.comicPanel === 2) {
        global.SoundFX.setBgmTempo(1.0);
        global.SoundFX.startBgm('susanna', { restart: true });
        global.SoundFX.comicPop();
        if (!state.scriptFlags.introDmFired) {
          state.scriptFlags.introDmFired = true;
          spawnDanmakuWave('dm_intro_', { count: 7, hype: 1, interval: 0.65, baseDelay: 0.35, accentColor: '#ffd166' });
        }
      } else if (state.comicPanel === 3) {
        global.SoundFX.cameraShutter();
      } else if (state.comicPanel === 4) {
        state.shake = 10;
        global.SoundFX.alienAbduct();
      }
    } else {
      startLaunchCutscene();
    }
  }

  function startLaunchCutscene() {
    if (state.mode !== 'INTRO') return;
    state.mode = 'INTRO_LAUNCH';
    state.phaseTime = 0;
    state.scriptFlags.launchDmFired = false;
    global.SoundFX.setBgmTempo(1.0);
    global.SoundFX.startBgm('susanna');
    global.SoundFX.capeWhoosh();
  }

  function finishIntro() {
    if (state.mode !== 'INTRO' && state.mode !== 'INTRO_LAUNCH') return;
    state.mode = 'ASCENT';
    state.phaseTime = 0;
    global.SoundFX.setBgmTempo(1.0);
    global.SoundFX.startBgm('susanna');
    btnSkip.classList.add('hidden');
    actionPads.classList.remove('hidden');
  }

  // --- Update Loop ---
  function update(dt) {
    state.time += dt;
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return;
    }
    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }

    // Background scroll elements (warp speed during CCTV Big Pants rocket boost!)
    const warpMult = state.player && state.player.cctvTimer > 0 && (state.mode === 'ASCENT' || state.mode === 'BOSS') ? 3.2 : 1.0;
    for (const s of stars) {
      s.y += s.speed * warpMult * dt;
      if (s.y > H) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    }
    for (const c of clouds) {
      c.y += c.speed * warpMult * dt;
      if (c.y > H + 40) {
        c.y = -50;
        c.x = Math.random() * W;
      }
    }

    // Banner queue (never overwrite an active toast; show next when current finishes)
    if (state.banner) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) {
        state.banner = state.bannerQueue.length ? state.bannerQueue.shift() : null;
      }
    } else if (state.bannerQueue.length) {
      state.banner = state.bannerQueue.shift();
    }
    for (let i = state.danmakuQueue.length - 1; i >= 0; i--) {
      const q = state.danmakuQueue[i];
      q.delay -= dt;
      if (q.delay <= 0) {
        pushDanmaku(q.text, q.color, q.size);
        state.danmakuQueue.splice(i, 1);
      }
    }
    for (let i = state.danmaku.length - 1; i >= 0; i--) {
      const d = state.danmaku[i];
      d.x -= d.speed * dt;
      if (d.x + d.width < -24) state.danmaku.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    if (state.mode === 'INTRO') {
      state.phaseTime += dt;
      state.comicPanelAge = (state.comicPanelAge || 0) + dt;
      if (state.comicPanel === 1) {
        // Play the full ~8.36s Ye Shanghai clip and jump to panel 2 on audio ended (or user click anytime)
        if (global.SoundFX.isMuted()) {
          if (state.comicPanelAge >= 4.5) advanceComicPanel();
          return;
        }
        const trackState = global.SoundFX.getCustomTrackState('yeshanghai');
        if (trackState.active) {
          if (trackState.ended) {
            advanceComicPanel();
          } else if (trackState.playing && trackState.currentTime > 0) {
            const safetyDur = trackState.duration ? trackState.duration + 1.5 : 12.0;
            if (trackState.currentTime >= safetyDur || state.comicPanelAge >= 18.0) {
              advanceComicPanel();
            }
          } else if (state.comicPanelAge >= 12.0) {
            // Network/buffering stall fallback
            advanceComicPanel();
          }
        } else if (state.comicPanelAge >= 4.5) {
          advanceComicPanel();
        }
        return;
      }
      const panelDuration = state.comicPanel === 2 ? 4.8 : state.comicPanel === 3 ? 3.8 : 4.2;
      if (state.comicPanelAge >= panelDuration) {
        advanceComicPanel();
      }
      return;
    }

    if (state.mode === 'INTRO_LAUNCH') {
      state.phaseTime += dt;
      if (state.phaseTime >= 4.2 && !state.scriptFlags.launchDmFired) {
        state.scriptFlags.launchDmFired = true;
        spawnDanmakuWave('dm_launch_', { count: 8, interval: 0.18, accentColor: '#ffd166' });
      }
      if (state.phaseTime >= 6.75) finishIntro();
      return;
    }

    if (state.mode === 'ENDING_WIN') {
      state.phaseTime += dt;
      if (state.phaseTime >= 2.6 && !state.scriptFlags.winDmFired) {
        state.scriptFlags.winDmFired = true;
        const winPrefix = isHiddenZhengzhouEnding() ? 'dm_win_zz_' : 'dm_win_sh_';
        spawnDanmakuWave(winPrefix, { count: 11, hype: 3, interval: 0.24, accentColor: '#ffd166' });
      }
      // Fire slam shake, dust burst, and rumble SFX at exact visual touchdown (t = 5.08s)
      if (state.phaseTime >= 5.08 && !state.scriptFlags.towerPlanted) {
        state.scriptFlags.towerPlanted = true;
        state.shake = 22;
        global.SoundFX.towerPlant();
        const isHiddenZZ = isHiddenZhengzhouEnding();
        const px = isHiddenZZ ? W * 0.37 : W * 0.43;
        const py = isHiddenZZ ? H * 0.805 : H * 0.77;
        // Ground-slam dust & shockwave burst around Oriental Pearl's base!
        for (let k = 0; k < 28; k++) {
          const dir = k % 2 === 0 ? -1 : 1;
          pushParticle({
            x: px + (Math.random() - 0.5) * 66,
            y: py - Math.random() * 10,
            vx: dir * (55 + Math.random() * 165),
            vy: -(25 + Math.random() * 115),
            r: 4 + Math.random() * 6,
            color: k % 3 === 0 ? '#ffd166' : '#e2e8f0',
            life: 0.55 + Math.random() * 0.4,
            maxLife: 0.95
          });
        }
      }
      for (const cf of state.confetti) {
        cf.x += cf.vx * dt;
        cf.y += cf.vy * dt;
        cf.rot += dt * 4;
        if (cf.y > H + 10) cf.y = -10;
      }
      if (state.phaseTime >= 6.0) {
        showVictoryOverlay();
      }
      return;
    }

    if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') return;

    // Sub-step physics & collisions when frame delta > 20ms to prevent high-speed bullet tunneling
    const subSteps = dt > 0.02 ? 2 : 1;
    const stepDt = dt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') break;
      state.phaseTime += stepDt;
      updatePlayer(stepDt);
      updateCannon(stepDt);

      if (state.mode === 'ASCENT') {
        updateAscent(stepDt);
      } else if (state.mode === 'BOSS') {
        updateBoss(stepDt);
      }
      if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') break;

      updateEnemies(stepDt);
      updatePickupsAndGates(stepDt);
      updateBullets(stepDt);
    }
    syncActionUI();
  }

  function updatePlayer(dt) {
    const p = state.player;
    const isCctv = p.cctvTimer > 0;
    let dx = 0;
    let dy = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) dx -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) dx += 1;
    if (keys['ArrowUp'] || keys['KeyW']) dy -= 1;
    if (keys['ArrowDown'] || keys['KeyS']) dy += 1;

    // Standard Gamepad API support
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp) {
      if (Math.abs(gp.axes[0]) > 0.2) dx += gp.axes[0];
      if (Math.abs(gp.axes[1]) > 0.2) dy += gp.axes[1];
      const b0 = gp.buttons[0] && gp.buttons[0].pressed;
      const b1 = gp.buttons[1] && gp.buttons[1].pressed;
      const b2 = gp.buttons[2] && gp.buttons[2].pressed;
      const b3 = gp.buttons[3] && gp.buttons[3].pressed;
      if (b0 || b1) {
        if (p.cantonTimer > 0 && p.swingAnim <= 0) triggerSwing();
      }
      if (b2 || b3) {
        triggerUlt();
      }
    }

    // Inertial flight physics: normal flight has smooth momentum;
    // CCTV Big Pants cranks thrust way up & lowers damping for punchy rocket drift!
    const maxSpeed = p.speed * (isCctv ? 1.95 : 1.0);
    const hasDirInput = dx !== 0 || dy !== 0;

    if (pointer.active && !hasDirInput) {
      // Spring-damper toward finger target: responsive normally, lively rocket drift during CCTV!
      const stiffness = isCctv ? 112 : 76;
      const damping = isCctv ? 5.6 : 10.2;
      const ax = (pointer.targetX - p.x) * stiffness - p.vx * damping;
      const ay = (pointer.targetY - p.y) * stiffness - p.vy * damping;
      p.vx += ax * dt;
      p.vy += ay * dt;
      const curSpd = Math.hypot(p.vx, p.vy);
      const cap = maxSpeed * 1.45;
      if (curSpd > cap) {
        p.vx = (p.vx / curSpd) * cap;
        p.vy = (p.vy / curSpd) * cap;
      }
    } else if (hasDirInput) {
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / len;
      const ny = dy / len;
      const accel = isCctv ? 2150 : 1350;
      const drag = isCctv ? 1.75 : 4.2;
      p.vx += (nx * accel - p.vx * drag) * dt;
      p.vy += (ny * accel - p.vy * drag) * dt;
      const curSpd = Math.hypot(p.vx, p.vy);
      if (curSpd > maxSpeed) {
        p.vx = (p.vx / curSpd) * maxSpeed;
        p.vy = (p.vy / curSpd) * maxSpeed;
      }
    } else {
      // Coasting inertia when input is released (much slipperier during CCTV boost!)
      const coastDrag = isCctv ? 1.7 : 5.2;
      const factor = Math.exp(-coastDrag * dt);
      p.vx *= factor;
      p.vy *= factor;
      if (Math.abs(p.vx) < 4) p.vx = 0;
      if (Math.abs(p.vy) < 4) p.vy = 0;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Boundary clamp (with minor rocket rebound during CCTV boost!)
    const bounce = isCctv ? -0.32 : 0;
    if (p.x < 28) {
      p.x = 28;
      if (isCctv && Math.abs(p.vx) > 220) spawnParticles(p.x, p.y, '#38e8ff', 6, 130);
      p.vx *= bounce;
    } else if (p.x > W - 28) {
      p.x = W - 28;
      if (isCctv && Math.abs(p.vx) > 220) spawnParticles(p.x, p.y, '#38e8ff', 6, 130);
      p.vx *= bounce;
    }
    if (p.y < 90) {
      p.y = 90;
      p.vy *= bounce;
    } else if (p.y > H - 56) {
      p.y = H - 56;
      p.vy *= bounce;
    }

    // Visual banking angle follows horizontal velocity
    const targetTilt = Math.max(-0.38, Math.min(0.38, (p.vx / 480) * (isCctv ? 0.42 : 0.26)));
    p.tiltAngle += (targetTilt - p.tiltAngle) * Math.min(1, dt * 12);

    // Update supersonic afterimages
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].life -= dt;
      if (p.afterimages[i].life <= 0) p.afterimages.splice(i, 1);
    }

    if (p.invuln > 0) p.invuln -= dt;
    if (p.swingAnim > 0) p.swingAnim -= dt;

    // Passive ult drip (much faster during CCTV twin-jet boost!)
    p.ultCharge = Math.min(100, p.ultCharge + dt * (isCctv ? 7.5 : 2.2));

    // Fulushou timer
    if (p.fulushouTimer > 0) {
      p.fulushouTimer -= dt;
    }

    // Lujiazui Trio timers (Syringe overclock + Shanghai Tower spinning egg whisk!)
    if (p.lujiazuiTimer > 0) {
      p.lujiazuiTimer -= dt;
    }
    if (p.whiskTimer > 0) {
      p.whiskTimer -= dt;
      const wx = p.x;
      const wy = p.y - 86;
      const wr = 74;
      for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
        const eb = state.enemyBullets[i];
        if (!eb.reflectable && Math.hypot(eb.x - wx, eb.y - wy) < wr) {
          state.enemyBullets.splice(i, 1);
          spawnParticles(eb.x, eb.y, '#72efdd', 4, 120);
        }
      }
      for (const e of state.enemies) {
        if (Math.hypot(e.x - wx, e.y - wy) < wr + e.w * 0.35) {
          e.hp -= 55 * dt;
          e.flash = 0.08;
        }
      }
    }

    // CCTV Big Pants thruster timer + blazing twin exhaust + afterimages
    if (p.cctvTimer > 0) {
      p.cctvTimer -= dt;
      if (p.afterimages.length < 8 && Math.random() < 0.65) {
        p.afterimages.push({ x: p.x, y: p.y, tilt: p.tiltAngle, life: 0.2, maxLife: 0.2 });
      }
      pushParticle({ x: p.x - 16, y: p.y + 40, vx: -25 + Math.random() * 50 - p.vx * 0.15, vy: 310 + Math.random() * 140, r: 5 + Math.random() * 2.5, color: '#38e8ff', life: 0.28, maxLife: 0.28 });
      pushParticle({ x: p.x + 16, y: p.y + 40, vx: -25 + Math.random() * 50 - p.vx * 0.15, vy: 310 + Math.random() * 140, r: 5 + Math.random() * 2.5, color: '#ffffff', life: 0.24, maxLife: 0.24 });
      if (Math.random() < 0.5) {
        pushParticle({
          x: p.x + (Math.random() < 0.5 ? -16 : 16),
          y: p.y + 46,
          vx: -30 + Math.random() * 60,
          vy: 380 + Math.random() * 120,
          r: 4,
          color: '#ffd166',
          life: 0.2,
          maxLife: 0.2
        });
      }
    }

    // Canton Tower bat timer + auto-swing
    if (p.cantonTimer > 0) {
      p.cantonTimer -= dt;
      p.swingAutoCd -= dt;
      if (p.swingAutoCd <= 0) {
        triggerSwing();
      }
    }

    // Auto-fire snowballs (or big peaches during Fulushou "寿" buff; rapid overclock during Lujiazui/CCTV!)
    p.fireCd -= dt;
    if (p.fireCd <= 0) {
      const isPeach = p.fulushouTimer > 0;
      let baseCd = isPeach ? 0.16 : 0.19;
      if (p.lujiazuiTimer > 0) baseCd *= 0.62;
      if (p.cctvTimer > 0) baseCd *= 0.48;
      p.fireCd = baseCd;
      const dmg = isPeach ? 10 : 5;
      const r = isPeach ? 12 : 7;
      const kind = isPeach ? 'peach' : 'snowball';
      const spdMult = p.cctvTimer > 0 ? 1.35 : 1.0;

      if (p.fireLevel === 1) {
        pushPlayerBullet({ x: p.x, y: p.y - 30, vx: 0, vy: -560 * spdMult, r, damage: dmg, kind });
      } else if (p.fireLevel === 2) {
        pushPlayerBullet({ x: p.x - 14, y: p.y - 26, vx: -18, vy: -560 * spdMult, r, damage: dmg, kind });
        pushPlayerBullet({ x: p.x + 14, y: p.y - 26, vx: 18, vy: -560 * spdMult, r, damage: dmg, kind });
      } else {
        pushPlayerBullet({ x: p.x, y: p.y - 32, vx: 0, vy: -580 * spdMult, r, damage: dmg, kind });
        pushPlayerBullet({ x: p.x - 16, y: p.y - 24, vx: -75, vy: -550 * spdMult, r, damage: dmg, kind });
        pushPlayerBullet({ x: p.x + 16, y: p.y - 24, vx: 75, vy: -550 * spdMult, r, damage: dmg, kind });
      }

      if (isPeach) global.SoundFX.peach();
      else global.SoundFX.snowball();
    }
  }

  function updateCannon(dt) {
    if (!state.cannon) return;
    const c = state.cannon;
    c.timer -= dt;
    if (c.state === 'charge') {
      if (c.timer <= 0) {
        c.state = 'fire';
        c.timer = 2.4;
        state.shake = 14;
        global.SoundFX.cannonFire();
      }
    } else if (c.state === 'fire') {
      state.shake = Math.max(state.shake, 4.5);
      if (!c.toastFired && c.timer < 1.3) {
        c.toastFired = true;
        spawnDanmakuWave('dm_hype_', { count: 4, interval: 0.16 });
      }
      const beamHalfW = 82;
      const beamCx = state.player.x;

      // Vaporize all enemy bullets in beam
      for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
        const b = state.enemyBullets[i];
        if (Math.abs(b.x - beamCx) < beamHalfW && b.y < state.player.y) {
          state.enemyBullets.splice(i, 1);
          spawnParticles(b.x, b.y, '#ffffff', 3, 90);
        }
      }
      // Melt enemies
      for (const e of state.enemies) {
        if (Math.abs(e.x - beamCx) < beamHalfW + e.w * 0.4 && e.y < state.player.y) {
          e.hp -= 120 * dt;
          e.flash = 0.08;
        }
      }
      // Massive Boss DPS (only after Boss has entered screen)
      if (state.boss && state.boss.y >= state.boss.targetY - 20 && Math.abs(state.boss.x - beamCx) < beamHalfW + state.boss.w * 0.45) {
        state.boss.hp -= 78 * dt;
        state.boss.flash = 0.08;
        if (Math.random() < 0.45) {
          spawnParticles(
            state.boss.x + (-45 + Math.random() * 90),
            state.boss.y + 40,
            '#ffffff',
            3,
            180
          );
        }
      }

      if (c.timer <= 0) state.cannon = null;
    }
  }

  function updateAscent(dt) {
    state.ascentTime += dt;
    const t = state.ascentTime;

    // Scripted showcases so player experiences all props in Act 2
    if (t >= 6.5 && !state.scriptFlags.canton1) {
      state.scriptFlags.canton1 = true;
      spawnPickup('canton', W * 0.5);
    }
    if (t >= 13.0 && !state.scriptFlags.gates1) {
      state.scriptFlags.gates1 = true;
      spawnDualGates();
    }
    if (t >= 17.5 && !state.scriptFlags.cctv1) {
      state.scriptFlags.cctv1 = true;
      spawnPickup('cctv', W * 0.5);
    }
    if (t >= 22.5 && !state.scriptFlags.gates2) {
      state.scriptFlags.gates2 = true;
      spawnTrioGates();
    }

    // Spawn alien waves
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && t < state.ascentDuration - 2.5) {
      state.spawnTimer = t < 15 ? 1.05 : 0.82;
      const isDrone = Math.random() < (t > 12 ? 0.4 : 0.2);
      state.enemies.push({
        type: isDrone ? 'drone' : 'ufo',
        x: 42 + Math.random() * (W - 84),
        y: -36,
        w: isDrone ? 44 : 48,
        h: isDrone ? 44 : 32,
        hp: isDrone ? 24 : 11,
        vy: isDrone ? 75 : 105,
        swayAmp: isDrone ? 32 : 58,
        swayFreq: 1.8 + Math.random(),
        baseX: 0,
        age: Math.random() * 6,
        shootCd: 0.9 + Math.random() * 1.2,
        flash: 0
      });
      state.enemies[state.enemies.length - 1].baseX =
        state.enemies[state.enemies.length - 1].x;
    }

    if (t >= state.ascentDuration) {
      enterBossPhase();
    }
  }

  function updateBoss(dt) {
    const b = state.boss;
    if (!b) return;
    if (b.flash > 0) b.flash -= dt;

    // Slide in from top
    if (b.y < b.targetY) {
      b.y = Math.min(b.targetY, b.y + 160 * dt);
      return;
    }

    // Horizontal patrol
    const patrolSpeed = b.phase === 3 ? 115 : b.phase === 2 ? 92 : 70;
    b.x += b.moveDir * patrolSpeed * dt;
    if (b.x > W - 95) b.moveDir = -1;
    if (b.x < 95) b.moveDir = 1;

    // Check defeat BEFORE phase transitions so a kill shot never overlaps P3 SFX with victory
    if (b.hp <= 0) {
      state.score += Math.round(5000 * state.scoreMult);
      spawnParticles(b.x, b.y, '#ffd166', 45, 260);
      startVictory();
      return;
    }

    // Check phase transitions (independent ifs so burst damage never skips P2 logic)
    const ratio = b.hp / b.maxHp;
    const C = global.CopyStore;
    if (b.phase === 1 && ratio <= 0.65) {
      b.phase = 2;
      b.laserState = 'idle';
      b.laserTimer = 3.8;
      state.shake = 12;
      global.SoundFX.bossPhase();
      spawnParticles(b.x, b.y + 80, '#38e8ff', 28, 220);
      showBanner(C.get('boss_p2_break'), C.get('boss_p2_hint'), 3.2);
      spawnPickup('canton', W * 0.5);
      b.cantonDropCd = 9.5;
    }
    if (b.phase === 2 && ratio <= 0.3) {
      b.phase = 3;
      b.laserState = 'idle';
      b.laserTimer = 2.6;
      state.shake = 14;
      global.SoundFX.bossPhase();
      spawnParticles(b.x, b.y, '#ff3b5c', 32, 240);
      showBanner(C.get('boss_p3_break'), C.get('boss_p3_ult'), 3.2);
      if (!b.flsDroppedP3) {
        b.flsDroppedP3 = true;
        if (state.pickedTrio === 'fulushou') {
          activateFulushouTrio();
        } else {
          activateLujiazuiTrio();
        }
      }
      state.player.ultCharge = 100;
    }

    // Boss attacks per phase
    b.shootCd -= dt;
    if (b.shootCd <= 0) {
      if (b.phase === 1) {
        b.shootCd = 1.25;
        for (let k = -2; k <= 2; k++) {
          const ang = Math.PI / 2 + k * 0.24;
          pushEnemyBullet({
            x: b.x,
            y: b.y + 85,
            vx: Math.cos(ang) * 205,
            vy: Math.sin(ang) * 205,
            r: 6,
            reflectable: false
          });
        }
      } else if (b.phase === 2) {
        b.shootCd = 1.45;
        for (let k = -3; k <= 3; k++) {
          const ang = Math.PI / 2 + k * 0.21;
          pushEnemyBullet({
            x: b.x,
            y: b.y + 20,
            vx: Math.cos(ang) * 195,
            vy: Math.sin(ang) * 195,
            r: 6,
            reflectable: false
          });
        }
      } else {
        b.shootCd = 0.95;
        for (let k = -3; k <= 3; k++) {
          const ang = Math.PI / 2 + k * 0.22 + Math.sin(state.time * 3) * 0.12;
          pushEnemyBullet({
            x: b.x,
            y: b.y - 30,
            vx: Math.cos(ang) * 225,
            vy: Math.sin(ang) * 225,
            r: 6.5,
            reflectable: false
          });
        }
      }
    }

    // Phase 1 & 3 telegraphed vertical laser (hitbox aligned with visual beam start at b.y + 80)
    if (b.phase === 1 || b.phase === 3) {
      b.laserTimer -= dt;
      if (b.laserState === 'idle' && b.laserTimer <= 0) {
        b.laserState = 'warn';
        b.laserTimer = 0.85;
        b.laserX = state.player.x;
      } else if (b.laserState === 'warn' && b.laserTimer <= 0) {
        b.laserState = 'fire';
        b.laserTimer = 0.55;
        state.shake = 5;
      } else if (b.laserState === 'fire') {
        if (Math.abs(state.player.x - b.laserX) < 26 && state.player.y > b.y + 80) {
          damagePlayer();
        }
        if (b.laserTimer <= 0) {
          b.laserState = 'idle';
          b.laserTimer = b.phase === 3 ? 2.6 : 3.8;
        }
      }
    }

    // Phase 2 & 3 reflectable giant purple energy orbs + Canton Tower drops
    if (b.phase >= 2) {
      b.orbCd -= dt;
      if (b.orbCd <= 0) {
        b.orbCd = b.phase === 2 ? 1.9 : 2.3;
        const dx = state.player.x - b.x;
        const dy = state.player.y - b.y;
        const baseAng = Math.atan2(dy, dx);
        const count = b.phase === 2 ? 2 : 3;
        for (let i = 0; i < count; i++) {
          const spread = (i - (count - 1) / 2) * 0.25;
          const a = baseAng + spread;
          pushEnemyBullet({
            x: b.x,
            y: b.y + 10,
            vx: Math.cos(a) * 165,
            vy: Math.sin(a) * 165,
            r: 15,
            reflectable: true
          });
        }
      }

      b.cantonDropCd -= dt;
      if (b.cantonDropCd <= 0 && state.player.cantonTimer <= 1.5) {
        b.cantonDropCd = 9.5;
        spawnPickup('canton');
      }
    }
  }

  function updateEnemies(dt) {
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      e.age += dt;
      e.y += e.vy * dt;
      e.x = Math.max(28, Math.min(W - 28, e.baseX + Math.sin(e.age * e.swayFreq) * e.swayAmp));
      if (e.flash > 0) e.flash -= dt;

      e.shootCd -= dt;
      if (e.shootCd <= 0 && e.y > 20 && e.y < H * 0.65) {
        e.shootCd = e.type === 'drone' ? 1.55 : 1.9;
        const ang = Math.atan2(state.player.y - e.y, state.player.x - e.x);
        pushEnemyBullet({
          x: e.x,
          y: e.y + 16,
          vx: Math.cos(ang) * 190,
          vy: Math.sin(ang) * 190,
          r: e.type === 'drone' ? 12 : 5.5,
          reflectable: e.type === 'drone'
        });
      }

      // Collision with player (CCTV thruster grants enlarged ramming shockwave against minions!)
      const ramRadius = state.player.cctvTimer > 0 ? 52 : 36;
      if (Math.hypot(e.x - state.player.x, e.y - state.player.y) < ramRadius) {
        if (state.player.cctvTimer > 0) {
          state.score += Math.round(200 * state.scoreMult);
          state.shake = Math.max(state.shake, 6);
          spawnParticles(e.x, e.y, '#38e8ff', 22, 260);
          spawnParticles(e.x, e.y, '#ffffff', 10, 180);
        } else {
          damagePlayer();
        }
        e.hp = 0;
      }

      if (e.hp <= 0) {
        state.enemiesDefeated++;
        state.score += Math.round((e.type === 'drone' ? 250 : 100) * state.scoreMult);
        state.player.ultCharge = Math.min(100, state.player.ultCharge + (e.type === 'drone' ? 9 : 4));
        spawnParticles(e.x, e.y, '#38ff8c', 12, 160);
        global.SoundFX.enemyPop();
        state.enemies.splice(i, 1);
      } else if (e.y > H + 50) {
        state.enemies.splice(i, 1);
      }
    }
  }

  function updatePickupsAndGates(dt) {
    const p = state.player;
    const C = global.CopyStore;

    for (let i = state.pickups.length - 1; i >= 0; i--) {
      const pk = state.pickups[i];
      pk.y += pk.vy * dt;
      if (Math.hypot(pk.x - p.x, pk.y - p.y) < 46) {
        if (pk.type === 'canton') {
          p.cantonTimer = 9.0;
          p.swingAutoCd = 0.25;
          global.SoundFX.gate();
          spawnDanmakuWave('dm_canton_', { count: 7, hype: 2, interval: 0.19, accentColor: '#38e8ff' });
        } else if (pk.type === 'cctv') {
          p.cctvTimer = 8.0;
          state.shake = 6;
          global.SoundFX.thruster();
          spawnDanmakuWave('dm_cctv_', { count: 7, hype: 2, interval: 0.19, accentColor: '#38e8ff' });
        }
        spawnParticles(pk.x, pk.y, '#ffd166', 16, 170);
        state.pickups.splice(i, 1);
      } else if (pk.y > H + 80) {
        state.pickups.splice(i, 1);
      }
    }

    for (let i = state.gates.length - 1; i >= 0; i--) {
      const g = state.gates[i];
      g.y += g.vy * dt;
      if (
        !g.used &&
        Math.abs(p.x - g.x) < g.w * 0.48 &&
        Math.abs(p.y - g.y) < g.h * 0.45
      ) {
        // Lock out sibling gate once chosen
        for (const other of state.gates) other.used = true;
        if (g.type === 'qiuku') {
          p.speed = 385;
          p.shield = Math.min(2, p.shield + 1);
          global.SoundFX.gate();
          spawnDanmakuWave('dm_qiuku_', { count: 5, hype: 1, interval: 0.2, accentColor: '#90e0ef' });
        } else if (g.type === 'coin') {
          p.fireLevel = Math.min(3, p.fireLevel + 1);
          state.scoreMult = 1.5;
          global.SoundFX.gate();
          spawnDanmakuWave('dm_coin_', { count: 5, hype: 1, interval: 0.2, accentColor: '#ffd166' });
        } else if (g.type === 'lujiazui') {
          state.pickedTrio = 'lujiazui';
          activateLujiazuiTrio();
        } else if (g.type === 'fulushou_gate') {
          state.pickedTrio = 'fulushou';
          activateFulushouTrio();
        }
        spawnParticles(g.x, g.y, '#ffd166', 22, 180);
      }
      if (g.y > H + 110) state.gates.splice(i, 1);
    }
  }

  function updateBullets(dt) {
    // Player bullets
    for (let i = state.playerBullets.length - 1; i >= 0; i--) {
      const b = state.playerBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let hit = false;

      for (const e of state.enemies) {
        if (Math.abs(b.x - e.x) < e.w * 0.55 + b.r && Math.abs(b.y - e.y) < e.h * 0.55 + b.r) {
          e.hp -= b.damage;
          e.flash = 0.08;
          if (b.kind !== 'opener') hit = true;
          spawnParticles(b.x, b.y, b.kind === 'opener' ? '#72efdd' : b.kind === 'peach' ? '#ff8fab' : '#ffffff', 5, 110);
          if (hit) break;
        }
      }

      if (!hit && state.boss && state.boss.y >= state.boss.targetY - 20) {
        const bs = state.boss;
        if (Math.abs(b.x - bs.x) < bs.w * 0.48 + b.r && Math.abs(b.y - bs.y) < bs.h * 0.48 + b.r) {
          bs.hp -= b.damage;
          bs.flash = 0.08;
          hit = true;
          if (b.kind === 'homerun') {
            state.shake = 9;
            spawnParticles(b.x, b.y, '#38e8ff', 20, 220);
          } else {
            spawnParticles(b.x, b.y, b.kind === 'peach' ? '#ff8fab' : '#ffffff', 3, 70);
          }
        }
      }

      if (hit || b.y < -30 || b.x < -30 || b.x > W + 30) {
        state.playerBullets.splice(i, 1);
      }
    }

    // Enemy bullets
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const b = state.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (Math.hypot(b.x - state.player.x, b.y - state.player.y) < b.r + 16) {
        state.enemyBullets.splice(i, 1);
        damagePlayer();
        continue;
      }

      if (b.y > H + 40 || b.y < -40 || b.x < -40 || b.x > W + 40) {
        state.enemyBullets.splice(i, 1);
      }
    }
  }

  function syncActionUI() {
    const p = state.player;
    if (!p) return;
    const pct = Math.floor(p.ultCharge);
    ultPctEl.textContent = pct + '%';
    const ready = pct >= 100 && !state.cannon;
    btnUlt.disabled = !ready;
    btnUlt.classList.toggle('ready', ready);
  }

  // --- Rendering ---
  function drawBackground() {
    const progress =
      state.mode === 'TITLE' || state.mode === 'INTRO' || state.mode === 'INTRO_LAUNCH'
        ? 0
        : state.mode === 'BOSS'
          ? 1
          : Math.min(1, state.ascentTime / state.ascentDuration);

    // Sky gradient transitions from Bund twilight -> Deep Space
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (progress < 0.5) {
      grad.addColorStop(0, '#101b3d');
      grad.addColorStop(0.55, '#1d356b');
      grad.addColorStop(1, '#314e8a');
    } else {
      grad.addColorStop(0, '#040712');
      grad.addColorStop(0.65, '#0b1430');
      grad.addColorStop(1, '#142954');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, W + 40, H + 40);

    // Stars fade in as we ascend
    const starAlpha = Math.min(1, 0.25 + progress * 0.85);
    ctx.fillStyle = `rgba(255, 255, 255, ${starAlpha})`;
    for (const s of stars) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clouds during mid-ascent
    if (progress > 0.05 && progress < 0.8) {
      const cloudAlpha = Math.sin(((progress - 0.05) / 0.75) * Math.PI) * 0.28;
      ctx.fillStyle = `rgba(220, 236, 255, ${cloudAlpha})`;
      for (const c of clouds) {
        ctx.beginPath();
        ctx.roundRect(c.x - c.w / 2, c.y, c.w, c.h, 18);
        ctx.fill();
      }
    }

    // Blue Earth curve in space (Boss phase)
    if (progress > 0.75) {
      const earthAlpha = Math.min(1, (progress - 0.75) / 0.25);
      ctx.save();
      ctx.globalAlpha = earthAlpha;
      const eGrad = ctx.createRadialGradient(W / 2, H + 260, 220, W / 2, H + 260, 420);
      eGrad.addColorStop(0, '#2a9df4');
      eGrad.addColorStop(0.78, '#1167b1');
      eGrad.addColorStop(1, 'rgba(56, 232, 255, 0)');
      ctx.fillStyle = eGrad;
      ctx.beginPath();
      ctx.arc(W / 2, H + 260, 400, Math.PI, 0);
      ctx.fill();
      ctx.restore();
    }

    // Shanghai Bund silhouette at the very start
    if (state.mode === 'TITLE' || state.mode === 'INTRO' || state.mode === 'INTRO_LAUNCH' || progress < 0.22) {
      const offsetY = progress * 550;
      ctx.save();
      ctx.translate(0, offsetY);
      ctx.fillStyle = '#0b132b';
      ctx.fillRect(0, H - 70, W, 70);
      const skyline = [
        [10, 90, 38], [55, 130, 42], [105, 75, 36], [300, 120, 44], [350, 160, 48], [404, 95, 38]
      ];
      ctx.fillStyle = '#152245';
      for (const [bx, bh, bw] of skyline) {
        ctx.fillRect(bx, H - 70 - bh, bw, bh);
      }
      // Huangpu River reflection line
      ctx.fillStyle = 'rgba(56, 232, 255, 0.25)';
      ctx.fillRect(0, H - 38, W, 38);
      global.SpriteBank.drawLabel(ctx, '上海外滩 · 黄浦江', W / 2, H - 20, '#90e0ef', 11);
      ctx.restore();
    }
  }

  // --- American Comic-Book 4-Panel Intro Helpers ---
  const comicWrapCache = new Map();
  function wrapComicText(text, maxWidth, fontSize) {
    const key = `${fontSize}|${maxWidth}|${text}`;
    const cached = comicWrapCache.get(key);
    if (cached) return cached;
    ctx.save();
    ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const lines = [];
    let line = '';
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    if (line) lines.push(line);
    ctx.restore();
    if (comicWrapCache.size > 64) comicWrapCache.clear();
    comicWrapCache.set(key, lines);
    return lines;
  }

  function drawComicBubble(x, y, w, text, tailX, tailDir = 'down', spiky = false) {
    const fontSize = 13;
    const lines = wrapComicText(text, w - 20, fontSize);
    const lineH = 17;
    const h = Math.max(36, lines.length * lineH + 14);

    ctx.save();
    // Comic drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 3, w, h, spiky ? 6 : 14);
    ctx.fill();

    // Main white bubble
    ctx.fillStyle = spiky ? '#fff6cc' : '#ffffff';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, spiky ? 6 : 14);
    ctx.fill();
    ctx.stroke();

    // Speech pointer tail
    if (tailX != null) {
      ctx.beginPath();
      if (tailDir === 'left') {
        ctx.moveTo(x + 2, y + h * 0.45);
        ctx.lineTo(x - 14, y + h * 0.62);
        ctx.lineTo(x + 2, y + h * 0.76);
      } else {
        const tx = Math.max(x + 16, Math.min(x + w - 16, tailX));
        ctx.moveTo(tx - 7, y + h - 1);
        ctx.lineTo(tx - 12, y + h + 13);
        ctx.lineTo(tx + 7, y + h - 1);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Bubble text
    ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = '#141414';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, x + 10, y + 8 + idx * lineH);
    });
    ctx.restore();
  }

  function drawComicStarburst(cx, cy, rOuter, rInner, text, fillColor = '#ffe600', textColor = '#d6002f') {
    const spikes = 11;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.12);
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? rOuter : rInner;
      const a = (i * Math.PI) / spikes;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r * 0.65;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#111111';
    ctx.stroke();

    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  const halftonePatternCache = new Map();
  function drawComicHalftone(x, y, w, h, color) {
    let pat = halftonePatternCache.get(color);
    if (!pat && typeof document !== 'undefined') {
      const tile = document.createElement('canvas');
      tile.width = 16;
      tile.height = 16;
      const tctx = tile.getContext('2d');
      if (tctx) {
        tctx.fillStyle = color;
        tctx.beginPath();
        tctx.arc(8, 8, 2.1, 0, Math.PI * 2);
        tctx.fill();
        pat = ctx.createPattern(tile, 'repeat');
        if (pat) halftonePatternCache.set(color, pat);
      }
    }
    if (!pat) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawComicSpeedlines(cx, cy, radius, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + state.time * 0.25;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawComicPanelBox(panelIdx, x, y, w, h, bgColor, drawArtFn) {
    if (state.comicPanel < panelIdx) return;
    const isCurrent = state.comicPanel === panelIdx;
    const pop = isCurrent ? Math.min(1, state.comicPanelAge / 0.16) : 1;
    const scale = 0.88 + 0.12 * pop;

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(scale, scale);
    ctx.translate(-(x + w / 2), -(y + h / 2));

    // Comic panel hard black shadow
    ctx.fillStyle = '#111111';
    ctx.fillRect(x + 5, y + 5, w, h);

    // Clip to panel frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, w, h);

    const customId = `intro_panel_${panelIdx}`;
    if (global.SpriteBank.hasImage(customId)) {
      global.SpriteBank.drawSprite(ctx, customId, x, y, w, h, { time: state.time });
    } else {
      drawArtFn(x, y, w, h);
    }

    ctx.restore();

    // Thick American comic ink border
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawComicCaption(x, y, text, bg = '#ffe600', fg = '#111111') {
    ctx.save();
    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(text).width + 16;
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.5;
    ctx.fillRect(x, y, tw, 24);
    ctx.strokeRect(x, y, tw, 24);
    ctx.fillStyle = fg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 8, y + 12);
    ctx.restore();
  }

  function drawIntro() {
    const S = global.SpriteBank;
    const C = global.CopyStore;
    const t = state.time;

    // Vintage American comic cream page background (overscan prevents shake edge gaps)
    ctx.fillStyle = '#f6eed9';
    ctx.fillRect(-20, -20, W + 40, H + 40);
    drawComicHalftone(0, 0, W, H, 'rgba(17, 17, 17, 0.05)');

    const px = 16;
    const pw = W - 32;
    const ph = 176;
    const gap = 10;

    // --- Panel 1: 纯上海外滩夜景（无冰雪王超人，BGM：夜上海） ---
    const y1 = 16;
    drawComicPanelBox(1, px, y1, pw, ph, '#0d1b3e', (x, y, w, h) => {
      // Romantic retro Shanghai Bund night skyline
      const sky = ctx.createLinearGradient(0, y, 0, y + h);
      sky.addColorStop(0, '#091028');
      sky.addColorStop(0.65, '#1d3266');
      sky.addColorStop(1, '#31447a');
      ctx.fillStyle = sky;
      ctx.fillRect(x, y, w, h);
      drawComicHalftone(x, y, w, h, 'rgba(255, 209, 102, 0.08)');
      // Moon & neon glow
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(x + w - 46, y + 32, 16, 0, Math.PI * 2);
      ctx.fill();
      // City silhouette + Huangpu River shimmer
      ctx.fillStyle = '#0e1733';
      const bld = [[12, 72, 34], [52, 98, 36], [96, 60, 28], [292, 90, 36], [336, 118, 40], [382, 70, 30]];
      for (const [bx, bh, bw] of bld) {
        ctx.fillRect(x + bx, y + h - 28 - bh, bw, bh);
      }
      // Oriental Pearl shining peacefully in the center
      S.drawSprite(ctx, 'boss_pearl_clean', x + w / 2 - 36, y + 18, 72, 138, { time: t });
      ctx.fillStyle = '#132a5e';
      ctx.fillRect(x, y + h - 28, w, 28);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.fillRect(x + 28, y + h - 18, 120, 3);
      ctx.fillRect(x + 210, y + h - 11, 150, 3);
      drawComicCaption(x + 8, y + 8, C.get('comic_1_cap'));
      // Vintage narration box at bottom-left (no Snowman!)
      drawComicBubble(x + 12, y + h - 52, 224, C.get('comic_1_say'), null, 'down', true);
    });

    // --- Panel 2: 冰雪王超人登场河南话自我介绍（顺延） ---
    const y2 = y1 + ph + gap;
    drawComicPanelBox(2, px, y2, pw, ph, '#ffd166', (x, y, w, h) => {
      drawComicSpeedlines(x + 74, y + h * 0.6, 260, 'rgba(255, 110, 40, 0.25)');
      drawComicHalftone(x, y, w, h, 'rgba(255, 70, 50, 0.1)');
      ctx.fillStyle = '#1d3557';
      ctx.fillRect(x, y + h - 26, w, 26);
      S.drawSprite(ctx, 'boss_pearl_clean', x + w - 76, y + 26, 62, 130, { time: t });
      S.drawSprite(ctx, 'player_snowman', x + 22, y + h - 106, 66, 86, { time: t, cape: false });
      drawComicBubble(x + 98, y + 10, 232, C.get('comic_2_say'), x + 100, 'left');
      const sfx2 = C.get('comic_2_sfx');
      if (sfx2.length <= 6) {
        drawComicStarburst(x + w - 48, y + h - 30, 42, 26, sfx2);
      } else {
        drawComicBubble(x + 102, y + 86, 224, sfx2, x + 104, 'left', true);
      }
    });

    // --- Panel 3: 冰雪王超人给东方明珠拍照（顺延） ---
    const y3 = y2 + ph + gap;
    drawComicPanelBox(3, px, y3, pw, ph, '#48cae4', (x, y, w, h) => {
      drawComicHalftone(x, y, w, h, 'rgba(0, 80, 160, 0.14)');
      ctx.fillStyle = '#1b263b';
      ctx.fillRect(x, y + h - 26, w, 26);
      S.drawSprite(ctx, 'boss_pearl_clean', x + w - 96, y + 14, 72, 148, { time: t });
      S.drawSprite(ctx, 'player_snowman', x + 28, y + h - 104, 62, 82, { time: t, cape: false });
      // Little black camera + flash cone
      ctx.fillStyle = '#111111';
      ctx.fillRect(x + 88, y + h - 72, 24, 16);
      ctx.fillStyle = '#90e0ef';
      ctx.beginPath();
      ctx.arc(x + 102, y + h - 64, 5, 0, Math.PI * 2);
      ctx.fill();
      const flashAlpha = state.comicPanel === 3 ? Math.max(0.15, 0.85 - state.comicPanelAge * 0.9) : 0.18;
      ctx.fillStyle = `rgba(255, 255, 220, ${flashAlpha})`;
      ctx.beginPath();
      ctx.moveTo(x + 112, y + h - 64);
      ctx.lineTo(x + w - 85, y + 16);
      ctx.lineTo(x + w - 85, y + h - 24);
      ctx.closePath();
      ctx.fill();

      drawComicBubble(x + 18, y + 16, 156, C.get('comic_3_say'), x + 62, 'down');
      drawComicStarburst(x + 168, y + h - 42, 54, 34, C.get('comic_3_sfx'), '#ffffff', '#111111');
    });

    // --- Panel 4: 外星人劫走东方明珠（顺延，紧接外滩起飞小动画！） ---
    const y4 = y3 + ph + gap;
    drawComicPanelBox(4, px, y4, pw, ph, '#5a189a', (x, y, w, h) => {
      drawComicSpeedlines(x + w - 95, y + 60, 280, 'rgba(255, 59, 92, 0.35)');
      drawComicHalftone(x, y, w, h, 'rgba(255, 0, 128, 0.15)');
      const lift = state.comicPanel === 4 ? Math.min(28, state.comicPanelAge * 24) : 28;
      ctx.fillStyle = 'rgba(199, 125, 255, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x + w - 115, y + 40);
      ctx.lineTo(x + w - 55, y + 40);
      ctx.lineTo(x + w - 20, y + h);
      ctx.lineTo(x + w - 150, y + h);
      ctx.closePath();
      ctx.fill();
      S.drawSprite(ctx, 'boss_pearl_alien', x + w - 122, y + 48 - lift, 74, 134, { time: t });
      S.drawSprite(ctx, 'enemy_ufo', x + w - 128, y + 8, 86, 44, { time: t });
      S.drawSprite(ctx, 'player_snowman', x + 18, y + h - 92, 58, 76, { time: t, cape: false });
      drawComicCaption(x + 8, y + 8, C.get('comic_4_cap'), '#ff3b5c', '#ffffff');
      drawComicBubble(x + 86, y + 38, 212, C.get('comic_4_say'), x + 88, 'left', true);
      drawComicStarburst(x + w - 146, y + h - 30, 52, 32, C.get('comic_4_sfx'), '#ffe600', '#d6002f');
    });

    // Subtle tap-to-next hint at bottom-left
    S.drawLabel(ctx, C.get('comic_tap_hint'), 112, H - 14, '#111111', 11);
  }

  function drawLaunchCutscene() {
    const t = state.phaseTime;
    const S = global.SpriteBank;
    const C = global.CopyStore;

    // Oriental Pearl lifting off after t = 2.4s
    const lift = t > 2.4 ? Math.pow(t - 2.4, 2) * 200 : 0;
    const pearlY = H - 310 - lift;
    S.drawSprite(ctx, t > 1.8 ? 'boss_pearl_alien' : 'boss_pearl_clean', W / 2 - 66, pearlY, 132, 240, { time: state.time });

    // UFO tractor beam descending
    const ufoY = t < 1.1 ? -40 + t * 140 : 114 - lift;
    S.drawSprite(ctx, 'enemy_ufo', W / 2 - 44, ufoY, 88, 52, { time: state.time });
    if (t > 0.5 && t < 4.3) {
      ctx.fillStyle = 'rgba(199, 125, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(W / 2 - 26, ufoY + 42);
      ctx.lineTo(W / 2 + 26, ufoY + 42);
      ctx.lineTo(W / 2 + 86, pearlY + 240);
      ctx.lineTo(W / 2 - 86, pearlY + 240);
      ctx.closePath();
      ctx.fill();
    }

    // Snowman puts on Superman cape at t = 4.15s and blasts upward!
    const capeOn = t >= 4.15;
    const chaseLift = t > 5.2 ? Math.pow(t - 5.2, 2) * 440 : 0;
    S.drawSprite(ctx, 'player_snowman', 70, H - 140 - chaseLift, 54, 70, {
      time: state.time,
      cape: capeOn
    });
    if (t >= 4.15 && t < 5.3) {
      S.drawLabel(ctx, '唰！披上超人披风！', 110, H - 155, '#ffd166', 13);
    }

    if (t >= 0.15) {
      const line = t < 4.15 ? C.get('intro_launch_2') : C.get('intro_launch_3');
      drawDialogBox(line, 58);
    }
  }

  function drawEndingWin() {
    const t = state.phaseTime;
    const S = global.SpriteBank;
    const C = global.CopyStore;
    const isHiddenZZ = isHiddenZhengzhouEnding();
    const bgId = isHiddenZZ ? 'bg_zhengzhou' : 'bg_shanghai';

    // Target landing spot for Oriental Pearl (aligned with the reserved gap in each 9:16 night illustration)
    const pearlCx = isHiddenZZ ? W * 0.37 : W * 0.43;
    const pearlBaseY = isHiddenZZ ? H * 0.805 : H * 0.77;
    const pearlW = 108;
    const pearlH = isHiddenZZ ? 242 : 250;

    // Fade in full 9:16 destination night scene (with 16px overscan so slam shake never shows black edges)!
    const cityProgress = Math.min(1, Math.max(0, (t - 1.8) / 1.35));
    const ease = 1 - Math.pow(1 - cityProgress, 3);
    if (cityProgress > 0) {
      if (S.hasImage(bgId)) {
        ctx.save();
        ctx.globalAlpha = ease;
        const slideY = (1 - ease) * 48;
        S.drawSprite(ctx, bgId, -16, slideY - 16, W + 32, H + 32, { time: state.time });
        ctx.restore();
      } else {
        const cityY = H - ease * 410;
        S.drawSprite(ctx, bgId, -16, cityY, W + 32, 426, { time: state.time });
      }
    }

    if (t < 2.8) {
      // Alien UFO panicking, wobbling, and fleeing upward so player has plenty of time to read its line!
      const fleeY = 148 - t * 62;
      const panicX = W / 2 - 38 + t * 34 + Math.sin(t * 26) * 10;
      S.drawSprite(ctx, 'boss_pearl_clean', W / 2 - 66, 175, 132, 240, { time: state.time });
      S.drawSprite(ctx, 'enemy_ufo', panicX, fleeY, 76, 44, { time: state.time });
      drawDialogBox(C.get('end_win_1'), 76);
    } else if (t < 5.0) {
      // Snowman princess-carrying Oriental Pearl down toward the target city slot!
      const p = (t - 2.8) / 2.2;
      const carryX = W / 2 + (pearlCx - W / 2) * p;
      const carryY = 140 + p * (pearlBaseY - 120 - 140);
      S.drawSprite(ctx, 'ending_princess_carry', carryX - 96, carryY, 192, 128, { time: state.time });
      drawDialogBox(C.get(isHiddenZZ ? 'end_win_2_zz' : 'end_win_2_sh'), 76);
    } else {
      // Planted upright right in the reserved spot in Zhengzhou (hidden) or Shanghai Lujiazui (normal)!
      const slamT = t - 5.0;
      const slamOffset = slamT < 0.08 ? -26 * (1 - slamT / 0.08) : slamT < 0.28 ? Math.sin(((slamT - 0.08) / 0.2) * Math.PI) * -9 : 0;
      S.drawSprite(ctx, 'boss_pearl_clean', pearlCx - pearlW / 2, pearlBaseY - pearlH + slamOffset, pearlW, pearlH, { time: state.time });
      const snowX = isHiddenZZ ? pearlCx + 52 : pearlCx + 56;
      S.drawSprite(ctx, 'player_snowman', snowX - 24, pearlBaseY - 62, 48, 64, { time: state.time, cape: true });
      // Expanding ground shockwave ring on impact
      if (slamT < 0.55) {
        const ringP = slamT / 0.55;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 224, 130, ${(1 - ringP) * 0.85})`;
        ctx.lineWidth = 4 * (1 - ringP * 0.6);
        ctx.beginPath();
        ctx.ellipse(pearlCx, pearlBaseY, 26 + ringP * 92, 8 + ringP * 20, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (t < 6.0) {
        S.drawLabel(ctx, isHiddenZZ ? '轰隆！稳稳插在郑州！' : '轰隆！完美归位陆家嘴！', pearlCx, pearlBaseY - pearlH - 18, '#ffd166', 14);
      }
    }

    // Impact dust particles
    if (state.particles.length) {
      ctx.save();
      for (const pt of state.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Confetti
    for (const cf of state.confetti) {
      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.fillStyle = cf.color;
      ctx.fillRect(-cf.size / 2, -cf.size / 2, cf.size, cf.size * 0.6);
      ctx.restore();
    }
  }

  function drawDialogBox(text, y) {
    const lines = String(text || '').split('\n').filter((ln) => ln.length > 0);
    const boxH = lines.length > 1 ? 62 : 54;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 34, 0.86)';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(18, y, W - 36, boxH, 14);
    ctx.fill();
    ctx.stroke();
    if (lines.length <= 1) {
      global.SpriteBank.drawLabel(ctx, lines[0] || '', W / 2, y + boxH / 2, '#ffffff', 14);
    } else {
      const lineH = 21;
      const startY = y + boxH / 2 - ((lines.length - 1) * lineH) / 2;
      lines.forEach((ln, idx) => {
        global.SpriteBank.drawLabel(ctx, ln, W / 2, startY + idx * lineH, '#ffffff', 14);
      });
    }
    ctx.restore();
  }

  function drawGameplay() {
    const S = global.SpriteBank;
    const p = state.player;

    // Dual gates
    const C = global.CopyStore;
    for (const g of state.gates) {
      ctx.save();
      if (g.used) ctx.globalAlpha = 0.32;
      const gSprite =
        g.type === 'qiuku'
          ? 'gate_qiuku'
          : g.type === 'coin'
            ? 'gate_coin'
            : g.type === 'lujiazui'
              ? 'gate_lujiazui'
              : 'prop_fulushou';
      if (S.hasImage(gSprite)) {
        // Subtle glowing gate card behind real landmark cutout + crisp bottom label
        ctx.fillStyle = 'rgba(12, 22, 52, 0.56)';
        ctx.strokeStyle = g.side === 'left' ? 'rgba(56, 232, 255, 0.78)' : 'rgba(255, 209, 102, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(g.x - g.w / 2, g.y - g.h / 2 - 14, g.w, g.h + 26, 14);
        ctx.fill();
        ctx.stroke();
        S.drawSprite(ctx, gSprite, g.x - g.w / 2 + 8, g.y - g.h / 2 - 10, g.w - 16, g.h - 4, { time: state.time });
        const labelKey =
          g.type === 'qiuku'
            ? 'gate_left_label'
            : g.type === 'coin'
              ? 'gate_right_label'
              : g.type === 'lujiazui'
                ? 'gate2_left_label'
                : 'gate2_right_label';
        S.drawLabel(ctx, C.get(labelKey), g.x, g.y + g.h / 2 + 1, '#ffd166', 12);
      } else {
        S.drawSprite(ctx, gSprite, g.x - g.w / 2, g.y - g.h / 2, g.w, g.h, {
          time: state.time,
          label: g.type === 'fulushou_gate' ? '福禄寿三件套' : undefined
        });
      }
      ctx.restore();
    }

    // Boss laser warning / beam
    if (state.boss && state.boss.laserState !== 'idle') {
      const b = state.boss;
      if (b.laserState === 'warn') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 59, 92, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(b.laserX, b.y + 80);
        ctx.lineTo(b.laserX, H);
        ctx.stroke();
        ctx.restore();
      } else if (b.laserState === 'fire') {
        ctx.fillStyle = 'rgba(199, 125, 255, 0.85)';
        ctx.fillRect(b.laserX - 24, b.y + 80, 48, H - b.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(b.laserX - 10, b.y + 80, 20, H - b.y);
      }
    }

    // Boss
    if (state.boss) {
      const b = state.boss;
      S.drawSprite(ctx, 'boss_pearl_alien', b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, {
        time: state.time,
        flash: b.flash > 0
      });
    }

    // Enemies
    for (const e of state.enemies) {
      S.drawSprite(ctx, e.type === 'drone' ? 'enemy_drone' : 'enemy_ufo', e.x - e.w / 2, e.y - e.h / 2, e.w, e.h, {
        time: state.time,
        flash: e.flash > 0
      });
    }

    // Pickups
    for (const pk of state.pickups) {
      const spriteId = pk.type === 'canton' ? 'prop_canton_tower' : 'prop_cctv_thruster';
      const bob = Math.sin(state.time * 6) * 4;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 40, 0, Math.PI * 2);
      ctx.stroke();
      S.drawSprite(ctx, spriteId, pk.x - pk.w / 2, pk.y - pk.h / 2 + bob, pk.w, pk.h, { time: state.time });
      ctx.restore();
    }

    // Armstrong Cannon Ultimate (Guangxi New Media Center!)
    if (state.cannon) {
      const c = state.cannon;
      const cx = p.x;
      const cy = p.y - 68;
      if (c.state === 'fire') {
        // Blinding white-cyan vertical beam
        ctx.save();
        ctx.fillStyle = 'rgba(56, 232, 255, 0.45)';
        ctx.fillRect(cx - 82, 0, 164, cy);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.fillRect(cx - 52, 0, 104, cy);
        ctx.restore();
      } else {
        // Charge glow
        const r = 24 + (1 - c.timer) * 42;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.arc(cx, cy - 35, r, 0, Math.PI * 2);
        ctx.fill();
      }
      S.drawSprite(ctx, 'prop_guangxi_cannon', cx - 58, cy - 46, 116, 92, { time: state.time });
    }

    // Player bullets (Snowballs / Peaches / Reflected Homerun Orbs / SWFC Bottle Opener)
    for (const b of state.playerBullets) {
      if (b.kind === 'opener') {
        S.drawSprite(ctx, 'prop_lujiazui_opener', b.x - 28, b.y - 68, 56, 136, { time: state.time });
      } else if (b.kind === 'homerun') {
        ctx.fillStyle = '#38e8ff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        S.drawSprite(ctx, b.kind === 'peach' ? 'bullet_peach' : 'bullet_snowball', b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
    }

    // Enemy bullets
    for (const b of state.enemyBullets) {
      if (b.reflectable) {
        // Big glowing purple reflectable orb (begging to be hit by Guangzhou Tower!)
        ctx.save();
        ctx.fillStyle = '#c77dff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        S.drawLabel(ctx, '弹', b.x, b.y, '#ffffff', 11);
        ctx.restore();
      } else {
        ctx.fillStyle = '#ff4d6d';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player + Fulushou 3 orbiting wingmen + Guangzhou Tower bat
    if (p) {
      // CCTV Big Pants supersonic wind streaks across the whole viewport!
      if (p.cctvTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.35)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 14; i++) {
          const sx = ((i * 73 + Math.floor(state.time * 12) * 19) % (W - 20)) + 10;
          const sy = ((state.time * 1150 + i * 97) % (H + 140)) - 100;
          const slen = 48 + (i % 4) * 22;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + slen);
          ctx.stroke();
        }
        ctx.restore();

        // Cyan supersonic afterimage trail
        for (const af of p.afterimages) {
          const alpha = Math.max(0, (af.life / af.maxLife) * 0.38);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(af.x, af.y);
          ctx.rotate(af.tilt);
          ctx.fillStyle = '#38e8ff';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.w * 0.48, p.h * 0.48, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Fulushou 3 orbiting wingmen (sliced real-photo 福 / 禄 / 寿 gods!)
      if (p.fulushouTimer > 0) {
        const wingIds = ['prop_fulushou_fu', 'prop_fulushou_lu', 'prop_fulushou_shou'];
        const labels = ['福', '禄', '寿'];
        for (let k = 0; k < 3; k++) {
          const ang = state.time * 3.2 + (k * Math.PI * 2) / 3;
          const ox = p.x + Math.cos(ang) * 62;
          const oy = p.y + Math.sin(ang) * 46;
          const spId = S.hasImage(wingIds[k]) ? wingIds[k] : 'prop_fulushou';
          ctx.save();
          ctx.fillStyle = 'rgba(255, 209, 102, 0.24)';
          ctx.beginPath();
          ctx.arc(ox, oy, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          S.drawSprite(ctx, spId, ox - 20, oy - 36, 40, 72, { time: state.time, label: labels[k] });
        }
      }

      // Shield ring
      if (p.shield > 0) {
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 40, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Shanghai Tower spinning egg-whisk vortex ahead of Snowman!
      if (p.whiskTimer > 0) {
        S.drawSprite(ctx, 'prop_lujiazui_whisk', p.x - 62, p.y - 148, 124, 124, { time: state.time });
      }

      // Jin Mao Tower "Syringe" heal-jab pop beside Snowman during first 2.2s of Lujiazui Trio!
      if (p.lujiazuiTimer > 6.8 && S.hasImage('prop_lujiazui_jinmao')) {
        const jabPhase = (9.0 - p.lujiazuiTimer) / 2.2;
        const jabOffset = Math.sin(Math.min(1, jabPhase * 2.5) * Math.PI) * 14;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (p.lujiazuiTimer - 6.8) * 2.2);
        ctx.translate(p.x + 48 - jabOffset, p.y - 12);
        ctx.rotate(-0.42);
        S.drawSprite(ctx, 'prop_lujiazui_jinmao', -18, -56, 36, 112, { time: state.time });
        ctx.restore();
        S.drawLabel(ctx, '💉 +2❤️ 超频!', p.x + 56, p.y - 46 - jabPhase * 18, '#72efdd', 12);
      }

      // Snowman + CCTV thruster (tilts dynamically with inertial drift!)
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.tiltAngle || 0);

      // CCTV "Big Pants" twin-jet thruster + supersonic shock-cone strapped behind Snowman!
      if (p.cctvTimer > 0) {
        // Mach shock-cone glow ahead of Snowman
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.88)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, -10, 44 + Math.sin(state.time * 24) * 3, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.restore();

        // Twin blazing jet cones under Big Pants legs
        const flameLen = 28 + Math.sin(state.time * 42) * 10;
        for (const lx of [-21, 21]) {
          ctx.fillStyle = 'rgba(56, 232, 255, 0.88)';
          ctx.beginPath();
          ctx.moveTo(lx - 10, 38);
          ctx.lineTo(lx + 10, 38);
          ctx.lineTo(lx, 38 + flameLen + 14);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(lx - 5, 38);
          ctx.lineTo(lx + 5, 38);
          ctx.lineTo(lx, 38 + flameLen);
          ctx.closePath();
          ctx.fill();
        }

        S.drawSprite(ctx, 'prop_cctv_thruster', -38, -32, 76, 84, {
          time: state.time,
          firing: true
        });
      }

      if (p.invuln > 0 && Math.floor(state.time * 16) % 2 === 0) {
        ctx.globalAlpha = 0.4;
      }
      S.drawSprite(ctx, 'player_snowman', -p.w / 2, -p.h / 2, p.w, p.h, { time: state.time, cape: true });
      ctx.restore();

      // Guangzhou Tower Baseball Bat!
      if (p.cantonTimer > 0) {
        const swingProg = p.swingAnim > 0 ? 1 - p.swingAnim / 0.28 : 0;
        const rot = p.swingAnim > 0 ? -1.45 + swingProg * 2.9 : -1.15 + Math.sin(state.time * 8) * 0.1;

        if (p.swingAnim > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 232, 255, 0.7)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(p.x, p.y - 24, 96, -Math.PI * 0.92, -Math.PI * 0.08);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(p.x + 16, p.y - 6);
        ctx.rotate(rot);
        S.drawSprite(ctx, 'prop_canton_tower', -18, -126, 36, 130, { time: state.time });
        ctx.restore();
      }
    }

    // Particles
    if (state.particles.length) {
      ctx.save();
      for (const pt of state.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawHUD();
  }

  function drawHUD() {
    const p = state.player;
    const S = global.SpriteBank;

    // Top-left HP & score
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 34, 0.72)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 210, 52, 12);
    ctx.fill();

    let hearts = '';
    for (let i = 0; i < p.maxHp; i++) hearts += i < p.hp ? '❤️' : '🤍';
    if (p.shield > 0) hearts += ' 🛡️'.repeat(p.shield);
    ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hearts, 20, 30);
    ctx.fillStyle = '#ffd166';
    const noHitTag = state.damageTaken === 0 ? ' · ✨无伤' : '';
    ctx.fillText(`得分 ${state.score}  |  本垒打 ${state.homeruns}${noHitTag}`, 20, 50);
    ctx.restore();

    // Active buff chips
    let buffY = 74;
    if (p.cantonTimer > 0) {
      S.drawLabel(ctx, `🗼 广州塔弹反 ${p.cantonTimer.toFixed(1)}s`, 84, buffY, '#38e8ff', 12);
      buffY += 18;
    }
    if (p.fulushouTimer > 0) {
      S.drawLabel(ctx, `🍑 福禄寿(寿桃) ${p.fulushouTimer.toFixed(1)}s`, 88, buffY, '#ff8fab', 12);
      buffY += 18;
    }
    if (p.lujiazuiTimer > 0) {
      S.drawLabel(ctx, `🏙️ 陆家嘴三件套 ${p.lujiazuiTimer.toFixed(1)}s`, 92, buffY, '#72efdd', 12);
      buffY += 18;
    }
    if (p.cctvTimer > 0) {
      S.drawLabel(ctx, `🚀 大裤衩超音速(高惯性!) ${p.cctvTimer.toFixed(1)}s`, 114, buffY, '#38e8ff', 12);
    }

    // Ascent progress bar or Boss HP bar
    if (state.mode === 'ASCENT') {
      const pct = Math.min(1, state.ascentTime / state.ascentDuration);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(10, H - 18, W - 20, 6);
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(10, H - 18, (W - 20) * pct, 6);
    } else if (state.mode === 'BOSS' && state.boss) {
      const b = state.boss;
      const pct = Math.max(0, b.hp / b.maxHp);
      ctx.fillStyle = 'rgba(10, 15, 34, 0.8)';
      ctx.beginPath();
      ctx.roundRect(16, 68, W - 32, 24, 8);
      ctx.fill();
      ctx.fillStyle = b.phase === 3 ? '#ff3b5c' : b.phase === 2 ? '#c77dff' : '#ff7b47';
      ctx.beginPath();
      ctx.roundRect(20, 72, (W - 40) * pct, 16, 6);
      ctx.fill();
      S.drawLabel(ctx, `星际东方明珠 P${b.phase}/3`, W / 2, 80, '#ffffff', 11);
    }

    // Support Banner
    if (state.banner) {
      const bn = state.banner;
      const alpha = Math.min(1, bn.timer * 2, (bn.maxTimer - bn.timer) * 4 + 0.1);
      const hasSub = Boolean(bn.sub && bn.sub.trim());
      const boxH = hasSub ? 54 : 38;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(14, 22, 48, 0.9)';
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(16, 102, W - 32, boxH, 12);
      ctx.fill();
      ctx.stroke();
      if (hasSub) {
        S.drawLabel(ctx, bn.title, W / 2, 120, '#ffd166', 14);
        S.drawLabel(ctx, bn.sub, W / 2, 141, '#ffffff', 12);
      } else {
        S.drawLabel(ctx, bn.title, W / 2, 102 + boxH / 2, '#ffd166', 14);
      }
      ctx.restore();
    }

    // Right-to-left scrolling danmaku layer is drawn in render() so it works in Intro/Gameplay/Ending!
  }

  function drawDanmakuLayer() {
    if (danmakuCanvas && dCtx !== ctx) {
      dCtx.clearRect(0, 0, W, H);
    }
    if (!state.danmaku.length) return;
    dCtx.save();
    dCtx.globalAlpha = 0.94;
    dCtx.textAlign = 'left';
    dCtx.textBaseline = 'middle';
    for (const d of state.danmaku) {
      dCtx.font = `700 ${d.size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      dCtx.lineWidth = 3.5;
      dCtx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
      dCtx.strokeText(d.text, d.x, d.y);
      dCtx.fillStyle = d.color;
      dCtx.fillText(d.text, d.x, d.y);
    }
    dCtx.restore();
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    drawBackground();

    if (state.mode === 'TITLE') {
      global.SpriteBank.drawSprite(ctx, 'boss_pearl_clean', W / 2 - 58, H - 300, 116, 230, { time: state.time });
      global.SpriteBank.drawSprite(ctx, 'player_snowman', 72, H - 150, 52, 68, { time: state.time, cape: true });
    } else if (state.mode === 'INTRO') {
      drawIntro();
    } else if (state.mode === 'INTRO_LAUNCH') {
      drawLaunchCutscene();
    } else if (state.mode === 'ASCENT' || state.mode === 'BOSS') {
      drawGameplay();
    } else if (state.mode === 'ENDING_WIN') {
      drawEndingWin();
    } else if (state.mode === 'ENDING_LOSE') {
      drawGameplay();
    }

    ctx.restore();
    drawDanmakuLayer();
  }

  // --- Event Listeners ---
  function getCanvasPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    global.SoundFX.unlock();
    if (state.mode === 'INTRO') {
      advanceComicPanel();
      return;
    }
    if (state.mode === 'INTRO_LAUNCH') {
      finishIntro();
      return;
    }
    // Ignore secondary fingers so multi-touch never steals or drops primary drag
    if (pointer.active && pointer.id !== e.pointerId) return;
    const pos = getCanvasPos(e.clientX, e.clientY);
    pointer.active = true;
    pointer.id = e.pointerId;
    pointer.lastX = pos.x;
    pointer.lastY = pos.y;
    if (state.player) {
      pointer.targetX = state.player.x;
      pointer.targetY = state.player.y;
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_err) {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointer.active || e.pointerId !== pointer.id || !state.player) return;
    if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') return;
    const pos = getCanvasPos(e.clientX, e.clientY);
    const dragMult = state.player.cctvTimer > 0 ? 1.55 : 1.0;
    pointer.targetX = Math.max(28, Math.min(W - 28, pointer.targetX + (pos.x - pointer.lastX) * dragMult));
    pointer.targetY = Math.max(90, Math.min(H - 56, pointer.targetY + (pos.y - pointer.lastY) * dragMult));
    pointer.lastX = pos.x;
    pointer.lastY = pos.y;
  });

  function releasePointer(e) {
    if (pointer.id !== null && e.pointerId !== pointer.id) return;
    pointer.active = false;
    pointer.id = null;
  }
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);

  // Prevent iOS Safari / WeChat rubber-band pull-down scrolling on stage
  if (stageWrap) {
    stageWrap.addEventListener('touchmove', (e) => {
      e.preventDefault();
    }, { passive: false });
  }

  window.addEventListener('blur', clearInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInputs();
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'KeyJ') {
      if (state.mode === 'INTRO') {
        e.preventDefault();
        advanceComicPanel();
      } else if (state.mode === 'INTRO_LAUNCH') {
        e.preventDefault();
        finishIntro();
      } else if (state.mode === 'ASCENT' || state.mode === 'BOSS') {
        e.preventDefault();
        triggerSwing();
      }
    } else if (e.code === 'KeyK') {
      triggerUlt();
    } else if (e.code === 'Enter') {
      if (state.mode === 'TITLE') startPlay();
      else if (state.mode === 'INTRO') advanceComicPanel();
      else if (state.mode === 'INTRO_LAUNCH') finishIntro();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  btnStart.addEventListener('click', startPlay);
  btnRetry.addEventListener('click', startPlay);
  btnSkip.addEventListener('click', () => {
    global.SoundFX.unlock();
    if (state.mode === 'INTRO') {
      advanceComicPanel();
    } else if (state.mode === 'INTRO_LAUNCH') {
      finishIntro();
    }
  });
  btnUlt.addEventListener('click', triggerUlt);

  btnMute.addEventListener('click', () => {
    const next = !global.SoundFX.isMuted();
    global.SoundFX.setMuted(next);
    btnMute.textContent = next ? '🔇' : '🔊';
  });

  btnDebugToggle.addEventListener('click', () => {
    if (!IS_DEBUG) return;
    debugBar.classList.toggle('hidden');
  });

  debugBar.addEventListener('click', (e) => {
    if (!IS_DEBUG) return;
    const action = e.target.getAttribute('data-debug');
    if (!action) return;
    if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') {
      startPlay();
      finishIntro();
    }
    if (action === 'canton') spawnPickup('canton', state.player.x, 120);
    if (action === 'gates2') spawnTrioGates();
    if (action === 'cctv') spawnPickup('cctv', state.player.x, 120);
    if (action === 'ult') {
      state.player.ultCharge = 100;
      triggerUlt();
    }
    if (action === 'boss') {
      state.endingOverride = null;
      enterBossPhase();
    }
    if (action === 'win_zz') {
      state.endingOverride = 'zhengzhou';
      startVictory();
    }
    if (action === 'win_sh') {
      state.endingOverride = 'shanghai';
      startVictory();
    }
  });

  // Main loop
  let lastTs = null;
  function loop(ts) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.max(0, Math.min(0.05, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Boot immediately with bundled defaults so slow networks never stall first paint
  global.SpriteBank.preloadSprites();
  resetGame();
  applyCopyToDOM();
  requestAnimationFrame(loop);
  global.CopyStore.load().then(() => {
    applyCopyToDOM();
  });
})(window);
