(function (global) {
  // --- American Comic-Book 4-Panel Intro, Launch & Dual-Ending Cutscenes ---
  const comicWrapCache = new Map();
  const halftonePatternCache = new Map();

  function wrapComicText(ctx, text, maxWidth, fontSize) {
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

  function drawComicBubble(ctx, x, y, w, text, tailX, tailDir = 'down', spiky = false) {
    const fontSize = 13;
    const lines = wrapComicText(ctx, text, w - 20, fontSize);
    const lineH = 17;
    const h = Math.max(36, lines.length * lineH + 14);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 3, w, h, spiky ? 6 : 14);
    ctx.fill();

    ctx.fillStyle = spiky ? '#fff6cc' : '#ffffff';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, spiky ? 6 : 14);
    ctx.fill();
    ctx.stroke();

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

    ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = '#141414';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, x + 10, y + 8 + idx * lineH);
    });
    ctx.restore();
  }

  function drawComicStarburst(ctx, cx, cy, rOuter, rInner, text, fillColor = '#ffe600', textColor = '#d6002f') {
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

  function drawComicHalftone(ctx, x, y, w, h, color) {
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

  function drawComicSpeedlines(ctx, cx, cy, radius, color, time) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + time * 0.25;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawComicPanelBox(ctx, state, panelIdx, x, y, w, h, bgColor, drawArtFn) {
    if (state.comicPanel < panelIdx) return;
    const isCurrent = state.comicPanel === panelIdx;
    const pop = isCurrent ? Math.min(1, state.comicPanelAge / 0.16) : 1;
    const scale = 0.88 + 0.12 * pop;

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(scale, scale);
    ctx.translate(-(x + w / 2), -(y + h / 2));

    ctx.fillStyle = '#111111';
    ctx.fillRect(x + 5, y + 5, w, h);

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

    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawComicCaption(ctx, x, y, text, bg = '#ffe600', fg = '#111111') {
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

  function drawDialogBox(ctx, W, text, y, fontSize = 16) {
    const lines = String(text || '').split('\n').filter((ln) => ln.length > 0);
    const lineH = Math.round(fontSize * 1.45);
    const boxH = lines.length > 1 ? lines.length * lineH + 22 : Math.max(58, fontSize * 2.4 + 18);
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 34, 0.88)';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(16, y, W - 32, boxH, 14);
    ctx.fill();
    ctx.stroke();
    if (lines.length <= 1) {
      global.SpriteBank.drawLabel(ctx, lines[0] || '', W / 2, y + boxH / 2, '#ffffff', fontSize);
    } else {
      const startY = y + boxH / 2 - ((lines.length - 1) * lineH) / 2;
      lines.forEach((ln, idx) => {
        global.SpriteBank.drawLabel(ctx, ln, W / 2, startY + idx * lineH, '#ffffff', fontSize);
      });
    }
    ctx.restore();
  }

  function drawIntro(ctx, W, H, state) {
    const S = global.SpriteBank;
    const C = global.CopyStore;
    const t = state.time;

    ctx.fillStyle = '#f6eed9';
    ctx.fillRect(-20, -20, W + 40, H + 40);
    drawComicHalftone(ctx, 0, 0, W, H, 'rgba(17, 17, 17, 0.05)');

    const px = 16;
    const pw = W - 32;
    const ph = 176;
    const gap = 10;

    // --- Panel 1: 纯上海外滩夜景（无冰雪王超人，BGM：夜上海） ---
    const y1 = 16;
    drawComicPanelBox(ctx, state, 1, px, y1, pw, ph, '#0d1b3e', (x, y, w, h) => {
      const sky = ctx.createLinearGradient(0, y, 0, y + h);
      sky.addColorStop(0, '#091028');
      sky.addColorStop(0.65, '#1d3266');
      sky.addColorStop(1, '#31447a');
      ctx.fillStyle = sky;
      ctx.fillRect(x, y, w, h);
      drawComicHalftone(ctx, x, y, w, h, 'rgba(255, 209, 102, 0.08)');
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(x + w - 46, y + 32, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0e1733';
      const bld = [[12, 72, 34], [52, 98, 36], [96, 60, 28], [292, 90, 36], [336, 118, 40], [382, 70, 30]];
      for (const [bx, bh, bw] of bld) {
        ctx.fillRect(x + bx, y + h - 28 - bh, bw, bh);
      }
      S.drawSprite(ctx, 'boss_pearl_clean', x + w / 2 - 36, y + 18, 72, 138, { time: t });
      ctx.fillStyle = '#132a5e';
      ctx.fillRect(x, y + h - 28, w, 28);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.fillRect(x + 28, y + h - 18, 120, 3);
      ctx.fillRect(x + 210, y + h - 11, 150, 3);
      drawComicCaption(ctx, x + 8, y + 8, C.get('comic_1_cap'));
      drawComicBubble(ctx, x + 12, y + h - 52, 224, C.get('comic_1_say'), null, 'down', true);
    });

    // --- Panel 2: 冰雪王超人登场河南话自我介绍 ---
    const y2 = y1 + ph + gap;
    drawComicPanelBox(ctx, state, 2, px, y2, pw, ph, '#ffd166', (x, y, w, h) => {
      drawComicSpeedlines(ctx, x + 74, y + h * 0.6, 260, 'rgba(255, 110, 40, 0.25)', t);
      drawComicHalftone(ctx, x, y, w, h, 'rgba(255, 70, 50, 0.1)');
      ctx.fillStyle = '#1d3557';
      ctx.fillRect(x, y + h - 26, w, 26);
      S.drawSprite(ctx, 'boss_pearl_clean', x + w - 76, y + 26, 62, 130, { time: t });
      S.drawSprite(ctx, 'player_snowman', x + 22, y + h - 106, 66, 86, { time: t, cape: false });
      drawComicBubble(ctx, x + 98, y + 10, 232, C.get('comic_2_say'), x + 100, 'left');
      const sfx2 = C.get('comic_2_sfx');
      if (sfx2.length <= 6) {
        drawComicStarburst(ctx, x + w - 48, y + h - 30, 42, 26, sfx2);
      } else {
        drawComicBubble(ctx, x + 102, y + 86, 224, sfx2, x + 104, 'left', true);
      }
    });

    // --- Panel 3: 冰雪王超人给东方明珠拍照 ---
    const y3 = y2 + ph + gap;
    drawComicPanelBox(ctx, state, 3, px, y3, pw, ph, '#48cae4', (x, y, w, h) => {
      drawComicHalftone(ctx, x, y, w, h, 'rgba(0, 80, 160, 0.14)');
      ctx.fillStyle = '#1b263b';
      ctx.fillRect(x, y + h - 26, w, 26);
      S.drawSprite(ctx, 'boss_pearl_clean', x + w - 96, y + 14, 72, 148, { time: t });
      S.drawSprite(ctx, 'player_snowman', x + 28, y + h - 104, 62, 82, { time: t, cape: false });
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

      drawComicBubble(ctx, x + 18, y + 16, 156, C.get('comic_3_say'), x + 62, 'down');
      drawComicStarburst(ctx, x + 168, y + h - 42, 54, 34, C.get('comic_3_sfx'), '#ffffff', '#111111');
    });

    // --- Panel 4: 外星人劫走东方明珠 ---
    const y4 = y3 + ph + gap;
    drawComicPanelBox(ctx, state, 4, px, y4, pw, ph, '#5a189a', (x, y, w, h) => {
      drawComicSpeedlines(ctx, x + w - 95, y + 60, 280, 'rgba(255, 59, 92, 0.35)', t);
      drawComicHalftone(ctx, x, y, w, h, 'rgba(255, 0, 128, 0.15)');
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
      drawComicCaption(ctx, x + 8, y + 8, C.get('comic_4_cap'), '#ff3b5c', '#ffffff');
      drawComicBubble(ctx, x + 86, y + 38, 212, C.get('comic_4_say'), x + 88, 'left', true);
      drawComicStarburst(ctx, x + w - 146, y + h - 30, 52, 32, C.get('comic_4_sfx'), '#ffe600', '#d6002f');
    });

    S.drawLabel(ctx, C.get('comic_tap_hint'), 112, H - 14, '#111111', 11);
  }

  function drawLaunchCutscene(ctx, W, H, state) {
    const t = state.phaseTime;
    const S = global.SpriteBank;
    const C = global.CopyStore;

    const lift = t > 2.4 ? Math.pow(t - 2.4, 2) * 200 : 0;
    const pearlY = H - 310 - lift;
    S.drawSprite(ctx, t > 1.8 ? 'boss_pearl_alien' : 'boss_pearl_clean', W / 2 - 66, pearlY, 132, 240, { time: state.time });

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
      drawDialogBox(ctx, W, line, 58);
    }
  }

  function drawEndingWin(ctx, W, H, state, isHiddenZZ) {
    const t = state.phaseTime;
    const S = global.SpriteBank;
    const C = global.CopyStore;
    const bgId = isHiddenZZ ? 'bg_zhengzhou' : 'bg_shanghai';

    const pearlCx = isHiddenZZ ? W * 0.37 : W * 0.43;
    const pearlBaseY = isHiddenZZ ? H * 0.805 : H * 0.77;
    const pearlW = 108;
    const pearlH = isHiddenZZ ? 242 : 250;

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
      const fleeY = 148 - t * 62;
      const panicX = W / 2 - 38 + t * 34 + Math.sin(t * 26) * 10;
      S.drawSprite(ctx, 'boss_pearl_clean', W / 2 - 66, 175, 132, 240, { time: state.time });
      S.drawSprite(ctx, 'enemy_ufo', panicX, fleeY, 76, 44, { time: state.time });
      drawDialogBox(ctx, W, C.get('end_win_1'), 70, 17);
    } else if (t < 5.0) {
      const p = (t - 2.8) / 2.2;
      const carryX = W / 2 + (pearlCx - W / 2) * p;
      const carryY = 140 + p * (pearlBaseY - 120 - 140);
      S.drawSprite(ctx, 'ending_princess_carry', carryX - 96, carryY, 192, 128, { time: state.time });
      drawDialogBox(ctx, W, C.get(isHiddenZZ ? 'end_win_2_zz' : 'end_win_2_sh'), 70, 17);
    } else {
      const slamT = t - 5.0;
      const slamOffset = slamT < 0.08 ? -26 * (1 - slamT / 0.08) : slamT < 0.28 ? Math.sin(((slamT - 0.08) / 0.2) * Math.PI) * -9 : 0;
      S.drawSprite(ctx, 'boss_pearl_clean', pearlCx - pearlW / 2, pearlBaseY - pearlH + slamOffset, pearlW, pearlH, { time: state.time });
      const snowX = isHiddenZZ ? pearlCx + 52 : pearlCx + 56;
      S.drawSprite(ctx, 'player_snowman', snowX - 24, pearlBaseY - 62, 48, 64, { time: state.time, cape: true });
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
        S.drawLabel(ctx, isHiddenZZ ? '轰隆！稳稳插在郑州！' : '轰隆！完美归位陆家嘴！', pearlCx, pearlBaseY - pearlH - 22, '#ffd166', 18);
      }
    }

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

    for (const cf of state.confetti) {
      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.fillStyle = cf.color;
      ctx.fillRect(-cf.size / 2, -cf.size / 2, cf.size, cf.size * 0.6);
      ctx.restore();
    }
  }

  global.SnowkingCutscenes = {
    drawIntro,
    drawLaunchCutscene,
    drawEndingWin,
    drawDialogBox
  };
})(window);
