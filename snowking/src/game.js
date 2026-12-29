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
  const overlayPause = document.getElementById('overlay-pause');
  const overlayEnd = document.getElementById('overlay-end');
  const btnStart = document.getElementById('btn-start');
  const btnRetry = document.getElementById('btn-retry');
  const btnSkip = document.getElementById('btn-skip');
  const btnPause = document.getElementById('btn-pause');
  const pauseBadge = document.getElementById('pause-badge');
  const pauseTitle = document.getElementById('pause-title');
  const btnUltSide = document.getElementById('btn-ult-side');
  const btnTilt = document.getElementById('btn-tilt');
  const btnTiltRecal = document.getElementById('btn-tilt-recal');
  const btnPauseMute = document.getElementById('btn-pause-mute');
  const btnResume = document.getElementById('btn-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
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

  // Input state (Keyboard + Pointer + Mobile Tilt)
  const keys = {};
  const pointer = { active: false, id: null, lastX: 0, lastY: 0, targetX: W / 2, targetY: H - 140 };
  const tilt = {
    enabled: false,
    supported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
    needsPermission:
      typeof window !== 'undefined' &&
      typeof window.DeviceOrientationEvent !== 'undefined' &&
      typeof window.DeviceOrientationEvent.requestPermission === 'function',
    userDisabled: false,
    hasData: false,
    baseGamma: null,
    baseBeta: null,
    lastValidGamma: 0,
    dx: 0,
    dy: 0,
    listening: false
  };

  function clearInputs() {
    for (const k of Object.keys(keys)) keys[k] = false;
    pointer.active = false;
    pointer.id = null;
    tilt.dx = 0;
    tilt.dy = 0;
  }

  // Entity caps to keep mobile Canvas smooth during peak chaos
  const MAX_PARTICLES = 240;
  const MAX_ENEMY_BULLETS = 260;
  const MAX_PLAYER_BULLETS = 220;
  const MAX_DANMAKU = 28;
  const MAX_DANMAKU_QUEUE = 36;
  const MAX_FLOAT_TEXTS = 28;

  // Game state
  const state = {
    mode: 'TITLE', // TITLE | INTRO | INTRO_LAUNCH | ASCENT | BOSS | ENDING_WIN | ENDING_LOSE
    time: 0,
    phaseTime: 0,
    comicPanel: 1,
    comicPanelAge: 0,
    ascentTime: 0,
    ascentDuration: 104, // + ~20s mid-stage mini-boss pause => ~124s ascent + ~95s Boss = ~3m40s pure combat
    score: 0,
    scoreMult: 1,
    pickedGate1: null, // 'qiuku' | 'coin' | null
    pickedTrio: null, // 'lujiazui' | 'fulushou' | null
    damageTaken: 0, // 0 = 无伤
    endingOverride: null, // debug preview override: 'zhengzhou' | 'shanghai' | null
    homeruns: 0,
    grazeCount: 0,
    parryStreak: 0,
    parryStreakTimer: 0,
    enemiesDefeated: 0,
    hitstop: 0,
    shake: 0,
    whiteFlash: 0,
    bossDeathTimer: 0,
    banner: null, // { title, sub, timer, maxTimer }
    bannerQueue: [], // queued banners so newer toasts never overwrite active ones
    danmaku: [], // active right-to-left scrolling comments
    danmakuQueue: [], // staggered pending comments { text, color, size, delay }
    danmakuBags: {}, // non-repeating shuffle bags per prefix so repeated props always show fresh comments
    propCounts: {}, // occurrence counter per landmark prop for fresh repeat danmaku
    particles: [],
    floatTexts: [],
    shockwaves: [],
    confetti: [],
    player: null,
    playerBullets: [],
    enemyBullets: [],
    enemies: [],
    pickups: [],
    gates: [],
    miniBoss: null,
    boss: null,
    cannon: null, // { state: 'charge'|'fire', timer }
    kissEvent: null, // Chongqing Flying Kiss two-arm clamp sequence { phase, timer, kissed, targetX, targetY, isRepeat }
    scriptFlags: {},
    spawnTimer: 0,
    endCardShown: false,
    paused: false
  };

  function resetGame() {
    state.paused = false;
    state.time = 0;
    state.phaseTime = 0;
    state.comicPanel = 1;
    state.comicPanelAge = 0;
    state.ascentTime = 0;
    state.score = 0;
    state.scoreMult = 1;
    state.pickedGate1 = null;
    state.pickedTrio = null;
    state.damageTaken = 0;
    state.endingOverride = null;
    state.homeruns = 0;
    state.grazeCount = 0;
    state.parryStreak = 0;
    state.parryStreakTimer = 0;
    state.enemiesDefeated = 0;
    state.hitstop = 0;
    state.shake = 0;
    state.whiteFlash = 0;
    state.bossDeathTimer = 0;
    state.banner = null;
    state.bannerQueue = [];
    state.danmaku = [];
    state.danmakuQueue = [];
    state.danmakuBags = {};
    state.propCounts = {};
    state.particles = [];
    state.floatTexts = [];
    state.shockwaves = [];
    state.confetti = [];
    state.playerBullets = [];
    state.enemyBullets = [];
    state.enemies = [];
    state.pickups = [];
    state.gates = [];
    state.miniBoss = null;
    state.boss = null;
    state.cannon = null;
    state.kissEvent = null;
    state.scriptFlags = {};
    state.spawnTimer = 0.8;
    state.endCardShown = false;
    clearInputs();
    pointer.targetX = W / 2;
    pointer.targetY = H - 140;

    state.player = {
      x: W / 2,
      y: H - 140,
      vx: 0,
      vy: 0,
      smoothVx: 0,
      smoothVy: 0,
      tiltAngle: 0,
      afterimages: [],
      w: 48,
      h: 64,
      speed: 310,
      hp: 5,
      maxHp: 5,
      shield: 0,
      maxShield: 2,
      invuln: 0,
      fireLevel: 1,
      fireCd: 0,
      cantonTimer: 0,
      swingAnim: 0,
      swingAutoCd: 0,
      swingManualCd: 0,
      fulushouTimer: 0,
      fuBlockCd: 0,
      luPulseCd: 0,
      shouHitCd: 0,
      lujiazuiTimer: 0,
      whiskTimer: 0,
      cctvTimer: 0,
      sonicActive: false,
      qiukuSlipTimer: 0,
      qiukuSlipCd: 0,
      qiukuSlipSlippedAny: false,
      qiukuAfterimageCd: 0,
      ultCharge: 0 // 0..100
    };
  }

  function applyCopyToDOM() {
    const C = global.CopyStore;
    document.title = C.get('ui_title');
    const titleEl = document.getElementById('text-title');
    if (titleEl) titleEl.textContent = C.get('ui_title');
    const subEl = document.getElementById('text-subtitle');
    if (subEl) subEl.textContent = C.get('ui_subtitle');
    btnStart.textContent = C.get('ui_start_btn');
    const tipMobileEl = document.getElementById('text-tip-mobile');
    if (tipMobileEl) tipMobileEl.textContent = C.get('ui_tip_mobile');
    const tipPcEl = document.getElementById('text-tip-pc');
    if (tipPcEl) tipPcEl.textContent = C.get('ui_tip_pc');
    const labelUltEl = document.getElementById('label-ult');
    if (labelUltEl) labelUltEl.textContent = C.get('ui_btn_ult');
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

  function drawFromDanmakuBag(prefix, count) {
    const C = global.CopyStore;
    const pool = C.getList(prefix);
    if (!pool.length) return [];
    const want = Math.min(count || pool.length, pool.length);
    const out = [];
    for (let i = 0; i < want; i++) {
      if (!state.danmakuBags[prefix] || state.danmakuBags[prefix].length === 0) {
        state.danmakuBags[prefix] = shuffleArray(pool);
      }
      const next = state.danmakuBags[prefix].pop();
      if (next && !out.includes(next)) {
        out.push(next);
      }
    }
    return out;
  }

  function spawnDanmakuWave(prefix, opts = {}) {
    const C = global.CopyStore;
    const mainList = opts.useBag
      ? drawFromDanmakuBag(prefix, opts.count)
      : shuffleArray(C.getList(prefix)).slice(0, Math.min(opts.count || 99, C.getList(prefix).length));
    const lines = mainList.slice();

    const hypeCount = opts.hype || 0;
    if (hypeCount > 0) {
      const hypes = drawFromDanmakuBag('dm_hype_', hypeCount);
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

  function spawnPropDanmaku(propKey, firstPrefix, repeatPrefix, opts = {}) {
    const n = (state.propCounts[propKey] || 0) + 1;
    state.propCounts[propKey] = n;
    if (n === 1) {
      spawnDanmakuWave(firstPrefix, { ...opts, useBag: true });
    } else {
      spawnDanmakuWave(repeatPrefix, {
        ...opts,
        count: opts.repeatCount || 4,
        hype: opts.repeatHype != null ? opts.repeatHype : 1,
        useBag: true
      });
    }
    return n;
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

  function pushFloatText(x, y, text, color = '#ffd166', size = 14) {
    if (state.floatTexts.length >= MAX_FLOAT_TEXTS) state.floatTexts.shift();
    state.floatTexts.push({
      x: Math.max(36, Math.min(W - 36, x)),
      y,
      vy: -56,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95
    });
  }

  function pushShockwave(x, y, maxR, color = '#38e8ff', duration = 0.42) {
    state.shockwaves.push({
      x,
      y,
      r: 12,
      maxR,
      color,
      life: duration,
      maxLife: duration
    });
  }

  function addUltCharge(amount) {
    const p = state.player;
    if (!p || amount <= 0 || state.cannon) return;
    const mult = state.pickedGate1 === 'coin' ? 1.25 : state.pickedGate1 === 'qiuku' ? 1.2 : 1.0;
    p.ultCharge = Math.min(100, p.ultCharge + amount * mult);
  }

  let iteratingEnemyBullets = false;
  function clearNormalEnemyBullets(cx, cy, radius, color = '#ffd166', scoreEach = 25) {
    let cleared = 0;
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const eb = state.enemyBullets[i];
      if (!eb || eb._dead || eb.reflectable) continue;
      if (radius === Infinity || Math.hypot(eb.x - cx, eb.y - cy) <= radius) {
        spawnParticles(eb.x, eb.y, color, 4, 95);
        if (iteratingEnemyBullets) {
          eb._dead = true;
        } else {
          state.enemyBullets.splice(i, 1);
        }
        cleared++;
      }
    }
    if (cleared > 0 && scoreEach > 0) {
      state.score += Math.round(cleared * scoreEach * state.scoreMult);
    }
    return cleared;
  }

  function spawnPickup(type, x = 80 + Math.random() * (W - 160), y = -40) {
    const dims = {
      canton: { w: 48, h: 78, vy: 112 },
      cctv: { w: 64, h: 64, vy: 112 },
      kiss: { w: 78, h: 78, vy: 108 },
      power: { w: 46, h: 46, vy: 92 },
      charge: { w: 36, h: 36, vy: 105 },
      heal: { w: 38, h: 38, vy: 98 }
    };
    const cfg = dims[type] || { w: 48, h: 48, vy: 112 };
    state.pickups.push({
      type, // 'canton' | 'cctv' | 'kiss' | 'power' | 'charge' | 'heal'
      x: Math.max(46, Math.min(W - 46, x)),
      y,
      w: cfg.w,
      h: cfg.h,
      vy: cfg.vy
    });
    const C = global.CopyStore;
    if (type === 'canton') {
      showBanner(C.get('banner_canton_title'), C.get('banner_canton_sub'), 2.4);
    } else if (type === 'cctv') {
      showBanner(C.get('banner_cctv_title'), C.get('banner_cctv_sub'), 2.4);
    } else if (type === 'kiss') {
      showBanner(C.get('banner_kiss_title'), C.get('banner_kiss_sub'), 2.6);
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
    p.fulushouTimer = 11.5;
    p.fuBlockCd = 0;
    p.luPulseCd = 2.2;
    p.shouHitCd = 0;
    p.hp = Math.min(p.maxHp, p.hp + 1);
    p.shield = Math.min(p.maxShield, p.shield + 1);
    const converted = clearNormalEnemyBullets(p.x, p.y, Infinity, '#ffd166', 50);
    pushShockwave(p.x, p.y, 230, '#ffd166', 0.45);
    if (converted > 0) {
      pushFloatText(p.x, p.y - 54, `禄星变金 +${Math.round(converted * 50 * state.scoreMult)}`, '#ffd166', 14);
    }
    global.SoundFX.fulushou();
    showBanner(C.get('banner_fulushou_title'), C.get('banner_fulushou_sub'), 2.6);
    spawnPropDanmaku('fulushou', 'dm_fulushou_', 'dm_fulushou_re_', {
      count: 7,
      repeatCount: 5,
      hype: 2,
      interval: 0.2,
      accentColor: '#ffd166'
    });
  }

  function activateLujiazuiTrio() {
    const p = state.player;
    const C = global.CopyStore;
    // 1. Jin Mao (Syringe): heal +2 HP + 9s overclocked rapid fire
    p.lujiazuiTimer = 9.0;
    p.hp = Math.min(p.maxHp, p.hp + 2);
    p.shield = Math.min(p.maxShield, p.shield + 1);
    // 2. Shanghai Tower (Egg Whisk): 5.5s spinning vortex ahead of player
    p.whiskTimer = 5.5;
    // 3. SWFC (Bottle Opener): giant piercing armor-break projectile!
    const target = state.boss || state.miniBoss;
    const targetX = target ? target.x : p.x;
    const targetY = target ? target.y : 100;
    const ang = Math.atan2(targetY - p.y, targetX - p.x);
    state.playerBullets.push({
      x: p.x,
      y: p.y - 36,
      vx: Math.cos(ang) * 470,
      vy: Math.sin(ang) * 470,
      r: 34,
      damage: 65,
      kind: 'opener'
    });
    pushShockwave(p.x, p.y - 36, 150, '#72efdd', 0.36);
    state.shake = 7;
    global.SoundFX.lujiazui();
    showBanner(C.get('banner_lujiazui_title'), C.get('banner_lujiazui_sub'), 2.8);
    spawnPropDanmaku('lujiazui', 'dm_lujiazui_', 'dm_lujiazui_re_', {
      count: 7,
      repeatCount: 5,
      hype: 2,
      interval: 0.19,
      accentColor: '#72efdd'
    });
  }

  function spawnMiniBoss() {
    if (state.miniBoss) return;
    const C = global.CopyStore;
    state.miniBoss = {
      x: W / 2,
      y: -90,
      targetY: 132,
      w: 156,
      h: 82,
      hp: 420,
      maxHp: 420,
      moveDir: 1,
      age: 0,
      shootCd: 1.2,
      shootFlip: false,
      orbCd: 3.0,
      laserState: 'idle', // idle | warn | fire
      laserTimer: 4.0,
      laserLocked: false,
      laserX1: W * 0.32,
      laserX2: W * 0.68,
      cantonHelped: false,
      vulnerableTimer: 0,
      flash: 0
    };
    state.shake = 7;
    global.SoundFX.setBgmIntensity(1);
    global.SoundFX.minibossAppear();
    showBanner(C.get('banner_miniboss_title'), C.get('banner_miniboss_sub'), 2.8);
    spawnDanmakuWave('dm_miniboss_', { count: 6, hype: 1, interval: 0.22, accentColor: '#ff8fab' });
  }

  function enterBossPhase() {
    state.mode = 'BOSS';
    state.phaseTime = 0;
    state.miniBoss = null;
    state.enemies = [];
    state.enemyBullets = [];
    state.gates = [];
    state.kissEvent = null;
    state.bossDeathTimer = 0;
    state.boss = {
      x: W / 2,
      y: -160,
      targetY: 170,
      w: 164,
      h: 270,
      // 3 independent phase HP bars (P2 +15% -> 635, P3 +30% -> 1020)
      phaseHps: [504, 635, 1020],
      hp: 504,
      maxHp: 504,
      phase: 1,
      moveDir: 1,
      phaseInvuln: 0,
      vulnerableTimer: 0,
      stunTimer: 0,
      p2ParryHits: 0,
      p2Time: 0,
      p2CantonResupplied: false,
      heatPauseTimer: 0,
      shootCd: 1.3,
      shootFlip: false,
      spiralAngle: 0,
      orbCd: 2.6,
      laserState: 'idle', // idle | warn | fire
      laserTimer: 4.0,
      laserLocked: false,
      laserXs: [W / 2],
      p3Cycle: 0,
      p3BurstState: 'idle', // idle | warn | fire
      p3BurstTimer: 0,
      p3BurstCount: 0,
      p3SummonCd: 6.5,
      // Matched 1-per-phase Boss prop drops: P1 CCTV Big Pants -> P2 Canton Tower -> P3 Flying Kiss
      phaseProps: { 1: 'cctv', 2: 'canton', 3: 'kiss' },
      phaseDropped: { 1: false, 2: false, 3: false },
      propDropCd: 0.8,
      flash: 0
    };
    const C = global.CopyStore;
    global.SoundFX.setBgmTempo(1.1);
    global.SoundFX.setBgmIntensity(1);
    showBanner(C.get('boss_appear'), C.get('boss_p1_say'), 3.2);
    spawnDanmakuWave('dm_boss_', { count: 6, hype: 2, interval: 0.22, accentColor: '#ff8fab' });
  }

  function triggerSwing(isManual = false) {
    const p = state.player;
    if (!p || p.cantonTimer <= 0) return;
    if (isManual && p.swingManualCd > 0) return;

    p.swingAnim = 0.28;
    p.swingAutoCd = 0.76;
    if (isManual) p.swingManualCd = 0.28;
    global.SoundFX.swing();

    // Forward upper-arc deflect zone matching the Canton Tower visual sweep
    const hitR = 118;
    let reflectedAny = false;

    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const b = state.enemyBullets[i];
      const dx = b.x - p.x;
      const dy = b.y - (p.y - 28);
      const dist = Math.hypot(dx, dy);
      if (dist <= hitR && b.y <= p.y + 26) {
        if (b.reflectable) {
          state.enemyBullets.splice(i, 1);
          const target = state.boss || state.miniBoss || state.enemies[0] || null;
          const targetX = target ? target.x : W / 2;
          const targetY = target ? target.y : 120;
          const angle = Math.atan2(targetY - b.y, targetX - b.x);
          state.playerBullets.push({
            x: b.x,
            y: b.y,
            vx: Math.cos(angle) * 710,
            vy: Math.sin(angle) * 710,
            r: 19,
            damage: 42,
            kind: 'homerun'
          });
          reflectedAny = true;
          state.homeruns++;
          state.parryStreak++;
          state.parryStreakTimer = 5.0;
          state.score += Math.round(600 * state.scoreMult);
          addUltCharge(20);
          spawnParticles(b.x, b.y, '#38e8ff', 20, 240);
          pushShockwave(b.x, b.y, 96, '#38e8ff', 0.3);
          const streakTag = state.parryStreak >= 2 ? ` ×${state.parryStreak}` : '';
          pushFloatText(b.x, b.y - 16, `本垒打!${streakTag}`, '#38e8ff', 15);
        } else {
          // Clear normal enemy bullets inside the front sweep
          state.enemyBullets.splice(i, 1);
          spawnParticles(b.x, b.y, '#90e0ef', 5, 100);
        }
      }
    }

    // Also bash close enemies in front arc
    for (const e of state.enemies) {
      if (Math.hypot(e.x - p.x, e.y - (p.y - 28)) <= hitR && e.y <= p.y + 24) {
        if (e.shieldHp > 0) {
          e.shieldHp = 0;
          state.shake = Math.max(state.shake, 4.8);
          pushShockwave(e.x, e.y, 68, '#38e8ff', 0.26);
          pushFloatText(e.x, e.y - 16, '破盾!', '#38e8ff', 13);
        }
        e.hp -= 16;
        e.flash = 0.12;
        spawnParticles(e.x, e.y, '#38e8ff', 10, 160);
      }
    }

    if (reflectedAny) {
      state.hitstop = 0.085;
      state.shake = 11;
      global.SoundFX.homerun();
      spawnDanmakuWave('dm_homerun_', { count: 4, hype: 1, interval: 0.16, accentColor: '#38e8ff' });
    }
  }

  function triggerUlt() {
    const p = state.player;
    if (!p || p.ultCharge < 99.5 || state.cannon) return;
    if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') return;
    p.ultCharge = 0;
    state.cannon = { state: 'charge', timer: 1.0, toastFired: false };
    const C = global.CopyStore;
    showBanner(C.get('banner_guangxi_title'), C.get('banner_guangxi_sub'), 2.6);
    spawnPropDanmaku('cannon', 'dm_cannon_', 'dm_cannon_re_', {
      count: 7,
      repeatCount: 4,
      hype: 2,
      interval: 0.17,
      accentColor: '#ffd166'
    });
    global.SoundFX.cannonCharge();
  }

  function damageBoss(amount) {
    const b = state.boss;
    if (!b || b.phaseInvuln > 0 || b.hp <= 0) return false;
    // Clamp strictly to current phase bar so excess ult/burst damage overflows cleanly
    b.hp = Math.max(0, b.hp - amount);
    b.flash = Math.max(b.flash, 0.08);
    return true;
  }

  function triggerFlyingKiss() {
    const isRepeat = (state.propCounts['kiss'] || 0) >= 1;
    state.kissEvent = {
      phase: 'orbit', // 'orbit' (0..1.75s) -> 'clamp' (1.75..2.15s) -> 'kiss' (2.15..3.30s) -> 'exit' (3.30..3.85s)
      timer: 0,
      kissed: false,
      targetX: state.boss ? state.boss.x : state.miniBoss ? state.miniBoss.x : W * 0.5,
      targetY: state.boss ? state.boss.y : state.miniBoss ? state.miniBoss.y : H * 0.42,
      isRepeat
    };
    state.shake = Math.max(state.shake, 5);
    global.SoundFX.flyingKiss();
    // During Ascent (no Boss/Mini-Boss), ensure there is a juicy crowd of aliens on screen
    // so the player immediately sees the 360° orbital herding + kiss squish payoff!
    if (state.mode === 'ASCENT' && !state.boss && !state.miniBoss && state.enemies.length < 5) {
      createEnemy('shield_ufo', W * 0.24, -22, { swayAmp: 22, vy: 92 });
      createEnemy('shield_ufo', W * 0.76, -22, { swayAmp: -22, vy: 92 });
      createEnemy('drone', -16, 170, { swayAmp: 18, vy: 28 });
      createEnemy('drone', W + 16, 170, { swayAmp: -18, vy: 28 });
      createEnemy('ufo', -18, 250, { swayAmp: 24, vy: 22 });
      createEnemy('ufo', W + 18, 250, { swayAmp: -24, vy: 22 });
    }
    spawnPropDanmaku('kiss', 'dm_kiss_', 'dm_kiss_re_', {
      count: 5,
      repeatCount: 3,
      hype: 1,
      repeatHype: 0,
      interval: 0.2,
      accentColor: '#ff8fab'
    });
  }

  function updateKissEvent(dt) {
    const ke = state.kissEvent;
    if (!ke) return;
    ke.timer += dt;

    // Track Boss / Mini-Boss center so the two giant statues orbit & clamp right around Oriental Pearl!
    if (state.boss) {
      ke.targetX += (state.boss.x - ke.targetX) * Math.min(1, dt * 8);
      ke.targetY += (state.boss.y - ke.targetY) * Math.min(1, dt * 8);
    } else if (state.miniBoss) {
      ke.targetX += (state.miniBoss.x - ke.targetX) * Math.min(1, dt * 8);
      ke.targetY += (state.miniBoss.y - ke.targetY) * Math.min(1, dt * 8);
    }

    if (ke.timer < 1.75) {
      ke.phase = 'orbit';
      const u = ke.timer / 1.75;
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const theta = ease * Math.PI * 2;
      const rx = Math.min(142, W * 0.34);
      const fx = ke.targetX + Math.cos(Math.PI - theta) * rx;
      const px = ke.targetX + Math.cos(-theta) * rx;

      // Sweeping orbital arms clear normal enemy bullets across their path
      for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
        const eb = state.enemyBullets[i];
        if (
          !eb.reflectable &&
          (Math.hypot(eb.x - fx, eb.y - ke.targetY) < 92 || Math.hypot(eb.x - px, eb.y - ke.targetY) < 92)
        ) {
          state.enemyBullets.splice(i, 1);
          spawnParticles(eb.x, eb.y, '#ff8fab', 3, 110);
        }
      }

      // Herd all minions forcefully toward the center clamp zone!
      for (const e of state.enemies) {
        const pull = (ke.targetX - e.x) * Math.min(1, dt * 4.2);
        e.x += pull;
        e.baseX += pull;
        if (e.y < ke.targetY + 80) {
          e.y += (ke.targetY - e.y) * Math.min(1, dt * 2.2);
        }
      }

      // Romantic sparkle trail along both orbital arcs
      if (Math.random() < 0.7) {
        pushParticle({
          x: fx + (Math.random() - 0.5) * 20,
          y: ke.targetY + (Math.random() - 0.5) * 50,
          vx: (Math.random() - 0.5) * 60,
          vy: -25 + Math.random() * 50,
          r: 3.5,
          color: '#ff8fab',
          life: 0.35,
          maxLife: 0.35
        });
        pushParticle({
          x: px + (Math.random() - 0.5) * 20,
          y: ke.targetY + (Math.random() - 0.5) * 50,
          vx: (Math.random() - 0.5) * 60,
          vy: -25 + Math.random() * 50,
          r: 3.5,
          color: '#ffd166',
          life: 0.35,
          maxLife: 0.35
        });
      }
    } else if (ke.timer < 2.15) {
      ke.phase = 'clamp';
      // Pull any straggler minions tightly into the middle before kiss impact!
      for (const e of state.enemies) {
        const pull = (ke.targetX - e.x) * Math.min(1, dt * 8);
        e.x += pull;
        e.baseX += pull;
      }
    } else if (ke.timer < 3.3) {
      ke.phase = 'kiss';
      if (!ke.kissed) {
        ke.kissed = true;
        const tx = ke.targetX;
        const ty = ke.targetY;
        const p = state.player;

        // 💥 啵——！Giant pink heart shockwave + screen shake!
        state.shake = 14;
        state.whiteFlash = 0.28;
        pushShockwave(tx, ty, 245, '#ff8fab', 0.55);
        pushShockwave(tx, ty, 170, '#ffd166', 0.42);
        spawnParticles(tx, ty, '#ff8fab', 26, 260);
        spawnParticles(tx, ty, '#ffd166', 14, 210);
        global.SoundFX.kissPulse();

        // Clear ALL remaining normal enemy bullets into pink hearts!
        clearNormalEnemyBullets(tx, ty, Infinity, '#ff8fab', 35);

        // Squish-kill all minions caught on screen!
        for (const e of state.enemies) {
          e.shieldHp = 0;
          e.hp = 0;
          spawnParticles(e.x, e.y, '#ff8fab', 12, 200);
        }

        // Boss / Mini-Boss caught in the middle as a third wheel ("电灯泡社死")!
        if (state.boss && state.boss.y >= state.boss.targetY - 25) {
          const b = state.boss;
          if (damageBoss(125)) {
            b.flash = 0.25;
            b.stunTimer = Math.max(b.stunTimer, 1.8);
            b.laserState = 'idle';
            pushFloatText(b.x, b.y - 54, '😳 电灯泡社死停火 1.8s!', '#ff8fab', 15);
            pushFloatText(b.x, b.y - 26, '💋 爱的夹心暴击 -125!', '#ffd166', 15);
          }
        }
        if (state.miniBoss) {
          const mb = state.miniBoss;
          mb.hp -= 115;
          mb.flash = 0.25;
          mb.vulnerableTimer = Math.max(mb.vulnerableTimer, 2.0);
          mb.laserState = 'idle';
          pushFloatText(mb.x, mb.y - 42, '💋 爱的夹心暴击 -115!', '#ff8fab', 15);
        }

        // Grant +1 pink heart shield (great for no-hit hidden ending runs!)
        if (p) {
          p.shield = Math.min(Math.max(p.maxShield, 3), p.shield + 1);
          pushFloatText(p.x, p.y - 46, '💗 粉红爱心护盾 +1', '#ff8fab', 14);
        }

        // Fire kiss-impact dog-food danmaku!
        if (!ke.isRepeat) {
          spawnDanmakuWave('dm_kiss_boom_', { count: 5, hype: 1, interval: 0.16, accentColor: '#ff8fab', useBag: true });
        } else {
          spawnDanmakuWave('dm_kiss_re_', { count: 4, hype: 1, interval: 0.16, accentColor: '#ff8fab', useBag: true });
        }
      }
    } else if (ke.timer < 3.85) {
      ke.phase = 'exit';
    } else {
      state.kissEvent = null;
    }
  }

  function startVictory() {
    state.mode = 'ENDING_WIN';
    state.phaseTime = 0;
    state.hitstop = 0;
    state.bossDeathTimer = 0;
    state.whiteFlash = 0;
    state.miniBoss = null;
    state.enemyBullets = [];
    state.playerBullets = [];
    state.enemies = [];
    state.pickups = [];
    state.gates = [];
    state.particles = [];
    state.floatTexts = [];
    state.shockwaves = [];
    state.banner = null;
    state.bannerQueue = [];
    state.danmakuQueue = [];
    state.cannon = null;
    state.kissEvent = null;
    state.endCardShown = false;
    state.scriptFlags.winDmFired = false;
    state.scriptFlags.towerPlanted = false;
    clearInputs();
    overlayEnd.classList.add('hidden');
    actionPads.classList.add('hidden');
    btnSkip.classList.add('hidden');
    if (overlayPause) overlayPause.classList.add('hidden');
    state.paused = false;
    syncPauseUI();
    state.shake = 12;
    global.SoundFX.setBgmTempo(1.0);
    global.SoundFX.setBgmIntensity(0);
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
    if (overlayPause) overlayPause.classList.add('hidden');
    state.paused = false;
    syncPauseUI();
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
    if (!p || p.invuln > 0 || state.bossDeathTimer > 0) return;
    if (state.boss && state.boss.phase === 3 && state.boss.hp <= 0) return;
    if (p.shield > 0) {
      p.shield--;
      p.invuln = 1.15;
      state.shake = 7;
      spawnParticles(p.x, p.y, '#ffd166', 16, 160);
      if (state.pickedGate1 === 'qiuku') {
        // Suzhou Qiuku emergency shield cushion (main perk is active Phase Slip)
        clearNormalEnemyBullets(p.x, p.y, 130, '#90e0ef', 25);
        pushShockwave(p.x, p.y, 130, '#90e0ef', 0.36);
        pushFloatText(p.x, p.y - 40, '大秋裤护盾缓冲!', '#90e0ef', 14);
        global.SoundFX.shieldBreak();
      } else {
        pushShockwave(p.x, p.y, 85, '#ffd166', 0.3);
        pushFloatText(p.x, p.y - 36, '护盾格挡!', '#ffd166', 13);
        global.SoundFX.hit();
      }
      pushDanmaku('护盾稳稳挡住了一击！', '#ffd166', 16);
      return;
    }
    p.hp--;
    state.damageTaken++;
    state.parryStreak = 0;
    p.invuln = 1.3;
    state.shake = 9;
    spawnParticles(p.x, p.y, '#ffffff', 16, 180);
    pushFloatText(p.x, p.y - 42, '💔 受伤 -1', '#ff4d6d', 15);
    spawnDanmakuWave('dm_hit_', { count: 3, interval: 0.18, accentColor: '#ff8fab' });
    global.SoundFX.hit();
    if (p.hp <= 0) {
      startLose();
    }
  }

  function startPlay() {
    global.SoundFX.unlock();
    resetGame();
    if (overlayPause) overlayPause.classList.add('hidden');
    overlayTitle.classList.add('hidden');
    overlayEnd.classList.add('hidden');
    state.mode = 'INTRO';
    state.comicPanel = 1; // 1..4 visible panels
    state.comicPanelAge = 0;
    btnSkip.classList.remove('hidden');
    actionPads.classList.add('hidden');
    syncPauseUI();
    global.SoundFX.setBgmTempo(1.0);
    global.SoundFX.setBgmIntensity(0);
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
        global.SoundFX.unlock();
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
    btnSkip.classList.add('hidden');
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
    if (tilt.enabled) {
      recalibrateTilt();
      if (tilt.hasData) {
        showBanner('📱 倾斜操控已开启', '已自动校准握姿，轻抬手机即可拉回！', 1.8);
      }
    }
  }

  // --- Update Loop ---
  function update(dt) {
    if (state.paused) return;
    state.time += dt;
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return;
    }
    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }
    if (state.whiteFlash > 0) {
      state.whiteFlash = Math.max(0, state.whiteFlash - dt * 2.4);
    }
    if (state.parryStreakTimer > 0) {
      state.parryStreakTimer -= dt;
      if (state.parryStreakTimer <= 0) state.parryStreak = 0;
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
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-2.8 * dt);
      ft.life -= dt;
      if (ft.life <= 0) state.floatTexts.splice(i, 1);
    }
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.life -= dt;
      const prog = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = 12 + (sw.maxR - 12) * (1 - Math.pow(1 - prog, 2.2));
      if (sw.life <= 0) state.shockwaves.splice(i, 1);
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

    // Dramatic slow-motion explosion beat right before victory cutscene
    if (state.bossDeathTimer > 0) {
      state.bossDeathTimer -= dt;
      if (state.boss && Math.random() < 0.55) {
        const bx = state.boss.x + (Math.random() - 0.5) * 110;
        const by = state.boss.y + (Math.random() - 0.5) * 180;
        spawnParticles(bx, by, Math.random() < 0.5 ? '#ffd166' : '#ff3b5c', 10, 230);
      }
      if (state.bossDeathTimer <= 0) {
        startVictory();
      }
      return;
    }

    // Sub-step physics & collisions when frame delta > 20ms to prevent high-speed bullet tunneling
    const subSteps = dt > 0.02 ? 2 : 1;
    const stepDt = dt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      if (state.mode !== 'ASCENT' && state.mode !== 'BOSS') break;
      if (state.bossDeathTimer > 0) break;
      state.phaseTime += stepDt;
      updatePlayer(stepDt);
      updateCannon(stepDt);
      updateKissEvent(stepDt);

      if (state.mode === 'ASCENT') {
        updateAscent(stepDt);
        if (state.miniBoss) updateMiniBoss(stepDt);
      } else if (state.mode === 'BOSS') {
        updateBoss(stepDt);
      }
      if ((state.mode !== 'ASCENT' && state.mode !== 'BOSS') || state.bossDeathTimer > 0) break;

      updateEnemies(stepDt);
      updatePickupsAndGates(stepDt);
      updateBullets(stepDt);
    }
    syncActionUI();
  }

  function triggerQiukuSlip(p) {
    if (!p || state.pickedGate1 !== 'qiuku' || p.qiukuSlipCd > 0 || p.qiukuSlipTimer > 0) return false;
    p.qiukuSlipTimer = 0.55;
    p.qiukuSlipCd = 4.5;
    p.qiukuAfterimageCd = 0;
    p.qiukuSlipSlippedAny = false;
    pushShockwave(p.x, p.y, 74, '#90e0ef', 0.32);
    spawnParticles(p.x, p.y, '#90e0ef', 12, 160);
    pushFloatText(p.x, p.y - 38, '🩲 丝滑滑步!', '#90e0ef', 14);
    global.SoundFX.qiukuSlip();
    return true;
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
    let pads = [];
    try {
      pads = navigator.getGamepads ? navigator.getGamepads() : [];
    } catch (_err) {
      pads = [];
    }
    const gp = pads && pads[0];
    if (gp) {
      if (Math.abs(gp.axes[0]) > 0.2) dx += gp.axes[0];
      if (Math.abs(gp.axes[1]) > 0.2) dy += gp.axes[1];
      const b0 = gp.buttons[0] && gp.buttons[0].pressed;
      const b1 = gp.buttons[1] && gp.buttons[1].pressed;
      const b2 = gp.buttons[2] && gp.buttons[2].pressed;
      const b3 = gp.buttons[3] && gp.buttons[3].pressed;
      if (b0 || b1) {
        if (p.cantonTimer > 0 && p.swingManualCd <= 0) triggerSwing(true);
      }
      if (b2 || b3) {
        triggerUlt();
      }
    }

    // Mobile Tilt input (yields to active touch drag or keyboard so both work seamlessly)
    let usingTilt = false;
    if (tilt.enabled && !pointer.active && dx === 0 && dy === 0) {
      dx += tilt.dx;
      dy += tilt.dy;
      usingTilt = tilt.dx !== 0 || tilt.dy !== 0;
    }

    // Inertial flight physics: normal flight has smooth momentum;
    // Suzhou Qiuku increases responsiveness; CCTV Big Pants cranks thrust for rocket drift;
    // Tilt mode uses crisp direct velocity tracking so tilting responds immediately!
    const isQiuku = state.pickedGate1 === 'qiuku';
    const maxSpeed = p.speed * (isCctv ? 1.92 : 1.0);
    const hasDirInput = dx !== 0 || dy !== 0;

    if (pointer.active && !hasDirInput) {
      // Spring-damper toward finger target: responsive normally, lively rocket drift during CCTV!
      const stiffness = isCctv ? 112 : isQiuku ? 90 : 78;
      const damping = isCctv ? 5.6 : isQiuku ? 11.4 : 10.2;
      const ax = (pointer.targetX - p.x) * stiffness - p.vx * damping;
      const ay = (pointer.targetY - p.y) * stiffness - p.vy * damping;
      p.vx += ax * dt;
      p.vy += ay * dt;
      const curSpd = Math.hypot(p.vx, p.vy);
      const cap = maxSpeed * 1.42;
      if (curSpd > cap) {
        p.vx = (p.vx / curSpd) * cap;
        p.vy = (p.vy / curSpd) * cap;
      }
    } else if (usingTilt && !isCctv) {
      const len = Math.max(1, Math.hypot(dx, dy));
      const targetVx = (dx / len) * maxSpeed;
      const targetVy = (dy / len) * maxSpeed;
      const blend = Math.min(1, dt * (isQiuku ? 22 : 18));
      p.vx += (targetVx - p.vx) * blend;
      p.vy += (targetVy - p.vy) * blend;
    } else if (hasDirInput) {
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / len;
      const ny = dy / len;
      const accel = isCctv ? 2150 : isQiuku ? 1620 : 1380;
      const drag = isCctv ? 1.75 : isQiuku ? 4.8 : 4.2;
      p.vx += (nx * accel - p.vx * drag) * dt;
      p.vy += (ny * accel - p.vy * drag) * dt;
      const curSpd = Math.hypot(p.vx, p.vy);
      if (curSpd > maxSpeed) {
        p.vx = (p.vx / curSpd) * maxSpeed;
        p.vy = (p.vy / curSpd) * maxSpeed;
      }
    } else {
      // Coasting inertia when input is released (snappier stop in Tilt mode so leveling the phone halts crisply)
      const coastDrag = isCctv ? 1.7 : tilt.enabled ? 12.0 : isQiuku ? 6.0 : 5.2;
      const factor = Math.exp(-coastDrag * dt);
      p.vx *= factor;
      p.vy *= factor;
      if (Math.abs(p.vx) < 4) p.vx = 0;
      if (Math.abs(p.vy) < 4) p.vy = 0;
    }

    if (!Number.isFinite(p.vx)) p.vx = 0;
    if (!Number.isFinite(p.vy)) p.vy = 0;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      p.x = W / 2;
      p.y = H - 140;
      p.vx = 0;
      p.vy = 0;
    }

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

    // Suzhou Qiuku Phase Slip cooldown & sharp-juke / high-speed dash trigger
    if (p.qiukuSlipTimer > 0) {
      p.qiukuSlipTimer = Math.max(0, p.qiukuSlipTimer - dt);
      p.qiukuAfterimageCd -= dt;
      if (p.qiukuAfterimageCd <= 0 && p.afterimages.length < 10) {
        p.qiukuAfterimageCd = 0.045;
        p.afterimages.push({ x: p.x, y: p.y, tilt: p.tiltAngle, life: 0.24, maxLife: 0.24, color: '#90e0ef' });
      }
    } else if (p.qiukuSlipCd > 0) {
      p.qiukuSlipCd = Math.max(0, p.qiukuSlipCd - dt);
    }

    if (isQiuku && p.qiukuSlipCd <= 0 && p.qiukuSlipTimer <= 0) {
      const curSpd = Math.hypot(p.vx, p.vy);
      const prevSpd = Math.hypot(p.smoothVx, p.smoothVy);
      const dot = curSpd > 10 && prevSpd > 10 ? (p.vx * p.smoothVx + p.vy * p.smoothVy) / (curSpd * prevSpd) : 1;
      const dvMag = Math.hypot(p.vx - p.smoothVx, p.vy - p.smoothVy);
      const isSharpJuke = curSpd >= 210 && prevSpd >= 120 && dot < 0.35;
      const isRapidBurst = curSpd >= 315 && dvMag >= 135;
      if (isSharpJuke || isRapidBurst) {
        triggerQiukuSlip(p);
      }
    }
    const smoothRate = Math.min(1, dt * 8);
    p.smoothVx += (p.vx - p.smoothVx) * smoothRate;
    p.smoothVy += (p.vy - p.smoothVy) * smoothRate;

    // Update supersonic afterimages
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].life -= dt;
      if (p.afterimages[i].life <= 0) p.afterimages.splice(i, 1);
    }

    if (p.invuln > 0) p.invuln -= dt;
    if (p.swingAnim > 0) p.swingAnim -= dt;
    if (p.swingManualCd > 0) p.swingManualCd -= dt;

    // Passive ult drip (blocked while cannon active; faster during CCTV twin-jet boost; scales with Shenyang Coin passive)
    addUltCharge(dt * (isCctv ? 3.4 : 1.15));

    // Fulushou 3 orbiting wingmen with REAL gameplay effects!
    if (p.fulushouTimer > 0) {
      p.fulushouTimer -= dt;
      if (p.fuBlockCd > 0) p.fuBlockCd -= dt;
      if (p.luPulseCd > 0) p.luPulseCd -= dt;
      if (p.shouHitCd > 0) p.shouHitCd -= dt;

      // 0: 福 (Fu) intercepts normal enemy bullets near his orbit
      const angFu = state.time * 3.2;
      const fuX = p.x + Math.cos(angFu) * 62;
      const fuY = p.y + Math.sin(angFu) * 46;
      if (p.fuBlockCd <= 0) {
        for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
          const eb = state.enemyBullets[i];
          if (!eb.reflectable && Math.hypot(eb.x - fuX, eb.y - fuY) < 34) {
            state.enemyBullets.splice(i, 1);
            spawnParticles(eb.x, eb.y, '#ffd166', 8, 120);
            pushShockwave(fuX, fuY, 44, '#ffd166', 0.24);
            p.fuBlockCd = 0.65;
            break;
          }
        }
      }

      // 1: 禄 (Lu) periodically fires a "bullet-to-gold" pulse clearing nearby bullets for bonus score
      const angLu = state.time * 3.2 + (Math.PI * 2) / 3;
      const luX = p.x + Math.cos(angLu) * 62;
      const luY = p.y + Math.sin(angLu) * 46;
      if (p.luPulseCd <= 0) {
        p.luPulseCd = 2.4;
        const cleared = clearNormalEnemyBullets(luX, luY, 118, '#ffd166', 45);
        pushShockwave(luX, luY, 118, '#ffd166', 0.34);
        if (cleared > 0) {
          pushFloatText(luX, luY - 18, `禄星点金 +${Math.round(cleared * 45 * state.scoreMult)}`, '#ffd166', 12);
        }
      }

      // 2: 寿 (Shou) rams nearby enemies with longevity aura
      const angShou = state.time * 3.2 + (Math.PI * 4) / 3;
      const shouX = p.x + Math.cos(angShou) * 62;
      const shouY = p.y + Math.sin(angShou) * 46;
      if (p.shouHitCd <= 0) {
        for (const e of state.enemies) {
          if (Math.hypot(e.x - shouX, e.y - shouY) < 36 + e.w * 0.3) {
            e.hp -= 16;
            e.flash = 0.1;
            spawnParticles(e.x, e.y, '#ff8fab', 8, 130);
            p.shouHitCd = 0.32;
            break;
          }
        }
      }
    }

    // Lujiazui Trio timers (Syringe overclock + Shanghai Tower spinning egg whisk!)
    if (p.lujiazuiTimer > 0) {
      p.lujiazuiTimer -= dt;
    }
    if (p.whiskTimer > 0) {
      p.whiskTimer -= dt;
      const wx = p.x;
      const wy = p.y - 86;
      const wr = 76;
      for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
        const eb = state.enemyBullets[i];
        if (!eb.reflectable && Math.hypot(eb.x - wx, eb.y - wy) < wr) {
          state.enemyBullets.splice(i, 1);
          spawnParticles(eb.x, eb.y, '#72efdd', 4, 120);
        }
      }
      for (const e of state.enemies) {
        if (Math.hypot(e.x - wx, e.y - wy) < wr + e.w * 0.35) {
          if (e.shieldHp > 0) e.shieldHp = Math.max(0, e.shieldHp - 45 * dt);
          else e.hp -= 65 * dt;
          e.flash = 0.08;
        }
      }
    }

    // CCTV Big Pants thruster timer + blazing twin exhaust + Mach sonic cone shield!
    p.sonicActive = false;
    if (p.cctvTimer > 0) {
      p.cctvTimer -= dt;
      const curSpd = Math.hypot(p.vx, p.vy);
      p.sonicActive = curSpd > 380;
      if (p.sonicActive) {
        // Breaking the sound barrier shatters normal red bullets right in front of the nose!
        for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
          const eb = state.enemyBullets[i];
          if (!eb.reflectable && Math.hypot(eb.x - p.x, eb.y - (p.y - 12)) < 48) {
            state.enemyBullets.splice(i, 1);
            spawnParticles(eb.x, eb.y, '#38e8ff', 6, 150);
            state.score += Math.round(35 * state.scoreMult);
          }
        }
      }
      if (p.afterimages.length < 8 && Math.random() < 0.65) {
        p.afterimages.push({ x: p.x, y: p.y, tilt: p.tiltAngle, life: 0.2, maxLife: 0.2 });
      }
      if (state.particles.length < MAX_PARTICLES - 48 && Math.random() < 0.75) {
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
    }

    // Canton Tower bat timer + smart auto-swing (immediately swings if a purple orb enters hit range!)
    if (p.cantonTimer > 0) {
      p.cantonTimer -= dt;
      p.swingAutoCd -= dt;
      let orbInRange = false;
      if (p.swingAnim <= 0 && p.swingAutoCd <= 0.42) {
        for (const b of state.enemyBullets) {
          if (b.reflectable && b.y <= p.y + 20 && Math.hypot(b.x - p.x, b.y - (p.y - 28)) <= 108) {
            orbInRange = true;
            break;
          }
        }
      }
      if (p.swingAutoCd <= 0 || orbInRange) {
        triggerSwing(false);
      }
    }

    // Auto-fire snowballs (or big peaches during Fulushou "寿" buff; rapid overclock during Lujiazui/CCTV!)
    p.fireCd -= dt;
    if (p.fireCd <= 0) {
      const isPeach = p.fulushouTimer > 0;
      let baseCd = isPeach ? 0.17 : 0.19;
      if (p.lujiazuiTimer > 0) baseCd *= 0.72;
      if (p.cctvTimer > 0) baseCd *= 0.62;
      // Cap combined fire rate so stacked buffs never melt Boss in 3s or starve bullet pool
      p.fireCd = Math.max(0.095, baseCd);

      const peachDmg = p.fireLevel === 1 ? 8.5 : p.fireLevel === 2 ? 7.6 : 6.6;
      const dmg = isPeach ? peachDmg : 5;
      const r = isPeach ? 11.5 : 7;
      const kind = isPeach ? 'peach' : 'snowball';
      const spdMult = p.cctvTimer > 0 ? 1.3 : 1.0;

      if (p.fireLevel === 1) {
        pushPlayerBullet({ x: p.x, y: p.y - 30, vx: 0, vy: -560 * spdMult, r, damage: dmg, kind, pierce: isPeach ? 1 : 0 });
      } else if (p.fireLevel === 2) {
        pushPlayerBullet({ x: p.x - 14, y: p.y - 26, vx: -16, vy: -560 * spdMult, r, damage: dmg, kind, pierce: isPeach ? 1 : 0 });
        pushPlayerBullet({ x: p.x + 14, y: p.y - 26, vx: 16, vy: -560 * spdMult, r, damage: dmg, kind, pierce: isPeach ? 1 : 0 });
      } else {
        const sideDmg = isPeach ? dmg * 0.92 : 4.5;
        pushPlayerBullet({ x: p.x, y: p.y - 32, vx: 0, vy: -585 * spdMult, r, damage: dmg, kind, pierce: isPeach ? 1 : 0 });
        pushPlayerBullet({ x: p.x - 16, y: p.y - 24, vx: -68, vy: -555 * spdMult, r, damage: sideDmg, kind, pierce: isPeach ? 1 : 0 });
        pushPlayerBullet({ x: p.x + 16, y: p.y - 24, vx: 68, vy: -555 * spdMult, r, damage: sideDmg, kind, pierce: isPeach ? 1 : 0 });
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
      // Melt enemies & shields
      for (const e of state.enemies) {
        if (Math.abs(e.x - beamCx) < beamHalfW + e.w * 0.4 && e.y < state.player.y) {
          e.shieldHp = 0;
          e.hp -= 130 * dt;
          e.flash = 0.08;
        }
      }
      // Melt mini-boss if present
      if (state.miniBoss && state.miniBoss.y >= state.miniBoss.targetY - 20 && Math.abs(state.miniBoss.x - beamCx) < beamHalfW + state.miniBoss.w * 0.45) {
        const mult = state.miniBoss.vulnerableTimer > 0 ? 1.25 : 1.0;
        state.miniBoss.hp -= 75 * mult * dt;
        state.miniBoss.flash = 0.08;
        if (Math.random() < 0.4) {
          spawnParticles(state.miniBoss.x + (-45 + Math.random() * 90), state.miniBoss.y + 20, '#ffffff', 3, 170);
        }
      }
      // Massive Boss DPS (uses damageBoss; once a phase bar breaks, remaining beam damage overflows cleanly)
      if (
        !c.bossCapped &&
        state.boss &&
        state.boss.y >= state.boss.targetY - 20 &&
        state.boss.phaseInvuln <= 0 &&
        Math.abs(state.boss.x - beamCx) < beamHalfW + state.boss.w * 0.45
      ) {
        const mult = (state.boss.vulnerableTimer > 0 ? 1.25 : 1.0) * (state.boss.stunTimer > 0 ? 1.35 : 1.0);
        if (damageBoss(72 * mult * dt) && Math.random() < 0.45) {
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

  function createEnemy(type, x, y, extra = {}) {
    const base = {
      type,
      x,
      y,
      baseX: x,
      w: 48,
      h: 32,
      hp: 12,
      maxHp: 12,
      shieldHp: 0,
      maxShieldHp: 0,
      vy: 100,
      vx: 0,
      swayAmp: 46,
      swayFreq: 1.8,
      age: 0,
      shootCd: 1.0 + Math.random() * 0.9,
      flash: 0,
      // Special AI fields
      aiState: 'enter', // kamikaze: enter|aim|dive; sniper: enter|aim|lock|fire|leave
      aiTimer: 0.7,
      targetY: 130,
      aimX: x,
      shotsLeft: 2
    };
    if (type === 'drone') {
      base.w = 46;
      base.h = 44;
      base.hp = 32;
      base.maxHp = 32;
      base.vy = 72;
      base.swayAmp = 34;
      base.shootCd = 1.2;
    } else if (type === 'kamikaze') {
      base.w = 42;
      base.h = 44;
      base.hp = 16;
      base.maxHp = 16;
      base.vy = 135;
      base.swayAmp = 0;
      base.targetY = 120 + Math.random() * 65;
      base.aiTimer = 0.65;
    } else if (type === 'sniper') {
      base.w = 44;
      base.h = 46;
      base.hp = 38;
      base.maxHp = 38;
      base.vy = 115;
      base.swayAmp = 0;
      base.targetY = 112 + Math.random() * 52;
      base.aiTimer = 1.0;
      base.shotsLeft = 2;
    } else if (type === 'shield_ufo') {
      base.w = 58;
      base.h = 44;
      base.hp = 60;
      base.maxHp = 60;
      base.shieldHp = 28;
      base.maxShieldHp = 28;
      base.vy = 56;
      base.swayAmp = 26;
      base.swayFreq = 1.3;
      base.shootCd = 1.35;
    }
    Object.assign(base, extra);
    if (base.baseX == null) base.baseX = base.x;
    state.enemies.push(base);
    return base;
  }

  function spawnFormation(kind) {
    if (kind === 'v_ufo') {
      // 5-UFO V-formation
      const cx = W * 0.5;
      const offsets = [-128, -64, 0, 64, 128];
      offsets.forEach((ox, idx) => {
        const yOff = Math.abs(idx - 2) * 34;
        createEnemy('ufo', cx + ox, -40 - yOff, { swayAmp: 22, swayFreq: 1.6, vy: 95, shootCd: 1.1 + idx * 0.25 });
      });
    } else if (kind === 'snake_pair') {
      // Twin criss-crossing snake columns + center drone
      for (let i = 0; i < 4; i++) {
        createEnemy('ufo', W * 0.28, -40 - i * 48, { swayAmp: 78, swayFreq: 2.3, age: i * 0.5, vy: 108, shootCd: 1.4 + i * 0.3 });
        createEnemy('ufo', W * 0.72, -64 - i * 48, { swayAmp: -78, swayFreq: 2.3, age: i * 0.5, vy: 108, shootCd: 1.5 + i * 0.3 });
      }
      createEnemy('drone', W * 0.5, -52, { swayAmp: 24, vy: 68 });
    } else if (kind === 'drone_wing') {
      createEnemy('drone', W * 0.3, -44, { swayAmp: 26, vy: 66, shootCd: 0.9 });
      createEnemy('drone', W * 0.7, -44, { swayAmp: 26, vy: 66, shootCd: 1.25 });
      createEnemy('ufo', W * 0.5, -80, { swayAmp: 40, vy: 92 });
    } else if (kind === 'kamikaze_trio') {
      [W * 0.24, W * 0.5, W * 0.76].forEach((kx, i) => {
        createEnemy('kamikaze', kx, -40 - i * 35, { targetY: 125 + i * 18 });
      });
      createEnemy('ufo', W * 0.36, -90, { swayAmp: 30, vy: 95 });
      createEnemy('ufo', W * 0.64, -90, { swayAmp: 30, vy: 95 });
    } else if (kind === 'skewer_rush') {
      // Big Pants rocket ramming delight: a juicy diagonal skewer of UFOs + dive bombers!
      const fromLeft = Math.random() < 0.5;
      for (let i = 0; i < 6; i++) {
        const sx = fromLeft ? 75 + i * 56 : W - 75 - i * 56;
        createEnemy(i % 2 === 0 ? 'ufo' : 'kamikaze', sx, -36 - i * 44, {
          swayAmp: 12,
          vy: 128,
          targetY: 140 + (i % 3) * 24,
          shootCd: 2.2
        });
      }
    } else if (kind === 'sniper_single') {
      // Gentle first sniper introduction: solo sniper + 1 shielded escort
      createEnemy('sniper', W * 0.28, -40, { targetY: 118, aiTimer: 1.05 });
      createEnemy('shield_ufo', W * 0.64, -55, { swayAmp: 22, vy: 54 });
    } else if (kind === 'sniper_escort') {
      createEnemy('sniper', W * 0.2, -40, { targetY: 118, aiTimer: 0.9 });
      createEnemy('sniper', W * 0.8, -40, { targetY: 118, aiTimer: 1.35 });
      createEnemy('shield_ufo', W * 0.5, -55, { swayAmp: 24, vy: 54 });
    } else if (kind === 'trio_feast') {
      // High-density juicy wave right after Trio Gate 2 so Lujiazui / Fulushou feel awesome!
      createEnemy('shield_ufo', W * 0.3, -48, { swayAmp: 18, vy: 54 });
      createEnemy('shield_ufo', W * 0.7, -48, { swayAmp: 18, vy: 54 });
      for (let i = 0; i < 5; i++) {
        createEnemy('ufo', 65 + i * 80, -96 - Math.abs(i - 2) * 28, { swayAmp: 20, vy: 98 });
      }
    } else if (kind === 'spiral_rush') {
      // Flying Kiss showcase wave: symmetric swarm for maximum whirlwind knockback satisfaction!
      for (let i = 0; i < 4; i++) {
        createEnemy('ufo', W * 0.22 + i * 24, -40 - i * 40, { swayAmp: 42, swayFreq: 2.0, vy: 110 });
        createEnemy('ufo', W * 0.78 - i * 24, -40 - i * 40, { swayAmp: -42, swayFreq: 2.0, vy: 110 });
      }
      createEnemy('drone', W * 0.5, -56, { swayAmp: 20, vy: 68 });
      createEnemy('kamikaze', W * 0.36, -110, { targetY: 145 });
      createEnemy('kamikaze', W * 0.64, -110, { targetY: 145 });
    }
  }

  function updateAscent(dt) {
    // Freeze ascent timer while mid-stage Mini-Boss is active so player fights it cleanly
    if (!state.miniBoss) {
      state.ascentTime += dt;
    }
    const t = state.ascentTime;
    const F = state.scriptFlags;

    // --- ACT 2.1: Warmup & Canton Tower tutorial (0s - 24s) ---
    if (t >= 1.5 && !F.w1) { F.w1 = true; spawnFormation('v_ufo'); }
    if (t >= 7.8 && !F.canton1) { F.canton1 = true; spawnPickup('canton', W * 0.5); }
    if (t >= 10.0 && !F.w3) { F.w3 = true; spawnFormation('drone_wing'); }
    if (t >= 15.2 && !F.w4) { F.w4 = true; spawnFormation('kamikaze_trio'); }
    if (t >= 21.0 && !F.gates1) { F.gates1 = true; spawnDualGates(); }

    // --- ACT 2.2: Elite Rush & Big Pants Speedrun + Mini-Boss (24.5s - 52s) ---
    if (t >= 25.5 && !F.w5) { F.w5 = true; spawnFormation('sniper_single'); }
    if (t >= 31.5 && !F.w6) { F.w6 = true; spawnFormation('drone_wing'); }
    if (t >= 36.2 && !F.cctv1) { F.cctv1 = true; spawnPickup('cctv', W * 0.5); }
    if (t >= 38.2 && !F.w7) { F.w7 = true; spawnFormation('skewer_rush'); }
    if (t >= 42.2 && !F.w8) { F.w8 = true; spawnFormation('skewer_rush'); }
    if (t >= 46.8 && !F.w9) { F.w9 = true; spawnFormation('sniper_escort'); }
    if (t >= 51.5 && !F.miniboss1) { F.miniboss1 = true; spawnMiniBoss(); }

    // --- ACT 2.3: Post-MiniBoss Canton Brawl -> Delayed Trio Gate & Flying Kiss Climax (52s - 104s) ---
    if (t >= 52.0 && !F.w9b) {
      F.w9b = true;
      spawnFormation('drone_wing');
      createEnemy('ufo', W * 0.16, -54, { swayAmp: 28, vy: 94 });
      createEnemy('ufo', W * 0.84, -54, { swayAmp: -28, vy: 94 });
    }
    if (t >= 57.2 && !F.w9c) {
      F.w9c = true;
      spawnFormation('kamikaze_trio');
      createEnemy('drone', W * 0.25, -56, { swayAmp: 24, vy: 68 });
      createEnemy('drone', W * 0.75, -56, { swayAmp: -24, vy: 68 });
    }
    if (t >= 62.2 && !F.w9d) {
      F.w9d = true;
      spawnFormation('sniper_escort');
    }
    if (t >= 68.0 && !F.gates2) { F.gates2 = true; spawnTrioGates(); }
    if (t >= 72.8 && !F.w10) { F.w10 = true; spawnFormation('trio_feast'); }
    if (t >= 78.8 && !F.w11) {
      F.w11 = true;
      spawnFormation('kamikaze_trio');
      createEnemy('sniper', W * 0.18, -42, { targetY: 118, aiTimer: 1.0 });
      createEnemy('sniper', W * 0.82, -42, { targetY: 118, aiTimer: 1.3 });
    }
    if (t >= 83.8 && !F.w12) { F.w12 = true; spawnFormation('spiral_rush'); }
    if (t >= 84.8 && !F.kiss1) { F.kiss1 = true; spawnPickup('kiss', W * 0.5); }
    if (t >= 87.8 && !F.w12b) {
      F.w12b = true;
      // Slow-drifting wide crowd arriving right as Flying Kiss reaches the player!
      createEnemy('shield_ufo', W * 0.28, -36, { swayAmp: 24, vy: 54 });
      createEnemy('shield_ufo', W * 0.72, -36, { swayAmp: -24, vy: 54 });
      createEnemy('drone', W * 0.16, -78, { swayAmp: 20, vy: 58 });
      createEnemy('drone', W * 0.84, -78, { swayAmp: -20, vy: 58 });
      createEnemy('ufo', W * 0.42, -58, { swayAmp: 26, vy: 64 });
      createEnemy('ufo', W * 0.58, -58, { swayAmp: -26, vy: 64 });
    }
    if (t >= 93.8 && !F.w13) { F.w13 = true; spawnFormation('trio_feast'); }
    if (t >= 97.2 && !F.w14) {
      F.w14 = true;
      spawnFormation('drone_wing');
      createEnemy('shield_ufo', W * 0.5, -50, { swayAmp: 20, vy: 56 });
    }

    // Ambient filler spawns ONLY outside opening warmup, gate safe windows, mini-boss & final 4.5s breather
    const inGateSafeWindow =
      t < 7.0 ||
      (t >= 19.0 && t <= 24.5) ||
      (t >= 50.0 && t <= 52.0) ||
      (t >= 66.0 && t <= 72.0) ||
      t >= state.ascentDuration - 4.5;

    if (!state.miniBoss && !inGateSafeWindow) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.enemies.length < 9) {
        state.spawnTimer = t < 25 ? 2.4 : t < 55 ? 1.75 : 1.55;
        const r = Math.random();
        const type = t > 26 && r < 0.2 ? 'kamikaze' : r < 0.45 ? 'drone' : 'ufo';
        createEnemy(type, 46 + Math.random() * (W - 92), -36);
      }
    }

    if (t >= state.ascentDuration && !state.miniBoss) {
      enterBossPhase();
    }
  }

  function updateMiniBoss(dt) {
    const mb = state.miniBoss;
    if (!mb) return;
    if (mb.flash > 0) mb.flash -= dt;
    if (mb.vulnerableTimer > 0) mb.vulnerableTimer -= dt;
    mb.age += dt;

    // Slide in from top
    if (mb.y < mb.targetY) {
      mb.y = Math.min(mb.targetY, mb.y + 150 * dt);
      return;
    }

    // Patrol smoothly
    mb.x += mb.moveDir * 78 * dt;
    if (mb.x > W - 92) mb.moveDir = -1;
    if (mb.x < 92) mb.moveDir = 1;

    // Drop a helpful Canton Tower 3.5s into fight if player doesn't have one
    if (!mb.cantonHelped && mb.age >= 3.5 && state.player.cantonTimer <= 0.5) {
      mb.cantonHelped = true;
      spawnPickup('canton', W * 0.5);
    }

    // Alternating 5 / 6 petal fan volley with clear dodge corridors
    mb.shootCd -= dt;
    if (mb.shootCd <= 0) {
      mb.shootCd = 1.48;
      mb.shootFlip = !mb.shootFlip;
      const count = mb.shootFlip ? 5 : 6;
      const step = 0.25;
      for (let k = 0; k < count; k++) {
        const ang = Math.PI / 2 + (k - (count - 1) / 2) * step;
        pushEnemyBullet({
          x: mb.x,
          y: mb.y + 28,
          vx: Math.cos(ang) * 188,
          vy: Math.sin(ang) * 188,
          r: 6,
          reflectable: false,
          color: '#38e8ff'
        });
      }
    }

    // Reflectable purple orbs for Canton Tower counterplay
    mb.orbCd -= dt;
    if (mb.orbCd <= 0) {
      mb.orbCd = state.player.cantonTimer > 0 ? 2.2 : 3.2;
      const baseAng = Math.atan2(state.player.y - mb.y, state.player.x - mb.x);
      for (const off of [-0.2, 0.2]) {
        pushEnemyBullet({
          x: mb.x,
          y: mb.y + 24,
          vx: Math.cos(baseAng + off) * 165,
          vy: Math.sin(baseAng + off) * 165,
          r: 14,
          reflectable: true
        });
      }
    }

    // Twin wing lasers with crisp 1.0s telegraph (locks position in last 0.25s!)
    mb.laserTimer -= dt;
    if (mb.laserState === 'idle' && mb.laserTimer <= 0) {
      mb.laserState = 'warn';
      mb.laserTimer = 1.0;
      mb.laserLocked = false;
      mb.laserX1 = Math.max(42, mb.x - 52);
      mb.laserX2 = Math.min(W - 42, mb.x + 52);
      global.SoundFX.laserWarn();
    } else if (mb.laserState === 'warn') {
      if (mb.laserTimer > 0.25) {
        mb.laserX1 = Math.max(42, mb.x - 52);
        mb.laserX2 = Math.min(W - 42, mb.x + 52);
      } else {
        mb.laserLocked = true;
      }
      if (mb.laserTimer <= 0) {
        mb.laserState = 'fire';
        mb.laserTimer = 0.52;
        state.shake = 5;
        global.SoundFX.laserFire();
      }
    } else if (mb.laserState === 'fire') {
      if (
        state.player.y > mb.y + 26 &&
        (Math.abs(state.player.x - mb.laserX1) < 20 || Math.abs(state.player.x - mb.laserX2) < 20)
      ) {
        damagePlayer();
      }
      if (mb.laserTimer <= 0) {
        mb.laserState = 'idle';
        mb.laserTimer = 4.6;
      }
    }

    // Defeat check (or soft retreat after 34s so run never stalls)
    if (mb.hp <= 0 || mb.age >= 34) {
      const defeated = mb.hp <= 0;
      if (defeated) {
        const C = global.CopyStore;
        state.enemiesDefeated += 3;
        state.score += Math.round(1800 * state.scoreMult);
        addUltCharge(22);
        state.hitstop = Math.max(state.hitstop, 0.055);
        state.shake = 15;
        state.whiteFlash = Math.max(state.whiteFlash, 0.28);
        clearNormalEnemyBullets(mb.x, mb.y, Infinity, '#ffd166', 25);
        pushShockwave(mb.x, mb.y, 220, '#ffd166', 0.48);
        pushShockwave(mb.x, mb.y, 130, '#ff4d6d', 0.32);
        spawnParticles(mb.x, mb.y, '#ffd166', 26, 260);
        spawnParticles(mb.x, mb.y, '#ff4d6d', 14, 210);
        spawnPickup('power', mb.x, mb.y + 10);
        global.SoundFX.heavyExplosion();
        global.SoundFX.bossPhase();
        showBanner(C.get('banner_miniboss_clear_title'), C.get('banner_miniboss_clear_sub'), 2.6);
      }
      global.SoundFX.setBgmIntensity(0);
      state.miniBoss = null;
    }
  }

  function fireBossCantonOrbs(b, count = 2) {
    if (!b || !state.player) return;
    const baseAng = Math.atan2(state.player.y - b.y, state.player.x - b.x);
    const emitY = b.phase === 1 ? b.y + 72 : b.phase === 2 ? b.y + 14 : b.y - 24;
    for (let i = 0; i < count; i++) {
      const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 0.25;
      const a = baseAng + spread;
      pushEnemyBullet({
        x: b.x,
        y: emitY,
        vx: Math.cos(a) * 165,
        vy: Math.sin(a) * 165,
        r: 15,
        reflectable: true
      });
    }
  }

  function updateBoss(dt) {
    const b = state.boss;
    if (!b) return;
    if (b.flash > 0) b.flash -= dt;
    if (b.phaseInvuln > 0) b.phaseInvuln -= dt;
    if (b.vulnerableTimer > 0) b.vulnerableTimer -= dt;
    if (b.stunTimer > 0) b.stunTimer -= dt;
    if (b.heatPauseTimer > 0) b.heatPauseTimer -= dt;

    // Slide in from top
    if (b.y < b.targetY) {
      b.y = Math.min(b.targetY, b.y + 160 * dt);
      return;
    }

    // Phase-bar break check: each phase has its own HP bar; excess damage overflows cleanly!
    const C = global.CopyStore;
    if (b.hp <= 0) {
      if (b.phase === 1) {
        b.phase = 2;
        b.maxHp = b.phaseHps[1];
        b.hp = b.maxHp;
        b.phaseInvuln = 1.6;
        if (state.cannon && state.cannon.state === 'fire') state.cannon.bossCapped = true;
        b.laserState = 'idle';
        b.laserTimer = 4.2;
        b.heatPauseTimer = 0;
        b.p2ParryHits = 0;
        b.p2Time = 0;
        b.p2CantonResupplied = false;
        b.shootCd = 1.0;
        b.orbCd = 0.35;
        // Guarantee Canton Tower drops promptly upon entering P2
        b.propDropCd = 0.7;
        state.hitstop = Math.max(state.hitstop, 0.06);
        state.shake = 16;
        state.whiteFlash = 0.4;
        clearNormalEnemyBullets(b.x, b.y, Infinity, '#38e8ff', 20);
        pushShockwave(b.x, b.y + 85, 220, '#38e8ff', 0.48);
        spawnParticles(b.x, b.y + 85, '#38e8ff', 34, 240);
        pushFloatText(b.x, b.y + 60, '💥 推进器已拆毁!', '#38e8ff', 16);
        global.SoundFX.heavyExplosion();
        global.SoundFX.bossPhase();
        showBanner(C.get('boss_p2_break'), C.get('boss_p2_hint'), 3.2);
      } else if (b.phase === 2) {
        b.phase = 3;
        b.maxHp = b.phaseHps[2];
        b.hp = b.maxHp;
        b.phaseInvuln = 1.6;
        if (state.cannon && state.cannon.state === 'fire') state.cannon.bossCapped = true;
        b.stunTimer = 0;
        b.laserState = 'idle';
        b.laserTimer = 3.2;
        b.orbCd = 0.6;
        b.p3Cycle = 0;
        b.p3BurstState = 'idle';
        b.p3BurstTimer = 0;
        b.p3BurstCount = 0;
        b.p3SummonCd = 4.5;
        // Guarantee Flying Kiss drops promptly upon entering P3
        b.propDropCd = 0.7;
        state.hitstop = Math.max(state.hitstop, 0.06);
        state.shake = 18;
        state.whiteFlash = 0.5;
        clearNormalEnemyBullets(b.x, b.y, Infinity, '#ff3b5c', 20);
        pushShockwave(b.x, b.y, 240, '#ff3b5c', 0.5);
        spawnParticles(b.x, b.y, '#ff3b5c', 38, 250);
        pushFloatText(b.x, b.y - 10, '💥 外星触手已清除!', '#ff8fab', 16);
        global.SoundFX.setBgmTempo(1.18);
        global.SoundFX.setBgmIntensity(2);
        global.SoundFX.heavyExplosion();
        global.SoundFX.bossPhase();
        showBanner(C.get('boss_p3_break'), C.get('boss_p3_ult'), 3.2);
        // Neither Fulushou nor Lujiazui Trio reinforces during Boss phase
        addUltCharge(20);
        pushFloatText(state.player.x, state.player.y - 46, '广西支援充能 +20%!', '#38e8ff', 14);
      } else {
        // Phase 3 bar depleted -> dramatic 0.58s slow-mo kill beat before victory!
        b.hp = 0;
        state.score += Math.round(5000 * state.scoreMult);
        state.enemyBullets = [];
        state.enemies = [];
        state.hitstop = Math.max(state.hitstop, 0.08);
        state.shake = 20;
        state.whiteFlash = 0.85;
        state.bossDeathTimer = 0.58;
        pushShockwave(b.x, b.y, 260, '#ffd166', 0.55);
        spawnParticles(b.x, b.y, '#ffd166', 48, 280);
        global.SoundFX.heavyExplosion();
        global.SoundFX.bossPhase();
        return;
      }
    }

    // Horizontal patrol pauses during P1 laser overheat or P2 tentacle stun!
    if (b.stunTimer <= 0 && b.heatPauseTimer <= 0) {
      const patrolSpeed = b.phase === 3 ? 112 : b.phase === 2 ? 86 : 72;
      b.x += b.moveDir * patrolSpeed * dt;
      if (b.x > W - 95) b.moveDir = -1;
      if (b.x < 95) b.moveDir = 1;
    }

    // Each Boss phase drops its own signature prop ONCE (P1: Canton -> P2: CCTV -> P3: Flying Kiss)
    if (!b.phaseDropped[b.phase]) {
      b.propDropCd -= dt;
      if (b.propDropCd <= 0) {
        const hasFallingMajor = state.pickups.some(
          (pk) => (pk.type === 'canton' || pk.type === 'cctv' || pk.type === 'kiss') && pk.y < H * 0.75
        );
        if (hasFallingMajor) {
          b.propDropCd = 0.6;
        } else {
          const nextType = b.phaseProps[b.phase];
          const dropXs = [W * 0.5, W * 0.36, W * 0.64];
          const dropX = dropXs[(b.phase - 1) % dropXs.length];
          b.phaseDropped[b.phase] = true;
          if (nextType) spawnPickup(nextType, dropX);
        }
      }
    }

    // Hold fire during phase-change animation or P2/Flying-Kiss stun break
    if (b.phaseInvuln > 0 || b.stunTimer > 0) return;

    // --- Boss Phase-Distinct Attack Patterns ---
    if (b.phase === 1) {
      // P1: Alternating 5 / 6 petal fan volleys + Twin vertical lasers with overheat DPS window
      if (b.heatPauseTimer <= 0) {
        b.shootCd -= dt;
        if (b.shootCd <= 0) {
          b.shootCd = 1.32;
          b.shootFlip = !b.shootFlip;
          const count = b.shootFlip ? 5 : 6;
          const step = 0.25;
          for (let k = 0; k < count; k++) {
            const ang = Math.PI / 2 + (k - (count - 1) / 2) * step;
            pushEnemyBullet({
              x: b.x,
              y: b.y + 82,
              vx: Math.cos(ang) * 195,
              vy: Math.sin(ang) * 195,
              r: 6,
              reflectable: false,
              color: b.shootFlip ? '#ff4d6d' : '#ff9f1c'
            });
          }
        }
      }

      // Twin telegraphed vertical lasers (one on player, one offset ±108px)
      b.laserTimer -= dt;
      if (b.laserState === 'idle' && b.laserTimer <= 0) {
        b.laserState = 'warn';
        b.laserTimer = 0.95;
        b.laserLocked = false;
        const sideOffset = state.player.x < W / 2 ? 112 : -112;
        b.laserXs = [state.player.x, Math.max(36, Math.min(W - 36, state.player.x + sideOffset))];
        global.SoundFX.laserWarn();
      } else if (b.laserState === 'warn') {
        if (b.laserTimer > 0.26) {
          const sideOffset = state.player.x < W / 2 ? 112 : -112;
          b.laserXs = [state.player.x, Math.max(36, Math.min(W - 36, state.player.x + sideOffset))];
        } else {
          b.laserLocked = true;
        }
        if (b.laserTimer <= 0) {
          b.laserState = 'fire';
          b.laserTimer = 0.56;
          state.shake = 6;
          global.SoundFX.laserFire();
        }
      } else if (b.laserState === 'fire') {
        for (const lx of b.laserXs) {
          if (Math.abs(state.player.x - lx) < 23 && state.player.y > b.y + 75) {
            damagePlayer();
          }
        }
        if (b.laserTimer <= 0) {
          b.laserState = 'idle';
          b.laserTimer = 4.4;
          b.heatPauseTimer = 1.1; // Thruster overheat breather & output window!
          pushFloatText(b.x, b.y + 92, '推进器过热!', '#ffd166', 13);
        }
      }
    } else if (b.phase === 2) {
      // P2: Slow readable dual-arm spiral + tri-orb reflectable baseball volleys!
      b.shootCd -= dt;
      if (b.shootCd <= 0) {
        b.shootCd = 0.66;
        b.spiralAngle += 0.36;
        for (let arm = 0; arm < 4; arm++) {
          const ang = b.spiralAngle + (arm * Math.PI) / 2;
          // Keep spiral heading mostly downward/sideways so top space stays clean
          if (Math.sin(ang) < -0.25) continue;
          pushEnemyBullet({
            x: b.x,
            y: b.y + 18,
            vx: Math.cos(ang) * 168,
            vy: Math.sin(ang) * 168 + 24,
            r: 5.8,
            reflectable: false,
            color: '#c77dff'
          });
        }
      }

      // 2-3 purple reflectable orbs in crisp triangular formation
      b.p2Time = (b.p2Time || 0) + dt;
      // Extended P2 (+15% HP): allow 1 extra Canton Tower resupply if player ran out mid-phase
      if (
        b.phaseDropped[2] &&
        !b.p2CantonResupplied &&
        b.p2Time >= 11.0 &&
        state.player.cantonTimer <= 0.4 &&
        !state.pickups.some((pk) => pk.type === 'canton')
      ) {
        b.p2CantonResupplied = true;
        spawnPickup('canton', W * 0.5);
      }

      b.orbCd -= dt;
      if (b.orbCd <= 0) {
        b.orbCd = state.player.cantonTimer > 0 ? 1.65 : 2.35;
        const count = state.player.cantonTimer > 0 || b.hp / b.maxHp < 0.5 ? 3 : 2;
        fireBossCantonOrbs(b, count);
      }
    } else {
      // P3: 4-beat climax cycle (11.2s):
      // 0..3.6s meteor wave + escort UFOs
      // 3.6..6.4s NEW signature move: Dual-Ring Orbital Starburst (telegraphed 2-wave alternating 12-bullet rings!)
      // 6.4..9.6s tracking laser + 2 reflectable orbs
      // 9.6..11.2s 1.6s breather window
      const prevCycle = b.p3Cycle;
      b.p3Cycle = (b.p3Cycle + dt) % 11.2;
      if (b.p3Cycle < prevCycle) {
        b.p3BurstState = 'idle';
        b.p3BurstCount = 0;
      }

      if (b.p3Cycle < 3.6) {
        b.p3BurstState = 'idle';
        b.shootCd -= dt;
        if (b.shootCd <= 0) {
          b.shootCd = 0.88;
          const waveShift = Math.sin(state.time * 2.4) * 0.22;
          for (let k = -3; k <= 3; k++) {
            const ang = Math.PI / 2 + k * 0.23 + waveShift;
            pushEnemyBullet({
              x: b.x,
              y: b.y - 36,
              vx: Math.cos(ang) * 208,
              vy: Math.sin(ang) * 208,
              r: 6.2,
              reflectable: false,
              color: '#ff3b5c'
            });
          }
        }
      } else if (b.p3Cycle >= 3.6 && b.p3Cycle < 6.4) {
        // NEW P3 Attack: Orbital Starburst — clear 0.55s charge telegraph -> 2 staggered 12-petal slow radial rings!
        if (b.p3BurstState === 'idle') {
          b.p3BurstState = 'warn';
          b.p3BurstTimer = 0.55;
          b.p3BurstCount = 0;
          pushShockwave(b.x, b.y - 10, 128, '#38e8ff', 0.45);
          pushFloatText(b.x, b.y - 78, '⚠ 星环脉冲!', '#38e8ff', 14);
          global.SoundFX.laserWarn();
        } else if (b.p3BurstState === 'warn') {
          b.p3BurstTimer -= dt;
          if (b.p3BurstTimer <= 0) {
            b.p3BurstState = 'fire';
            b.p3BurstTimer = 0;
          }
        } else if (b.p3BurstState === 'fire') {
          b.p3BurstTimer -= dt;
          if (b.p3BurstTimer <= 0 && b.p3BurstCount < 2) {
            const petals = 12;
            const offset = b.p3BurstCount === 1 ? Math.PI / petals : 0;
            const col = b.p3BurstCount === 0 ? '#38e8ff' : '#ffd166';
            for (let k = 0; k < petals; k++) {
              const a = (k / petals) * Math.PI * 2 + offset;
              pushEnemyBullet({
                x: b.x,
                y: b.y - 12,
                vx: Math.cos(a) * 148,
                vy: Math.sin(a) * 148 + 38,
                r: 6.2,
                reflectable: false,
                color: col
              });
            }
            pushShockwave(b.x, b.y - 12, 110, col, 0.32);
            state.shake = Math.max(state.shake, 4.5);
            b.p3BurstCount++;
            b.p3BurstTimer = 0.95;
          }
        }
      } else if (b.p3Cycle >= 6.4 && b.p3Cycle < 9.6) {
        b.p3BurstState = 'idle';
        b.orbCd -= dt;
        if (b.orbCd <= 0) {
          b.orbCd = state.player.cantonTimer > 0 ? 1.75 : 2.2;
          fireBossCantonOrbs(b, 2);
        }
      } else {
        b.p3BurstState = 'idle';
      }

      // Escort UFOs in P3 (one drops a charge crystal when killed)
      b.p3SummonCd -= dt;
      if (b.p3SummonCd <= 0 && state.enemies.length < 3) {
        b.p3SummonCd = 10.0;
        createEnemy('ufo', Math.max(52, b.x - 95), b.y + 10, { swayAmp: 34, vy: 76, dropCharge: true });
        createEnemy('ufo', Math.min(W - 52, b.x + 95), b.y + 10, { swayAmp: -34, vy: 76, dropCharge: false });
      }

      // P3 single telegraphed tracking laser (fires during beat 3)
      b.laserTimer -= dt;
      if (b.laserState === 'idle' && b.laserTimer <= 0 && b.p3Cycle >= 6.4 && b.p3Cycle < 9.2) {
        b.laserState = 'warn';
        b.laserTimer = 0.9;
        b.laserLocked = false;
        b.laserXs = [state.player.x];
        global.SoundFX.laserWarn();
      } else if (b.laserState === 'warn') {
        if (b.laserTimer > 0.24) {
          b.laserXs = [state.player.x];
        } else {
          b.laserLocked = true;
        }
        if (b.laserTimer <= 0) {
          b.laserState = 'fire';
          b.laserTimer = 0.54;
          state.shake = 6;
          global.SoundFX.laserFire();
        }
      } else if (b.laserState === 'fire') {
        for (const lx of b.laserXs) {
          if (Math.abs(state.player.x - lx) < 24 && state.player.y > b.y + 60) {
            damagePlayer();
          }
        }
        if (b.laserTimer <= 0) {
          b.laserState = 'idle';
          b.laserTimer = 3.6;
        }
      }
    }

    // Whenever Canton Tower is active in P1 or P3 outside beat 3, feed reflectable orbs reliably
    if (b.phase !== 2 && state.player.cantonTimer > 0 && !(b.phase === 3 && b.p3Cycle >= 6.4 && b.p3Cycle < 9.6)) {
      b.orbCd -= dt;
      if (b.orbCd <= 0) {
        b.orbCd = 1.75;
        fireBossCantonOrbs(b, 2);
      }
    }
  }

  function updateEnemies(dt) {
    const kissCharmed = Boolean(state.kissEvent && state.kissEvent.phase !== 'exit');
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      e.age += dt;
      if (e.flash > 0) e.flash -= dt;

      let rammedPlayer = false;
      if (e.hp > 0) {
        if (e.type === 'kamikaze') {
          if (e.aiState === 'enter') {
            e.y += e.vy * dt;
            if (e.y >= e.targetY) {
              e.aiState = 'aim';
              e.aiTimer = 0.65;
              e.aimX = state.player.x;
            }
          } else if (e.aiState === 'aim') {
            if (!kissCharmed) {
              e.aiTimer -= dt;
              if (e.aiTimer > 0.2) e.aimX = state.player.x;
              if (e.aiTimer <= 0) {
                e.aiState = 'dive';
                const ang = Math.atan2(state.player.y - e.y, e.aimX - e.x);
                e.vx = Math.cos(ang) * 340;
                e.vy = Math.max(240, Math.sin(ang) * 340);
              }
            }
          } else if (!kissCharmed) {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
          }
        } else if (e.type === 'sniper') {
          if (kissCharmed && (e.aiState === 'aim' || e.aiState === 'fire')) {
            // Charmed by Flying Kiss dog-food: cancel active laser aim/beam immediately!
            e.aiState = 'cooldown';
            e.aiTimer = 2.0;
          }
          if (e.aiState === 'enter') {
            e.y += e.vy * dt;
            if (e.y >= e.targetY) {
              e.aiState = kissCharmed ? 'cooldown' : 'aim';
              e.aiTimer = kissCharmed ? 1.5 : 1.3;
              e.aimX = state.player.x;
              if (!kissCharmed) global.SoundFX.laserWarn();
            }
          } else if (e.aiState === 'aim') {
            e.aiTimer -= dt;
            if (e.aiTimer > 0.35) e.aimX = state.player.x;
            if (e.aiTimer <= 0) {
              e.aiState = 'fire';
              e.aiTimer = 0.4;
              global.SoundFX.laserFire();
            }
          } else if (e.aiState === 'fire') {
            e.aiTimer -= dt;
            // Narrow sniper beam hit check (aligned with drawn emitter at e.y + 18)
            const emitY = e.y + 18;
            if (state.player.y > emitY) {
              const tLine = Math.max(0, Math.min(1, (state.player.y - emitY) / Math.max(1, H - emitY)));
              const bxAtP = e.x + (e.aimX - e.x) * tLine;
              if (Math.abs(state.player.x - bxAtP) < 14) {
                damagePlayer();
              }
            }
            if (e.aiTimer <= 0) {
              e.shotsLeft--;
              if (e.shotsLeft > 0) {
                // Generous 2.6s recovery cooldown before aiming a second beam!
                e.aiState = 'cooldown';
                e.aiTimer = 2.6;
              } else {
                e.aiState = 'leave';
              }
            }
          } else if (e.aiState === 'cooldown') {
            if (!kissCharmed) {
              e.aiTimer -= dt;
              if (e.aiTimer <= 0) {
                e.aiState = 'aim';
                e.aiTimer = 1.35;
                e.aimX = state.player.x;
                global.SoundFX.laserWarn();
              }
            }
          } else {
            e.y -= 130 * dt;
            if (e.y < -60) {
              state.enemies.splice(i, 1);
              continue;
            }
          }
        } else {
          // ufo | drone | shield_ufo
          e.y += e.vy * dt;
          e.x = Math.max(28, Math.min(W - 28, e.baseX + Math.sin(e.age * e.swayFreq) * e.swayAmp));

          if (!kissCharmed) {
            e.shootCd -= dt;
            // Fair fire window: never snipe right from top border (y > 48)
            if (e.shootCd <= 0 && e.y > 48 && e.y < H * 0.64) {
              if (e.type === 'shield_ufo') {
                e.shootCd = 1.85;
                for (let k = -1; k <= 1; k++) {
                  const ang = Math.PI / 2 + k * 0.28;
                  pushEnemyBullet({
                    x: e.x,
                    y: e.y + 18,
                    vx: Math.cos(ang) * 182,
                    vy: Math.sin(ang) * 182,
                    r: 6,
                    reflectable: false,
                    color: '#ff9f1c'
                  });
                }
              } else {
                e.shootCd = e.type === 'drone' ? 1.65 : 2.05;
                const ang = Math.atan2(state.player.y - e.y, state.player.x - e.x);
                pushEnemyBullet({
                  x: e.x,
                  y: e.y + 16,
                  vx: Math.cos(ang) * (e.type === 'drone' ? 172 : 188),
                  vy: Math.sin(ang) * (e.type === 'drone' ? 172 : 188),
                  r: e.type === 'drone' ? 13 : 5.5,
                  reflectable: e.type === 'drone'
                });
              }
            }
          }
        }

        // Collision with player (CCTV thruster grants enlarged ramming shockwave against minions!)
        const ramRadius = state.player.cctvTimer > 0 ? 54 : 32;
        if (Math.hypot(e.x - state.player.x, e.y - state.player.y) < ramRadius) {
          if (state.player.cctvTimer > 0) {
            const ramPts = e.type === 'kamikaze' ? 350 : 220;
            state.score += Math.round(ramPts * state.scoreMult);
            addUltCharge(3.5);
            state.shake = Math.max(state.shake, 7.5);
            pushShockwave(e.x, e.y, 82, '#38e8ff', 0.26);
            spawnParticles(e.x, e.y, '#38e8ff', 22, 260);
            spawnParticles(e.x, e.y, '#ffffff', 10, 180);
            pushFloatText(e.x, e.y - 12, `撞爆 +${Math.round(ramPts * state.scoreMult)}`, '#38e8ff', 13);
          } else {
            rammedPlayer = true;
            damagePlayer();
          }
          e.hp = 0;
        }
      }

      if (e.hp <= 0) {
        state.enemiesDefeated++;
        const pts = e.type === 'shield_ufo' ? 420 : e.type === 'sniper' ? 300 : e.type === 'drone' ? 240 : 110;
        state.score += Math.round(pts * state.scoreMult);
        const chargeGain = e.type === 'shield_ufo' ? 6 : e.type === 'drone' || e.type === 'sniper' ? 5 : 2.8;
        addUltCharge(chargeGain);
        if (e.type === 'shield_ufo') {
          // Never instant-spawn a heal pickup on top of a player who just took contact damage
          if (!rammedPlayer && state.player.hp < state.player.maxHp && Math.random() < 0.45) {
            spawnPickup('heal', e.x, e.y);
          } else if (Math.random() < 0.45) {
            spawnPickup('charge', e.x, e.y);
          }
          state.hitstop = Math.max(state.hitstop, 0.032);
          state.shake = Math.max(state.shake, 10.5);
          pushShockwave(e.x, e.y, 118, '#ffd166', 0.36);
          pushShockwave(e.x, e.y, 72, '#ff4d6d', 0.24);
          spawnParticles(e.x, e.y, '#ffd166', 16, 230);
          spawnParticles(e.x, e.y, '#ff4d6d', 12, 190);
          spawnParticles(e.x, e.y, '#ffffff', 6, 150);
          global.SoundFX.heavyExplosion();
        } else if (e.type === 'drone' || e.type === 'sniper') {
          if (e.dropCharge) spawnPickup('charge', e.x, e.y);
          state.shake = Math.max(state.shake, 6.5);
          pushShockwave(e.x, e.y, 78, '#ff9f1c', 0.28);
          spawnParticles(e.x, e.y, '#ffd166', 12, 195);
          spawnParticles(e.x, e.y, '#ff6b4a', 10, 165);
          global.SoundFX.eliteExplosion();
        } else {
          if (e.dropCharge) spawnPickup('charge', e.x, e.y);
          state.shake = Math.max(state.shake, 2.8);
          pushShockwave(e.x, e.y, 42, '#ffd166', 0.2);
          spawnParticles(e.x, e.y, '#ff9f1c', 8, 175);
          spawnParticles(e.x, e.y, '#38ff8c', 6, 140);
          global.SoundFX.enemyPop();
        }
        state.enemies.splice(i, 1);
      } else if (e.y > H + 60 || e.x < -60 || e.x > W + 60) {
        state.enemies.splice(i, 1);
      }
    }
  }

  function updatePickupsAndGates(dt) {
    const p = state.player;

    for (let i = state.pickups.length - 1; i >= 0; i--) {
      const pk = state.pickups[i];
      pk.y += pk.vy * dt;

      // Magnet pull for ALL pickups (including landmark props: Flying Kiss, Canton Tower, Big Pants!)
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const dist = Math.hypot(dx, dy);
      const isMajorProp = pk.type === 'canton' || pk.type === 'cctv' || pk.type === 'kiss';
      const magnetRange = isMajorProp ? 220 : 175;
      const magnetSpeed = isMajorProp ? 330 : 295;
      if (pk.y > 24 && dist < magnetRange && dist > 1) {
        pk.x += (dx / dist) * magnetSpeed * dt;
        pk.y += (dy / dist) * magnetSpeed * dt;
      }

      if (dist < (isMajorProp ? 54 : 48)) {
        if (pk.type === 'canton') {
          p.cantonTimer = 9.5;
          p.swingAutoCd = 0.25;
          global.SoundFX.gate();
          // Guarantee reflectable purple orbs are immediately in the air during Boss / Mini-Boss fights!
          if (!state.enemyBullets.some((eb) => eb.reflectable)) {
            if (state.boss && state.boss.y >= state.boss.targetY - 25 && state.boss.phaseInvuln <= 0 && state.boss.stunTimer <= 0) {
              fireBossCantonOrbs(state.boss, 2);
              state.boss.orbCd = 1.65;
            } else if (state.miniBoss && state.miniBoss.y >= state.miniBoss.targetY - 25) {
              const mb = state.miniBoss;
              const baseAng = Math.atan2(p.y - mb.y, p.x - mb.x);
              for (const off of [-0.2, 0.2]) {
                pushEnemyBullet({
                  x: mb.x,
                  y: mb.y + 24,
                  vx: Math.cos(baseAng + off) * 165,
                  vy: Math.sin(baseAng + off) * 165,
                  r: 14,
                  reflectable: true
                });
              }
              mb.orbCd = 2.2;
            }
          }
          spawnPropDanmaku('canton', 'dm_canton_', 'dm_canton_re_', {
            count: 6,
            repeatCount: 4,
            hype: 2,
            repeatHype: 1,
            interval: 0.19,
            accentColor: '#38e8ff'
          });
        } else if (pk.type === 'cctv') {
          p.cctvTimer = 8.5;
          state.shake = 6;
          global.SoundFX.thruster();
          spawnPropDanmaku('cctv', 'dm_cctv_', 'dm_cctv_re_', {
            count: 6,
            repeatCount: 4,
            hype: 2,
            repeatHype: 1,
            interval: 0.19,
            accentColor: '#38e8ff'
          });
        } else if (pk.type === 'kiss') {
          triggerFlyingKiss();
        } else if (pk.type === 'power') {
          if (p.fireLevel < 3) {
            p.fireLevel++;
            pushFloatText(p.x, p.y - 44, `🔥 火力突破 Lv${p.fireLevel}!`, '#ffd166', 16);
          } else {
            state.score += Math.round(1000 * state.scoreMult);
            pushFloatText(p.x, p.y - 44, '火力满级 +1000!', '#ffd166', 15);
          }
          if (state.pickedGate1 === 'qiuku') {
            p.shield = Math.min(p.maxShield, p.shield + 1);
          }
          addUltCharge(12);
          global.SoundFX.powerup();
        } else if (pk.type === 'charge') {
          if (state.cannon) {
            state.score += Math.round(250 * state.scoreMult);
            pushFloatText(p.x, p.y - 38, '⚡ 充能溢流 +250', '#38e8ff', 13);
          } else {
            addUltCharge(10);
            pushFloatText(p.x, p.y - 38, '⚡ 神炮充能 +10%', '#38e8ff', 13);
          }
          global.SoundFX.powerup();
        } else if (pk.type === 'heal') {
          if (p.hp < p.maxHp) {
            p.hp++;
            pushFloatText(p.x, p.y - 38, '❤️ 回复生命 +1', '#72efdd', 14);
          } else {
            state.score += Math.round(600 * state.scoreMult);
            pushFloatText(p.x, p.y - 38, '满血金星 +600!', '#ffd166', 14);
          }
          global.SoundFX.powerup();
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
          state.pickedGate1 = 'qiuku';
          p.speed = 382;
          p.maxShield = 3;
          p.shield = Math.min(p.maxShield, p.shield + 1);
          p.qiukuSlipCd = 0;
          p.qiukuSlipTimer = 0;
          pushFloatText(p.x, p.y - 44, '🩲 秋裤流：穿弹+大招速充!', '#90e0ef', 15);
          global.SoundFX.gate();
          spawnDanmakuWave('dm_qiuku_', { count: 6, hype: 1, interval: 0.2, accentColor: '#90e0ef' });
        } else if (g.type === 'coin') {
          state.pickedGate1 = 'coin';
          p.fireLevel = Math.min(3, p.fireLevel + 1);
          state.scoreMult = 1.5;
          pushFloatText(p.x, p.y - 44, '💰 铜钱流：火力+大招速充!', '#ffd166', 15);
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
        if (b.hitIds && b.hitIds.has(e)) continue;
        if (Math.abs(b.x - e.x) < e.w * 0.55 + b.r && Math.abs(b.y - e.y) < e.h * 0.55 + b.r) {
          const heavyBreak = b.kind === 'opener' || b.kind === 'homerun';
          if (e.shieldHp > 0) {
            const hadShield = true;
            if (heavyBreak) {
              e.shieldHp = 0;
              e.hp -= b.damage * 0.7;
            } else {
              e.shieldHp = Math.max(0, e.shieldHp - b.damage * 0.65);
            }
            if (hadShield && e.shieldHp <= 0) {
              state.shake = Math.max(state.shake, 4.8);
              pushShockwave(e.x, e.y, 68, '#38e8ff', 0.26);
              spawnParticles(e.x, e.y, '#38e8ff', 14, 185);
              pushFloatText(e.x, e.y - 18, '破盾!', '#38e8ff', 13);
              global.SoundFX.shieldBreak();
            }
          } else {
            e.hp -= b.damage;
          }
          e.flash = 0.08;
          spawnParticles(
            b.x,
            b.y,
            b.kind === 'opener' ? '#72efdd' : b.kind === 'peach' ? '#ff8fab' : '#ffffff',
            5,
            110
          );
          if (b.kind === 'opener') {
            if (!b.hitIds) b.hitIds = new Set();
            b.hitIds.add(e);
          } else if (b.pierce && b.pierce > 0) {
            b.pierce--;
            if (!b.hitIds) b.hitIds = new Set();
            b.hitIds.add(e);
          } else {
            hit = true;
            break;
          }
        }
      }

      // Hit Mini-Boss
      if (!hit && state.miniBoss && state.miniBoss.y >= state.miniBoss.targetY - 20) {
        const mb = state.miniBoss;
        if (Math.abs(b.x - mb.x) < mb.w * 0.48 + b.r && Math.abs(b.y - mb.y) < mb.h * 0.5 + b.r) {
          const mult = mb.vulnerableTimer > 0 ? 1.25 : 1.0;
          mb.hp -= b.damage * mult;
          mb.flash = 0.08;
          if (b.kind === 'opener') {
            mb.vulnerableTimer = 4.5;
            pushFloatText(mb.x, mb.y - 26, '破防 +25%!', '#72efdd', 14);
          }
          hit = true;
          spawnParticles(b.x, b.y, b.kind === 'homerun' ? '#38e8ff' : '#ffd166', 8, 150);
        }
      }

      // Hit Main Boss
      if (!hit && state.boss && state.boss.y >= state.boss.targetY - 20) {
        const bs = state.boss;
        if (Math.abs(b.x - bs.x) < bs.w * 0.48 + b.r && Math.abs(b.y - bs.y) < bs.h * 0.48 + b.r) {
          if (bs.phaseInvuln <= 0) {
            const mult = (bs.vulnerableTimer > 0 ? 1.25 : 1.0) * (bs.stunTimer > 0 ? 1.35 : 1.0);
            damageBoss(b.damage * mult);
            if (b.kind === 'opener') {
              bs.vulnerableTimer = 4.5;
              pushFloatText(bs.x, bs.y - 36, '开瓶破防 +25%!', '#72efdd', 15);
            }
            if (b.kind === 'homerun') {
              state.shake = 10;
              spawnParticles(b.x, b.y, '#38e8ff', 22, 240);
              // In Boss P2, landing 2 reflected orbs stuns the tentacle turret!
              if (bs.phase === 2 && bs.stunTimer <= 0) {
                bs.p2ParryHits++;
                if (bs.p2ParryHits >= 2) {
                  bs.p2ParryHits = 0;
                  bs.stunTimer = 2.2;
                  clearNormalEnemyBullets(bs.x, bs.y, 260, '#ffd166', 25);
                  pushShockwave(bs.x, bs.y, 190, '#ffd166', 0.45);
                  pushFloatText(bs.x, bs.y - 24, '⚡ 触手打断！破防 2.2s!', '#ffd166', 16);
                  global.SoundFX.perfectParry();
                }
              }
            } else {
              spawnParticles(b.x, b.y, b.kind === 'peach' ? '#ff8fab' : '#ffffff', 3, 75);
            }
          }
          hit = true;
        }
      }

      if (hit || b.y < -40 || b.x < -40 || b.x > W + 40) {
        state.playerBullets.splice(i, 1);
      }
    }

    // Enemy bullets (fair 11px core hitbox + Graze reward ring!)
    // Defer splices during iteration so shield-break shockwave (clearNormalEnemyBullets) never shifts indices
    const p = state.player;
    const grazeOuter = state.pickedGate1 === 'qiuku' ? 42 : 33;
    iteratingEnemyBullets = true;
    try {
      for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
        const b = state.enemyBullets[i];
        if (!b || b._dead) continue;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        const dist = Math.hypot(b.x - p.x, b.y - p.y);
        // Suzhou Qiuku close-shave auto-slip when moving so mobile Tilt players also phase seamlessly
        if (
          state.pickedGate1 === 'qiuku' &&
          !b.reflectable &&
          p.qiukuSlipCd <= 0 &&
          p.qiukuSlipTimer <= 0 &&
          Math.hypot(p.vx, p.vy) >= 100 &&
          dist < b.r + 22
        ) {
          triggerQiukuSlip(p);
        }
        if (p.qiukuSlipTimer > 0 && !b.reflectable && dist < b.r + 26) {
          b._dead = true;
          state.grazeCount++;
          addUltCharge(2.0);
          state.score += Math.round(60 * state.scoreMult);
          spawnParticles(b.x, b.y, '#90e0ef', 7, 155);
          spawnParticles(b.x, b.y, '#ffffff', 4, 110);
          global.SoundFX.qiukuDeflect();
          if (!p.qiukuSlipSlippedAny) {
            p.qiukuSlipSlippedAny = true;
            pushFloatText(p.x, p.y - 48, '✨ 丝滑穿弹!', '#90e0ef', 14);
            if (!state.scriptFlags.qiukuSlipDmFired) {
              state.scriptFlags.qiukuSlipDmFired = true;
              pushDanmaku(global.CopyStore.get('dm_qiuku_6'), '#90e0ef', 17);
            }
          }
          continue;
        }
        if (dist < b.r + 11) {
          b._dead = true;
          damagePlayer();
          continue;
        }

        if (!b.grazed && dist < b.r + grazeOuter) {
          b.grazed = true;
          state.grazeCount++;
          const grazeUlt = state.pickedGate1 === 'qiuku' ? 2.2 : 1.2;
          addUltCharge(grazeUlt);
          if (state.pickedGate1 === 'qiuku' && p.qiukuSlipCd > 0) {
            p.qiukuSlipCd = Math.max(0, p.qiukuSlipCd - 0.6);
          }
          state.score += Math.round(25 * state.scoreMult);
          spawnParticles((p.x + b.x) / 2, (p.y + b.y) / 2, '#fff3b0', 3, 95);
          global.SoundFX.graze();
          if (state.grazeCount % 5 === 0) {
            pushFloatText(p.x, p.y - 34, `擦弹 ×${state.grazeCount}!`, '#fff3b0', 12);
          }
        }

        if (b.y > H + 40 || b.y < -40 || b.x < -40 || b.x > W + 40) {
          b._dead = true;
        }
      }
    } finally {
      iteratingEnemyBullets = false;
    }
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const b = state.enemyBullets[i];
      if (!b || b._dead) state.enemyBullets.splice(i, 1);
    }
  }

  let lastUltPctText = '';
  let lastUltReady = null;
  function syncActionUI() {
    const p = state.player;
    if (!p) return;
    const ready = p.ultCharge >= 99.5 && !state.cannon;
    const pct = ready ? 100 : Math.floor(p.ultCharge);
    const pctText = pct + '%';
    if (pctText !== lastUltPctText) {
      lastUltPctText = pctText;
      ultPctEl.textContent = pctText;
    }
    if (ready !== lastUltReady) {
      lastUltReady = ready;
      btnUlt.disabled = !ready;
      btnUlt.classList.toggle('ready', ready);
    }
  }

  // --- Rendering ---
  let skyDayGrad = null;
  let skySpaceGrad = null;
  let earthGrad = null;
  function getSkyGrad(isSpace) {
    if (isSpace) {
      if (!skySpaceGrad) {
        skySpaceGrad = ctx.createLinearGradient(0, 0, 0, H);
        skySpaceGrad.addColorStop(0, '#040712');
        skySpaceGrad.addColorStop(0.65, '#0b1430');
        skySpaceGrad.addColorStop(1, '#142954');
      }
      return skySpaceGrad;
    }
    if (!skyDayGrad) {
      skyDayGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyDayGrad.addColorStop(0, '#101b3d');
      skyDayGrad.addColorStop(0.55, '#1d356b');
      skyDayGrad.addColorStop(1, '#314e8a');
    }
    return skyDayGrad;
  }
  function getEarthGrad() {
    if (!earthGrad) {
      earthGrad = ctx.createRadialGradient(W / 2, H + 260, 220, W / 2, H + 260, 420);
      earthGrad.addColorStop(0, '#2a9df4');
      earthGrad.addColorStop(0.78, '#1167b1');
      earthGrad.addColorStop(1, 'rgba(56, 232, 255, 0)');
    }
    return earthGrad;
  }

  function drawBackground() {
    const progress =
      state.mode === 'TITLE' || state.mode === 'INTRO' || state.mode === 'INTRO_LAUNCH'
        ? 0
        : state.mode === 'BOSS'
          ? 1
          : Math.min(1, state.ascentTime / state.ascentDuration);

    // Sky gradient transitions from Bund twilight -> Deep Space
    ctx.fillStyle = getSkyGrad(progress >= 0.5);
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
      ctx.fillStyle = getEarthGrad();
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

  // Cutscenes (4-panel comic intro, Bund launch & dual endings) live in src/cutscenes.js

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

    // Boss laser warnings / beams (supports twin P1 lasers + crisp lock indicator!)
    if (state.boss && state.boss.laserState !== 'idle') {
      const b = state.boss;
      const beamTopY = b.y + 75;
      for (const lx of b.laserXs || []) {
        if (b.laserState === 'warn') {
          ctx.save();
          const pulseW = b.laserLocked ? 5 : 2.5;
          ctx.strokeStyle = b.laserLocked ? 'rgba(255, 230, 0, 0.95)' : 'rgba(255, 59, 92, 0.85)';
          ctx.lineWidth = pulseW;
          ctx.setLineDash(b.laserLocked ? [] : [10, 8]);
          ctx.beginPath();
          ctx.moveTo(lx, beamTopY);
          ctx.lineTo(lx, H);
          ctx.stroke();
          ctx.fillStyle = b.laserLocked ? 'rgba(255, 230, 0, 0.14)' : 'rgba(255, 59, 92, 0.08)';
          ctx.fillRect(lx - 22, beamTopY, 44, H - beamTopY);
          ctx.restore();
        } else if (b.laserState === 'fire') {
          ctx.fillStyle = 'rgba(199, 125, 255, 0.86)';
          ctx.fillRect(lx - 23, beamTopY, 46, H - beamTopY);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(lx - 9, beamTopY, 18, H - beamTopY);
        }
      }
    }

    // Mini-Boss twin wing lasers
    if (state.miniBoss && state.miniBoss.laserState !== 'idle') {
      const mb = state.miniBoss;
      const topY = mb.y + 26;
      for (const lx of [mb.laserX1, mb.laserX2]) {
        if (mb.laserState === 'warn') {
          ctx.save();
          ctx.strokeStyle = mb.laserLocked ? 'rgba(255, 230, 0, 0.95)' : 'rgba(255, 59, 92, 0.85)';
          ctx.lineWidth = mb.laserLocked ? 4 : 2.5;
          ctx.setLineDash(mb.laserLocked ? [] : [8, 7]);
          ctx.beginPath();
          ctx.moveTo(lx, topY);
          ctx.lineTo(lx, H);
          ctx.stroke();
          ctx.restore();
        } else if (mb.laserState === 'fire') {
          ctx.fillStyle = 'rgba(255, 59, 92, 0.85)';
          ctx.fillRect(lx - 18, topY, 36, H - topY);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(lx - 7, topY, 14, H - topY);
        }
      }
    }

    // Sniper & Kamikaze telegraphs (drawn behind enemies so players can read & dodge cleanly!)
    for (const e of state.enemies) {
      if (e.type === 'kamikaze' && e.aiState === 'aim') {
        ctx.save();
        ctx.strokeStyle = e.aiTimer < 0.2 ? 'rgba(255, 230, 0, 0.92)' : 'rgba(255, 89, 94, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y + 18);
        ctx.lineTo(e.aimX, H);
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'sniper' && (e.aiState === 'aim' || e.aiState === 'fire')) {
        ctx.save();
        if (e.aiState === 'aim') {
          ctx.strokeStyle = e.aiTimer < 0.25 ? 'rgba(255, 230, 0, 0.95)' : 'rgba(255, 59, 92, 0.82)';
          ctx.lineWidth = e.aiTimer < 0.25 ? 3.5 : 2;
          ctx.setLineDash(e.aiTimer < 0.25 ? [] : [8, 6]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 18);
          ctx.lineTo(e.aimX, H);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(76, 201, 240, 0.85)';
          ctx.lineWidth = 22;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 18);
          ctx.lineTo(e.aimX, H);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 18);
          ctx.lineTo(e.aimX, H);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Mini-Boss
    if (state.miniBoss) {
      const mb = state.miniBoss;
      S.drawSprite(ctx, 'enemy_miniboss', mb.x - mb.w / 2, mb.y - mb.h / 2, mb.w, mb.h, {
        time: state.time,
        flash: mb.flash > 0
      });
    }

    // Boss (passes phase / stun / vulnerable flags so component destruction shows visually!)
    if (state.boss) {
      const b = state.boss;
      // P3 Orbital Starburst charge telegraph halo
      if (b.phase === 3 && b.p3BurstState === 'warn') {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.92)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 12, 36 + Math.max(0, b.p3BurstTimer) * 90, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      S.drawSprite(ctx, 'boss_pearl_alien', b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, {
        time: state.time,
        flash: b.flash > 0,
        bossPhase: b.phase,
        stunned: b.stunTimer > 0,
        vulnerable: b.vulnerableTimer > 0
      });
    }

    // Enemies
    const kissCharmedDraw = Boolean(state.kissEvent && state.kissEvent.phase !== 'exit');
    for (const e of state.enemies) {
      const eSprite =
        e.type === 'drone'
          ? 'enemy_drone'
          : e.type === 'kamikaze'
            ? 'enemy_kamikaze'
            : e.type === 'sniper'
              ? 'enemy_sniper'
              : e.type === 'shield_ufo'
                ? 'enemy_shield'
                : 'enemy_ufo';
      S.drawSprite(ctx, eSprite, e.x - e.w / 2, e.y - e.h / 2, e.w, e.h, {
        time: state.time,
        flash: e.flash > 0
      });
      if (kissCharmedDraw) {
        S.drawLabel(ctx, '💗', e.x, e.y - e.h / 2 - 12, '#ff8fab', 13);
      }
      // Hexagonal shield ring for shielded elites
      if (e.shieldHp > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 232, 255, 0.9)';
        ctx.fillStyle = 'rgba(56, 232, 255, 0.16)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const sr = Math.max(e.w, e.h) * 0.62;
        for (let k = 0; k < 6; k++) {
          const a = state.time * 1.6 + (k * Math.PI) / 3;
          const hx = e.x + Math.cos(a) * sr;
          const hy = e.y + Math.sin(a) * sr;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Compact HP bar for elite enemies once damaged
      if (e.maxHp >= 30 && (e.hp < e.maxHp || e.shieldHp < e.maxShieldHp)) {
        const bw = 42;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - bw / 2, e.y - e.h / 2 - 9, bw, 4);
        ctx.fillStyle = e.shieldHp > 0 ? '#38e8ff' : '#ff4d6d';
        const pct = e.shieldHp > 0 ? e.shieldHp / e.maxShieldHp : Math.max(0, e.hp / e.maxHp);
        ctx.fillRect(e.x - bw / 2, e.y - e.h / 2 - 9, bw * pct, 4);
      }
    }

    // Pickups
    const pickupSprites = {
      canton: 'prop_canton_pickup',
      cctv: 'prop_cctv_thruster',
      kiss: 'prop_flying_kiss',
      power: 'pickup_power',
      charge: 'pickup_charge',
      heal: 'pickup_heal'
    };
    for (const pk of state.pickups) {
      const spriteId = pickupSprites[pk.type] || 'prop_canton_tower';
      const bob = Math.sin(state.time * 6) * 4;
      const isMajor = pk.type === 'canton' || pk.type === 'cctv' || pk.type === 'kiss';
      ctx.save();
      ctx.strokeStyle = pk.type === 'kiss' ? 'rgba(255, 143, 171, 0.9)' : isMajor ? 'rgba(255, 209, 102, 0.8)' : 'rgba(114, 239, 221, 0.78)';
      ctx.lineWidth = isMajor ? 2.5 : 2;
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, isMajor ? 42 : 26, 0, Math.PI * 2);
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
        // Big glowing purple reflectable orb with spinning cyan highlight ring (begging to be hit by Guangzhou Tower!)
        ctx.save();
        ctx.fillStyle = 'rgba(199, 125, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#c77dff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 3, state.time * 5, state.time * 5 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        S.drawLabel(ctx, '弹', b.x, b.y, '#ffffff', 12);
        ctx.restore();
      } else {
        ctx.fillStyle = b.color || '#ff4d6d';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player + Fulushou 3 orbiting wingmen + Chongqing Flying Kiss + Guangzhou Tower bat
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
      }

      // Supersonic / Qiuku Slip afterimage trail
      if (p.afterimages.length) {
        for (const af of p.afterimages) {
          const alpha = Math.max(0, (af.life / af.maxLife) * 0.42);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(af.x, af.y);
          ctx.rotate(af.tilt);
          ctx.fillStyle = af.color || '#38e8ff';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.w * 0.48, p.h * 0.48, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Chongqing "Flying Kiss" 2.5D perspective orbital crossover -> return to sides -> mouth-to-mouth kiss!
      if (state.kissEvent) {
        const ke = state.kissEvent;
        const tx = ke.targetX;
        const ty = ke.targetY;
        const armY = ty + 75;
        const rx = Math.min(142, W * 0.34);

        let fX, fY, fScale, fDepth, fRot;
        let pX, pY, pScale, pDepth, pRot;
        let alpha = 1;

        if (ke.phase === 'orbit') {
          const u = Math.min(1, ke.timer / 1.75);
          // Smooth 360° crossover: Left->Front->Right->Back->Left (Fairy) & Right->Back->Left->Front->Right (Prince)
          const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          const theta = ease * Math.PI * 2;
          const entryPop = Math.min(1, ke.timer / 0.25);

          const angF = Math.PI - theta;
          const angP = -theta;
          fDepth = Math.sin(angF); // +1 = front (closer/bigger), -1 = back (farther/smaller)
          pDepth = Math.sin(angP);

          fX = tx + Math.cos(angF) * rx;
          pX = tx + Math.cos(angP) * rx;
          fY = armY + fDepth * 28;
          pY = armY + pDepth * 28;
          fScale = (0.98 + fDepth * 0.28) * (0.65 + 0.35 * entryPop);
          pScale = (0.98 + pDepth * 0.28) * (0.65 + 0.35 * entryPop);
          fRot = -Math.cos(angF) * 0.22;
          pRot = -Math.cos(angP) * 0.22;
        } else if (ke.phase === 'clamp') {
          const u = Math.min(1, (ke.timer - 1.75) / 0.4);
          const ease = 1 - Math.pow(1 - u, 2);
          const dist = rx - ease * (rx - 45);
          fX = tx - dist;
          pX = tx + dist;
          fY = armY;
          pY = armY;
          fDepth = 0.2;
          pDepth = 0.2;
          fScale = 1.0 + ease * 0.08;
          pScale = 1.0 + ease * 0.08;
          fRot = 0.22 - ease * 0.06;
          pRot = -0.22 + ease * 0.06;
        } else if (ke.phase === 'kiss') {
          fX = tx - 45;
          pX = tx + 45;
          fY = armY;
          pY = armY;
          fDepth = 0.25;
          pDepth = 0.25;
          fScale = 1.08;
          pScale = 1.08;
          fRot = 0.16;
          pRot = -0.16;
        } else {
          const u = Math.min(1, (ke.timer - 3.3) / 0.55);
          const dist = 45 + u * 210;
          fX = tx - dist;
          pX = tx + dist;
          fY = armY + u * 18;
          pY = armY + u * 18;
          fDepth = 0;
          pDepth = 0;
          fScale = 1.08 - u * 0.25;
          pScale = 1.08 - u * 0.25;
          fRot = 0.15;
          pRot = -0.15;
          alpha = Math.max(0, 1 - u);
        }

        ctx.save();
        ctx.globalAlpha = alpha;

        // Soft pink romantic orbital glow + subtle perspective ring during rotation
        const spot = ctx.createRadialGradient(tx, ty, 12, tx, ty, 178);
        spot.addColorStop(0, 'rgba(255, 143, 171, 0.34)');
        spot.addColorStop(1, 'rgba(255, 143, 171, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, W, H);

        if (ke.phase === 'orbit') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 143, 171, 0.35)';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.ellipse(tx, armY - 40, rx, 30, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const drawFairy = (xPos, yPos, sc, rot, depth) => {
          ctx.save();
          ctx.translate(xPos, yPos);
          ctx.scale(sc, sc);
          ctx.rotate(rot);
          if (depth < -0.15) ctx.globalAlpha *= 0.78;
          if (S.hasImage('prop_kiss_left')) {
            S.drawSprite(ctx, 'prop_kiss_left', -55, -182, 110, 240, { time: state.time });
          } else {
            ctx.fillStyle = '#00b4d8';
            ctx.strokeStyle = '#ffd166';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(-42, -96, 56, 138, 16);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffe5d9';
            ctx.beginPath();
            ctx.arc(-8, -112, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#2b2d42';
            ctx.beginPath();
            ctx.arc(-22, -124, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ff8fab';
            ctx.beginPath();
            ctx.ellipse(22, -74, 24, 9, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            S.drawLabel(ctx, '仙女', -14, -24, '#ffffff', 13);
          }
          ctx.restore();
        };

        const drawPrince = (xPos, yPos, sc, rot, depth) => {
          ctx.save();
          ctx.translate(xPos, yPos);
          ctx.scale(sc, sc);
          ctx.rotate(rot);
          if (depth < -0.15) ctx.globalAlpha *= 0.78;
          if (S.hasImage('prop_kiss_right')) {
            S.drawSprite(ctx, 'prop_kiss_right', -55, -182, 110, 240, { time: state.time });
          } else {
            ctx.fillStyle = '#e63946';
            ctx.strokeStyle = '#ffd166';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(-14, -96, 56, 138, 16);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffe5d9';
            ctx.beginPath();
            ctx.arc(8, -112, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffd166';
            ctx.beginPath();
            ctx.moveTo(-4, -130);
            ctx.lineTo(8, -144);
            ctx.lineTo(20, -130);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffd166';
            ctx.beginPath();
            ctx.ellipse(-22, -74, 24, 9, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            S.drawLabel(ctx, '王子', 14, -24, '#fff7d6', 13);
          }
          ctx.restore();
        };

        // Z-order sort by depth so the closer/larger statue ALWAYS renders in front of the farther/smaller one!
        const actors = [
          { depth: fDepth, draw: () => drawFairy(fX, fY, fScale, fRot, fDepth) },
          { depth: pDepth, draw: () => drawPrince(pX, pY, pScale, pRot, pDepth) }
        ];
        actors.sort((a, b) => a.depth - b.depth);
        actors[0].draw();
        actors[1].draw();

        // Giant glowing "💋 啵——！" heart burst right between them during kiss phase!
        if (ke.phase === 'kiss') {
          const pulse = 1 + Math.sin(ke.timer * 24) * 0.14;
          ctx.save();
          ctx.translate(tx, ty - 28);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = '#ff4d8d';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, 16);
          ctx.bezierCurveTo(-30, -6, -34, -32, -12, -32);
          ctx.bezierCurveTo(-2, -32, 0, -22, 0, -18);
          ctx.bezierCurveTo(0, -22, 2, -32, 12, -32);
          ctx.bezierCurveTo(34, -32, 30, -6, 0, 16);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          S.drawLabel(ctx, '啵——!!', 0, -10, '#ffffff', 14);
          ctx.restore();
        }
        ctx.restore();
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
          ctx.fillStyle = k === 0 && p.fuBlockCd <= 0 ? 'rgba(255, 209, 102, 0.34)' : 'rgba(255, 209, 102, 0.2)';
          ctx.beginPath();
          ctx.arc(ox, oy, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          S.drawSprite(ctx, spId, ox - 20, oy - 36, 40, 72, { time: state.time, label: labels[k] });
        }
      }

      // Shield ring (cyan tint for Suzhou Qiuku!)
      if (p.shield > 0) {
        ctx.strokeStyle = state.pickedGate1 === 'qiuku' ? 'rgba(144, 224, 239, 0.9)' : 'rgba(255, 209, 102, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 40, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Suzhou Qiuku Phase Slip ring (ready / active / recharging)
      if (state.pickedGate1 === 'qiuku') {
        ctx.save();
        if (p.qiukuSlipTimer > 0) {
          ctx.strokeStyle = '#90e0ef';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 45 + Math.sin(state.time * 36) * 3, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.qiukuSlipCd <= 0) {
          ctx.strokeStyle = `rgba(144, 224, 239, ${0.58 + Math.sin(state.time * 8) * 0.2})`;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, 35, state.time * 2.2, state.time * 2.2 + Math.PI * 2);
          ctx.stroke();
        } else {
          const prog = Math.max(0, Math.min(1, 1 - p.qiukuSlipCd / 4.5));
          ctx.strokeStyle = 'rgba(144, 224, 239, 0.42)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 35, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
          ctx.stroke();
        }
        ctx.restore();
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
        // Mach shock-cone glow ahead of Snowman (brightens when sonic bullet-shatter shield is active!)
        ctx.save();
        ctx.strokeStyle = p.sonicActive ? '#ffffff' : 'rgba(56, 232, 255, 0.72)';
        ctx.lineWidth = p.sonicActive ? 5 : 3;
        ctx.beginPath();
        ctx.arc(0, -10, 46 + Math.sin(state.time * 24) * 3, Math.PI * 1.08, Math.PI * 1.92);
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

      if ((p.invuln > 0 && Math.floor(state.time * 16) % 2 === 0) || p.qiukuSlipTimer > 0) {
        ctx.globalAlpha = p.qiukuSlipTimer > 0 ? 0.62 : 0.4;
      }
      S.drawSprite(ctx, 'player_snowman', -p.w / 2, -p.h / 2, p.w, p.h, { time: state.time, cape: true, backView: true });
      ctx.restore();

      // Subtle core hitbox indicator dot so no-hit runners can read graze margins clearly!
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeStyle = state.damageTaken === 0 ? '#ffd166' : '#38e8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.2 + Math.sin(state.time * 10) * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Guangzhou Tower Baseball Bat!
      if (p.cantonTimer > 0) {
        const swingProg = p.swingAnim > 0 ? 1 - p.swingAnim / 0.28 : 0;
        const rot = p.swingAnim > 0 ? -1.45 + swingProg * 2.9 : -1.15 + Math.sin(state.time * 8) * 0.1;

        if (p.swingAnim > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 232, 255, 0.72)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(p.x, p.y - 24, 98, -Math.PI * 0.94, -Math.PI * 0.06);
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

    // Shockwaves
    if (state.shockwaves.length) {
      ctx.save();
      for (const sw of state.shockwaves) {
        const alpha = Math.max(0, sw.life / sw.maxLife);
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 4 * alpha + 1;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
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

    // Floating combat callouts (Perfect Parry, Armor Break, Graze, Level Up, etc.)
    if (state.floatTexts.length) {
      ctx.save();
      for (const ft of state.floatTexts) {
        ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
        S.drawLabel(ctx, ft.text, ft.x, ft.y, ft.color, ft.size);
      }
      ctx.restore();
    }

    // Dramatic white flash on Boss phase break / kill shot
    if (state.whiteFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, state.whiteFlash)})`;
      ctx.fillRect(-20, -20, W + 40, H + 40);
      ctx.restore();
    }

    drawHUD();
  }

  function drawHUD() {
    const p = state.player;
    const S = global.SpriteBank;

    // Top-left HP & score (auto-fit pill width so '✨无伤' never overflows)
    ctx.save();
    let hearts = '';
    for (let i = 0; i < p.maxHp; i++) hearts += i < p.hp ? '❤️' : '🤍';
    if (p.shield > 0) hearts += ' 🛡️'.repeat(p.shield);
    ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    const noHitTag = state.damageTaken === 0 ? ' · ✨无伤' : '';
    const scoreLine = `得分 ${state.score}  |  本垒打 ${state.homeruns}${noHitTag}`;
    const hudW = Math.min(W - 60, Math.max(232, Math.ceil(Math.max(ctx.measureText(hearts).width, ctx.measureText(scoreLine).width)) + 24));
    ctx.fillStyle = 'rgba(10, 15, 34, 0.72)';
    ctx.beginPath();
    ctx.roundRect(10, 10, hudW, 52, 12);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(hearts, 20, 30);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(scoreLine, 20, 50);
    ctx.restore();

    // Active buff & build chips
    let buffY = 74;
    if (state.mode === 'BOSS' || state.miniBoss) buffY = 102;
    if (p.cantonTimer > 0) {
      S.drawLabel(ctx, `🗼 广州塔弹反 ${p.cantonTimer.toFixed(1)}s`, 84, buffY, '#38e8ff', 12);
      buffY += 18;
    }
    if (state.kissEvent) {
      S.drawLabel(ctx, state.kissEvent.phase === 'kiss' ? '💋 爱的夹心暴击!' : '💋 飞天之吻合拢中...', 96, buffY, '#ff8fab', 12);
      buffY += 18;
    }
    if (p.fulushouTimer > 0) {
      S.drawLabel(ctx, `🍑 福禄寿护体 ${p.fulushouTimer.toFixed(1)}s`, 88, buffY, '#ffd166', 12);
      buffY += 18;
    }
    if (p.lujiazuiTimer > 0) {
      S.drawLabel(ctx, `🏙️ 陆家嘴三件套 ${p.lujiazuiTimer.toFixed(1)}s`, 92, buffY, '#72efdd', 12);
      buffY += 18;
    }
    if (p.cctvTimer > 0) {
      const sonicTag = p.sonicActive ? '音爆护盾!' : '漂移加速';
      S.drawLabel(ctx, `🚀 大裤衩(${sonicTag}) ${p.cctvTimer.toFixed(1)}s`, 112, buffY, '#38e8ff', 12);
      buffY += 18;
    }
    if (p.fireLevel >= 2) {
      const buildTag = state.pickedGate1 === 'coin' ? '铜钱流' : state.pickedGate1 === 'qiuku' ? '秋裤流' : '火力';
      S.drawLabel(ctx, `🔥 ${buildTag} Lv${p.fireLevel}`, 66, buffY, '#ffd166', 11);
      buffY += 18;
    }
    if (state.pickedGate1 === 'qiuku') {
      const slipText =
        p.qiukuSlipTimer > 0
          ? '🩲 秋裤穿弹虚化!'
          : p.qiukuSlipCd <= 0
            ? '🩲 秋裤滑步就绪'
            : `🩲 滑步充能 ${p.qiukuSlipCd.toFixed(1)}s`;
      S.drawLabel(ctx, slipText, 82, buffY, '#90e0ef', 11);
    }

    // Mini-Boss HP bar during mid-stage climax
    if (state.mode === 'ASCENT' && state.miniBoss) {
      const mb = state.miniBoss;
      const pct = Math.max(0, mb.hp / mb.maxHp);
      ctx.fillStyle = 'rgba(10, 15, 34, 0.8)';
      ctx.beginPath();
      ctx.roundRect(16, 68, W - 32, 22, 8);
      ctx.fill();
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath();
      ctx.roundRect(20, 71, (W - 40) * pct, 16, 6);
      ctx.fill();
      S.drawLabel(ctx, '外星巡逻母舰 (击破掉火力核心)', W / 2, 79, '#ffffff', 11);
    }

    // Minimal altitude progress bar during Ascent (never spoils Boss phases!)
    if (state.mode === 'ASCENT') {
      const pct = Math.max(0, Math.min(1, state.ascentTime / state.ascentDuration));
      const barX = 24;
      const barW = W - 48;
      const barY = H - 22;
      ctx.save();
      ctx.fillStyle = 'rgba(10, 15, 34, 0.65)';
      ctx.beginPath();
      ctx.roundRect(barX - 6, barY - 12, barW + 12, 24, 10);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 5, 3);
      ctx.fill();

      ctx.fillStyle = state.miniBoss ? '#ff4d6d' : '#38e8ff';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW * pct, 5, 3);
      ctx.fill();

      const stages = [
        { p: 0.0, label: '外滩' },
        { p: 0.33, label: '云层' },
        { p: 0.66, label: '平流层' },
        { p: 1.0, label: '深空' }
      ];
      ctx.font = '700 9px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const st of stages) {
        const sx = barX + barW * st.p;
        ctx.fillStyle = pct >= st.p ? '#ffd166' : 'rgba(255, 255, 255, 0.55)';
        ctx.fillText(st.label, sx, barY - 2);
      }

      // Moving altitude pip
      const pipX = barX + barW * pct;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = state.miniBoss ? '#ff4d6d' : '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pipX, barY + 2.5, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Main Boss HP bar (single active bar shown; do not spoil remaining phase bars)
    if (state.mode === 'BOSS' && state.boss) {
      const b = state.boss;
      const pct = Math.max(0, Math.min(1, b.hp / b.maxHp));
      ctx.fillStyle = 'rgba(10, 15, 34, 0.84)';
      ctx.beginPath();
      ctx.roundRect(16, 68, W - 32, 24, 8);
      ctx.fill();

      ctx.fillStyle = b.stunTimer > 0 ? '#ffd166' : b.phase === 3 ? '#ff3b5c' : b.phase === 2 ? '#c77dff' : '#ff7b47';
      ctx.beginPath();
      ctx.roundRect(20, 72, (W - 40) * pct, 16, 6);
      ctx.fill();

      const statusSuffix = b.stunTimer > 0 ? ' · 破防眩晕!' : b.vulnerableTimer > 0 ? ' · 易伤!' : '';
      S.drawLabel(ctx, `星际东方明珠${statusSuffix}`, W / 2, 80, '#ffffff', 11);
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

  let danmakuLayerDirty = false;
  function drawDanmakuLayer() {
    const hasDanmaku = state.danmaku.length > 0;
    if (danmakuCanvas && dCtx !== ctx && (hasDanmaku || danmakuLayerDirty)) {
      dCtx.clearRect(0, 0, W, H);
    }
    danmakuLayerDirty = hasDanmaku;
    if (!hasDanmaku) return;
    dCtx.save();
    try {
      dCtx.globalAlpha = 0.94;
      dCtx.textAlign = 'left';
      dCtx.textBaseline = 'middle';
      dCtx.lineJoin = 'round';
      dCtx.lineCap = 'round';
      dCtx.miterLimit = 2;
      for (const d of state.danmaku) {
        dCtx.font = `700 ${d.size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        dCtx.lineWidth = 2.4;
        dCtx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
        dCtx.strokeText(d.text, d.x, d.y);
        dCtx.fillStyle = d.color;
        dCtx.fillText(d.text, d.x, d.y);
      }
    } finally {
      dCtx.restore();
    }
  }

  function render() {
    ctx.save();
    try {
      if (state.shake > 0) {
        ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
      }

      drawBackground();

      if (state.mode === 'TITLE') {
        global.SpriteBank.drawSprite(ctx, 'boss_pearl_clean', W / 2 - 58, H - 300, 116, 230, { time: state.time });
        global.SpriteBank.drawSprite(ctx, 'player_snowman', 72, H - 150, 52, 68, { time: state.time, cape: true });
      } else if (state.mode === 'INTRO') {
        global.SnowkingCutscenes.drawIntro(ctx, W, H, state);
      } else if (state.mode === 'INTRO_LAUNCH') {
        global.SnowkingCutscenes.drawLaunchCutscene(ctx, W, H, state);
      } else if (state.mode === 'ASCENT' || state.mode === 'BOSS') {
        drawGameplay();
      } else if (state.mode === 'ENDING_WIN') {
        global.SnowkingCutscenes.drawEndingWin(ctx, W, H, state, isHiddenZhengzhouEnding());
      } else if (state.mode === 'ENDING_LOSE') {
        drawGameplay();
      }
    } finally {
      ctx.restore();
    }
    drawDanmakuLayer();
  }

  // --- Event Listeners ---
  function getCanvasPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  canvas.addEventListener('pointerdown', (e) => {
    global.SoundFX.unlock();
    if (state.mode === 'INTRO') {
      advanceComicPanel();
      return;
    }
    if (state.mode === 'INTRO_LAUNCH') {
      // Alien abduction cutscene cannot be skipped
      return;
    }
    // Secondary finger during active drag: allow tapping near Ult button without stealing primary drag!
    if (pointer.active && pointer.id !== e.pointerId) {
      if (!btnUlt.disabled && !actionPads.classList.contains('hidden')) {
        const rect = btnUlt.getBoundingClientRect();
        const pad = 18;
        if (
          e.clientX >= rect.left - pad &&
          e.clientX <= rect.right + pad &&
          e.clientY >= rect.top - pad &&
          e.clientY <= rect.bottom + pad
        ) {
          triggerUlt();
        }
      }
      return;
    }
    const pos = getCanvasPos(e.clientX, e.clientY);
    if (!pos) return;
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
    if (!pos) return;
    const dragMult = state.player.cctvTimer > 0 ? 1.55 : 1.0;
    pointer.targetX = Math.max(28, Math.min(W - 28, pointer.targetX + (pos.x - pointer.lastX) * dragMult));
    pointer.targetY = Math.max(90, Math.min(H - 56, pointer.targetY + (pos.y - pointer.lastY) * dragMult));
    pointer.lastX = pos.x;
    pointer.lastY = pos.y;
  });

  function releasePointer(e) {
    if (pointer.id !== null && e && e.pointerId != null && e.pointerId !== pointer.id) return;
    pointer.active = false;
    pointer.id = null;
  }
  window.addEventListener('pointerup', releasePointer);
  window.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('lostpointercapture', releasePointer);

  // Multi-touch safety + prevent iOS Safari / WeChat rubber-band pull-down scrolling on stage
  if (stageWrap) {
    stageWrap.addEventListener('touchstart', (e) => {
      if (btnUlt.disabled || actionPads.classList.contains('hidden')) return;
      const rect = btnUlt.getBoundingClientRect();
      const pad = 18;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (
          t.clientX >= rect.left - pad &&
          t.clientX <= rect.right + pad &&
          t.clientY >= rect.top - pad &&
          t.clientY <= rect.bottom + pad
        ) {
          global.SoundFX.unlock();
          triggerUlt();
          break;
        }
      }
    }, { passive: true });
    stageWrap.addEventListener('touchmove', (e) => {
      e.preventDefault();
    }, { passive: false });
  }

  window.addEventListener('blur', clearInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInputs();
      if ((state.mode === 'ASCENT' || state.mode === 'BOSS') && !state.paused) {
        setPaused(true);
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state.mode === 'ASCENT' || state.mode === 'BOSS' || state.mode === 'INTRO' || state.mode === 'INTRO_LAUNCH') {
        e.preventDefault();
        setPaused(!state.paused);
      }
      return;
    }
    if (state.paused) return;
    keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'KeyJ') {
      if (state.mode === 'INTRO') {
        e.preventDefault();
        advanceComicPanel();
      } else if (state.mode === 'INTRO_LAUNCH') {
        e.preventDefault();
      } else if (state.mode === 'ASCENT' || state.mode === 'BOSS') {
        e.preventDefault();
        triggerSwing(true);
      }
    } else if (e.code === 'KeyK') {
      triggerUlt();
    } else if (e.code === 'Enter') {
      if (state.mode === 'TITLE') startPlay();
      else if (state.mode === 'INTRO') advanceComicPanel();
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
    }
  });

  // Multi-touch friendly Ult trigger: fires immediately on second-finger touchstart / pointerdown
  // even while the other hand is holding & dragging on canvas!
  function handleUltPress(e) {
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    global.SoundFX.unlock();
    triggerUlt();
  }
  btnUlt.addEventListener('touchstart', handleUltPress, { passive: false });
  btnUlt.addEventListener('pointerdown', handleUltPress);
  btnUlt.addEventListener('click', (e) => {
    e.stopPropagation();
    global.SoundFX.unlock();
    triggerUlt();
  });

  // --- Ult Button Corner Switch & Pause/Settings Modal ---
  let ultSide = 'right';
  try {
    if (localStorage.getItem('snowking_ult_side') === 'left') ultSide = 'left';
  } catch (_err) {}

  function syncPauseUI() {
    const isEnding = state.mode === 'ENDING_WIN' || state.mode === 'ENDING_LOSE';
    const inGame =
      state.mode === 'INTRO' ||
      state.mode === 'INTRO_LAUNCH' ||
      state.mode === 'ASCENT' ||
      state.mode === 'BOSS';
    if (btnPause) {
      btnPause.classList.toggle('hidden', isEnding);
      btnPause.textContent = inGame ? '⏸️' : '⚙️';
      btnPause.title = inGame ? '暂停 / 操控设置' : '操控设置';
    }
    if (pauseBadge) pauseBadge.textContent = inGame ? '游戏暂停' : '操控设置';
    if (pauseTitle) pauseTitle.textContent = inGame ? '休息一下 · 调整操控' : '调整顺手的操作方式';
    if (btnResume) btnResume.textContent = inGame ? '继续战斗' : '完成设置';
    if (btnPauseRestart) btnPauseRestart.classList.toggle('hidden', !inGame);

    if (btnUltSide) {
      btnUltSide.textContent = ultSide === 'left' ? '🚀 大招位置：左下角（点击换边）' : '🚀 大招位置：右下角（点击换边）';
      btnUltSide.classList.toggle('active', ultSide === 'left');
    }
    if (btnTilt) {
      btnTilt.textContent = tilt.enabled ? '📱 手机倾斜操控：已开启（点击关闭）' : '📱 手机倾斜操控：已关闭（点击开启）';
      btnTilt.classList.toggle('active', tilt.enabled);
    }
    if (btnTiltRecal) {
      btnTiltRecal.classList.toggle('hidden', !tilt.enabled);
    }
    const mutedNow = global.SoundFX.isMuted();
    if (btnMute) btnMute.textContent = mutedNow ? '🔇' : '🔊';
    if (btnPauseMute) {
      btnPauseMute.textContent = mutedNow ? '🔇 音效与音乐：已静音' : '🔊 音效与音乐：开启';
      btnPauseMute.classList.toggle('active', !mutedNow);
    }
  }

  function setPaused(flag) {
    const next = !!flag;
    state.paused = next;
    if (next) clearInputs();
    if (overlayPause) overlayPause.classList.toggle('hidden', !next);
    const inGame =
      state.mode === 'INTRO' ||
      state.mode === 'INTRO_LAUNCH' ||
      state.mode === 'ASCENT' ||
      state.mode === 'BOSS';
    if (inGame) {
      global.SoundFX.setPaused(next);
    }
    syncPauseUI();
  }

  function applyUltSide(side, showToast = false) {
    ultSide = side === 'left' ? 'left' : 'right';
    if (actionPads) actionPads.classList.toggle('left-side', ultSide === 'left');
    try {
      localStorage.setItem('snowking_ult_side', ultSide);
    } catch (_err) {}
    syncPauseUI();
    if (showToast) {
      showBanner(
        ultSide === 'left' ? '🚀 大招已移至左下角' : '🚀 大招已移至右下角',
        '随时可在暂停/设置中切换左右',
        1.6
      );
    }
  }
  applyUltSide(ultSide, false);

  if (btnPause) {
    btnPause.addEventListener('click', () => {
      global.SoundFX.unlock();
      setPaused(!state.paused);
    });
  }
  if (btnResume) {
    btnResume.addEventListener('click', () => {
      global.SoundFX.unlock();
      setPaused(false);
    });
  }
  if (btnPauseRestart) {
    btnPauseRestart.addEventListener('click', () => {
      setPaused(false);
      startPlay();
    });
  }
  if (btnUltSide) {
    btnUltSide.addEventListener('click', () => {
      global.SoundFX.unlock();
      applyUltSide(ultSide === 'left' ? 'right' : 'left', true);
    });
  }
  if (btnTiltRecal) {
    btnTiltRecal.addEventListener('click', () => {
      if (!tilt.enabled) return;
      recalibrateTilt();
      showBanner('🧭 握姿零点已重新校准', '恢复战斗后即按当前角度操控', 1.6);
    });
  }

  // --- Mobile Tilt (DeviceOrientation) Control: default OFF, instant sensitive response ---
  function handleDeviceOrientation(e) {
    if (!tilt.enabled) return;
    const g = e && typeof e.gamma === 'number' && Number.isFinite(e.gamma) ? e.gamma : null;
    const b = e && typeof e.beta === 'number' && Number.isFinite(e.beta) ? e.beta : null;
    if (g === null || b === null) return;
    tilt.hasData = true;
    if (tilt.baseGamma === null || tilt.baseBeta === null) {
      tilt.baseGamma = Math.max(-35, Math.min(35, g));
      tilt.baseBeta = Math.max(24, Math.min(62, b));
      tilt.lastValidGamma = g;
    }

    // Anti-90°-Euler-flip guard: reject sudden gamma spikes when phone nears vertical (|beta| > 72°)
    let safeGamma = g;
    if (Math.abs(b) > 84 || (Math.abs(b) > 72 && Math.abs(g - tilt.lastValidGamma) > 40)) {
      safeGamma = tilt.lastValidGamma;
    } else {
      tilt.lastValidGamma = g;
    }
    const rollStability = Math.abs(b) > 76 ? Math.max(0.2, 1 - (Math.abs(b) - 76) / 14) : 1;
    const dg = (safeGamma - tilt.baseGamma) * rollStability;
    const db = b - tilt.baseBeta;

    // Horizontal axis: crisp 1.6° deadzone, 13° full speed
    const deadX = 1.6;
    const maxX = 13.0;
    let targetDx = 0;
    if (Math.abs(dg) > deadX) {
      const signX = dg > 0 ? 1 : -1;
      targetDx = signX * Math.min(1, (Math.abs(dg) - deadX) / (maxX - deadX));
    }

    // Responsive asymmetric vertical axis:
    // - Forward (db < 0, tilting flatter): 2.8° deadzone, 17° full, capped at -0.85
    // - Backward (db > 0, lifting up): 0.8° deadzone, 7.5° full-power, boosted to +1.35
    let targetDy = 0;
    if (db < -2.8) {
      const tFwd = Math.min(1, (-db - 2.8) / (17.0 - 2.8));
      targetDy = -Math.pow(tFwd, 1.15) * 0.85;
    } else if (db > 0.8) {
      const tBack = Math.min(1, (db - 0.8) / (7.5 - 0.8));
      targetDy = Math.pow(tBack, 0.78) * 1.35;
    }

    const smoothY = targetDy > tilt.dy ? 0.78 : 0.6;
    tilt.dx += (targetDx - tilt.dx) * 0.72;
    tilt.dy += (targetDy - tilt.dy) * smoothY;
    if (targetDx === 0 && Math.abs(tilt.dx) < 0.01) tilt.dx = 0;
    if (targetDy === 0 && Math.abs(tilt.dy) < 0.01) tilt.dy = 0;
  }

  function recalibrateTilt() {
    tilt.baseGamma = null;
    tilt.baseBeta = null;
    tilt.dx = 0;
    tilt.dy = 0;
  }

  function setTiltEnabled(enable, opts = {}) {
    const silent = !!opts.silent;
    tilt.enabled = !!enable;
    recalibrateTilt();
    if (tilt.enabled && !tilt.listening) {
      tilt.listening = true;
      window.addEventListener('deviceorientation', handleDeviceOrientation);
    }
    syncPauseUI();
    if (!silent) {
      if (tilt.enabled) {
        showBanner('📱 倾斜操控已开启', '已自动校准握姿，轻倾手机走位！', 2.0);
      } else {
        showBanner('📱 倾斜操控已关闭', '恢复单指滑动走位', 1.6);
      }
    }
  }

  if (btnTilt) {
    btnTilt.addEventListener('click', () => {
      global.SoundFX.unlock();
      if (tilt.enabled) {
        tilt.userDisabled = true;
        setTiltEnabled(false);
        return;
      }
      if (!tilt.supported) {
        showBanner('当前设备不支持倾斜传感器', '请在手机浏览器（HTTPS）中体验倾斜模式', 2.2);
        return;
      }
      tilt.userDisabled = false;
      if (tilt.needsPermission) {
        window.DeviceOrientationEvent.requestPermission()
          .then((res) => {
            if (res === 'granted') {
              setTiltEnabled(true);
            } else {
              showBanner('未获得传感器权限', '请在系统/浏览器设置中允许动作与方向访问', 2.2);
            }
          })
          .catch(() => {
            showBanner('倾斜授权失败', '请确认通过 HTTPS 打开页面并允许传感器权限', 2.2);
          });
      } else {
        setTiltEnabled(true);
      }
    });
  }

  function toggleMute() {
    const next = !global.SoundFX.isMuted();
    global.SoundFX.setMuted(next);
    syncPauseUI();
  }
  btnMute.addEventListener('click', toggleMute);
  if (btnPauseMute) btnPauseMute.addEventListener('click', toggleMute);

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
    if (action === 'kiss') spawnPickup('kiss', state.player.x, 120);
    if (action === 'miniboss') {
      state.mode = 'ASCENT';
      state.ascentTime = 51.5;
      state.scriptFlags.miniboss1 = true;
      spawnMiniBoss();
    }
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

  // Main loop with fault-tolerant guard & diagnostic breadcrumb
  let lastTs = null;
  let rafErrorCount = 0;
  function loop(ts) {
    if (lastTs === null) lastTs = ts;
    const rawDt = Number.isFinite(ts) ? (ts - lastTs) / 1000 : 0;
    const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(0.05, rawDt)) : 0;
    if (Number.isFinite(ts)) lastTs = ts;

    let ok = false;
    try {
      update(dt);
      render();
      ok = true;
      rafErrorCount = 0;
    } catch (err) {
      rafErrorCount++;
      const b = state.boss;
      const info = {
        message: err && err.message ? err.message : String(err),
        stack: err && err.stack ? String(err.stack).slice(0, 800) : '',
        mode: state.mode,
        ascentTime: Number(state.ascentTime.toFixed(2)),
        bossPhase: b ? b.phase : null,
        bossY: b ? Math.round(b.y) : null,
        dt,
        count: rafErrorCount
      };
      global.__LAST_GAME_ERROR__ = info;
      if (rafErrorCount === 1 || rafErrorCount % 30 === 0) {
        console.error('[snowking] loop error:', err, info);
      }
      if (IS_DEBUG && copySourceNoteEl) {
        copySourceNoteEl.classList.remove('hidden');
        copySourceNoteEl.textContent = `ERR(${rafErrorCount}): ${info.message}`;
      }
    }
    if (ok || rafErrorCount < 12) {
      requestAnimationFrame(loop);
    }
  }

  // Boot immediately with bundled defaults so slow networks never stall first paint (Tilt stays OFF by default)
  global.SpriteBank.preloadSprites();
  resetGame();
  applyCopyToDOM();
  syncPauseUI();
  requestAnimationFrame(loop);
  global.CopyStore.load().then(() => {
    applyCopyToDOM();
  });
})(window);
