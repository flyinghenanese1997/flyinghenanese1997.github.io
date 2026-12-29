(function (global) {
  let ctx = null;
  let masterOut = null;
  let towerNoiseBuf = null;
  let hatNoiseBuf = null;
  let muted = false;
  let paused = false;
  let pausedByVisibility = false;
  const lastSfxMs = {};

  const NOTE_FREQ = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // --- Track 1: Oh! Susanna (Stephen Foster, 1848, Public Domain) — 64 beats ---
  const SUSANNA_MELODY = [
    [72, 0.5], [74, 0.5],
    [76, 1], [79, 1], [79, 1.5], [81, 0.5],
    [79, 1], [76, 1], [72, 1.5], [74, 0.5],
    [76, 1], [76, 1], [74, 1], [72, 1],
    [74, 3], [72, 0.5], [74, 0.5],

    [76, 1], [79, 1], [79, 1.5], [81, 0.5],
    [79, 1], [76, 1], [72, 1.5], [74, 0.5],
    [76, 1], [76, 1], [74, 1], [74, 1],
    [72, 3], [null, 1],

    [77, 2], [77, 2],
    [81, 1], [81, 2], [81, 1],
    [79, 1], [79, 1], [76, 1], [72, 1],
    [74, 3], [72, 0.5], [74, 0.5],

    [76, 1], [79, 1], [79, 1.5], [81, 0.5],
    [79, 1], [76, 1], [72, 1.5], [74, 0.5],
    [76, 1], [76, 1], [74, 1], [74, 1],
    [72, 3]
  ];

  const SUSANNA_CHORDS = [
    [48, 60, 64], [48, 60, 64], [48, 60, 64], [43, 59, 62],
    [48, 60, 64], [48, 60, 64], [43, 59, 62], [48, 60, 64],
    [41, 57, 60], [41, 57, 60], [48, 60, 64], [43, 59, 62],
    [48, 60, 64], [48, 60, 64], [43, 59, 62], [48, 60, 64]
  ];

  // --- Track 2: Ye Shanghai (夜上海) — 1940s Shanghai lounge jazz synth, 32 beats ---
  // Key of C major / A minor jazz feel, 108 BPM, instrumental only
  const YESHANGHAI_MELODY = [
    // "夜 上 海——" (E5 G5 A5---)
    [76, 0.5], [79, 0.5], [81, 2.5], [null, 0.5],
    // "夜 上 海——" (E5 G5 A5---)
    [76, 0.5], [79, 0.5], [81, 2.5], [null, 0.5],
    // "你 是 个 不 夜 城——" (C6 A5 G5 E5 D5 E5---)
    [84, 1], [81, 0.5], [79, 0.5], [76, 1], [74, 1],
    [76, 3.0], [null, 1.0],
    // "华 灯 起， 车 声 响，" (A5 G5 E5-- G5 E5 D5--)
    [81, 0.5], [79, 0.5], [76, 2.0], [79, 0.5], [76, 0.5],
    [74, 2.0], [76, 0.5], [74, 0.5], [72, 1.0],
    // "歌 舞 升 平——" (A4---)
    [69, 3.0], [null, 1.0],
    // Jazz turnaround fill back to top
    [72, 1.0], [74, 1.0], [76, 1.0], [74, 1.0]
  ];

  const YESHANGHAI_CHORDS = [
    // 8 bars (32 beats): Am7, Am7, C6, E7, Am7, Dm7, Am7, G7
    [45, 60, 64], [45, 60, 64], [48, 64, 67], [40, 56, 62],
    [45, 60, 64], [50, 60, 65], [45, 60, 64], [43, 59, 65]
  ];

  // Optional custom MP3 drop-in support (assets/audio/ye_shanghai.mp3; set susanna.available=true if oh_susanna.mp3 is added)
  const customAudio = {
    yeshanghai: { el: null, ready: false, failed: false, available: true, preferFile: true, loop: false, volume: 0.78 },
    susanna: { el: null, ready: false, failed: false, available: false, preferFile: false, loop: true, volume: 0.5 }
  };

  let onBgmEnded = null;

  function probeCustomTrack(name, path) {
    const cfg = customAudio[name];
    if (!cfg || !cfg.available) return;
    try {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = cfg.loop;
      el.volume = cfg.volume;
      el.addEventListener('loadedmetadata', () => {
        cfg.ready = true;
      });
      el.addEventListener('canplaythrough', () => {
        cfg.ready = true;
      });
      el.addEventListener('error', () => {
        cfg.failed = true;
        if (bgm.playing && bgm.track === name && !muted && !bgm.timerId) {
          startSynthBgm(name, true);
        }
      });
      el.addEventListener('ended', () => {
        if (bgm.playing && bgm.track === name && typeof onBgmEnded === 'function') {
          const cb = onBgmEnded;
          onBgmEnded = null;
          cb();
        }
      });
      el.src = path;
      cfg.el = el;
    } catch (_e) {
      cfg.failed = true;
    }
  }
  const AUDIO_VER = global.APP_VERSION || '20261228e';
  probeCustomTrack('yeshanghai', `./assets/audio/ye_shanghai.mp3?v=${AUDIO_VER}`);
  probeCustomTrack('susanna', `./assets/audio/oh_susanna.mp3?v=${AUDIO_VER}`);

  const bgm = {
    playing: false,
    track: 'susanna', // 'yeshanghai' | 'susanna'
    tempoMult: 1.0,
    intensity: 0, // 0: normal ascent, 1: miniboss / boss P1-P2, 2: boss P3 climax
    loopCount: 0,
    melodyIdx: 0,
    nextMelodyTime: 0,
    beatIdx: 0,
    nextBeatTime: 0,
    timerId: null
  };

  function resyncSynthBgmIfNeeded() {
    if (paused || !bgm.playing || muted || !ctx || ctx.state !== 'running') return;
    if (SoundFX.isCustomTrackActive(bgm.track)) return;
    const isJazz = bgm.track === 'yeshanghai';
    const mult = Number.isFinite(bgm.tempoMult) && bgm.tempoMult > 0 ? bgm.tempoMult : 1.0;
    const beatSec = 60 / ((isJazz ? 108 : 152) * (isJazz ? 1.0 : mult));
    if (!bgm.timerId) {
      bgm.nextMelodyTime = ctx.currentTime + 0.05;
      bgm.nextBeatTime = ctx.currentTime + 0.05 + (isJazz ? 0 : beatSec);
      bgm.timerId = setInterval(bgmTick, 60);
    } else if (bgm.nextMelodyTime < ctx.currentTime - 0.3 || bgm.nextMelodyTime > ctx.currentTime + 2.0) {
      bgm.nextMelodyTime = ctx.currentTime + 0.05;
      bgm.nextBeatTime = ctx.currentTime + 0.05 + (isJazz ? 0 : beatSec);
    }
    bgmTick();
  }

  function kickSilentBuffer(c) {
    try {
      const buf = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(c.destination);
      src.start(0);
    } catch (_e) {}
  }

  function ensureCtx(fromUserGesture = false) {
    if (muted || paused) return null;
    try {
      if (ctx && ctx.state === 'closed') {
        ctx = null;
        masterOut = null;
        towerNoiseBuf = null;
        hatNoiseBuf = null;
      }
      if (!ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
        ctx.onstatechange = () => {
          if (ctx && ctx.state === 'running') {
            resyncSynthBgmIfNeeded();
          }
        };
        // Route all Web Audio output through a soft limiter to avoid speaker clipping
        const gain = ctx.createGain();
        gain.gain.value = 0.85;
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -10;
          comp.knee.value = 12;
          comp.ratio.value = 8;
          comp.attack.value = 0.004;
          comp.release.value = 0.12;
          gain.connect(comp);
          comp.connect(ctx.destination);
        } else {
          gain.connect(ctx.destination);
        }
        masterOut = gain;
        towerNoiseBuf = null;
        hatNoiseBuf = null;
      }
      if (fromUserGesture && ctx.state !== 'running') {
        // iOS Safari / WeChat WKWebView requires starting a buffer source inside a user gesture to unlock Web Audio
        kickSilentBuffer(ctx);
      }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        const p = ctx.resume();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            resyncSynthBgmIfNeeded();
          }).catch(() => {});
        }
      }
      return ctx;
    } catch (_e) {
      return null;
    }
  }

  function throttleSfx(key, minMs) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastSfxMs[key] || 0;
    if (now - prev < minMs) return false;
    lastSfxMs[key] = now;
    return true;
  }

  function tone(freqStart, freqEnd, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    const c = ensureCtx();
    if (!c || !masterOut) return;
    if (!Number.isFinite(freqStart) || !Number.isFinite(freqEnd) || !Number.isFinite(duration) || duration <= 0) return;
    try {
      const safeDelay = Number.isFinite(delay) && delay > 0 ? delay : 0;
      const now = c.currentTime + safeDelay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(Math.max(0.001, gainVal), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(masterOut);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch (_e) {}
  }

  function scheduleAt(time, freq, duration, type, peakGain) {
    if (!ctx || !masterOut || muted || ctx.state === 'closed') return;
    if (!Number.isFinite(time) || !Number.isFinite(freq) || !Number.isFinite(duration) || duration <= 0) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), time + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.05, duration));

      osc.connect(gain);
      gain.connect(masterOut);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    } catch (_e) {}
  }

  function scheduleKickAt(time, peakGain = 0.095) {
    if (!ctx || !masterOut || muted || ctx.state !== 'running') return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      gain.gain.setValueAtTime(peakGain, time);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.13);
      osc.connect(gain);
      gain.connect(masterOut);
      osc.start(time);
      osc.stop(time + 0.14);
    } catch (_e) {}
  }

  function scheduleHatAt(time, dur = 0.045, peakGain = 0.032, hpFreq = 5200) {
    if (!ctx || !masterOut || muted || ctx.state !== 'running') return;
    try {
      if (!hatNoiseBuf) {
        const bufSize = Math.floor(ctx.sampleRate * 0.12);
        const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        hatNoiseBuf = buf;
      }
      const src = ctx.createBufferSource();
      src.buffer = hatNoiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(hpFreq, time);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(peakGain, time);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterOut);
      src.start(time);
      src.stop(time + dur + 0.01);
    } catch (_e) {}
  }

  function stopAllCustomAudio(resetTime = true) {
    for (const key of Object.keys(customAudio)) {
      const el = customAudio[key].el;
      if (!el) continue;
      // Always pause unconditionally so pending WeChat/iOS play() promises cannot fire after skipping
      try { el.pause(); } catch (_e) {}
      if (resetTime && el.readyState >= 1) {
        try { el.currentTime = 0; } catch (_e) {}
      }
    }
  }

  function bgmTick() {
    if (!bgm.playing || muted || !ctx || ctx.state === 'closed') return;
    // Wait until AudioContext is actually running so we never corrupt note timestamps on a frozen clock
    if (ctx.state !== 'running') return;
    try {
      const isJazz = bgm.track === 'yeshanghai';
      const baseBpm = isJazz ? 108 : 152;
      const melody = isJazz ? YESHANGHAI_MELODY : SUSANNA_MELODY;
      const chords = isJazz ? YESHANGHAI_CHORDS : SUSANNA_CHORDS;
      const mult = Number.isFinite(bgm.tempoMult) && bgm.tempoMult > 0 ? bgm.tempoMult : 1.0;
      const beatSec = 60 / (baseBpm * (isJazz ? 1.0 : mult));
      const lookahead = 0.22;

      if (bgm.nextMelodyTime < ctx.currentTime - 0.5) {
        bgm.melodyIdx = 0;
        bgm.beatIdx = 0;
        bgm.nextMelodyTime = ctx.currentTime + 0.05;
        bgm.nextBeatTime = ctx.currentTime + 0.05 + (isJazz ? 0 : beatSec);
      }

      let guard = 0;
      while (bgm.nextMelodyTime < ctx.currentTime + lookahead && guard++ < 32) {
        const [midi, beats] = melody[bgm.melodyIdx];
        const dur = beats * beatSec;
        if (midi !== null) {
          if (isJazz) {
            // Warm vintage Shanghai gramophone / lounge sax-piano synth
            scheduleAt(bgm.nextMelodyTime, NOTE_FREQ(midi), dur * 0.92, 'sine', 0.085);
            scheduleAt(bgm.nextMelodyTime, NOTE_FREQ(midi), dur * 0.85, 'triangle', 0.032);
          } else {
            // Alternating A / B arrangement every full 64-beat cycle so 3-4 min runs stay fresh!
            const isVarB = bgm.loopCount % 2 === 1;
            const leadMidi = isVarB ? midi + 12 : midi;
            if (isVarB) {
              // B-section: bright music-box / arcade bell high-octave sparkle + warm harmony
              scheduleAt(bgm.nextMelodyTime, NOTE_FREQ(leadMidi), dur * 0.7, 'sine', 0.056);
              scheduleAt(bgm.nextMelodyTime, NOTE_FREQ(midi), dur * 0.82, 'triangle', 0.044);
              if (beats >= 1.0 && bgm.intensity >= 1) {
                scheduleAt(bgm.nextMelodyTime + dur * 0.5, NOTE_FREQ(leadMidi - 5), dur * 0.38, 'triangle', 0.022);
              }
            } else {
              // A-section: classic bouncy 8-bit chiptune Oh! Susanna lead
              scheduleAt(bgm.nextMelodyTime, NOTE_FREQ(midi), dur * 0.84, 'triangle', 0.068);
              scheduleAt(bgm.nextMelodyTime, NOTE_FREQ(midi), dur * 0.55, 'square', bgm.intensity >= 2 ? 0.028 : 0.022);
            }
          }
        }
        bgm.nextMelodyTime += dur;
        bgm.melodyIdx = (bgm.melodyIdx + 1) % melody.length;
        if (bgm.melodyIdx === 0 && !isJazz) {
          bgm.loopCount++;
        }
      }

      guard = 0;
      while (bgm.nextBeatTime < ctx.currentTime + lookahead && guard++ < 32) {
        const barIdx = Math.floor(bgm.beatIdx / 4) % chords.length;
        const beatInBar = bgm.beatIdx % 4;
        const [rootMidi, c1, c2] = chords[barIdx];

        if (isJazz) {
          // Soft walking jazz bass + gentle off-beat lounge chord
          if (beatInBar === 0) {
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(rootMidi), beatSec * 0.85, 'sine', 0.06);
          } else if (beatInBar === 2) {
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(rootMidi + 7), beatSec * 0.85, 'sine', 0.05);
          } else {
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(c1), beatSec * 0.45, 'triangle', 0.022);
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(c2), beatSec * 0.45, 'triangle', 0.02);
          }
        } else {
          // Bass & chord groove
          if (beatInBar === 0) {
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(rootMidi), beatSec * 0.72, 'triangle', 0.058);
            scheduleKickAt(bgm.nextBeatTime, bgm.intensity >= 1 ? 0.105 : 0.07);
          } else if (beatInBar === 2) {
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(rootMidi + 7), beatSec * 0.72, 'triangle', 0.05);
            if (bgm.intensity >= 1) scheduleKickAt(bgm.nextBeatTime, 0.088);
          } else {
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(c1), beatSec * 0.35, 'triangle', 0.025);
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(c2), beatSec * 0.35, 'triangle', 0.022);
            // Crisp snare / hi-hat backbeat on beats 2 & 4
            scheduleHatAt(bgm.nextBeatTime, 0.055, bgm.intensity >= 1 ? 0.042 : 0.026, 2800);
          }

          // Off-beat sparkle hi-hat + P3 climax driving arpeggio layer!
          if (bgm.intensity >= 1) {
            scheduleHatAt(bgm.nextBeatTime + beatSec * 0.5, 0.032, 0.024, 6200);
          }
          if (bgm.intensity >= 2) {
            const arpNotes = [rootMidi + 12, c1 + 12, c2 + 12, c1 + 12];
            scheduleAt(bgm.nextBeatTime, NOTE_FREQ(arpNotes[beatInBar]), beatSec * 0.42, 'square', 0.015);
            scheduleAt(bgm.nextBeatTime + beatSec * 0.5, NOTE_FREQ(arpNotes[(beatInBar + 1) % 4]), beatSec * 0.4, 'square', 0.013);
          }
        }

        bgm.nextBeatTime += beatSec;
        bgm.beatIdx = (bgm.beatIdx + 1) % (chords.length * 4);
      }
    } catch (_e) {}
  }

  function startSynthBgm(track, switching) {
    stopAllCustomAudio();
    const c = ensureCtx(true);
    if (!c) return;
    if (bgm.timerId && !switching) return;
    if (bgm.timerId) {
      clearInterval(bgm.timerId);
      bgm.timerId = null;
    }

    const isJazz = track === 'yeshanghai';
    const beatSec = 60 / ((isJazz ? 108 : 152) * (isJazz ? 1.0 : bgm.tempoMult));
    bgm.loopCount = 0;
    bgm.melodyIdx = 0;
    bgm.beatIdx = 0;
    bgm.nextMelodyTime = c.currentTime + 0.05;
    bgm.nextBeatTime = c.currentTime + 0.05 + (isJazz ? 0 : beatSec);
    bgm.timerId = setInterval(bgmTick, 60);
    bgmTick();
  }

  const SoundFX = {
    unlock() {
      const c = ensureCtx(true);
      if (c && c.state === 'running') {
        resyncSynthBgmIfNeeded();
      }
    },

    startBgm(track = 'susanna', opts = {}) {
      if (opts.restart) paused = false;
      const switching = bgm.track !== track;
      bgm.track = track;
      bgm.playing = true;
      onBgmEnded = typeof opts.onEnded === 'function' ? opts.onEnded : null;

      if (muted || paused) {
        stopAllCustomAudio(!!opts.restart || switching);
        return;
      }

      // If a real MP3 is configured/ready for this track, play it!
      const custom = customAudio[track];
      const useCustom = custom && custom.available && custom.el && !custom.failed && (custom.ready || custom.preferFile);
      if (useCustom) {
        if (bgm.timerId) {
          clearInterval(bgm.timerId);
          bgm.timerId = null;
        }
        if (switching || custom.el.paused || opts.restart) {
          const shouldReset = switching || !!opts.restart || custom.el.ended;
          stopAllCustomAudio(shouldReset);
          if (shouldReset && custom.el.readyState >= 1) {
            try { custom.el.currentTime = 0; } catch (_e) {}
          }
          const playPromise = custom.el.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              if (bgm.playing && bgm.track === track && !muted) {
                startSynthBgm(track, true);
              }
            });
          }
        }
        return;
      }

      startSynthBgm(track, switching || !!opts.restart);
    },

    stopBgm() {
      bgm.playing = false;
      paused = false;
      pausedByVisibility = false;
      onBgmEnded = null;
      stopAllCustomAudio(true);
      if (bgm.timerId) {
        clearInterval(bgm.timerId);
        bgm.timerId = null;
      }
    },

    isCustomTrackActive(track) {
      if (muted || !bgm.playing || bgm.track !== track || bgm.timerId) return false;
      const custom = customAudio[track];
      return !!(custom && custom.available && custom.el && !custom.failed && !custom.el.ended && (custom.ready || custom.preferFile));
    },

    getCustomTrackState(track) {
      const custom = customAudio[track];
      const active = this.isCustomTrackActive(track);
      if (!custom || !custom.el) {
        return { active: false, playing: false, paused: true, ended: false, ready: false, failed: true, currentTime: 0, duration: null };
      }
      const el = custom.el;
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
      return {
        active,
        playing: active && !el.paused && !el.ended && el.readyState >= 2,
        paused: el.paused,
        ended: el.ended,
        ready: custom.ready || el.readyState >= 2,
        failed: custom.failed,
        currentTime: Number.isFinite(el.currentTime) ? el.currentTime : 0,
        duration: dur
      };
    },

    getCustomTrackDuration(track) {
      const custom = customAudio[track];
      if (!custom || !custom.el) return null;
      const dur = custom.el.duration;
      return Number.isFinite(dur) && dur > 0 ? dur : null;
    },

    setBgmTempo(mult) {
      bgm.tempoMult = mult || 1.0;
    },

    setBgmIntensity(level) {
      bgm.intensity = Math.max(0, Math.min(2, Number(level) || 0));
    },

    setMuted(flag) {
      muted = !!flag;
      if (muted) {
        // Pause without resetting currentTime so unmuting resumes smoothly
        stopAllCustomAudio(false);
        if (bgm.timerId) {
          clearInterval(bgm.timerId);
          bgm.timerId = null;
        }
      } else if (bgm.playing) {
        this.startBgm(bgm.track, { onEnded: onBgmEnded, restart: false });
      }
    },

    isMuted() {
      return muted;
    },

    setPaused(flag) {
      paused = !!flag;
      if (paused) {
        pausedByVisibility = false;
        if (bgm.playing && !muted) {
          stopAllCustomAudio(false);
          if (bgm.timerId) {
            clearInterval(bgm.timerId);
            bgm.timerId = null;
          }
          if (ctx && ctx.state === 'running') {
            ctx.suspend().catch(() => {});
          }
        }
      } else if (bgm.playing && !muted) {
        if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
          ctx.resume().catch(() => {});
        }
        this.startBgm(bgm.track, { onEnded: onBgmEnded, restart: false });
      }
    },

    snowball() {
      if (!throttleSfx('snowball', 90)) return;
      tone(540, 760, 0.055, 'triangle', 0.036);
    },

    peach() {
      if (!throttleSfx('peach', 90)) return;
      tone(680, 980, 0.075, 'sine', 0.05);
    },

    swing() {
      tone(320, 140, 0.12, 'sawtooth', 0.055);
    },

    homerun() {
      tone(1100, 2200, 0.09, 'triangle', 0.14, 0);
      tone(880, 1760, 0.22, 'sine', 0.11, 0.04);
    },

    perfectParry() {
      tone(1320, 2640, 0.1, 'triangle', 0.16, 0);
      tone(1760, 3136, 0.16, 'sine', 0.12, 0.03);
      tone(988, 1976, 0.24, 'triangle', 0.1, 0.06);
    },

    graze() {
      if (!throttleSfx('graze', 95)) return;
      tone(1480, 1920, 0.04, 'sine', 0.032);
    },

    laserWarn() {
      if (!throttleSfx('laserWarn', 240)) return;
      tone(740, 1080, 0.09, 'triangle', 0.065, 0);
      tone(880, 1320, 0.09, 'triangle', 0.065, 0.11);
    },

    laserFire() {
      if (!throttleSfx('laserFire', 180)) return;
      tone(280, 95, 0.34, 'sawtooth', 0.09, 0);
      tone(640, 180, 0.28, 'square', 0.05, 0.03);
    },

    shieldBreak() {
      tone(920, 260, 0.18, 'sawtooth', 0.09, 0);
      tone(1320, 440, 0.22, 'triangle', 0.08, 0.04);
    },

    qiukuSlip() {
      if (!throttleSfx('qiukuSlip', 180)) return;
      tone(420, 1180, 0.14, 'sine', 0.08, 0);
      tone(660, 1480, 0.12, 'triangle', 0.045, 0.03);
    },

    qiukuDeflect() {
      if (!throttleSfx('qiukuDeflect', 65)) return;
      tone(1240, 1920, 0.06, 'sine', 0.045);
    },

    flyingKiss() {
      const notes = [587, 740, 880, 1175];
      notes.forEach((n, i) => tone(n, n * 1.06, 0.1, 'sine', 0.075, i * 0.055));
      tone(420, 1260, 0.12, 'triangle', 0.09, 0.24);
    },

    kissPulse() {
      if (!throttleSfx('kissPulse', 140)) return;
      tone(520, 1380, 0.11, 'sine', 0.085, 0);
      tone(880, 1560, 0.12, 'triangle', 0.06, 0.05);
    },

    minibossAppear() {
      tone(185, 110, 0.26, 'sawtooth', 0.11, 0);
      tone(147, 92, 0.32, 'sawtooth', 0.11, 0.22);
    },

    powerup() {
      tone(523, 659, 0.09, 'triangle', 0.08, 0);
      tone(659, 784, 0.09, 'triangle', 0.085, 0.08);
      tone(784, 1046, 0.16, 'triangle', 0.095, 0.16);
    },

    fulushou() {
      const notes = [523, 587, 659, 784, 880, 1046];
      notes.forEach((n, i) => tone(n, n, 0.11, 'square', 0.045, i * 0.065));
    },

    gate() {
      tone(440, 660, 0.1, 'triangle', 0.075, 0);
      tone(660, 990, 0.14, 'triangle', 0.085, 0.08);
    },

    thruster() {
      tone(120, 520, 0.28, 'sawtooth', 0.09, 0);
      tone(240, 880, 0.35, 'triangle', 0.08, 0.06);
    },

    lujiazui() {
      tone(300, 920, 0.08, 'sine', 0.12, 0);
      tone(587, 1175, 0.16, 'triangle', 0.09, 0.09);
      tone(880, 1320, 0.22, 'triangle', 0.08, 0.2);
    },

    comicPop() {
      tone(180, 420, 0.08, 'triangle', 0.1, 0);
    },

    cameraShutter() {
      tone(1600, 400, 0.045, 'square', 0.07, 0);
      tone(2200, 900, 0.04, 'triangle', 0.06, 0.055);
    },

    alienAbduct() {
      tone(260, 740, 0.28, 'sine', 0.08, 0);
      tone(740, 320, 0.28, 'sine', 0.07, 0.24);
      tone(320, 880, 0.3, 'sawtooth', 0.05, 0.46);
    },

    capeWhoosh() {
      tone(190, 620, 0.22, 'sawtooth', 0.08, 0);
      tone(523, 1046, 0.26, 'triangle', 0.09, 0.12);
    },

    cannonCharge() {
      tone(140, 920, 0.95, 'sawtooth', 0.065);
      tone(220, 1200, 0.95, 'triangle', 0.045);
    },

    cannonFire() {
      tone(180, 55, 0.9, 'sawtooth', 0.13, 0);
      tone(480, 120, 1.4, 'square', 0.08, 0.05);
      tone(95, 42, 1.9, 'triangle', 0.12, 0.1);
    },

    hit() {
      tone(210, 75, 0.18, 'sawtooth', 0.095);
    },

    enemyPop() {
      if (!throttleSfx('enemyPop', 55)) return;
      tone(380, 130, 0.1, 'square', 0.045);
    },

    eliteExplosion() {
      if (!throttleSfx('eliteExplosion', 75)) return;
      tone(195, 44, 0.24, 'sawtooth', 0.1, 0);
      tone(120, 34, 0.28, 'triangle', 0.1, 0.02);
    },

    heavyExplosion() {
      if (!throttleSfx('heavyExplosion', 90)) return;
      tone(240, 32, 0.36, 'sawtooth', 0.13, 0);
      tone(140, 26, 0.42, 'triangle', 0.13, 0.03);
      tone(420, 85, 0.16, 'square', 0.055, 0);
    },

    bossPhase() {
      tone(160, 48, 0.42, 'sawtooth', 0.12, 0);
      tone(300, 90, 0.35, 'square', 0.08, 0.08);
    },

    towerPlant() {
      const c = ensureCtx();
      if (!c || !masterOut) return;
      try {
        const now = c.currentTime;

        // Deep sub-bass ground slam thud ("咚！")
        tone(125, 28, 0.42, 'triangle', 0.2, 0);
        tone(82, 24, 0.55, 'sawtooth', 0.11, 0.02);
        tone(64, 22, 0.72, 'sine', 0.18, 0.05);

        // Cached filtered brown-noise earthquake rumble ("轰隆隆隆……")
        const dur = 1.05;
        if (!towerNoiseBuf) {
          const bufSize = Math.floor(c.sampleRate * dur);
          const buffer = c.createBuffer(1, bufSize, c.sampleRate);
          const data = buffer.getChannelData(0);
          let last = 0;
          for (let i = 0; i < bufSize; i++) {
            const white = Math.random() * 2 - 1;
            last = (last + 0.06 * white) / 1.06;
            data[i] = Math.max(-1, Math.min(1, last * 4.0));
          }
          towerNoiseBuf = buffer;
        }

        const noise = c.createBufferSource();
        noise.buffer = towerNoiseBuf;

        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(340, now);
        filter.frequency.exponentialRampToValueAtTime(110, now + 0.55);
        filter.frequency.exponentialRampToValueAtTime(65, now + dur);

        const gain = c.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.32, now + 0.035);
        gain.gain.setValueAtTime(0.24, now + 0.22);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(masterOut);
        noise.start(now);
        noise.stop(now + dur + 0.02);
      } catch (_e) {}
    },

    victory() {
      const notes = [523, 659, 784, 1046, 784, 1046];
      const times = [0, 0.1, 0.2, 0.32, 0.48, 0.6];
      notes.forEach((n, i) => tone(n, n, 0.18, 'triangle', 0.085, times[i]));
    }
  };

  // Pause audio cleanly when user switches apps / backgrounds WeChat, resume on return
  if (typeof document !== 'undefined') {
    // WeChat WebView bridge unlock + global gesture recovery so skipping HTML5 audio never mutes Web Audio BGM
    document.addEventListener('WeixinJSBridgeReady', () => {
      SoundFX.unlock();
      if (bgm.playing && !muted && !SoundFX.isCustomTrackActive(bgm.track)) {
        resyncSynthBgmIfNeeded();
      }
    }, false);
    const recoverAudioOnGesture = () => {
      if (muted || paused) return;
      if (ctx && ctx.state !== 'running') {
        SoundFX.unlock();
      } else if (bgm.playing && !SoundFX.isCustomTrackActive(bgm.track) && !bgm.timerId) {
        SoundFX.unlock();
      }
    };
    document.addEventListener('touchstart', recoverAudioOnGesture, { capture: true, passive: true });
    document.addEventListener('touchend', recoverAudioOnGesture, { capture: true, passive: true });
    document.addEventListener('pointerdown', recoverAudioOnGesture, { capture: true, passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (!paused && bgm.playing && !muted) {
          pausedByVisibility = true;
          stopAllCustomAudio(false);
          if (bgm.timerId) {
            clearInterval(bgm.timerId);
            bgm.timerId = null;
          }
          if (ctx && ctx.state === 'running') {
            ctx.suspend().catch(() => {});
          }
        }
      } else if (pausedByVisibility) {
        pausedByVisibility = false;
        if (!paused && bgm.playing && !muted) {
          if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
            ctx.resume().catch(() => {});
          }
          SoundFX.startBgm(bgm.track, { onEnded: onBgmEnded, restart: false });
        }
      }
    });
  }

  global.SoundFX = SoundFX;
})(window);
