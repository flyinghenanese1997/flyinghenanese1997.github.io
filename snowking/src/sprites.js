(function (global) {
  // Polyfill CanvasRenderingContext2D.prototype.roundRect for older iOS Safari / Android WeChat X5
  if (
    typeof CanvasRenderingContext2D !== 'undefined' &&
    typeof CanvasRenderingContext2D.prototype.roundRect !== 'function'
  ) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
      let tl = 0, tr = 0, br = 0, bl = 0;
      if (typeof radii === 'number') {
        tl = tr = br = bl = Math.max(0, radii);
      } else if (Array.isArray(radii)) {
        if (radii.length === 1) tl = tr = br = bl = Math.max(0, radii[0] || 0);
        else if (radii.length === 2) {
          tl = br = Math.max(0, radii[0] || 0);
          tr = bl = Math.max(0, radii[1] || 0);
        } else {
          tl = Math.max(0, radii[0] || 0);
          tr = Math.max(0, radii[1] || 0);
          br = Math.max(0, radii[2] || 0);
          bl = Math.max(0, radii[3] || 0);
        }
      }
      const maxR = Math.min(Math.abs(w) / 2, Math.abs(h) / 2);
      tl = Math.min(tl, maxR);
      tr = Math.min(tr, maxR);
      br = Math.min(br, maxR);
      bl = Math.min(bl, maxR);
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y);
      if (tr) this.arcTo(x + w, y, x + w, y + tr, tr);
      this.lineTo(x + w, y + h - br);
      if (br) this.arcTo(x + w, y + h, x + w - br, y + h, br);
      this.lineTo(x + bl, y + h);
      if (bl) this.arcTo(x, y + h, x, y + h - bl, bl);
      this.lineTo(x, y + tl);
      if (tl) this.arcTo(x, y, x + tl, y, tl);
      this.closePath();
      return this;
    };
  }

  // Only preload sprite files that actually exist in assets/sprites/ to avoid 404s.
  // When adding new cutouts (e.g. player_snowman, boss_pearl_alien, enemy_ufo, enemy_drone,
  // ending_princess_carry, intro_panel_1~4, bullet_snowball, bullet_peach), add their IDs here.
  const AVAILABLE_SPRITES = [
    'boss_pearl_clean',
    'prop_canton_tower',
    'prop_canton_pickup',
    'prop_fulushou',
    'prop_cctv_thruster',
    'prop_guangxi_cannon',
    'gate_qiuku',
    'gate_coin',
    'gate_lujiazui',
    'prop_lujiazui_whisk',
    'prop_lujiazui_opener',
    'prop_lujiazui_jinmao',
    'prop_fulushou_fu',
    'prop_fulushou_lu',
    'prop_fulushou_shou',
    'prop_kiss_left',
    'prop_kiss_right',
    'prop_flying_kiss',
    'bg_zhengzhou',
    'bg_shanghai'
  ];

  const SPRITE_EXT = {
    bg_shanghai: 'jpg',
    bg_zhengzhou: 'jpg'
  };

  const images = {};
  let flashCanvas = null;
  let flashCtx = null;

  function preloadSprites() {
    const ver = global.APP_VERSION || '20261228d';
    for (const id of AVAILABLE_SPRITES) {
      const img = new Image();
      img._loaded = false;
      img.onload = () => {
        img._loaded = true;
      };
      img.onerror = () => {
        img._loaded = false;
      };
      const ext = SPRITE_EXT[id] || 'png';
      img.src = `./assets/sprites/${id}.${ext}?v=${ver}`;
      images[id] = img;
    }
  }

  function hasImage(id) {
    const img = images[id];
    return !!(img && img._loaded && img.naturalWidth > 0);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawLabel(ctx, text, cx, cy, color = '#ffffff', size = 12) {
    ctx.save();
    ctx.font = `700 ${size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = Math.max(1.8, Math.min(2.6, size * 0.18));
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = color;
    ctx.fillText(text, cx, cy);
    ctx.restore();
  }

  function drawPlaceholder(ctx, id, x, y, w, h, opts = {}) {
    const t = opts.time || 0;
    const cx = x + w / 2;
    const cy = y + h / 2;

    ctx.save();
    switch (id) {
      case 'player_snowman': {
        if (opts.backView) {
          // Combat rear view: Snowman faces upward toward aliens, cape billowing toward the viewer!
          const bodyGrad = ctx.createRadialGradient(cx, y + h * 0.62, 4, cx, y + h * 0.68, w * 0.46);
          bodyGrad.addColorStop(0, '#ffffff');
          bodyGrad.addColorStop(0.7, '#e6f2ff');
          bodyGrad.addColorStop(1, '#a9d0ff');
          ctx.fillStyle = bodyGrad;
          ctx.strokeStyle = '#7bb6ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cx, y + h * 0.68, w * 0.39, h * 0.27, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Cute white mittens reaching forward/upward into battle
          ctx.fillStyle = '#f8fbff';
          ctx.strokeStyle = '#7bb6ff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx - w * 0.38, y + h * 0.48, 5.5, 0, Math.PI * 2);
          ctx.arc(cx + w * 0.38, y + h * 0.48, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Head (rear view: clean snowy dome, no face/nose)
          const headGrad = ctx.createRadialGradient(cx, y + h * 0.27, 3, cx, y + h * 0.31, w * 0.35);
          headGrad.addColorStop(0, '#ffffff');
          headGrad.addColorStop(0.78, '#eaf4ff');
          headGrad.addColorStop(1, '#b8daff');
          ctx.fillStyle = headGrad;
          ctx.strokeStyle = '#7bb6ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cx, y + h * 0.31, w * 0.33, h * 0.21, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Gold crown on top of head (rear silhouette)
          ctx.fillStyle = '#ffd166';
          ctx.strokeStyle = '#f4a261';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx - 12, y + 12);
          ctx.lineTo(cx - 10, y);
          ctx.lineTo(cx - 3, y + 7);
          ctx.lineTo(cx, y - 2);
          ctx.lineTo(cx + 3, y + 7);
          ctx.lineTo(cx + 10, y);
          ctx.lineTo(cx + 12, y + 12);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Red hero scarf around back of neck + fluttering scarf tails
          const scarfWave = Math.sin(t * 14) * 4;
          ctx.fillStyle = '#d90429';
          roundRect(ctx, cx - w * 0.28, y + h * 0.42, w * 0.56, 7, 3.5);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(cx - 4, y + h * 0.47);
          ctx.quadraticCurveTo(cx - 12 + scarfWave * 0.5, y + h * 0.62, cx - 16 + scarfWave, y + h * 0.72);
          ctx.lineTo(cx - 7 + scarfWave, y + h * 0.73);
          ctx.quadraticCurveTo(cx - 4 + scarfWave * 0.4, y + h * 0.6, cx + 2, y + h * 0.48);
          ctx.closePath();
          ctx.fill();

          // Iconic Superman Red Cape draped over the back, billowing downward!
          if (opts.cape !== false) {
            const flutter = Math.sin(t * 16) * 6;
            const capeGrad = ctx.createLinearGradient(cx, y + h * 0.44, cx, y + h + 16);
            capeGrad.addColorStop(0, '#ff2e4c');
            capeGrad.addColorStop(0.65, '#d90429');
            capeGrad.addColorStop(1, '#9b0922');
            ctx.fillStyle = capeGrad;
            ctx.strokeStyle = '#ff8fab';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cx - w * 0.29, y + h * 0.46);
            ctx.lineTo(cx + w * 0.29, y + h * 0.46);
            ctx.quadraticCurveTo(cx + w * 0.46 + flutter * 0.4, y + h * 0.76, cx + w * 0.6 + flutter, y + h + 15);
            ctx.quadraticCurveTo(cx + flutter * 0.4, y + h + 9, cx - w * 0.6 + flutter * 0.6, y + h + 14);
            ctx.quadraticCurveTo(cx - w * 0.44 + flutter * 0.3, y + h * 0.76, cx - w * 0.29, y + h * 0.46);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Center cape fold line & golden shoulder clasps
            ctx.strokeStyle = 'rgba(255, 190, 205, 0.35)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx, y + h * 0.5);
            ctx.quadraticCurveTo(cx + flutter * 0.25, y + h * 0.8, cx + flutter * 0.45, y + h + 9);
            ctx.stroke();
            ctx.fillStyle = '#ffd166';
            ctx.beginPath();
            ctx.arc(cx - w * 0.24, y + h * 0.47, 2.6, 0, Math.PI * 2);
            ctx.arc(cx + w * 0.24, y + h * 0.47, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        // Front view (Title, Comic Intro, Ending)
        // Red Superman cape fluttering behind snowman with gold clasp
        if (opts.cape !== false) {
          const flutter = Math.sin(t * 16) * 6;
          const capeGrad = ctx.createLinearGradient(cx, y + h * 0.3, cx, y + h + 16);
          capeGrad.addColorStop(0, '#ff2e4c');
          capeGrad.addColorStop(1, '#a80c28');
          ctx.fillStyle = capeGrad;
          ctx.strokeStyle = '#ff8fab';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cx - w * 0.28, y + h * 0.34);
          ctx.lineTo(cx + w * 0.28, y + h * 0.34);
          ctx.quadraticCurveTo(cx + w * 0.44 + flutter * 0.4, y + h * 0.72, cx + w * 0.62 + flutter, y + h + 15);
          ctx.quadraticCurveTo(cx + flutter * 0.5, y + h + 10, cx - w * 0.62 + flutter * 0.6, y + h + 13);
          ctx.quadraticCurveTo(cx - w * 0.42 + flutter * 0.3, y + h * 0.72, cx - w * 0.28, y + h * 0.34);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Cute sculpted snowman body + head with soft ice shading
        const bodyGrad = ctx.createRadialGradient(cx - 5, y + h * 0.56, 3, cx, y + h * 0.64, w * 0.48);
        bodyGrad.addColorStop(0, '#ffffff');
        bodyGrad.addColorStop(0.75, '#eaf4ff');
        bodyGrad.addColorStop(1, '#b6d8ff');
        ctx.fillStyle = bodyGrad;
        ctx.strokeStyle = '#7bb6ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, y + h * 0.68, w * 0.4, h * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Red hero scarf
        ctx.fillStyle = '#e62e4d';
        roundRect(ctx, cx - w * 0.28, y + h * 0.43, w * 0.56, 7, 3.5);
        ctx.fill();

        // Snowman head
        const headGrad = ctx.createRadialGradient(cx - 4, y + h * 0.26, 2, cx, y + h * 0.3, w * 0.36);
        headGrad.addColorStop(0, '#ffffff');
        headGrad.addColorStop(0.8, '#eef6ff');
        headGrad.addColorStop(1, '#c3dfff');
        ctx.fillStyle = headGrad;
        ctx.strokeStyle = '#7bb6ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, y + h * 0.31, w * 0.33, h * 0.21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Gold crown with ruby gem
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#f4a261';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - 12, y + 12);
        ctx.lineTo(cx - 10, y);
        ctx.lineTo(cx - 3, y + 7);
        ctx.lineTo(cx, y - 2);
        ctx.lineTo(cx + 3, y + 7);
        ctx.lineTo(cx + 10, y);
        ctx.lineTo(cx + 12, y + 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath();
        ctx.arc(cx, y + 8, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Expressive eyes, rosy cheeks & carrot nose
        ctx.fillStyle = '#1b2438';
        ctx.beginPath();
        ctx.arc(cx - 6.5, y + h * 0.29, 2.5, 0, Math.PI * 2);
        ctx.arc(cx + 6.5, y + h * 0.29, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 7.3, y + h * 0.28, 0.9, 0, Math.PI * 2);
        ctx.arc(cx + 5.7, y + h * 0.28, 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 110, 140, 0.45)';
        ctx.beginPath();
        ctx.arc(cx - 10, y + h * 0.34, 2.6, 0, Math.PI * 2);
        ctx.arc(cx + 10, y + h * 0.34, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6b4a';
        ctx.beginPath();
        ctx.moveTo(cx, y + h * 0.31);
        ctx.lineTo(cx + 9.5, y + h * 0.34);
        ctx.lineTo(cx, y + h * 0.37);
        ctx.closePath();
        ctx.fill();

        // Hero belt buckle on belly
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(cx, y + h * 0.68, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'boss_pearl_clean':
      case 'boss_pearl_alien': {
        const isAlien = id === 'boss_pearl_alien';
        // If real Oriental Pearl cutout is loaded, render alien Boss by augmenting the real tower!
        if (isAlien && hasImage('boss_pearl_clean')) {
          const bPhase = opts.bossPhase || 1;
          const isStunned = !!opts.stunned;
          const isVuln = !!opts.vulnerable;
          const pearlImg = images['boss_pearl_clean'];
          const dw = Math.min(w, h * ((pearlImg.naturalWidth || w) / (pearlImg.naturalHeight || h)));
          // Phase-reactive alien energy aura behind the tower
          const pulse = 0.22 + Math.sin(t * (bPhase === 3 ? 13 : 7)) * 0.09;
          ctx.fillStyle = isStunned
            ? `rgba(255, 209, 102, ${pulse + 0.16})`
            : bPhase === 3
              ? `rgba(255, 59, 92, ${pulse + 0.12})`
              : `rgba(181, 23, 158, ${pulse})`;
          ctx.beginPath();
          ctx.ellipse(cx, cy + 12, Math.max(46, dw * 0.82), h * 0.46, 0, 0, Math.PI * 2);
          ctx.fill();

          // P1: Bottom alien thrusters blazing; P2/P3: damaged & smoking sparks
          if (bPhase === 1) {
            const flame = 14 + Math.sin(t * 24) * 7;
            ctx.fillStyle = '#38e8ff';
            ctx.beginPath();
            ctx.moveTo(cx - 24, y + h - 8);
            ctx.lineTo(cx - 13, y + h + flame);
            ctx.lineTo(cx - 3, y + h - 8);
            ctx.moveTo(cx + 3, y + h - 8);
            ctx.lineTo(cx + 13, y + h + flame);
            ctx.lineTo(cx + 24, y + h - 8);
            ctx.fill();
            // Bottom alien shield ring
            ctx.strokeStyle = 'rgba(56, 232, 255, 0.85)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(cx, y + h * 0.9, Math.max(38, dw * 0.68), 10, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            // Broken charred bottom thruster smoke puffs
            ctx.fillStyle = 'rgba(80, 90, 115, 0.52)';
            ctx.beginPath();
            ctx.arc(cx - 14 + Math.sin(t * 9) * 5, y + h - 6, 8, 0, Math.PI * 2);
            ctx.arc(cx + 14 + Math.cos(t * 8) * 5, y + h - 4, 7, 0, Math.PI * 2);
            ctx.fill();
          }

          // Real Oriental Pearl photo cutout
          drawImageContain(ctx, pearlImg, x, y, w, h, 'contain');

          // P1 & P2: Upper-sphere alien tentacle turret ring (intensifies in P2, shatters in P3!)
          if (bPhase <= 2) {
            const midY = y + h * 0.41;
            const midRx = Math.max(38, dw * 0.72);
            ctx.strokeStyle = isStunned ? '#ffd166' : bPhase === 2 ? '#e0aaff' : 'rgba(199, 125, 255, 0.72)';
            ctx.lineWidth = bPhase === 2 ? 3.5 : 2.2;
            ctx.beginPath();
            ctx.ellipse(cx, midY, midRx, 11, Math.sin(t * (bPhase === 2 ? 7 : 4)) * 0.18, 0, Math.PI * 2);
            ctx.stroke();
            if (bPhase === 2) {
              // 4 orbiting tentacle energy pods around upper sphere
              for (let k = 0; k < 4; k++) {
                const a = t * (isStunned ? 1.2 : 4.2) + (k * Math.PI) / 2;
                const px = cx + Math.cos(a) * midRx * 1.04;
                const py = midY + Math.sin(a) * 13;
                ctx.fillStyle = isStunned ? '#ffd166' : '#c77dff';
                ctx.beginPath();
                ctx.arc(px, py, 5.5, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          // Top spire UFO control dome (flares crimson-green in P3!)
          const domeGlow = bPhase === 3 ? '#ff3b5c' : '#c77dff';
          ctx.fillStyle = bPhase === 3 ? '#ff9f1c' : '#38ff8c';
          ctx.strokeStyle = domeGlow;
          ctx.lineWidth = bPhase === 3 ? 3 : 2;
          ctx.beginPath();
          ctx.ellipse(cx, y + 18, bPhase === 3 ? 28 : 20, bPhase === 3 ? 10 : 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (bPhase === 3) {
            ctx.strokeStyle = 'rgba(255, 59, 92, 0.85)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, y + 18, 18 + Math.sin(t * 16) * 4, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Armor-break indicator ring (SWFC Bottle Opener / P2 Stun!)
          if (isVuln || isStunned) {
            ctx.strokeStyle = isStunned ? '#ffd166' : '#72efdd';
            ctx.lineWidth = 3;
            ctx.setLineDash([7, 5]);
            ctx.beginPath();
            ctx.ellipse(cx, cy, Math.max(52, dw * 0.92), h * 0.48, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          break;
        }
        // Outer placeholder frame so user sees landmark hitbox clearly
        ctx.fillStyle = isAlien ? 'rgba(130, 32, 180, 0.28)' : 'rgba(255, 118, 170, 0.22)';
        ctx.strokeStyle = isAlien ? '#c77dff' : '#ff85b3';
        ctx.lineWidth = 2;
        roundRect(ctx, x, y, w, h, 14);
        ctx.fill();
        ctx.stroke();

        // Oriental Pearl silhouette inside block
        const towerColor = isAlien ? '#b5179e' : '#ff5c93';
        const ballColor = isAlien ? '#e0aaff' : '#ff99be';

        // Spire
        ctx.fillStyle = towerColor;
        ctx.fillRect(cx - 4, y + 8, 8, h * 0.78);
        // Legs
        ctx.strokeStyle = towerColor;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(cx - 12, y + h * 0.72);
        ctx.lineTo(cx - w * 0.28, y + h - 8);
        ctx.moveTo(cx + 12, y + h * 0.72);
        ctx.lineTo(cx + w * 0.28, y + h - 8);
        ctx.stroke();

        // Three iconic spheres
        const spheres = [
          { r: w * 0.12, sy: y + h * 0.22 },
          { r: w * 0.2, sy: y + h * 0.44 },
          { r: w * 0.26, sy: y + h * 0.68 }
        ];
        for (const s of spheres) {
          ctx.fillStyle = ballColor;
          ctx.beginPath();
          ctx.arc(cx, s.sy, s.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        if (isAlien) {
          // Alien UFO dome on top + glowing thruster flames at bottom
          ctx.fillStyle = '#38ff8c';
          ctx.beginPath();
          ctx.ellipse(cx, y + 18, w * 0.24, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          // Thruster glow
          const flame = 10 + Math.sin(t * 24) * 5;
          ctx.fillStyle = '#38e8ff';
          ctx.beginPath();
          ctx.moveTo(cx - 26, y + h - 4);
          ctx.lineTo(cx - 14, y + h + flame);
          ctx.lineTo(cx - 2, y + h - 4);
          ctx.moveTo(cx + 2, y + h - 4);
          ctx.lineTo(cx + 14, y + h + flame);
          ctx.lineTo(cx + 26, y + h - 4);
          ctx.fill();
        }

        drawLabel(ctx, isAlien ? '外星东方明珠' : '东方明珠', cx, cy, '#ffffff', 13);
        break;
      }

      case 'prop_canton_tower': {
        ctx.fillStyle = '#00b4d8';
        ctx.strokeStyle = '#90e0ef';
        ctx.lineWidth = 2;
        roundRect(ctx, x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();
        // Slim waist cue
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 4);
        ctx.quadraticCurveTo(cx, cy, x + 2, y + h - 4);
        ctx.moveTo(x + w - 2, y + 4);
        ctx.quadraticCurveTo(cx, cy, x + w - 2, y + h - 4);
        ctx.stroke();
        drawLabel(ctx, '广州塔', cx, cy, '#ffffff', Math.min(12, w * 0.45));
        break;
      }

      case 'prop_fulushou': {
        ctx.fillStyle = '#d62828';
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.5;
        roundRect(ctx, x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();
        // Three mini gold pillars cue
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(x + 6, y + 6, (w - 18) / 3, h * 0.32);
        ctx.fillRect(x + 9 + (w - 18) / 3, y + 4, (w - 18) / 3, h * 0.36);
        ctx.fillRect(x + 12 + ((w - 18) / 3) * 2, y + 6, (w - 18) / 3, h * 0.32);
        drawLabel(ctx, opts.label || '福禄寿', cx, cy + 7, '#fff7d6', 12);
        break;
      }

      case 'prop_cctv_thruster': {
        // Iconic tilted twin-leg CCTV "Big Pants" thruster silhouette
        ctx.fillStyle = '#5c6b73';
        ctx.strokeStyle = '#90e0ef';
        ctx.lineWidth = 2;
        // Left slanted leg
        ctx.beginPath();
        ctx.moveTo(x + w * 0.14, y + h);
        ctx.lineTo(x + w * 0.28, y + h * 0.14);
        ctx.lineTo(x + w * 0.46, y + h * 0.14);
        ctx.lineTo(x + w * 0.36, y + h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Right slanted leg
        ctx.beginPath();
        ctx.moveTo(x + w * 0.64, y + h);
        ctx.lineTo(x + w * 0.54, y + h * 0.14);
        ctx.lineTo(x + w * 0.72, y + h * 0.14);
        ctx.lineTo(x + w * 0.86, y + h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Top overhang bridge
        roundRect(ctx, x + w * 0.2, y + 2, w * 0.64, h * 0.28, 4);
        ctx.fill();
        ctx.stroke();
        // Twin blue thruster flames when equipped!
        if (opts.firing) {
          const fl = 16 + Math.sin(t * 36) * 7;
          ctx.fillStyle = '#38e8ff';
          ctx.beginPath();
          ctx.moveTo(x + w * 0.16, y + h);
          ctx.lineTo(x + w * 0.25, y + h + fl);
          ctx.lineTo(x + w * 0.35, y + h);
          ctx.moveTo(x + w * 0.65, y + h);
          ctx.lineTo(x + w * 0.75, y + h + fl);
          ctx.lineTo(x + w * 0.84, y + h);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(x + w * 0.21, y + h);
          ctx.lineTo(x + w * 0.25, y + h + fl * 0.6);
          ctx.lineTo(x + w * 0.3, y + h);
          ctx.moveTo(x + w * 0.7, y + h);
          ctx.lineTo(x + w * 0.75, y + h + fl * 0.6);
          ctx.lineTo(x + w * 0.79, y + h);
          ctx.fill();
        }
        drawLabel(ctx, '大裤衩', cx, y + h * 0.2, '#ffffff', 11);
        break;
      }

      case 'prop_guangxi_cannon': {
        // Distinctive inverted-T landmark silhouette (placeholder block)
        ctx.fillStyle = '#d8e2ec';
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 2.5;
        // Central vertical tower
        roundRect(ctx, cx - w * 0.17, y, w * 0.34, h, 10);
        ctx.fill();
        ctx.stroke();
        // Two side wing domes
        ctx.beginPath();
        ctx.arc(cx - w * 0.3, y + h * 0.72, w * 0.2, 0, Math.PI * 2);
        ctx.arc(cx + w * 0.3, y + h * 0.72, w * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawLabel(ctx, '广西神炮', cx, cy + 8, '#0b132b', 11);
        break;
      }

      case 'gate_qiuku': {
        ctx.fillStyle = 'rgba(72, 149, 239, 0.84)';
        ctx.strokeStyle = '#90e0ef';
        ctx.lineWidth = 2.5;
        roundRect(ctx, x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();
        // Pants arch cutout
        ctx.fillStyle = 'rgba(10, 16, 36, 0.72)';
        roundRect(ctx, cx - w * 0.2, y + h * 0.45, w * 0.4, h * 0.55, [18, 18, 0, 0]);
        ctx.fill();
        drawLabel(ctx, '苏州大秋裤', cx, y + 20, '#ffffff', 12);
        drawLabel(ctx, '移速+护甲', cx, y + 36, '#ffd166', 10);
        break;
      }

      case 'gate_coin': {
        ctx.fillStyle = 'rgba(244, 162, 97, 0.88)';
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Square coin hole
        ctx.fillStyle = 'rgba(10, 16, 36, 0.72)';
        ctx.fillRect(cx - 12, cy - 12, 24, 24);
        drawLabel(ctx, '沈阳大铜钱', cx, y + 18, '#ffffff', 12);
        drawLabel(ctx, '火力升级', cx, y + h - 14, '#fff7d6', 10);
        break;
      }

      case 'gate_lujiazui': {
        // Lujiazui Trio Gate: Shanghai Tower (whisk) + SWFC (bottle opener) + Jin Mao (syringe)
        ctx.fillStyle = 'rgba(22, 138, 173, 0.86)';
        ctx.strokeStyle = '#72efdd';
        ctx.lineWidth = 2.5;
        roundRect(ctx, x, y, w, h, 12);
        ctx.fill();
        ctx.stroke();

        // 1. Whisk (twisted tower left)
        ctx.fillStyle = '#90e0ef';
        ctx.fillRect(x + 22, y + 18, 22, h - 26);
        // 2. Bottle Opener (center with trapezoid hole)
        ctx.fillStyle = '#48bfe3';
        ctx.fillRect(cx - 14, y + 14, 28, h - 22);
        ctx.fillStyle = '#0c1226';
        ctx.fillRect(cx - 7, y + 22, 14, 12);
        // 3. Syringe (right with needle spire)
        ctx.fillStyle = '#ade8f4';
        ctx.fillRect(x + w - 42, y + 26, 20, h - 34);
        ctx.fillRect(x + w - 34, y + 10, 4, 16);

        drawLabel(ctx, '陆家嘴三件套', cx, y + 26, '#ffffff', 13);
        drawLabel(ctx, '打蛋·开瓶·扎针', cx, y + h - 16, '#ffd166', 10);
        break;
      }

      case 'prop_lujiazui_whisk': {
        // Spinning Shanghai Tower egg whisk vortex
        ctx.translate(cx, cy);
        ctx.rotate(t * 14);
        ctx.strokeStyle = '#72efdd';
        ctx.lineWidth = 3;
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.ellipse(0, 0, w * 0.46, h * 0.16, (k * Math.PI) / 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(114, 239, 221, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(-t * 14);
        drawLabel(ctx, '打蛋器', 0, 0, '#ffffff', 12);
        break;
      }

      case 'prop_lujiazui_opener': {
        // Flying SWFC Bottle Opener projectile
        ctx.fillStyle = '#48bfe3';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        roundRect(ctx, x, y, w, h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0c1226';
        ctx.fillRect(cx - w * 0.24, y + 10, w * 0.48, h * 0.22);
        drawLabel(ctx, '开瓶器', cx, cy + 12, '#ffffff', 11);
        break;
      }

      case 'prop_flying_kiss': {
        // Chongqing Baima Mountain "Flying Kiss" iconic dual rotating statues!
        // Red prince left + cyan fairy right holding up kissing sky-cabins
        ctx.fillStyle = 'rgba(255, 107, 157, 0.24)';
        ctx.strokeStyle = '#ff8fab';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Left crimson prince statue
        ctx.fillStyle = '#e63946';
        roundRect(ctx, x + w * 0.14, y + h * 0.36, w * 0.24, h * 0.56, 6);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(x + w * 0.26, y + h * 0.28, w * 0.09, 0, Math.PI * 2);
        ctx.fill();

        // Right cyan fairy statue
        ctx.fillStyle = '#00b4d8';
        roundRect(ctx, x + w * 0.62, y + h * 0.36, w * 0.24, h * 0.56, 6);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(x + w * 0.74, y + h * 0.28, w * 0.09, 0, Math.PI * 2);
        ctx.fill();

        // Raised touching arms + heart cabin at top center
        ctx.strokeStyle = '#ffe5ec';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.32, y + h * 0.46);
        ctx.lineTo(cx - 4, y + h * 0.22);
        ctx.moveTo(x + w * 0.68, y + h * 0.46);
        ctx.lineTo(cx + 4, y + h * 0.22);
        ctx.stroke();

        // Glowing pink heart at the kiss point
        ctx.fillStyle = '#ff4d6d';
        ctx.beginPath();
        ctx.arc(cx - 5, y + h * 0.19, 6, 0, Math.PI * 2);
        ctx.arc(cx + 5, y + h * 0.19, 6, 0, Math.PI * 2);
        ctx.moveTo(cx - 11, y + h * 0.21);
        ctx.lineTo(cx, y + h * 0.33);
        ctx.lineTo(cx + 11, y + h * 0.21);
        ctx.fill();

        drawLabel(ctx, '飞天之吻', cx, y + h - 9, '#ffffff', 10);
        break;
      }

      case 'enemy_kamikaze': {
        // High-speed orange-red delta dive-bomber with pulsing core & exhaust flame
        const flame = 6 + Math.sin(t * 36) * 3;
        ctx.fillStyle = '#ffca3a';
        ctx.beginPath();
        ctx.moveTo(cx - 6, y + 4);
        ctx.lineTo(cx, y - flame);
        ctx.lineTo(cx + 6, y + 4);
        ctx.closePath();
        ctx.fill();

        const kGrad = ctx.createLinearGradient(x, y, x + w, y + h);
        kGrad.addColorStop(0, '#ff3b5c');
        kGrad.addColorStop(0.5, '#ff6b35');
        kGrad.addColorStop(1, '#c9184a');
        ctx.fillStyle = kGrad;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, y + h);
        ctx.lineTo(x + w - 2, y + h * 0.25);
        ctx.lineTo(cx + 8, y + h * 0.34);
        ctx.lineTo(cx, y + 2);
        ctx.lineTo(cx - 8, y + h * 0.34);
        ctx.lineTo(x + 2, y + h * 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing anger core & slit eyes
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(cx, cy + 1, 5.5 + Math.sin(t * 18) * 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a0ca3';
        ctx.beginPath();
        ctx.arc(cx, cy + 1, 2.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'enemy_sniper': {
        // High-tech indigo diamond laser sniper satellite with glowing wing stabilizers & pulsing scope
        ctx.fillStyle = '#1e1b4b';
        ctx.strokeStyle = '#4cc9f0';
        ctx.lineWidth = 2;
        // Side stabilizer wings
        ctx.beginPath();
        ctx.moveTo(x + 2, cy);
        ctx.lineTo(x + 12, y + 10);
        ctx.lineTo(x + 16, y + h - 12);
        ctx.closePath();
        ctx.moveTo(x + w - 2, cy);
        ctx.lineTo(x + w - 12, y + 10);
        ctx.lineTo(x + w - 16, y + h - 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Central armored body
        const sGrad = ctx.createLinearGradient(cx, y, cx, y + h);
        sGrad.addColorStop(0, '#5a189a');
        sGrad.addColorStop(1, '#240046');
        ctx.fillStyle = sGrad;
        ctx.strokeStyle = '#72efdd';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, y + 2);
        ctx.lineTo(x + w - 9, cy);
        ctx.lineTo(cx, y + h - 4);
        ctx.lineTo(x + 9, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Rotating reticle + pulsing crimson laser lens
        ctx.strokeStyle = 'rgba(255, 59, 92, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy + 4, 10, t * 3, t * 3 + Math.PI * 1.3);
        ctx.stroke();

        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath();
        ctx.arc(cx, y + h - 9, 5.5 + Math.sin(t * 16) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, y + h - 9, 2.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'enemy_shield': {
        // Heavy armored dreadnought saucer with gold shoulder plates & magenta plasma reactor
        const shGrad = ctx.createLinearGradient(x, y, x + w, y + h);
        shGrad.addColorStop(0, '#3c096c');
        shGrad.addColorStop(0.5, '#5a189a');
        shGrad.addColorStop(1, '#240046');
        ctx.fillStyle = shGrad;
        ctx.strokeStyle = '#f72585';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.28, y + 4);
        ctx.lineTo(cx + w * 0.28, y + 4);
        ctx.lineTo(x + w - 2, cy);
        ctx.lineTo(cx + w * 0.3, y + h - 4);
        ctx.lineTo(cx - w * 0.3, y + h - 4);
        ctx.lineTo(x + 2, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Gold armored shoulder guards
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(x + 7, cy - 6, 9, 12);
        ctx.fillRect(x + w - 16, cy - 6, 9, 12);

        // Pulsing core reactor
        ctx.fillStyle = '#f72585';
        ctx.beginPath();
        ctx.arc(cx, cy, 10 + Math.sin(t * 10) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'enemy_miniboss': {
        // Mid-stage Alien Patrol Mothership with metallic shading, glowing core, and triple thrusters!
        ctx.fillStyle = 'rgba(114, 9, 183, 0.34)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, w * 0.54, h * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();

        // Rear plasma thrusters
        const mbFl = 8 + Math.sin(t * 28) * 4;
        ctx.fillStyle = '#38e8ff';
        for (const tx of [cx - 28, cx, cx + 28]) {
          ctx.beginPath();
          ctx.moveTo(tx - 6, y + 12);
          ctx.lineTo(tx, y + 4 - mbFl);
          ctx.lineTo(tx + 6, y + 12);
          ctx.fill();
        }

        // Twin swept hull
        const mbGrad = ctx.createLinearGradient(x, y, x, y + h);
        mbGrad.addColorStop(0, '#5a189a');
        mbGrad.addColorStop(0.55, '#3c096c');
        mbGrad.addColorStop(1, '#10002b');
        ctx.fillStyle = mbGrad;
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x, cy + 4);
        ctx.lineTo(x + w * 0.22, y + 10);
        ctx.lineTo(x + w * 0.78, y + 10);
        ctx.lineTo(x + w, cy + 4);
        ctx.lineTo(x + w * 0.8, y + h - 8);
        ctx.lineTo(cx, y + h - 2);
        ctx.lineTo(x + w * 0.2, y + h - 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Wing accent stripes
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 14, cy + 2);
        ctx.lineTo(x + w * 0.3, y + 20);
        ctx.moveTo(x + w - 14, cy + 2);
        ctx.lineTo(x + w * 0.7, y + 20);
        ctx.stroke();

        // Central UFO bridge dome + alien eyes
        ctx.fillStyle = '#38ff8c';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, y + h * 0.38, w * 0.2, h * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#081c15';
        ctx.beginPath();
        ctx.ellipse(cx - 8, y + h * 0.37, 3.2, 4.5, -0.2, 0, Math.PI * 2);
        ctx.ellipse(cx + 8, y + h * 0.37, 3.2, 4.5, 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Wing laser pods
        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath();
        ctx.arc(x + w * 0.2, y + h - 12, 7.5 + Math.sin(t * 12) * 1.2, 0, Math.PI * 2);
        ctx.arc(x + w * 0.8, y + h - 12, 7.5 + Math.sin(t * 12) * 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(x + w * 0.2, y + h - 12, 3, 0, Math.PI * 2);
        ctx.arc(x + w * 0.8, y + h - 12, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'pickup_power': {
        ctx.fillStyle = '#ff595e';
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawLabel(ctx, '火力+', cx, cy, '#ffffff', 11);
        break;
      }

      case 'pickup_charge': {
        ctx.fillStyle = '#00b4d8';
        ctx.strokeStyle = '#caf0f8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, y + 2);
        ctx.lineTo(x + w - 2, cy);
        ctx.lineTo(cx, y + h - 2);
        ctx.lineTo(x + 2, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        drawLabel(ctx, '充能', cx, cy, '#ffffff', 10);
        break;
      }

      case 'pickup_heal': {
        ctx.fillStyle = '#2ec4b6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 8);
        ctx.fill();
        ctx.stroke();
        drawLabel(ctx, '+❤️', cx, cy, '#ffffff', 11);
        break;
      }

      case 'enemy_ufo': {
        // Sleek classic UFO saucer with glass cockpit, cute alien eyes & spinning rim lights
        ctx.fillStyle = 'rgba(56, 232, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(cx, y + h * 0.8, w * 0.28, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glass dome
        const domeGrad = ctx.createRadialGradient(cx - 3, y + h * 0.25, 2, cx, y + h * 0.36, w * 0.26);
        domeGrad.addColorStop(0, '#eafffd');
        domeGrad.addColorStop(0.5, '#80ffdb');
        domeGrad.addColorStop(1, '#2ec4b6');
        ctx.fillStyle = domeGrad;
        ctx.strokeStyle = '#caf0f8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, y + h * 0.44, w * 0.24, Math.PI, 0);
        ctx.fill();
        ctx.stroke();

        // Little green alien inside cockpit
        ctx.fillStyle = '#52b788';
        ctx.beginPath();
        ctx.arc(cx, y + h * 0.36, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#081c15';
        ctx.beginPath();
        ctx.arc(cx - 2, y + h * 0.35, 1.3, 0, Math.PI * 2);
        ctx.arc(cx + 2, y + h * 0.35, 1.3, 0, Math.PI * 2);
        ctx.fill();

        // Metallic saucer disc
        const rimGrad = ctx.createLinearGradient(x, cy, x + w, cy + h * 0.3);
        rimGrad.addColorStop(0, '#118ab2');
        rimGrad.addColorStop(0.5, '#48cae4');
        rimGrad.addColorStop(1, '#073b4c');
        ctx.fillStyle = rimGrad;
        ctx.strokeStyle = '#9bf6ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, y + h * 0.56, w * 0.48, h * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Rotating equator rim lights
        for (let i = 0; i < 4; i++) {
          const phase = (t * 4 + i * 0.25) % 1;
          const lx = cx + Math.cos(phase * Math.PI) * (w * 0.36);
          const ly = y + h * 0.58 + Math.sin(phase * Math.PI) * 3;
          ctx.fillStyle = i % 2 === 0 ? '#ffd166' : '#ff4d6d';
          ctx.beginPath();
          ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'enemy_drone': {
        // Animated neon-purple space octopus with waving tentacles & glowing yellow eyes!
        ctx.strokeStyle = '#f15bb5';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (let k = 0; k < 4; k++) {
          const baseOff = (k - 1.5) * 9;
          const wave = Math.sin(t * 10 + k * 1.4) * 5;
          ctx.beginPath();
          ctx.moveTo(cx + baseOff, cy + 4);
          ctx.quadraticCurveTo(cx + baseOff + wave, cy + 14, cx + baseOff * 1.2 - wave * 0.6, y + h - 2);
          ctx.stroke();
        }
        // Bulbous octopus head
        const octGrad = ctx.createRadialGradient(cx - 4, cy - 8, 3, cx, cy - 4, w * 0.42);
        octGrad.addColorStop(0, '#c77dff');
        octGrad.addColorStop(0.7, '#7b2cbf');
        octGrad.addColorStop(1, '#3c096c');
        ctx.fillStyle = octGrad;
        ctx.strokeStyle = '#f15bb5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 5, w * 0.38, h * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Glowing yellow alien eyes
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.ellipse(cx - 7, cy - 4, 3.4, 4.4, -0.25, 0, Math.PI * 2);
        ctx.ellipse(cx + 7, cy - 4, 3.4, 4.4, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#141414';
        ctx.beginPath();
        ctx.arc(cx - 6.5, cy - 3.5, 1.5, 0, Math.PI * 2);
        ctx.arc(cx + 6.5, cy - 3.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'bullet_snowball': {
        const sbGrad = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, Math.min(w, h) * 0.48);
        sbGrad.addColorStop(0, '#ffffff');
        sbGrad.addColorStop(0.65, '#e0f7ff');
        sbGrad.addColorStop(1, '#72efdd');
        ctx.fillStyle = sbGrad;
        ctx.strokeStyle = '#90e0ef';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'bullet_peach': {
        // Plump pointed pink longevity peach with cream blush & twin green leaves
        const pr = Math.min(w, h) * 0.44;
        const pGrad = ctx.createRadialGradient(cx - 3, cy - 2, 2, cx, cy + 2, pr);
        pGrad.addColorStop(0, '#fff0f3');
        pGrad.addColorStop(0.45, '#ff8fab');
        pGrad.addColorStop(1, '#e63946');
        ctx.fillStyle = pGrad;
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - pr * 0.95);
        ctx.bezierCurveTo(cx + pr * 1.2, cy - pr * 0.4, cx + pr * 1.05, cy + pr * 0.95, cx, cy + pr * 0.95);
        ctx.bezierCurveTo(cx - pr * 1.05, cy + pr * 0.95, cx - pr * 1.2, cy - pr * 0.4, cx, cy - pr * 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Twin green leaves
        ctx.fillStyle = '#52b788';
        ctx.beginPath();
        ctx.ellipse(cx + 5, cy - pr * 0.72, 5.5, 2.6, -0.5, 0, Math.PI * 2);
        ctx.ellipse(cx - 5, cy - pr * 0.65, 4.5, 2.2, 0.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'ending_princess_carry': {
        // Snowman with cape princess-carrying real Oriental Pearl cutout horizontally!
        drawSprite(ctx, 'player_snowman', cx - 26, cy - 12, 52, 66, { time: t, cape: true });
        ctx.save();
        ctx.translate(cx, cy - 4);
        ctx.rotate(-Math.PI / 2 + 0.08);
        if (hasImage('boss_pearl_clean')) {
          drawImageContain(ctx, images['boss_pearl_clean'], -42, -96, 84, 192, 'contain');
        } else {
          ctx.rotate(Math.PI / 2);
          drawPlaceholder(ctx, 'boss_pearl_clean', -86, -24, 172, 48, { time: t });
        }
        ctx.restore();
        drawLabel(ctx, '公主抱！', cx, y - 6, '#ffd166', 12);
        break;
      }

      case 'bg_zhengzhou': {
        // Warm sunset Zhengzhou city skyline placeholder (Big Corn + Erqi Tower)
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#ff9f68');
        grad.addColorStop(0.55, '#ffd166');
        grad.addColorStop(1, '#3d348b');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        const groundY = y + h - 54;
        // Ground strip
        ctx.fillStyle = '#24204a';
        ctx.fillRect(x, groundY, w, 54);

        // Background city blocks
        ctx.fillStyle = '#38306e';
        const blocks = [
          [12, 85, 38], [56, 120, 44], [108, 70, 34], [295, 110, 42], [344, 140, 46], [398, 90, 40]
        ];
        for (const [bx, bh, bw] of blocks) {
          ctx.fillRect(x + bx, groundY - bh, bw, bh);
        }

        // Iconic Zhengzhou "Big Corn" (千玺广场) on the left
        ctx.fillStyle = '#f4a261';
        ctx.strokeStyle = '#fff3b0';
        ctx.lineWidth = 2;
        roundRect(ctx, x + 52, groundY - 195, 42, 195, [20, 20, 0, 0]);
        ctx.fill();
        ctx.stroke();
        // Horizontal corn ribs
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        for (let ry = groundY - 175; ry < groundY - 10; ry += 14) {
          ctx.beginPath();
          ctx.moveTo(x + 54, ry);
          ctx.lineTo(x + 92, ry);
          ctx.stroke();
        }
        drawLabel(ctx, '大玉米', x + 73, groundY - 96, '#ffffff', 11);

        // Iconic Zhengzhou Erqi Tower (二七纪念塔) on the right
        ctx.fillStyle = '#d62828';
        ctx.fillRect(x + 336, groundY - 135, 36, 135);
        ctx.fillStyle = '#2a9d8f';
        for (let ty = groundY - 135; ty < groundY - 25; ty += 26) {
          ctx.beginPath();
          ctx.moveTo(x + 328, ty + 10);
          ctx.lineTo(x + 354, ty - 4);
          ctx.lineTo(x + 380, ty + 10);
          ctx.closePath();
          ctx.fill();
        }
        drawLabel(ctx, '二七塔', x + 354, groundY - 62, '#fff7d6', 11);

        // Highway/City sign at bottom-left
        ctx.fillStyle = '#1b6ca8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        roundRect(ctx, x + 16, groundY + 10, 114, 30, 5);
        ctx.fill();
        ctx.stroke();
        drawLabel(ctx, '郑州市 · 欢迎您', x + 73, groundY + 25, '#ffffff', 11);
        break;
      }

      case 'bg_shanghai': {
        // Warm glowing Shanghai Lujiazui skyline with welcoming Lujiazui Trio!
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, '#132a5e');
        grad.addColorStop(0.55, '#2b4c8c');
        grad.addColorStop(1, '#1d3557');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        const groundY = y + h - 58;
        // Huangpu River shimmer
        ctx.fillStyle = '#144272';
        ctx.fillRect(x, groundY, w, 58);
        ctx.fillStyle = 'rgba(56, 232, 255, 0.28)';
        ctx.fillRect(x, groundY + 14, w, 4);
        ctx.fillRect(x, groundY + 30, w, 3);

        // Shanghai Center (打蛋器) left
        ctx.fillStyle = '#48bfe3';
        ctx.strokeStyle = '#caf0f8';
        ctx.lineWidth = 2;
        roundRect(ctx, x + 36, groundY - 220, 40, 220, [14, 14, 0, 0]);
        ctx.fill();
        ctx.stroke();
        drawLabel(ctx, '打蛋器', x + 56, groundY - 110, '#ffffff', 11);

        // SWFC (开瓶器) right-mid
        ctx.fillStyle = '#5390d9';
        ctx.fillRect(x + 312, groundY - 200, 42, 200);
        ctx.fillStyle = '#132a5e';
        ctx.fillRect(x + 322, groundY - 186, 22, 22);
        drawLabel(ctx, '开瓶器', x + 333, groundY - 96, '#ffffff', 11);

        // Jin Mao (注射器) far right
        ctx.fillStyle = '#72efdd';
        ctx.fillRect(x + 372, groundY - 165, 34, 165);
        ctx.fillRect(x + 387, groundY - 192, 4, 27);
        drawLabel(ctx, '注射器', x + 389, groundY - 78, '#0b132b', 10);

        // Sign at bottom-left
        ctx.fillStyle = '#d62828';
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        roundRect(ctx, x + 16, groundY + 12, 124, 30, 5);
        ctx.fill();
        ctx.stroke();
        drawLabel(ctx, '上海 · 陆家嘴', x + 78, groundY + 27, '#ffffff', 11);
        break;
      }

      default: {
        ctx.fillStyle = '#6c757d';
        roundRect(ctx, x, y, w, h, 8);
        ctx.fill();
        drawLabel(ctx, id, cx, cy, '#ffffff', 11);
      }
    }
    ctx.restore();
  }

  function drawImageContain(ctx, img, x, y, w, h, fit = 'contain') {
    if (fit === 'stretch') {
      ctx.drawImage(img, x, y, w, h);
      return;
    }
    const iw = img.naturalWidth || w;
    const ih = img.naturalHeight || h;
    const scale = fit === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function drawSpriteCore(ctx, id, x, y, w, h, opts) {
    if (hasImage(id)) {
      if (id === 'prop_lujiazui_whisk') {
        // Shanghai Tower spinning like a giant egg whisk inside a glowing cyan vortex!
        const cx = x + w / 2;
        const cy = y + h / 2;
        const t = opts.time || 0;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(114, 239, 221, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(w, h) * 0.46, t * 8, t * 8 + Math.PI * 1.45);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(w, h) * 0.34, -t * 10, -t * 10 + Math.PI * 1.3);
        ctx.stroke();
        ctx.rotate(t * 13);
        drawImageContain(ctx, images[id], -w * 0.46, -h * 0.46, w * 0.92, h * 0.92, 'contain');
        ctx.restore();
        return;
      }
      const fit = opts.fit || (id === 'bg_shanghai' || id === 'bg_zhengzhou' ? 'cover' : 'contain');
      drawImageContain(ctx, images[id], x, y, w, h, fit);
    } else {
      drawPlaceholder(ctx, id, x, y, w, h, opts);
    }
  }

  function drawSprite(ctx, id, x, y, w, h, opts = {}) {
    if (
      !ctx ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(w) ||
      !Number.isFinite(h) ||
      w <= 0 ||
      h <= 0
    ) {
      return;
    }
    if (opts.flash && typeof document !== 'undefined') {
      // iOS Safari / WeChat compatible hit-flash via reusable scratch canvas (avoids ctx.filter)
      const pad = 24;
      const cw = Math.ceil(w + pad * 2);
      const ch = Math.ceil(h + pad * 2);
      if (!flashCanvas) {
        flashCanvas = document.createElement('canvas');
        flashCtx = flashCanvas.getContext('2d');
      }
      if (flashCtx && cw > 0 && ch > 0) {
        if (flashCanvas.width < cw) flashCanvas.width = cw;
        if (flashCanvas.height < ch) flashCanvas.height = ch;
        flashCtx.save();
        flashCtx.globalCompositeOperation = 'source-over';
        flashCtx.clearRect(0, 0, cw, ch);
        drawSpriteCore(flashCtx, id, pad, pad, w, h, opts);
        flashCtx.globalCompositeOperation = 'source-atop';
        flashCtx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        flashCtx.fillRect(0, 0, cw, ch);
        flashCtx.restore();
        ctx.drawImage(flashCanvas, 0, 0, cw, ch, x - pad, y - pad, cw, ch);
        return;
      }
    }
    drawSpriteCore(ctx, id, x, y, w, h, opts);
  }

  global.SpriteBank = {
    preloadSprites,
    hasImage,
    drawSprite,
    drawLabel
  };
})(window);
