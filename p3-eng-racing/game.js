// game.js - ENGLISH NITRO: ซิ่งประลองคำศัพท์ ป.3 (2 Players Split-Screen Engine)
// จัดทำโดย ครูนภรัฐ

(() => {
  'use strict';

  const sound = new SoundManager();

  const ITEM_DEFS = {
    nitro:   { id: 'nitro',   icon: '🔥', name: 'ไนโตร' },
    shield:  { id: 'shield',  icon: '🛡️', name: 'เกราะ' },
    freeze:  { id: 'freeze',  icon: '🧊', name: 'แช่แข็ง' },
    rock:    { id: 'rock',    icon: '🪨', name: 'ส่งหิน' },
    missile: { id: 'missile', icon: '🚀', name: 'มิสไซล์' }
  };
  const ITEM_KEYS = Object.keys(ITEM_DEFS);

  const CONFIG = {
    category: 'mix',
    targetDistance: 1000,
    memorizeSeconds: 45
  };

  let phase = 'setup'; // setup | memorize | countdown | racing | gift_decide | gift_quiz | gift_result | finished
  let roundWords = [];
  let giftWordDeck = [];
  let normalGiftsSincePrank = 0;
  let raceElapsedSec = 0;
  let lastFrameTime = 0;
  let memorizeTimerId = null;
  let memorizeRemaining = 0;
  let speakAllToken = 0;
  let countdownTimerId = null;
  let decideTimerId = null;
  let decideRemaining = 5;
  let quizTimerId = null;
  let quizRemaining = 10;
  let resumeTimeoutId = null;

  let activeGift = {
    collectorKey: null,
    responderKey: null,
    wordObj: null,
    giftKind: 'normal'
  };

  function createPlayerState(key, label, color, accent) {
    return {
      key,
      label,
      color,
      accent,
      lane: 1, // 0=left, 1=center, 2=right
      visualLane: 1,
      distance: 0,
      speed: 0, // m/s display mapped to km/h
      baseSpeed: 30, // ~108 km/h
      energy: 0, // 0..100 graph bar
      items: [], // max 4 item IDs
      correctCount: 0,
      wrongCount: 0,
      giftsCollected: 0,
      roadScroll: 0,
      spawnObsTimer: 1.0,
      spawnGiftTimer: 7.0,
      spawnStarTimer: 1.8,
      obstacles: [], // { lane, y, kind }
      gifts: [],     // { lane, y, pulse }
      stars: [],     // { lane, y }
      floatTexts: [], // { x, y, text, color, life }
      particles: [],  // { x, y, vx, vy, size, color, alpha, life, maxLife, shape, rot, vrot, gravity }
      shockwaves: [], // { x, y, r, maxR, color, lineWidth, life, maxLife }
      missiles: [],   // { dir: 'launch'|'incoming', x, y, startY, targetY, progress, duration, smokeTimer, wobble }
      screenFlash: { color: '#ffffff', alpha: 0 },
      attackBanner: null, // { text, sub, bg, border, life, maxLife }
      vfxTime: 0,
      effects: {
        nitro: 0,
        shield: 0,
        freeze: 0,
        slow: 0,
        crash: 0,
        shake: 0
      },
      canvas: null,
      ctx: null,
      width: 320,
      height: 400
    };
  }

  const players = {
    p1: createPlayerState('p1', 'ผู้เล่น 1 (สีแดง)', '#ff3344', '#ff7b88'),
    p2: createPlayerState('p2', 'ผู้เล่น 2 (สีน้ำเงิน)', '#0095ff', '#70c7ff')
  };

  function getOpponentKey(key) {
    return key === 'p1' ? 'p2' : 'p1';
  }

  function randomItem(player) {
    let weights = { nitro: 22, shield: 20, freeze: 19, rock: 20, missile: 19 };
    if (player) {
      const opp = players[getOpponentKey(player.key)];
      const gap = player.distance - opp.distance;
      if (gap <= -80) {
        // Trailing: higher chance for comeback items
        weights = { nitro: 30, missile: 28, freeze: 24, shield: 10, rock: 8 };
      } else if (gap >= 80) {
        // Leading: higher chance for defense & hazard items
        weights = { shield: 30, rock: 28, nitro: 18, freeze: 12, missile: 12 };
      }
    }
    const entries = Object.entries(weights);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let r = Math.random() * total;
    for (const [key, w] of entries) {
      r -= w;
      if (r <= 0) return key;
    }
    return ITEM_KEYS[0];
  }

  function drawNextGiftWord() {
    if (giftWordDeck.length === 0) {
      giftWordDeck = shuffleArray(roundWords.slice());
    }
    return giftWordDeck.pop() || roundWords[0];
  }

  function pickGiftKind() {
    if (normalGiftsSincePrank < 2) {
      normalGiftsSincePrank++;
      return 'normal';
    }
    if (normalGiftsSincePrank >= 4 || Math.random() < 0.3) {
      normalGiftsSincePrank = 0;
      return 'prank';
    }
    normalGiftsSincePrank++;
    return 'normal';
  }

  function clearDecideTimer() {
    if (decideTimerId) {
      clearInterval(decideTimerId);
      decideTimerId = null;
    }
  }

  function grantItem(player, itemId) {
    const chosen = itemId || randomItem(player);
    const def = ITEM_DEFS[chosen];
    if (player.items.length < 4) {
      player.items.push(chosen);
      spawnFloat(player, `ได้ ${def.icon} ${def.name}!`, '#ffbe0b');
      sound.playItemAcquired();
      renderItemRack(player);
      return `ได้รับไอเทม ${def.icon} ${def.name}`;
    } else {
      // Inventory full -> convert to mini nitro boost
      player.effects.nitro = Math.max(player.effects.nitro, 3.0);
      player.distance = Math.min(CONFIG.targetDistance, player.distance + 25);
      spawnFloat(player, 'กระเป๋าเต็ม! แปลงเป็น +25m', '#ffbe0b');
      sound.playItemUse('nitro');
      return `กระเป๋าไอเทมเต็ม! แปลงเป็น 🔥 ไนโตร +25 m`;
    }
  }

  function spawnFloat(player, text, color = '#ffffff') {
    const laneCenterX = getLaneX(player, player.visualLane);
    player.floatTexts.push({
      x: laneCenterX,
      y: player.height * 0.72,
      text,
      color,
      life: 1.25
    });
  }

  // --- VFX Helpers (Canvas 2D) ---
  function triggerScreenFlash(player, color, alpha = 0.45) {
    player.screenFlash = { color, alpha: Math.max(player.screenFlash.alpha, alpha) };
  }

  function showAttackBanner(player, text, sub, bg, border, duration = 1.45) {
    player.attackBanner = { text, sub, bg, border, life: duration, maxLife: duration };
  }

  function spawnShockwave(player, x, y, maxR, color, lineWidth = 5, duration = 0.45) {
    player.shockwaves.push({
      x,
      y,
      r: 8,
      maxR,
      color,
      lineWidth,
      life: duration,
      maxLife: duration
    });
  }

  function spawnParticle(player, opts) {
    if (player.particles.length >= 160) {
      player.particles.shift();
    }
    const maxLife = opts.life || 0.6;
    player.particles.push({
      x: opts.x,
      y: opts.y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      size: opts.size || 4,
      color: opts.color || '#ffffff',
      alpha: opts.alpha != null ? opts.alpha : 1,
      life: maxLife,
      maxLife,
      shape: opts.shape || 'circle',
      rot: opts.rot != null ? opts.rot : Math.random() * Math.PI * 2,
      vrot: opts.vrot || 0,
      gravity: opts.gravity || 0
    });
  }

  function spawnBurst(player, x, y, count, config) {
    for (let i = 0; i < count; i++) {
      const baseAngle = config.angle != null ? config.angle : Math.random() * Math.PI * 2;
      const spread = config.spread != null ? (Math.random() - 0.5) * config.spread : 0;
      const angle = baseAngle + spread;
      const minSpd = config.speedMin != null ? config.speedMin : 50;
      const maxSpd = config.speedMax != null ? config.speedMax : 180;
      const spd = minSpd + Math.random() * (maxSpd - minSpd);
      const colors = config.colors || ['#ffffff'];
      const color = colors[Math.floor(Math.random() * colors.length)];
      const minSize = config.sizeMin != null ? config.sizeMin : 3;
      const maxSize = config.sizeMax != null ? config.sizeMax : 8;
      const minLife = config.lifeMin != null ? config.lifeMin : 0.35;
      const maxLife = config.lifeMax != null ? config.lifeMax : 0.75;
      spawnParticle(player, {
        x: x + (config.jitter ? (Math.random() - 0.5) * config.jitter : 0),
        y: y + (config.jitter ? (Math.random() - 0.5) * config.jitter : 0),
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: minSize + Math.random() * (maxSize - minSize),
        color,
        alpha: config.alpha != null ? config.alpha : 1,
        life: minLife + Math.random() * (maxLife - minLife),
        shape: config.shape || 'circle',
        vrot: (Math.random() - 0.5) * (config.spin || 8),
        gravity: config.gravity || 0
      });
    }
  }

  function spawnExplosionVFX(player, x, y) {
    spawnShockwave(player, x, y, 130, '#fef08a', 7, 0.38);
    spawnShockwave(player, x, y, 175, '#f97316', 5, 0.55);
    // Fireball core
    spawnBurst(player, x, y, 24, {
      colors: ['#ffffff', '#fef08a', '#fb923c', '#ef4444'],
      speedMin: 60, speedMax: 240,
      sizeMin: 8, sizeMax: 18,
      lifeMin: 0.25, lifeMax: 0.55,
      shape: 'circle',
      jitter: 12
    });
    // Ember sparks
    spawnBurst(player, x, y, 22, {
      colors: ['#fde047', '#ff9f1c', '#ff4d6d'],
      speedMin: 180, speedMax: 360,
      sizeMin: 4, sizeMax: 9,
      lifeMin: 0.35, lifeMax: 0.7,
      shape: 'spark',
      gravity: 160
    });
    // Dark smoke puffs
    spawnBurst(player, x, y, 14, {
      colors: ['#1f2937', '#374151', '#4b5563'],
      speedMin: 30, speedMax: 120,
      sizeMin: 14, sizeMax: 26,
      lifeMin: 0.55, lifeMax: 1.05,
      shape: 'smoke',
      alpha: 0.75,
      gravity: -35
    });
    triggerScreenFlash(player, '#ff5500', 0.5);
  }

  function spawnFreezeHitVFX(player, x, y) {
    spawnShockwave(player, x, y, 140, '#e0f2fe', 7, 0.42);
    spawnShockwave(player, x, y, 200, '#38bdf8', 4, 0.62);
    // 28 crystal ice shards bursting outward
    spawnBurst(player, x, y, 28, {
      colors: ['#ffffff', '#e0f2fe', '#7dd3fc', '#38bdf8'],
      speedMin: 110, speedMax: 290,
      sizeMin: 6, sizeMax: 14,
      lifeMin: 0.45, lifeMax: 0.85,
      shape: 'shard',
      spin: 12,
      gravity: 140
    });
    // Initial snowfall across canvas
    for (let i = 0; i < 18; i++) {
      spawnParticle(player, {
        x: Math.random() * player.width,
        y: Math.random() * player.height * 0.6,
        vx: (Math.random() - 0.5) * 45,
        vy: 50 + Math.random() * 80,
        size: 4 + Math.random() * 5,
        color: i % 2 === 0 ? '#ffffff' : '#bae6fd',
        alpha: 0.9,
        life: 0.9 + Math.random() * 0.9,
        shape: 'snow',
        vrot: (Math.random() - 0.5) * 3
      });
    }
    triggerScreenFlash(player, '#7dd3fc', 0.48);
  }

  function spawnIceShatterVFX(player, x, y) {
    spawnShockwave(player, x, y, 90, '#bae6fd', 4, 0.35);
    spawnBurst(player, x, y, 18, {
      colors: ['#ffffff', '#bae6fd', '#7dd3fc', '#38bdf8'],
      speedMin: 90, speedMax: 240,
      sizeMin: 5, sizeMax: 12,
      lifeMin: 0.4, lifeMax: 0.72,
      shape: 'shard',
      spin: 14,
      gravity: 220,
      alpha: 0.9
    });
  }

  function spawnShieldDeflectVFX(player, x, y) {
    spawnShockwave(player, x, y, 110, '#6ee7b7', 6, 0.38);
    spawnShockwave(player, x, y, 150, '#22d3ee', 3, 0.5);
    spawnBurst(player, x, y, 18, {
      colors: ['#a7f3d0', '#34d399', '#22d3ee', '#ffffff'],
      speedMin: 100, speedMax: 240,
      sizeMin: 5, sizeMax: 10,
      lifeMin: 0.35, lifeMax: 0.65,
      shape: 'hex',
      spin: 10
    });
    spawnBurst(player, x, y, 12, {
      colors: ['#6ee7b7', '#ffffff'],
      speedMin: 140, speedMax: 280,
      sizeMin: 4, sizeMax: 8,
      lifeMin: 0.25, lifeMax: 0.5,
      shape: 'spark'
    });
    triggerScreenFlash(player, '#10b981', 0.32);
  }

  function spawnRockImpactVFX(player, x, y) {
    spawnShockwave(player, x, y, 80, '#fb923c', 4, 0.32);
    // Rocky debris shards
    spawnBurst(player, x, y, 14, {
      colors: ['#78716c', '#57534e', '#a8a29e', '#d6d3d1'],
      speedMin: 90, speedMax: 230,
      sizeMin: 5, sizeMax: 11,
      lifeMin: 0.35, lifeMax: 0.68,
      shape: 'shard',
      spin: 14,
      gravity: 280
    });
    // Orange sparks
    spawnBurst(player, x, y, 12, {
      colors: ['#fbbf24', '#fb923c', '#ef4444'],
      speedMin: 130, speedMax: 280,
      sizeMin: 4, sizeMax: 7,
      lifeMin: 0.22, lifeMax: 0.45,
      shape: 'spark',
      gravity: 160
    });
    // Dust cloud
    spawnBurst(player, x, y, 8, {
      colors: ['#a8a29e', '#d6d3d1'],
      speedMin: 25, speedMax: 90,
      sizeMin: 10, sizeMax: 18,
      lifeMin: 0.4, lifeMax: 0.72,
      shape: 'smoke',
      alpha: 0.55,
      gravity: -20
    });
    triggerScreenFlash(player, '#ef4444', 0.24);
  }

  // --- DOM References ---
  const el = {
    btnSound: document.getElementById('btnSoundToggle'),
    setupModal: document.getElementById('setupModal'),
    flashcardModal: document.getElementById('flashcardModal'),
    p1GiftOverlay: document.getElementById('p1GiftOverlay'),
    p2GiftOverlay: document.getElementById('p2GiftOverlay'),
    finishModal: document.getElementById('finishModal'),
    countdownOverlay: document.getElementById('countdownOverlay'),
    countdownNum: document.getElementById('countdownNum'),
    progTargetLabel: document.getElementById('progTargetLabel'),
    flashcardsGrid: document.getElementById('flashcardsGrid'),
    flashcardCatLabel: document.getElementById('flashcardCatLabel'),
    flashTimerBadge: document.getElementById('flashTimerBadge'),
    btnSpeakAll: document.getElementById('btnSpeakAll'),
    btnToFlashcards: document.getElementById('btnToFlashcards'),
    btnBackToSetup: document.getElementById('btnBackToSetup'),
    btnStartRace: document.getElementById('btnStartRace'),
    winnerTitle: document.getElementById('winnerTitle'),
    finishTime: document.getElementById('finishTime'),
    finishP1: document.getElementById('finishP1'),
    finishP2: document.getElementById('finishP2'),
    btnReviewCards: document.getElementById('btnReviewCards'),
    btnPlayAgain: document.getElementById('btnPlayAgain'),
    btnNewCategory: document.getElementById('btnNewCategory')
  };

  function setupCanvases() {
    ['p1', 'p2'].forEach(key => {
      const p = players[key];
      p.canvas = document.getElementById(key === 'p1' ? 'canvasP1' : 'canvasP2');
      p.ctx = p.canvas.getContext('2d');
      resizeCanvas(p);
    });
  }

  function resizeCanvas(player) {
    if (!player.canvas) return;
    const rect = player.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    player.width = rect.width;
    player.height = rect.height;
    player.canvas.width = Math.round(rect.width * dpr);
    player.canvas.height = Math.round(rect.height * dpr);
    player.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', () => {
    resizeCanvas(players.p1);
    resizeCanvas(players.p2);
  });

  // --- Road Geometry Helpers ---
  function getRoadBounds(player) {
    const pad = Math.max(14, player.width * 0.08);
    const roadLeft = pad;
    const roadRight = player.width - pad;
    const roadWidth = roadRight - roadLeft;
    return { roadLeft, roadRight, roadWidth, laneWidth: roadWidth / 3 };
  }

  function getLaneX(player, lanePos) {
    const { roadLeft, laneWidth } = getRoadBounds(player);
    return roadLeft + laneWidth * (lanePos + 0.5);
  }

  function getCarY(player) {
    return player.height * 0.8;
  }

  // --- HUD Rendering ---
  function renderItemRack(player) {
    const rack = document.getElementById(player.key === 'p1' ? 'p1ItemRack' : 'p2ItemRack');
    if (!rack) return;
    const slots = rack.querySelectorAll('.item-slot');
    slots.forEach((btn, idx) => {
      const itemId = player.items[idx];
      if (itemId && ITEM_DEFS[itemId]) {
        const def = ITEM_DEFS[itemId];
        btn.classList.remove('empty');
        btn.classList.add('filled');
        btn.dataset.item = itemId;
        btn.textContent = `${def.icon} ${def.name}`;
        btn.title = `กดเพื่อใช้ ${def.name}`;
      } else {
        btn.classList.remove('filled');
        btn.classList.add('empty');
        delete btn.dataset.item;
        btn.textContent = '—';
        btn.title = 'ช่องไอเทมว่าง';
      }
    });
  }

  function updateHUD(player) {
    const prefix = player.key;
    const speedEl = document.getElementById(`${prefix}Speed`);
    const distEl = document.getElementById(`${prefix}Distance`);
    const corrEl = document.getElementById(`${prefix}Correct`);
    const wrongEl = document.getElementById(`${prefix}Wrong`);
    const energyTextEl = document.getElementById(`${prefix}EnergyText`);
    const energyFillEl = document.getElementById(`${prefix}EnergyFill`);
    const effEl = document.getElementById(`${prefix}Effects`);
    const progDot = document.getElementById(`${prefix}ProgDot`);
    const progFill = document.getElementById(`${prefix}ProgFill`);

    const kmh = phase === 'racing' ? Math.round(player.speed * 3.6) : 0;
    const dist = Math.round(player.distance);
    const pct = Math.max(0, Math.min(100, (player.distance / CONFIG.targetDistance) * 100));

    if (speedEl) speedEl.textContent = `${kmh} km/h`;
    if (distEl) distEl.textContent = `${dist.toLocaleString()} / ${CONFIG.targetDistance.toLocaleString()} m`;
    if (corrEl) corrEl.textContent = String(player.correctCount);
    if (wrongEl) wrongEl.textContent = String(player.wrongCount);
    if (energyTextEl) energyTextEl.textContent = `${Math.round(player.energy)}%`;
    if (energyFillEl) energyFillEl.style.width = `${Math.min(100, player.energy)}%`;
    if (progDot) progDot.style.left = `${pct}%`;
    if (progFill) progFill.style.width = `${pct}%`;

    if (effEl) {
      const badges = [];
      if (player.effects.nitro > 0) badges.push(`<span class="eff-badge eff-nitro">🔥 NITRO ${player.effects.nitro.toFixed(1)}s</span>`);
      if (player.effects.shield > 0) badges.push(`<span class="eff-badge eff-shield">🛡️ เกราะ ${player.effects.shield.toFixed(1)}s</span>`);
      if (player.effects.freeze > 0) badges.push(`<span class="eff-badge eff-freeze">🧊 แช่แข็ง ${player.effects.freeze.toFixed(1)}s</span>`);
      if (player.effects.slow > 0) badges.push(`<span class="eff-badge eff-slow">🐢 ช้าลง ${player.effects.slow.toFixed(1)}s</span>`);
      effEl.innerHTML = badges.join('');
    }
  }

  function setPausePills(visible) {
    const p1Pill = document.getElementById('p1PausePill');
    const p2Pill = document.getElementById('p2PausePill');
    if (p1Pill) p1Pill.style.display = visible ? 'block' : 'none';
    if (p2Pill) p2Pill.style.display = visible ? 'block' : 'none';
  }

  // --- Player Controls & Item Activation ---
  function moveLane(playerKey, delta) {
    if (phase !== 'racing') return;
    const player = players[playerKey];
    if (player.effects.freeze > 0) return;
    const next = Math.max(0, Math.min(2, player.lane + delta));
    if (next !== player.lane) {
      player.lane = next;
      sound.playLaneSwitch();
    }
  }

  function setLaneDirect(playerKey, laneIdx) {
    if (phase !== 'racing') return;
    const player = players[playerKey];
    if (player.effects.freeze > 0) return;
    const next = Math.max(0, Math.min(2, laneIdx));
    if (next !== player.lane) {
      player.lane = next;
      sound.playLaneSwitch();
    }
  }

  function useItem(playerKey, slotIdx) {
    if (phase !== 'racing') return;
    const player = players[playerKey];
    const opp = players[getOpponentKey(playerKey)];
    const itemId = player.items[slotIdx];
    if (!itemId) return;

    player.items.splice(slotIdx, 1);
    renderItemRack(player);
    sound.playItemUse(itemId);

    const pCarX = getLaneX(player, player.visualLane);
    const pCarY = getCarY(player);
    const oppCarX = getLaneX(opp, opp.visualLane);
    const oppCarY = getCarY(opp);

    if (itemId === 'nitro') {
      player.effects.nitro = Math.max(player.effects.nitro, 4.5);
      triggerScreenFlash(player, '#fbbf24', 0.32);
      spawnShockwave(player, pCarX, pCarY, 105, '#fbbf24', 5, 0.38);
      spawnBurst(player, pCarX, pCarY + 26, 20, {
        colors: ['#ffffff', '#fde047', '#fb923c', '#ef4444'],
        angle: Math.PI / 2,
        spread: 1.2,
        speedMin: 100, speedMax: 260,
        sizeMin: 5, sizeMax: 11,
        lifeMin: 0.28, lifeMax: 0.55,
        shape: 'spark'
      });
      showAttackBanner(player, '🔥 TURBO NITRO!', 'พุ่งทะยานความเร็ว x1.6', 'rgba(194, 65, 12, 0.92)', '#fbbf24', 1.1);
      spawnFloat(player, '🔥 ไนโตร x1.6!', '#ffbe0b');
    } else if (itemId === 'shield') {
      player.effects.shield = Math.max(player.effects.shield, 7.0);
      spawnShockwave(player, pCarX, pCarY, 110, '#34d399', 5, 0.42);
      spawnBurst(player, pCarX, pCarY, 18, {
        colors: ['#a7f3d0', '#34d399', '#22d3ee', '#ffffff'],
        speedMin: 70, speedMax: 185,
        sizeMin: 5, sizeMax: 10,
        lifeMin: 0.38, lifeMax: 0.72,
        shape: 'hex',
        spin: 8
      });
      showAttackBanner(player, '🛡️ ENERGY SHIELD!', 'เกราะป้องกันการแกล้ง 7 วินาที', 'rgba(6, 95, 70, 0.92)', '#34d399', 1.1);
      spawnFloat(player, '🛡️ เกราะป้องกัน!', '#6ee7b7');
    } else if (itemId === 'freeze') {
      // Attacker launches icy energy wave upward
      spawnShockwave(player, pCarX, pCarY, 100, '#38bdf8', 5, 0.38);
      spawnBurst(player, pCarX, pCarY - 22, 18, {
        colors: ['#ffffff', '#e0f2fe', '#7dd3fc', '#38bdf8'],
        angle: -Math.PI / 2,
        spread: 1.1,
        speedMin: 160, speedMax: 340,
        sizeMin: 5, sizeMax: 11,
        lifeMin: 0.35, lifeMax: 0.65,
        shape: 'shard',
        spin: 12
      });
      showAttackBanner(player, '❄️ ส่งพายุแช่แข็ง!', 'โจมตีอีกฝั่งแล้ว!', 'rgba(3, 105, 161, 0.92)', '#38bdf8', 1.1);
      if (opp.effects.shield > 0) {
        opp.effects.shield = 0;
        spawnShieldDeflectVFX(opp, oppCarX, oppCarY);
        spawnIceShatterVFX(opp, oppCarX, oppCarY);
        showAttackBanner(opp, '🛡️ เกราะกันแช่แข็งได้!', 'ป้องกันสำเร็จ!', 'rgba(6, 95, 70, 0.92)', '#34d399', 1.2);
        spawnFloat(opp, '🛡️ กันน้ำแข็งได้!', '#6ee7b7');
        spawnFloat(player, 'โดนเกราะกันไว้!', '#94a3b8');
      } else {
        opp.effects.freeze = Math.max(opp.effects.freeze, 2.5);
        opp.effects.shake = 0.4;
        spawnFreezeHitVFX(opp, oppCarX, oppCarY);
        showAttackBanner(opp, '❄️ ถูกแช่แข็ง 2.5 วิ!', 'คู่แข่งปล่อยพายุน้ำแข็ง!', 'rgba(3, 105, 161, 0.94)', '#bae6fd', 1.35);
        spawnFloat(opp, '🧊 ถูกแช่แข็ง 2.5s!', '#bae6fd');
        spawnFloat(player, 'แช่แข็งคู่แข่ง!', '#38bdf8');
      }
    } else if (itemId === 'rock') {
      // Attacker launch burst
      spawnShockwave(player, pCarX, pCarY, 90, '#fb923c', 4, 0.35);
      spawnBurst(player, pCarX, pCarY - 22, 16, {
        colors: ['#78716c', '#a8a29e', '#fb923c', '#fde047'],
        angle: -Math.PI / 2,
        spread: 1.15,
        speedMin: 150, speedMax: 300,
        sizeMin: 5, sizeMax: 10,
        lifeMin: 0.35, lifeMax: 0.65,
        shape: 'shard',
        spin: 12
      });
      showAttackBanner(player, '🪨 ปล่อยหินถล่ม!', 'ส่งก้อนหินขวางทางคู่แข่ง!', 'rgba(146, 64, 14, 0.92)', '#fb923c', 1.1);
      const lanes = shuffleArray([0, 1, 2]);
      opp.obstacles.push({ lane: lanes[0], y: -50, kind: 'rock', sabotage: true, rot: Math.random() * 6.28 });
      opp.obstacles.push({ lane: lanes[1], y: -65, kind: 'rock', sabotage: true, rot: Math.random() * 6.28 });
      opp.obstacles.push({ lane: lanes[2], y: -195, kind: 'rock', sabotage: true, rot: Math.random() * 6.28 });
      triggerScreenFlash(opp, '#ea580c', 0.28);
      showAttackBanner(opp, '⚠️ ระวังหินถล่ม!', 'คู่แข่งส่งก้อนหินมาขวางทาง!', 'rgba(153, 27, 27, 0.92)', '#f87171', 1.3);
      spawnFloat(opp, '🪨 ระวังหิน!', '#fda4af');
      spawnFloat(player, 'ส่งหินใส่อีกฝั่ง!', '#ffbe0b');
    } else if (itemId === 'missile') {
      // Outgoing rocket on attacker screen
      player.missiles.push({
        dir: 'launch',
        x: pCarX,
        y: pCarY - 26,
        startY: pCarY - 26,
        targetY: -80,
        progress: 0,
        duration: 0.42,
        smokeTimer: 0,
        wobble: Math.random() * Math.PI * 2
      });
      spawnShockwave(player, pCarX, pCarY - 12, 95, '#fbbf24', 5, 0.35);
      spawnBurst(player, pCarX, pCarY + 8, 16, {
        colors: ['#fef08a', '#fb923c', '#ef4444'],
        angle: Math.PI / 2,
        spread: 1.4,
        speedMin: 80, speedMax: 210,
        sizeMin: 5, sizeMax: 10,
        lifeMin: 0.25, lifeMax: 0.5,
        shape: 'circle'
      });
      showAttackBanner(player, '🚀 ยิงมิสไซล์!', 'ล็อกเป้าโจมตีคู่แข่ง!', 'rgba(180, 83, 9, 0.92)', '#fbbf24', 1.2);
      spawnFloat(player, '🚀 ล็อกเป้ายิง!', '#ffbe0b');

      // Incoming homing missile on opponent screen
      opp.missiles.push({
        dir: 'incoming',
        x: oppCarX,
        y: -60,
        startY: -60,
        targetY: oppCarY,
        progress: 0,
        duration: 0.62,
        smokeTimer: 0,
        wobble: Math.random() * Math.PI * 2
      });
      triggerScreenFlash(opp, '#ef4444', 0.25);
      showAttackBanner(opp, '🎯 WARNING! มิสไซล์เข้าเป้า!', 'เตรียมตัวรับแรงกระแทก!', 'rgba(153, 27, 27, 0.94)', '#ff4d6d', 1.25);
    }
  }

  // --- Flashcard Memorize Phase ---
  function clearMemorizeTimers() {
    if (memorizeTimerId) {
      clearInterval(memorizeTimerId);
      memorizeTimerId = null;
    }
    speakAllToken++;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function showFlashcards(useNewWords = true) {
    clearMemorizeTimers();
    clearDecideTimer();
    if (useNewWords || roundWords.length === 0) {
      roundWords = pickRoundWords(CONFIG.category, 10);
    }
    giftWordDeck = [];

    const catLabel = CONFIG.category === 'mix'
      ? 'สุ่มรวมทุกหมวด'
      : `${VOCAB_CATEGORIES[CONFIG.category].emoji} ${VOCAB_CATEGORIES[CONFIG.category].label}`;
    el.flashcardCatLabel.textContent = `หมวด: ${catLabel} (จำให้แม่น 10 คำ)`;

    el.flashcardsGrid.innerHTML = roundWords.map((w, i) => `
      <div class="flashcard" data-word="${w.word}" data-idx="${i}">
        <span class="fc-num">${i + 1}</span>
        <span class="fc-speak">🔊</span>
        <div class="fc-emoji">${w.emoji}</div>
        <div class="fc-word">${w.word}</div>
        <div class="fc-phonetic">(${w.phonetic})</div>
        <div class="fc-meaning">${w.meaning}</div>
      </div>
    `).join('');

    el.flashcardsGrid.querySelectorAll('.flashcard').forEach(card => {
      card.addEventListener('click', () => {
        const word = card.dataset.word;
        el.flashcardsGrid.querySelectorAll('.flashcard').forEach(c => c.classList.remove('speaking'));
        card.classList.add('speaking');
        speakEnglishWord(word);
        setTimeout(() => card.classList.remove('speaking'), 900);
      });
    });

    el.setupModal.style.display = 'none';
    el.finishModal.style.display = 'none';
    hideAllGiftOverlays();
    el.flashcardModal.style.display = 'flex';
    phase = 'memorize';

    if (CONFIG.memorizeSeconds > 0) {
      memorizeRemaining = CONFIG.memorizeSeconds;
      el.flashTimerBadge.textContent = `⏱️ ${memorizeRemaining} วิ`;
      memorizeTimerId = setInterval(() => {
        memorizeRemaining--;
        el.flashTimerBadge.textContent = `⏱️ ${Math.max(0, memorizeRemaining)} วิ`;
        if (memorizeRemaining <= 0) {
          clearMemorizeTimers();
          beginCountdownAndRace();
        }
      }, 1000);
    } else {
      el.flashTimerBadge.textContent = '⏱️ ไม่จำกัดเวลา';
    }
  }

  function speakAllFlashcards() {
    const token = ++speakAllToken;
    const cards = Array.from(el.flashcardsGrid.querySelectorAll('.flashcard'));
    let idx = 0;

    function nextCard() {
      if (token !== speakAllToken || phase !== 'memorize') return;
      cards.forEach(c => c.classList.remove('speaking'));
      if (idx >= roundWords.length) return;
      const card = cards[idx];
      if (card) card.classList.add('speaking');
      speakEnglishWord(roundWords[idx].word);
      idx++;
      setTimeout(nextCard, 1300);
    }
    nextCard();
  }

  // --- Race Start & Countdown ---
  function resetPlayerForRace(player) {
    player.lane = 1;
    player.visualLane = 1;
    player.distance = 0;
    player.speed = 0;
    player.energy = 0;
    player.items = [];
    player.correctCount = 0;
    player.wrongCount = 0;
    player.giftsCollected = 0;
    player.roadScroll = 0;
    player.obstacles = [];
    player.gifts = [];
    player.stars = [];
    player.floatTexts = [];
    player.particles = [];
    player.shockwaves = [];
    player.missiles = [];
    player.screenFlash = { color: '#ffffff', alpha: 0 };
    player.attackBanner = null;
    player.vfxTime = 0;
    player.spawnObsTimer = 1.0 + Math.random() * 0.5;
    player.spawnGiftTimer = 6.5 + Math.random() * 1.5;
    player.spawnStarTimer = 1.4 + Math.random() * 0.8;
    player.effects = { nitro: 0, shield: 0, freeze: 0, slow: 0, crash: 0, shake: 0 };
    renderItemRack(player);
    updateHUD(player);
  }

  function beginCountdownAndRace() {
    clearMemorizeTimers();
    clearDecideTimer();
    if (resumeTimeoutId) clearTimeout(resumeTimeoutId);
    if (quizTimerId) clearInterval(quizTimerId);
    if (countdownTimerId) clearInterval(countdownTimerId);
    giftWordDeck = [];
    normalGiftsSincePrank = 0;

    el.setupModal.style.display = 'none';
    el.flashcardModal.style.display = 'none';
    hideAllGiftOverlays();
    el.finishModal.style.display = 'none';
    setPausePills(false);

    el.progTargetLabel.textContent = `${CONFIG.targetDistance.toLocaleString()} m`;

    resizeCanvas(players.p1);
    resizeCanvas(players.p2);
    resetPlayerForRace(players.p1);
    resetPlayerForRace(players.p2);
    raceElapsedSec = 0;

    phase = 'countdown';
    let count = 3;
    el.countdownOverlay.style.display = 'flex';
    el.countdownNum.textContent = String(count);
    sound.playCountdown(false);

    countdownTimerId = setInterval(() => {
      count--;
      if (count > 0) {
        el.countdownNum.textContent = String(count);
        el.countdownNum.style.animation = 'none';
        void el.countdownNum.offsetWidth;
        el.countdownNum.style.animation = 'popScale 0.55s ease';
        sound.playCountdown(false);
      } else if (count === 0) {
        el.countdownNum.textContent = 'GO!';
        el.countdownNum.style.animation = 'none';
        void el.countdownNum.offsetWidth;
        el.countdownNum.style.animation = 'popScale 0.55s ease';
        sound.playCountdown(true);
      } else {
        clearInterval(countdownTimerId);
        countdownTimerId = null;
        el.countdownOverlay.style.display = 'none';
        phase = 'racing';
      }
    }, 750);
  }

  // --- Per-Side Gift Box 2-Step Duel ---
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = String(str || '');
    return div.innerHTML;
  }

  function getGiftOverlay(sideKey) {
    return sideKey === 'p1' ? el.p1GiftOverlay : el.p2GiftOverlay;
  }

  function hideAllGiftOverlays() {
    if (el.p1GiftOverlay) {
      el.p1GiftOverlay.style.display = 'none';
      el.p1GiftOverlay.innerHTML = '';
    }
    if (el.p2GiftOverlay) {
      el.p2GiftOverlay.style.display = 'none';
      el.p2GiftOverlay.innerHTML = '';
    }
  }

  function renderWaitOverlay(sideKey, icon, title, subtitle) {
    const overlay = getGiftOverlay(sideKey);
    if (!overlay) return;
    overlay.innerHTML = `
      <div class="side-wait-card">
        <div class="wait-icon">${icon}</div>
        <div class="wait-title">${escapeHtml(title)}</div>
        <div class="wait-subtitle">${escapeHtml(subtitle)}</div>
        <div class="wait-badge">ฝั่งนี้พักชั่วคราว (ยังไม่ต้องกด)</div>
      </div>
    `;
    overlay.style.display = 'flex';
  }

  function triggerGiftBox(collectorKey, giftKind = 'normal') {
    if (phase !== 'racing') return;
    sound.playGiftPickup();
    setPausePills(false);

    const collector = players[collectorKey];
    const oppKey = getOpponentKey(collectorKey);
    collector.giftsCollected++;
    const wordObj = drawNextGiftWord();

    activeGift = {
      collectorKey,
      responderKey: null,
      wordObj,
      giftKind
    };

    // Normal golden gift box -> instant vocab quiz so students practice more!
    if (giftKind !== 'prank') {
      speakEnglishWord(wordObj.word);
      startGiftQuiz(collectorKey);
      return;
    }

    // Rare purple prank box -> 5-second strategy choice (play self or throw to opponent)
    phase = 'gift_decide';
    const overlay = getGiftOverlay(collectorKey);
    overlay.innerHTML = `
      <div class="side-gift-card prank-decide">
        <div class="quiz-top-bar">
          <div class="gift-banner compact prank">😈 กล่องพิเศษ! โยนแกล้งเพื่อนได้!</div>
          <div class="quiz-timer" id="sideDecideTimer">5 วิ</div>
        </div>
        <div class="step-tag">กล่องหายาก! เลือกเล่นเอง หรือโยนไปแกล้งคู่แข่ง!</div>
        <div class="word-showcase">
          <div class="word-en">${escapeHtml(wordObj.word)}</div>
          <button class="speak-word-btn" id="btnSideSpeakDecide" type="button">🔊 ฟังเสียงคำอ่าน</button>
        </div>
        <p class="decide-hint">จำคำนี้ได้ไหม? เลือกภายใน 5 วิ (หมดเวลา = เล่นเองอัตโนมัติ)</p>
        <div class="decide-btn-group">
          <button class="decide-btn btn-self" id="btnSidePlaySelf" type="button">
            <span class="decide-icon">🙋‍♂️</span>
            <b>เล่นเอง!</b>
            <small>ตอบถูกได้ไอเทม / ผิดโดนทำโทษ</small>
          </button>
          <button class="decide-btn btn-throw" id="btnSideThrowOpp" type="button">
            <span class="decide-icon">😈</span>
            <b>โยนให้อีกฝั่ง!</b>
            <small>อีกฝั่งผิดโดนทำโทษ / ถูกได้ไอเทม</small>
          </button>
        </div>
      </div>
    `;
    overlay.style.display = 'flex';

    overlay.querySelector('#btnSideSpeakDecide').addEventListener('click', () => {
      speakEnglishWord(wordObj.word);
    });
    overlay.querySelector('#btnSidePlaySelf').addEventListener('click', () => {
      if (phase !== 'gift_decide') return;
      clearDecideTimer();
      startGiftQuiz(collectorKey);
    });
    overlay.querySelector('#btnSideThrowOpp').addEventListener('click', () => {
      if (phase !== 'gift_decide') return;
      clearDecideTimer();
      sound.playThrowWord();
      startGiftQuiz(oppKey);
    });

    const decideTimerEl = overlay.querySelector('#sideDecideTimer');
    decideRemaining = 5;
    decideTimerEl.textContent = `${decideRemaining} วิ`;
    clearDecideTimer();
    decideTimerId = setInterval(() => {
      decideRemaining--;
      if (decideTimerEl) {
        decideTimerEl.textContent = `${Math.max(0, decideRemaining)} วิ`;
        if (decideRemaining <= 2) decideTimerEl.classList.add('urgent');
      }
      if (decideRemaining <= 0) {
        clearDecideTimer();
        if (phase === 'gift_decide') {
          startGiftQuiz(collectorKey);
        }
      }
    }, 1000);

    renderWaitOverlay(
      oppKey,
      '😈',
      `${collector.label} ได้กล่องวัดใจ!`,
      `${collector.label} กำลังเลือกว่าจะเล่นเอง หรือโยนคำศัพท์มาแกล้งคุณ!`
    );

    speakEnglishWord(wordObj.word);
  }

  function startGiftQuiz(responderKey) {
    clearDecideTimer();
    activeGift.responderKey = responderKey;
    phase = 'gift_quiz';

    const responder = players[responderKey];
    const watcherKey = getOpponentKey(responderKey);
    const wordObj = activeGift.wordObj;
    const isThrown = responderKey !== activeGift.collectorKey;
    const isPrankBox = activeGift.giftKind === 'prank';

    const bannerText = isThrown
      ? '😈 โดนโยนคำศัพท์มา! ตาคุณตอบ!'
      : (isPrankBox ? '🙋‍♂️ ตาคุณตอบคำถาม!' : '🎁 ตอบคำศัพท์รับรางวัล!');
    const stepText = (isThrown || isPrankBox)
      ? 'ขั้นที่ 2 จาก 2: คำศัพท์นี้แปลว่าอะไร?'
      : 'คำศัพท์นี้แปลว่าอะไร? (ตอบถูกได้ไอเทม +40m!)';
    const bannerClass = isThrown ? 'thrown-banner' : responderKey;

    const overlay = getGiftOverlay(responderKey);
    overlay.innerHTML = `
      <div class="side-gift-card ${isThrown ? 'thrown' : ''}">
        <div class="quiz-top-bar">
          <div class="gift-banner compact ${bannerClass}">
            ${bannerText}
          </div>
          <div class="quiz-timer" id="sideQuizTimer">10 วิ</div>
        </div>
        <div class="step-tag">${stepText}</div>
        <div class="word-showcase compact">
          <div class="word-en">${escapeHtml(wordObj.word)}</div>
          <button class="speak-word-btn" id="btnSideSpeakQuiz" type="button">🔊 ฟังเสียง</button>
        </div>
        <div class="quiz-choices-grid" id="sideQuizChoices"></div>
      </div>
    `;
    overlay.style.display = 'flex';

    overlay.querySelector('#btnSideSpeakQuiz').addEventListener('click', () => {
      speakEnglishWord(wordObj.word);
    });

    const choicesGrid = overlay.querySelector('#sideQuizChoices');
    const choices = getQuizChoices(wordObj, roundWords);
    choices.forEach(choice => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-choice-btn';
      btn.textContent = choice.text;
      btn.addEventListener('click', () => resolveGiftAnswer(choice.isCorrect, false));
      choicesGrid.appendChild(btn);
    });

    if (isThrown) {
      renderWaitOverlay(
        watcherKey,
        '😈',
        'โยนคำศัพท์ไปแล้ว! ลุ้นเลย!',
        `กำลังรอให้ ${responder.label} ตอบคำถาม — ถ้าตอบผิดจะโดนทำโทษ!`
      );
    } else {
      renderWaitOverlay(
        watcherKey,
        '👀',
        `${responder.label} กำลังตอบคำถาม...`,
        'มารอลุ้นกันว่าจะตอบถูกได้ไอเทม หรือจะพลาดโดนทำโทษ!'
      );
    }

    const timerEl = overlay.querySelector('#sideQuizTimer');
    quizRemaining = 10;
    timerEl.textContent = `${quizRemaining} วิ`;
    if (quizTimerId) clearInterval(quizTimerId);
    quizTimerId = setInterval(() => {
      quizRemaining--;
      if (timerEl) {
        timerEl.textContent = `${Math.max(0, quizRemaining)} วิ`;
        if (quizRemaining <= 3) timerEl.classList.add('urgent');
      }
      if (quizRemaining <= 0) {
        clearInterval(quizTimerId);
        quizTimerId = null;
        resolveGiftAnswer(false, true);
      }
    }, 1000);
  }

  function resolveGiftAnswer(isCorrect, isTimeout) {
    if (phase !== 'gift_quiz') return;
    if (quizTimerId) {
      clearInterval(quizTimerId);
      quizTimerId = null;
    }
    phase = 'gift_result';

    const responderKey = activeGift.responderKey;
    const watcherKey = getOpponentKey(responderKey);
    const responder = players[responderKey];
    const wordObj = activeGift.wordObj;

    let resultIcon = '🎉';
    let resultTitleClass = 'ok';
    let resultTitleText = '';
    let effectClass = '';
    let effectText = '';
    let watcherTitle = '';
    let watcherNote = '';

    if (isCorrect) {
      sound.playCorrect();
      responder.correctCount++;
      responder.distance = Math.min(CONFIG.targetDistance, responder.distance + 40);
      responder.effects.nitro = Math.max(responder.effects.nitro, 1.0);
      const rewardText = grantItem(responder);

      resultIcon = '🎉';
      resultTitleClass = 'ok';
      resultTitleText = 'ตอบถูกต้อง!';
      effectText = `${rewardText} + พุ่งไปข้างหน้า +40 m!`;
      watcherTitle = `${responder.label} ตอบถูก!`;
      watcherNote = `${rewardText} + พุ่ง +40 m!`;
    } else {
      sound.playWrong();
      responder.wrongCount++;

      // Balanced random penalty for the responder (~60-75m impact)
      const roll = Math.random();
      let penaltyText = '';
      if (roll < 0.34) {
        responder.effects.freeze = Math.max(responder.effects.freeze, 2.5);
        spawnFreezeHitVFX(responder, getLaneX(responder, responder.visualLane), getCarY(responder));
        penaltyText = '🧊 โดนทำโทษ: ถูกแช่แข็ง 2.5 วินาที!';
        spawnFloat(responder, '🧊 แช่แข็ง 2.5s!', '#bae6fd');
      } else if (roll < 0.67) {
        responder.effects.slow = Math.max(responder.effects.slow, 5.0);
        penaltyText = '🐢 โดนทำโทษ: รถช้าลง 5 วินาที!';
        spawnFloat(responder, '🐢 รถช้าลง 5s!', '#fda4af');
      } else {
        responder.distance = Math.max(0, responder.distance - 65);
        responder.effects.shake = 0.45;
        triggerScreenFlash(responder, '#ef4444', 0.3);
        penaltyText = '💥 โดนทำโทษ: รถถอยหลัง -65 m!';
        spawnFloat(responder, '💥 ถอยหลัง -65m!', '#ff6b7a');
      }

      resultIcon = isTimeout ? '⏰' : '😵';
      resultTitleClass = 'bad';
      resultTitleText = isTimeout ? 'หมดเวลา!' : 'ตอบไม่ถูก!';
      effectClass = 'penalty';
      effectText = penaltyText;
      watcherTitle = isTimeout
        ? `${responder.label} หมดเวลา!`
        : `${responder.label} ตอบไม่ถูก!`;
      watcherNote = penaltyText;
    }

    const answerHtml = `
      <div class="answer-reveal">
        <span class="ans-emoji">${escapeHtml(wordObj.emoji)}</span>
        <b>${escapeHtml(wordObj.word)}</b>
        <span class="ans-phonetic">(${escapeHtml(wordObj.phonetic)})</span>
        <span class="ans-meaning">= <b>${escapeHtml(wordObj.meaning)}</b></span>
      </div>
    `;

    const respOverlay = getGiftOverlay(responderKey);
    respOverlay.innerHTML = `
      <div class="side-gift-card">
        <div class="result-icon">${resultIcon}</div>
        <div class="result-title ${resultTitleClass}">${escapeHtml(resultTitleText)}</div>
        ${answerHtml}
        <div class="result-effect-box ${effectClass}">${escapeHtml(effectText)}</div>
        <div class="resume-hint">กำลังกลับเข้าสู่สนามแข่งใน 2 วินาที...</div>
      </div>
    `;
    respOverlay.style.display = 'flex';

    const watchOverlay = getGiftOverlay(watcherKey);
    watchOverlay.innerHTML = `
      <div class="side-wait-card">
        <div class="wait-icon">${isCorrect ? '✨' : '😆'}</div>
        <div class="wait-title">${escapeHtml(watcherTitle)}</div>
        ${answerHtml}
        <div class="wait-subtitle">${escapeHtml(watcherNote)}</div>
        <div class="wait-badge">กำลังแข่งต่อใน 2 วินาที...</div>
      </div>
    `;
    watchOverlay.style.display = 'flex';

    updateHUD(players.p1);
    updateHUD(players.p2);

    // Check if reward boost reached the finish line
    if (checkWinner()) {
      hideAllGiftOverlays();
      setPausePills(false);
      return;
    }

    resumeTimeoutId = setTimeout(() => {
      if (phase !== 'gift_result') return;
      hideAllGiftOverlays();
      setPausePills(false);

      // Fair resume: clear obstacles close to both cars
      ['p1', 'p2'].forEach(k => {
        const p = players[k];
        p.obstacles = p.obstacles.filter(o => o.y < p.height * 0.52);
        p.gifts = p.gifts.filter(g => g.y < p.height * 0.52);
      });

      phase = 'racing';
    }, 2000);
  }

  function checkWinner() {
    const p1Done = players.p1.distance >= CONFIG.targetDistance;
    const p2Done = players.p2.distance >= CONFIG.targetDistance;
    if (!p1Done && !p2Done) return false;

    phase = 'finished';
    sound.playVictory();
    setPausePills(false);

    let winnerText = 'เสมอกันสุดมันส์!';
    if (p1Done && !p2Done) winnerText = '🏆 ผู้เล่น 1 (สีแดง) ชนะเลิศ!';
    else if (p2Done && !p1Done) winnerText = '🏆 ผู้เล่น 2 (สีน้ำเงิน) ชนะเลิศ!';
    else if (players.p1.correctCount > players.p2.correctCount) winnerText = '🏆 ผู้เล่น 1 (สีแดง) ชนะเลิศ!';
    else if (players.p2.correctCount > players.p1.correctCount) winnerText = '🏆 ผู้เล่น 2 (สีน้ำเงิน) ชนะเลิศ!';

    el.winnerTitle.textContent = winnerText;
    el.finishTime.textContent = `${raceElapsedSec.toFixed(1)} วินาที`;
    el.finishP1.textContent = `${Math.round(players.p1.distance)} m | ถูก ${players.p1.correctCount} • ผิด ${players.p1.wrongCount}`;
    el.finishP2.textContent = `${Math.round(players.p2.distance)} m | ถูก ${players.p2.correctCount} • ผิด ${players.p2.wrongCount}`;
    el.finishModal.style.display = 'flex';
    return true;
  }

  // --- Simulation Update ---
  function updatePlayer(player, dt) {
    player.vfxTime += dt;
    const preCarX = getLaneX(player, player.visualLane);
    const preCarY = getCarY(player);
    const wasFrozen = player.effects.freeze > 0;

    // Tick down effect timers
    Object.keys(player.effects).forEach(k => {
      if (player.effects[k] > 0) {
        player.effects[k] = Math.max(0, player.effects[k] - dt);
      }
    });

    // Shatter ice when freeze expires
    if (wasFrozen && player.effects.freeze === 0) {
      spawnIceShatterVFX(player, preCarX, preCarY);
    }

    // Smooth lane movement
    player.visualLane += (player.lane - player.visualLane) * Math.min(1, dt * 14);

    // Compute speed
    let targetSpeed = player.baseSpeed;
    if (player.effects.freeze > 0) {
      targetSpeed = 0;
    } else {
      if (player.effects.nitro > 0) targetSpeed *= 1.6;
      if (player.effects.slow > 0) targetSpeed *= 0.55;
      if (player.effects.crash > 0) targetSpeed *= 0.42;
    }
    player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 8);

    // Advance distance & road scroll
    player.distance = Math.min(CONFIG.targetDistance, player.distance + player.speed * dt);
    const pxSpeed = player.speed * 10.5;
    player.roadScroll = (player.roadScroll + pxSpeed * dt) % 60;

    // Spawn obstacles
    player.spawnObsTimer -= dt;
    if (player.spawnObsTimer <= 0 && player.speed > 5) {
      const count = Math.random() < 0.25 ? 2 : 1;
      const lanes = shuffleArray([0, 1, 2]).slice(0, count);
      lanes.forEach(ln => {
        const kind = Math.random() < 0.5 ? 'cone' : (Math.random() < 0.5 ? 'tire' : 'rock');
        player.obstacles.push({ lane: ln, y: -45, kind });
      });
      player.spawnObsTimer = 1.05 + Math.random() * 0.7;
    }

    // Spawn energy stars (fills the energy graph bar)
    player.spawnStarTimer -= dt;
    if (player.spawnStarTimer <= 0 && player.speed > 5) {
      const ln = Math.floor(Math.random() * 3);
      player.stars.push({ lane: ln, y: -35 });
      player.spawnStarTimer = 1.9 + Math.random() * 1.1;
    }

    // Spawn gift boxes (mostly instant vocab quiz; rare prank box lets you throw!)
    player.spawnGiftTimer -= dt;
    if (player.spawnGiftTimer <= 0 && player.speed > 5) {
      const ln = Math.floor(Math.random() * 3);
      // Avoid placing right inside existing obstacle y range
      player.gifts.push({ lane: ln, y: -55, pulse: Math.random() * Math.PI * 2, kind: pickGiftKind() });
      player.spawnGiftTimer = 7.2 + Math.random() * 2.2;
    }

    const carX = getLaneX(player, player.visualLane);
    const carY = getCarY(player);
    const hitW = 36;
    const hitH = 44;

    // Move & collide obstacles
    for (let i = player.obstacles.length - 1; i >= 0; i--) {
      const obs = player.obstacles[i];
      obs.y += pxSpeed * dt;
      if (obs.y > player.height + 60) {
        player.obstacles.splice(i, 1);
        continue;
      }
      const ox = getLaneX(player, obs.lane);
      if (Math.abs(ox - carX) < hitW && Math.abs(obs.y - carY) < hitH) {
        player.obstacles.splice(i, 1);
        if (player.effects.shield > 0) {
          spawnShieldDeflectVFX(player, carX, carY);
          spawnFloat(player, '🛡️ ชนทะลุ!', '#6ee7b7');
        } else if (obs.sabotage) {
          player.effects.crash = 1.1;
          player.effects.slow = Math.max(player.effects.slow, 2.2);
          player.effects.shake = 0.35;
          sound.playCrash();
          spawnRockImpactVFX(player, ox, obs.y);
          spawnFloat(player, '🪨 ชนหินถล่ม! ช้าลง!', '#fb923c');
        } else {
          player.effects.crash = 1.1;
          player.effects.shake = 0.3;
          sound.playCrash();
          spawnRockImpactVFX(player, ox, obs.y);
          spawnFloat(player, '💥 ชนสิ่งกีดขวาง!', '#ff6b7a');
        }
      }
    }

    // Move & collide energy stars
    for (let i = player.stars.length - 1; i >= 0; i--) {
      const st = player.stars[i];
      st.y += pxSpeed * dt;
      if (st.y > player.height + 50) {
        player.stars.splice(i, 1);
        continue;
      }
      const sx = getLaneX(player, st.lane);
      if (Math.abs(sx - carX) < 40 && Math.abs(st.y - carY) < 46) {
        player.stars.splice(i, 1);
        player.energy += 25;
        sound.playCoinPickup();
        if (player.energy >= 100) {
          player.energy = 0;
          grantItem(player);
        } else {
          spawnFloat(player, '⭐ +25%', '#fde68a');
        }
      }
    }

    // Move & collide gift boxes
    for (let i = player.gifts.length - 1; i >= 0; i--) {
      const g = player.gifts[i];
      g.y += pxSpeed * dt;
      g.pulse += dt * 6;
      if (g.y > player.height + 60) {
        player.gifts.splice(i, 1);
        continue;
      }
      const gx = getLaneX(player, g.lane);
      if (Math.abs(gx - carX) < 44 && Math.abs(g.y - carY) < 48) {
        player.gifts.splice(i, 1);
        triggerGiftBox(player.key, g.kind || 'normal');
        return; // Pause immediately for gift challenge
      }
    }

    // Continuous ambient particles for active effects
    if (player.effects.freeze > 0 && Math.random() < dt * 16) {
      spawnParticle(player, {
        x: Math.random() * player.width,
        y: -8,
        vx: (Math.random() - 0.5) * 40,
        vy: 55 + Math.random() * 65,
        size: 3.5 + Math.random() * 4.5,
        color: Math.random() < 0.5 ? '#ffffff' : '#bae6fd',
        alpha: 0.85,
        life: 1.5 + Math.random() * 1.0,
        shape: 'snow',
        vrot: (Math.random() - 0.5) * 2.5
      });
    }
    if (player.effects.nitro > 0 && Math.random() < dt * 36) {
      spawnParticle(player, {
        x: carX + (Math.random() - 0.5) * 18,
        y: carY + 30,
        vx: (Math.random() - 0.5) * 35,
        vy: 150 + Math.random() * 120,
        size: 4 + Math.random() * 6,
        color: Math.random() < 0.45 ? '#fef08a' : (Math.random() < 0.7 ? '#fb923c' : '#38bdf8'),
        alpha: 0.9,
        life: 0.22 + Math.random() * 0.18,
        shape: Math.random() < 0.5 ? 'spark' : 'circle'
      });
    }
    if (player.effects.shield > 0 && Math.random() < dt * 10) {
      const ang = Math.random() * Math.PI * 2;
      spawnParticle(player, {
        x: carX + Math.cos(ang) * 36,
        y: carY + Math.sin(ang) * 36,
        vx: Math.cos(ang) * 8,
        vy: -38 - Math.random() * 25,
        size: 3.5 + Math.random() * 3.5,
        color: Math.random() < 0.5 ? '#6ee7b7' : '#22d3ee',
        alpha: 0.85,
        life: 0.45 + Math.random() * 0.3,
        shape: 'hex',
        vrot: 4
      });
    }
    if (player.effects.crash > 0 && Math.random() < dt * 18) {
      spawnParticle(player, {
        x: carX + (Math.random() - 0.5) * 20,
        y: carY - 12,
        vx: (Math.random() - 0.5) * 28,
        vy: -45 - Math.random() * 40,
        size: 8 + Math.random() * 10,
        color: Math.random() < 0.5 ? '#4b5563' : '#1f2937',
        alpha: 0.55,
        life: 0.45 + Math.random() * 0.35,
        shape: 'smoke'
      });
    }

    // Update missiles (launch & homing incoming)
    for (let i = player.missiles.length - 1; i >= 0; i--) {
      const m = player.missiles[i];
      m.progress += dt / m.duration;
      const t = Math.min(1, m.progress);
      if (m.dir === 'launch') {
        const ease = t * t;
        m.y = m.startY + (m.targetY - m.startY) * ease;
        m.x += Math.sin(player.vfxTime * 28 + m.wobble) * 1.1;
      } else {
        // Incoming homes smoothly toward the car
        const ease = 0.2 * t + 0.8 * (t * t);
        m.x += (carX - m.x) * Math.min(1, dt * 9);
        m.y = m.startY + (carY - m.startY) * ease;
      }

      // Exhaust flame & smoke trail
      m.smokeTimer -= dt;
      if (m.smokeTimer <= 0) {
        m.smokeTimer = 0.022;
        const tailDir = m.dir === 'launch' ? 1 : -1;
        spawnParticle(player, {
          x: m.x + (Math.random() - 0.5) * 5,
          y: m.y + tailDir * 24,
          vx: (Math.random() - 0.5) * 24,
          vy: tailDir * (55 + Math.random() * 45),
          size: 5 + Math.random() * 5,
          color: Math.random() < 0.55 ? '#fef08a' : '#fb923c',
          alpha: 0.9,
          life: 0.22,
          shape: 'circle'
        });
        spawnParticle(player, {
          x: m.x + (Math.random() - 0.5) * 8,
          y: m.y + tailDir * 30,
          vx: (Math.random() - 0.5) * 18,
          vy: tailDir * 15,
          size: 8 + Math.random() * 8,
          color: '#cbd5e1',
          alpha: 0.55,
          life: 0.45,
          shape: 'smoke'
        });
      }

      if (m.progress >= 1) {
        player.missiles.splice(i, 1);
        if (m.dir === 'incoming') {
          sound.playCrash();
          if (player.effects.shield > 0) {
            player.effects.shield = 0;
            spawnShieldDeflectVFX(player, carX, carY);
            showAttackBanner(player, '🛡️ เกราะสะท้อนมิสไซล์!', 'ป้องกันสำเร็จ!', 'rgba(6, 95, 70, 0.92)', '#34d399', 1.2);
            spawnFloat(player, '🛡️ กันมิสไซล์ได้!', '#6ee7b7');
          } else {
            player.distance = Math.max(0, player.distance - 60);
            player.effects.shake = 0.55;
            player.effects.crash = Math.max(player.effects.crash, 0.95);
            spawnExplosionVFX(player, carX, carY);
            showAttackBanner(player, '💥 บึ้ม! โดนมิสไซล์!', 'ถอยหลัง -60 เมตร!', 'rgba(153, 27, 27, 0.95)', '#fbbf24', 1.3);
            spawnFloat(player, '🚀 โดนมิสไซล์ -60m!', '#ff6b7a');
          }
        }
      }
    }

    // Update shockwaves
    for (let i = player.shockwaves.length - 1; i >= 0; i--) {
      const sw = player.shockwaves[i];
      sw.life -= dt;
      const p = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = 8 + (sw.maxR - 8) * (1 - Math.pow(1 - p, 2.2));
      if (sw.life <= 0) player.shockwaves.splice(i, 1);
    }

    // Update particles
    for (let i = player.particles.length - 1; i >= 0; i--) {
      const pt = player.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        player.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
    }

    // Fade screen flash & tick attack banner
    if (player.screenFlash.alpha > 0) {
      player.screenFlash.alpha = Math.max(0, player.screenFlash.alpha - dt * 1.45);
    }
    if (player.attackBanner) {
      player.attackBanner.life -= dt;
      if (player.attackBanner.life <= 0) player.attackBanner = null;
    }

    // Update float texts
    for (let i = player.floatTexts.length - 1; i >= 0; i--) {
      const ft = player.floatTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) player.floatTexts.splice(i, 1);
    }
  }

  // --- Canvas Rendering ---
  function drawRoad(player) {
    const ctx = player.ctx;
    const w = player.width;
    const h = player.height;
    if (w === 0 || h === 0) return;

    ctx.save();
    if (player.effects.shake > 0) {
      const mag = 6 * (player.effects.shake / 0.45);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    const { roadLeft, roadRight, roadWidth, laneWidth } = getRoadBounds(player);
    const curbW = 9;
    const stripeH = 30;
    const offset = player.roadScroll % (stripeH * 2);

    // Rich emerald grass shoulders with alternating mowing stripes
    const grassGrad = ctx.createLinearGradient(0, 0, w, 0);
    grassGrad.addColorStop(0, '#0a2922');
    grassGrad.addColorStop(0.14, '#134e3e');
    grassGrad.addColorStop(0.5, '#134e3e');
    grassGrad.addColorStop(0.86, '#134e3e');
    grassGrad.addColorStop(1, '#0a2922');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, 0, w, h);

    const grassBandH = 60;
    const grassOffset = (player.roadScroll * 1.0) % (grassBandH * 2);
    ctx.fillStyle = 'rgba(110, 231, 183, 0.065)';
    for (let y = -grassBandH * 2 + grassOffset; y < h + grassBandH; y += grassBandH * 2) {
      ctx.fillRect(0, y, w, grassBandH);
    }

    // Multi-stop shaded racing asphalt
    const roadGrad = ctx.createLinearGradient(roadLeft, 0, roadRight, 0);
    roadGrad.addColorStop(0, '#181e2e');
    roadGrad.addColorStop(0.15, '#252f47');
    roadGrad.addColorStop(0.5, '#2a3552');
    roadGrad.addColorStop(0.85, '#252f47');
    roadGrad.addColorStop(1, '#181e2e');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(roadLeft, 0, roadWidth, h);

    // Subtle darker tire-wear tracks inside each lane
    ctx.fillStyle = 'rgba(9, 13, 24, 0.24)';
    for (let ln = 0; ln < 3; ln++) {
      const cx = roadLeft + laneWidth * (ln + 0.5);
      const trackSpread = Math.min(18, laneWidth * 0.2);
      ctx.fillRect(cx - trackSpread - 4, 0, 8, h);
      ctx.fillRect(cx + trackSpread - 4, 0, 8, h);
    }

    // Crisp 3D-shaded red-white racing curbs + inner shadow
    for (let y = -stripeH * 2 + offset; y < h + stripeH; y += stripeH) {
      const isRed = Math.floor((y - offset) / stripeH) % 2 === 0;
      ctx.fillStyle = isRed ? '#e11d48' : '#f1f5f9';
      ctx.fillRect(roadLeft - curbW, y, curbW, stripeH);
      ctx.fillRect(roadRight, y, curbW, stripeH);
      // 3D curb bevel highlight / shadow
      ctx.fillStyle = isRed ? 'rgba(255, 190, 200, 0.28)' : 'rgba(255, 255, 255, 0.5)';
      ctx.fillRect(roadLeft - curbW, y, 2.5, stripeH);
      ctx.fillRect(roadRight + curbW - 2.5, y, 2.5, stripeH);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(roadLeft - 2, y, 2, stripeH);
      ctx.fillRect(roadRight, y, 2, stripeH);
    }

    // Bright outer white track edge lines
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.fillRect(roadLeft + 3, 0, 3, h);
    ctx.fillRect(roadRight - 6, 0, 3, h);

    // Subtle distance markers painted on asphalt every 200m
    const carYForMarks = getCarY(player);
    for (let m = 200; m < CONFIG.targetDistance; m += 200) {
      const markerY = carYForMarks - (m - player.distance) * 10.5;
      if (markerY > -40 && markerY < h + 40) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(roadLeft + 8, markerY - 2, roadWidth - 16, 4);
        ctx.font = '800 18px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillText(`${m} m`, roadLeft + roadWidth * 0.5, markerY - 14);
        ctx.restore();
      }
    }

    // Checkered Finish Line when near targetDistance
    const finishY = carYForMarks - (CONFIG.targetDistance - player.distance) * 10.5;
    if (finishY > -50 && finishY < h + 50) {
      drawFinishLine(ctx, roadLeft, roadWidth, finishY);
    }

    // Softly glowing dashed lane dividers
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.25)';
    ctx.shadowBlur = 4;
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = -player.roadScroll * 0.85;
    for (let ln = 1; ln <= 2; ln++) {
      const lx = roadLeft + laneWidth * ln;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, h);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Roadside scenery (trees & glowing light poles)
    drawRoadsideScenery(ctx, player, roadLeft, roadRight, curbW, w, h);

    // Nitro high-speed edge streaks
    if (player.effects.nitro > 0) {
      ctx.save();
      for (let s = 0; s < 10; s++) {
        const isLeft = s % 2 === 0;
        const sx = isLeft
          ? roadLeft + 4 + ((s * 17) % 18)
          : roadRight - 6 - ((s * 17) % 18);
        const sy = ((player.vfxTime * 950 + s * 113) % (h + 120)) - 90;
        const len = 45 + (s % 3) * 28;
        ctx.strokeStyle = s % 3 === 0 ? 'rgba(254, 240, 138, 0.65)' : 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = s % 3 === 0 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Sabotage rock warning headers
    player.obstacles.forEach(obs => {
      if (obs.sabotage && obs.y < 140) {
        const lx = roadLeft + laneWidth * obs.lane;
        const pulse = 0.5 + 0.5 * Math.sin(player.vfxTime * 18);
        const warnGrad = ctx.createLinearGradient(0, 0, 0, 110);
        warnGrad.addColorStop(0, `rgba(239, 68, 68, ${0.42 * (0.6 + 0.4 * pulse)})`);
        warnGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = warnGrad;
        ctx.fillRect(lx, 0, laneWidth, 110);

        ctx.save();
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.65 + 0.35 * pulse;
        ctx.fillText('⚠️', lx + laneWidth * 0.5, 22);
        ctx.restore();
      }
    });

    // Draw custom vector energy stars
    player.stars.forEach(st => {
      drawStar(ctx, getLaneX(player, st.lane), st.y, player.vfxTime);
    });

    // Draw custom vector gift boxes (golden normal vs rare purple prank box)
    player.gifts.forEach(g => {
      drawGiftBox(ctx, getLaneX(player, g.lane), g.y, g, player.vfxTime);
    });

    // Draw custom vector obstacles
    player.obstacles.forEach(obs => {
      const x = getLaneX(player, obs.lane);
      if (obs.kind === 'cone') {
        drawCone(ctx, x, obs.y);
      } else if (obs.kind === 'rock') {
        drawBoulder(ctx, x, obs.y, obs, player.vfxTime);
      } else {
        drawTire(ctx, x, obs.y);
      }
    });

    const carX = getLaneX(player, player.visualLane);
    const carY = getCarY(player);

    // Target-lock reticle when incoming missile is targeting this car
    if (player.missiles.some(m => m.dir === 'incoming')) {
      drawTargetReticle(ctx, carX, carY, player.vfxTime);
    }

    // Draw car
    drawCar(ctx, player, carX, carY);

    // Draw flying missiles
    player.missiles.forEach(m => drawMissile(ctx, m, player.vfxTime));

    // Draw shockwaves
    player.shockwaves.forEach(sw => {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth * (0.4 + 0.6 * alpha);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // Draw particles
    player.particles.forEach(pt => drawParticle(ctx, pt));

    // Frost screen vignette & hanging icicles when frozen
    if (player.effects.freeze > 0) {
      drawFrostVignette(ctx, w, h, player.effects.freeze, player.vfxTime);
    }

    // Screen flash overlay
    if (player.screenFlash.alpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = player.screenFlash.alpha;
      ctx.fillStyle = player.screenFlash.color;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Arcade attack banner
    if (player.attackBanner) {
      drawAttackBanner(ctx, w, player.attackBanner);
    }

    // Draw floating texts
    player.floatTexts.forEach(ft => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
      ctx.font = '800 15px Prompt, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });

    ctx.restore();
  }

  function drawRoadsideScenery(ctx, player, roadLeft, roadRight, curbW, w, h) {
    const spacing = 145;
    const worldPx = player.distance * 10.5;
    const baseOffset = worldPx % spacing;
    const startIdx = Math.floor(worldPx / spacing);
    const leftEdge = Math.max(8, (roadLeft - curbW) * 0.5);
    const rightEdge = Math.min(w - 8, roadRight + curbW + (w - roadRight - curbW) * 0.5);

    for (let k = -1; k < Math.ceil(h / spacing) + 2; k++) {
      const y = k * spacing + baseOffset;
      const slotId = startIdx - k;
      const isLamp = Math.abs(slotId) % 2 === 0;

      if (isLamp) {
        // Track light poles + soft light spill
        [
          { x: roadLeft - curbW - 4, dir: 1 },
          { x: roadRight + curbW + 4, dir: -1 }
        ].forEach(({ x, dir }) => {
          const spillX = x + dir * 24;
          const spill = ctx.createRadialGradient(spillX, y, 2, spillX, y, 42);
          spill.addColorStop(0, player.key === 'p1' ? 'rgba(255, 225, 160, 0.2)' : 'rgba(186, 230, 253, 0.22)');
          spill.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = spill;
          ctx.beginPath();
          ctx.arc(spillX, y, 42, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + dir * 10, y);
          ctx.stroke();

          ctx.fillStyle = player.key === 'p1' ? '#fde68a' : '#e0f2fe';
          ctx.beginPath();
          ctx.arc(x + dir * 10, y, 4, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        // Lush layered vector trees on shoulders
        const drawTree = (tx, ty) => {
          const r = Math.min(18, Math.max(10, (roadLeft - curbW) * 0.42));
          ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
          ctx.beginPath();
          ctx.arc(tx + 4, ty + 5, r * 0.96, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#065f46';
          ctx.beginPath();
          ctx.arc(tx, ty, r, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(tx - r * 0.22, ty - r * 0.22, r * 0.68, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#6ee7b7';
          ctx.beginPath();
          ctx.arc(tx - r * 0.32, ty - r * 0.32, r * 0.32, 0, Math.PI * 2);
          ctx.fill();
        };
        if (roadLeft - curbW >= 18) drawTree(leftEdge, y);
        if (w - (roadRight + curbW) >= 18) drawTree(rightEdge, y);
      }
    }
  }

  function drawFinishLine(ctx, roadLeft, roadWidth, y) {
    const sq = 14;
    const cols = Math.ceil(roadWidth / sq);
    ctx.save();
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        const rx = roadLeft + col * sq;
        const rw = Math.min(sq, roadLeft + roadWidth - rx);
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(rx, y - sq + row * sq, rw, sq);
      }
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(roadLeft + roadWidth * 0.5 - 56, y - 34, 112, 20, 8);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = '800 12px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.fillText('🏁 FINISH', roadLeft + roadWidth * 0.5, y - 24);
    ctx.restore();
  }

  function drawStar(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 1 + 0.1 * Math.sin(t * 7);

    // Golden glow aura
    const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 26 * pulse);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.78)');
    glow.addColorStop(0.55, 'rgba(251, 191, 36, 0.25)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting mini sparkles
    for (let i = 0; i < 2; i++) {
      const a = t * 4 + i * Math.PI;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 18, Math.sin(a) * 14, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(Math.sin(t * 3.5) * 0.22);
    ctx.scale(pulse, pulse);

    // Glossy 5-point gold star
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 15 : 6.8;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const starGrad = ctx.createLinearGradient(-12, -14, 12, 14);
    starGrad.addColorStop(0, '#fffbeb');
    starGrad.addColorStop(0.35, '#fde047');
    starGrad.addColorStop(0.75, '#f59e0b');
    starGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = starGrad;
    ctx.fill();
    ctx.strokeStyle = '#fff7ed';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(-3, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGiftBox(ctx, x, y, g, t) {
    const isPrank = g.kind === 'prank';
    const bobY = Math.sin(g.pulse) * 3.5;

    ctx.save();
    ctx.translate(x, y);

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 20, 18 - bobY * 0.4, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bobY);

    if (isPrank) {
      // Pulsing neon purple-magenta halo + electric arcs
      const r = 34 + Math.sin(t * 10) * 5;
      const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, r);
      grad.addColorStop(0, 'rgba(192, 132, 252, 0.85)');
      grad.addColorStop(0.55, 'rgba(168, 85, 247, 0.35)');
      grad.addColorStop(1, 'rgba(236, 72, 153, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
        ctx.lineTo(Math.cos(a + 0.35) * 26, Math.sin(a + 0.35) * 26);
        ctx.lineTo(Math.cos(a + 0.1) * 31, Math.sin(a + 0.1) * 31);
        ctx.stroke();
      }
    } else {
      // Rotating golden sunburst rays behind normal reward box
      const r = 30 + Math.sin(g.pulse) * 3;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
      grad.addColorStop(0.55, 'rgba(251, 191, 36, 0.3)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(t * 1.3);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-4, -29);
        ctx.lineTo(4, -29);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Box base
    const boxGrad = ctx.createLinearGradient(-15, -10, 15, 16);
    if (isPrank) {
      boxGrad.addColorStop(0, '#c084fc');
      boxGrad.addColorStop(0.5, '#7e22ce');
      boxGrad.addColorStop(1, '#3b0764');
    } else {
      boxGrad.addColorStop(0, '#ff6b7a');
      boxGrad.addColorStop(0.5, '#e11d48');
      boxGrad.addColorStop(1, '#881337');
    }
    ctx.fillStyle = boxGrad;
    ctx.beginPath();
    ctx.roundRect(-15, -7, 30, 24, 5);
    ctx.fill();
    ctx.strokeStyle = isPrank ? '#f0abfc' : '#fde68a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Box lid
    ctx.fillStyle = isPrank ? '#9333ea' : '#f43f5e';
    ctx.beginPath();
    ctx.roundRect(-17, -14, 34, 9, 4);
    ctx.fill();
    ctx.stroke();

    // Metallic ribbon cross
    const ribColor = isPrank ? '#22d3ee' : '#fde047';
    ctx.fillStyle = ribColor;
    ctx.fillRect(-3.5, -14, 7, 31);
    ctx.fillRect(-15, 2, 30, 5.5);

    // Ribbon bow loops on top
    ctx.strokeStyle = ribColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(-6, -18, 6, 4, -0.45, 0, Math.PI * 2);
    ctx.ellipse(6, -18, 6, 4, 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -16, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Glossy specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(-12, -4, 4, 16);

    // Floating pill badge on rare prank box
    if (isPrank) {
      ctx.fillStyle = 'rgba(59, 7, 100, 0.94)';
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-28, -39, 56, 17, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 9.5px Prompt, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f5d0fe';
      ctx.fillText('😈 โยนได้!', 0, -30.5);
    }

    ctx.restore();
  }

  function drawCone(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    // Cast shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(3, 13, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Orange base plate
    ctx.fillStyle = '#c2410c';
    ctx.beginPath();
    ctx.roundRect(-16, 6, 32, 10, 4);
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Tapered shaded cone body
    const cGrad = ctx.createLinearGradient(-11, 0, 11, 0);
    cGrad.addColorStop(0, '#fb923c');
    cGrad.addColorStop(0.5, '#f97316');
    cGrad.addColorStop(1, '#c2410c');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.moveTo(-12, 10);
    ctx.lineTo(-3.5, -16);
    ctx.lineTo(3.5, -16);
    ctx.lineTo(12, 10);
    ctx.closePath();
    ctx.fill();
    // 2 crisp white reflective bands
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-6.2, -7);
    ctx.lineTo(6.2, -7);
    ctx.lineTo(7.4, -2.5);
    ctx.lineTo(-7.4, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, 2);
    ctx.lineTo(9, 2);
    ctx.lineTo(10.2, 6);
    ctx.lineTo(-10.2, 6);
    ctx.closePath();
    ctx.fill();
    // Rounded tip
    ctx.fillStyle = '#fdba74';
    ctx.beginPath();
    ctx.ellipse(0, -16, 3.6, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTire(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(3, 6, 19, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rubber outer tire
    const tGrad = ctx.createRadialGradient(-5, -5, 4, 0, 0, 18);
    tGrad.addColorStop(0, '#334155');
    tGrad.addColorStop(0.75, '#0f172a');
    tGrad.addColorStop(1, '#020617');
    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    // Red-white racing barrier accent arcs
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, 0, Math.PI * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, Math.PI * 0.5, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();
    // Radial tread notches
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
      ctx.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.stroke();
    }
    // Center bore & rim highlight
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  function drawBoulder(ctx, x, y, obs, t) {
    ctx.save();
    ctx.translate(x, y);

    // Sabotage glowing aura
    if (obs.sabotage) {
      const pulse = 0.7 + 0.3 * Math.sin(t * 14);
      const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 30);
      aura.addColorStop(0, `rgba(249, 115, 22, ${0.55 * pulse})`);
      aura.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(2, 9, 19, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(obs.rot || 0);

    // Faceted rock polygon
    const pts = [
      [-16, -6], [-8, -17], [7, -15], [17, -4],
      [14, 11], [3, 17], [-11, 14], [-18, 5]
    ];
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    const rockGrad = ctx.createLinearGradient(-16, -16, 16, 16);
    rockGrad.addColorStop(0, obs.sabotage ? '#7c6f64' : '#94a3b8');
    rockGrad.addColorStop(0.55, obs.sabotage ? '#4b423c' : '#475569');
    rockGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = rockGrad;
    ctx.fill();
    ctx.strokeStyle = obs.sabotage ? '#fb923c' : '#0f172a';
    ctx.lineWidth = obs.sabotage ? 2 : 1.5;
    ctx.stroke();

    // Light highlight facet
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(-14, -5);
    ctx.lineTo(-7, -14);
    ctx.lineTo(5, -12);
    ctx.lineTo(-2, -3);
    ctx.closePath();
    ctx.fill();

    // Glowing magma cracks for sabotage boulders
    if (obs.sabotage) {
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-9, -6);
      ctx.lineTo(-1, 1);
      ctx.lineTo(9, -3);
      ctx.moveTo(-1, 1);
      ctx.lineTo(3, 11);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(15,23,42,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, -4);
      ctx.lineTo(2, 2);
      ctx.lineTo(9, 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawTargetReticle(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 1 + 0.1 * Math.sin(t * 22);
    ctx.scale(pulse, pulse);

    // Subtle red glow
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, 52);
    grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
    grad.addColorStop(0.75, 'rgba(239, 68, 68, 0.25)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(t * 3.8);
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair ticks
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(0, -28);
      ctx.stroke();
    }
    ctx.restore();

    ctx.font = '800 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fecaca';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 3;
    ctx.strokeText('LOCKED', 0, -46);
    ctx.fillText('LOCKED', 0, -46);

    ctx.restore();
  }

  function drawMissile(ctx, m, t) {
    ctx.save();
    ctx.translate(m.x, m.y);
    if (m.dir === 'incoming') {
      ctx.rotate(Math.PI);
    }

    // Thruster flame behind rocket
    const flameH = 22 + Math.sin(t * 60 + m.wobble) * 9;
    const flameGrad = ctx.createLinearGradient(0, 14, 0, 14 + flameH);
    flameGrad.addColorStop(0, '#ffffff');
    flameGrad.addColorStop(0.28, '#fef08a');
    flameGrad.addColorStop(0.65, '#f97316');
    flameGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-7, 14);
    ctx.lineTo(0, 14 + flameH);
    ctx.lineTo(7, 14);
    ctx.closePath();
    ctx.fill();

    // Stabilizing fins
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-16, 17);
    ctx.lineTo(-8, 15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 6);
    ctx.lineTo(16, 17);
    ctx.lineTo(8, 15);
    ctx.closePath();
    ctx.fill();

    // Metallic fuselage
    const bodyGrad = ctx.createLinearGradient(-8, 0, 8, 0);
    bodyGrad.addColorStop(0, '#64748b');
    bodyGrad.addColorStop(0.45, '#f8fafc');
    bodyGrad.addColorStop(1, '#334155');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(-8, -10, 16, 26, 4);
    ctx.fill();

    // Glowing warhead band
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-8, -2, 16, 5);

    // Red nose cone
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-8, -9);
    ctx.quadraticCurveTo(0, -30, 8, -9);
    ctx.closePath();
    ctx.fill();

    // Gloss highlight
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(-2.5, -14, 1.8, 5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticle(ctx, pt) {
    const t = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = pt.alpha * t;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    ctx.strokeStyle = pt.color;

    if (pt.shape === 'circle' || pt.shape === 'smoke') {
      const r = pt.shape === 'smoke' ? pt.size * (1.25 - 0.3 * t) : pt.size * (0.4 + 0.6 * t);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, r), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.shape === 'shard') {
      const s = pt.size;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.52, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.52, 0);
      ctx.closePath();
      ctx.fill();
    } else if (pt.shape === 'spark') {
      ctx.lineWidth = Math.max(1.5, pt.size * 0.38);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-pt.size, 0);
      ctx.lineTo(pt.size, 0);
      ctx.stroke();
    } else if (pt.shape === 'snow') {
      const r = pt.size;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.stroke();
        ctx.rotate(Math.PI / 3);
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.shape === 'hex') {
      const s = pt.size;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = Math.cos(a) * s;
        const py = Math.sin(a) * s;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFrostVignette(ctx, w, h, freezeTime, t) {
    const fade = Math.min(1, freezeTime / 0.4);
    ctx.save();
    ctx.globalAlpha = fade;

    // Icy radial border vignette
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
    grad.addColorStop(0, 'rgba(186, 230, 253, 0)');
    grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.16)');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0.48)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Translucent hanging icicles along top edge
    const spikeW = 28;
    const count = Math.ceil(w / spikeW);
    for (let i = 0; i < count; i++) {
      const sx = i * spikeW;
      const sh = 18 + ((i * 19) % 24) + Math.sin(t * 4 + i) * 2;
      const icGrad = ctx.createLinearGradient(sx, 0, sx, sh);
      icGrad.addColorStop(0, 'rgba(224, 242, 254, 0.72)');
      icGrad.addColorStop(1, 'rgba(56, 189, 248, 0.12)');
      ctx.fillStyle = icGrad;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + spikeW * 0.5, sh);
      ctx.lineTo(sx + spikeW, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawAttackBanner(ctx, w, banner) {
    const elapsed = banner.maxLife - banner.life;
    const enter = Math.min(1, elapsed / 0.16);
    const exit = Math.min(1, banner.life / 0.25);
    const alpha = Math.min(enter, exit);
    const slideY = (1 - Math.pow(1 - enter, 3)) * 18 - (1 - exit) * 14;
    const scale = 0.9 + 0.1 * Math.min(1, elapsed / 0.18);

    const bw = Math.min(w - 28, 320);
    const bh = 54;
    const bx = (w - bw) / 2;
    const by = 46 + slideY;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(w / 2, by + bh / 2);
    ctx.scale(scale, scale);
    ctx.translate(-w / 2, -(by + bh / 2));

    ctx.fillStyle = banner.bg;
    ctx.strokeStyle = banner.border;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = banner.border;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 14);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px Prompt, Kanit, sans-serif';
    ctx.fillText(banner.text, w / 2, by + 20);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = '600 12px Prompt, Kanit, sans-serif';
    ctx.fillText(banner.sub, w / 2, by + 39);

    ctx.restore();
  }

  function drawCar(ctx, player, x, y) {
    ctx.save();
    ctx.translate(x, y);

    // Subtle tilt when switching lanes
    const tilt = (player.lane - player.visualLane) * 0.25;
    ctx.rotate(tilt);

    // Nitro multi-layer plasma afterburner behind car
    if (player.effects.nitro > 0) {
      const flicker = Math.random() * 16;
      const glow = ctx.createRadialGradient(0, 34, 4, 0, 38, 36);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
      glow.addColorStop(0.55, 'rgba(249, 115, 22, 0.35)');
      glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 36, 36, 0, Math.PI * 2);
      ctx.fill();

      // Outer orange flame
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(-12, 26);
      ctx.lineTo(0, 56 + flicker);
      ctx.lineTo(12, 26);
      ctx.closePath();
      ctx.fill();
      // Mid gold flame
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-7, 26);
      ctx.lineTo(0, 46 + flicker * 0.7);
      ctx.lineTo(7, 26);
      ctx.closePath();
      ctx.fill();
      // Core cyan-white plasma jet
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(-3.5, 26);
      ctx.lineTo(0, 36 + flicker * 0.45);
      ctx.lineTo(3.5, 26);
      ctx.closePath();
      ctx.fill();
    }

    // Dual warm-white headlight cones illuminating the road ahead
    const beamGrad = ctx.createLinearGradient(0, -30, 0, -112);
    beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.3)');
    beamGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-14, -29);
    ctx.lineTo(-34, -112);
    ctx.lineTo(-4, -112);
    ctx.lineTo(-6, -29);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, -29);
    ctx.lineTo(4, -112);
    ctx.lineTo(34, -112);
    ctx.lineTo(14, -29);
    ctx.closePath();
    ctx.fill();

    // Neon underglow beneath supercar
    const glowColor = player.effects.nitro > 0
      ? 'rgba(251, 146, 60, 0.55)'
      : (player.key === 'p1' ? 'rgba(255, 51, 68, 0.42)' : 'rgba(0, 149, 255, 0.42)');
    const underglow = ctx.createRadialGradient(0, 2, 6, 0, 2, 40);
    underglow.addColorStop(0, glowColor);
    underglow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = underglow;
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 22, 33, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4 detailed tires with alloy rims
    [
      [-21, -21], [15, -21],
      [-22, 9], [16, 9]
    ].forEach(([wx, wy]) => {
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.roundRect(wx, wy, 6.5, 16, 2.5);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(wx + (wx < 0 ? 1 : 4.2), wy + 3, 1.3, 10);
    });

    // Sculpted aerodynamic supercar silhouette
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(15, -31, 17, -18);
    ctx.lineTo(19, -5);
    ctx.quadraticCurveTo(20, 10, 18, 22);
    ctx.lineTo(15, 29);
    ctx.lineTo(-15, 29);
    ctx.lineTo(-18, 22);
    ctx.quadraticCurveTo(-20, 10, -19, -5);
    ctx.lineTo(-17, -18);
    ctx.quadraticCurveTo(-15, -31, 0, -34);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(-18, -32, 18, 28);
    if (player.key === 'p1') {
      bodyGrad.addColorStop(0, '#ff6b7a');
      bodyGrad.addColorStop(0.45, '#e11d48');
      bodyGrad.addColorStop(1, '#881337');
    } else {
      bodyGrad.addColorStop(0, '#7dd3fc');
      bodyGrad.addColorStop(0.45, '#0284c7');
      bodyGrad.addColorStop(1, '#1e3a8a');
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Twin crisp racing stripes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fillRect(-5, -31, 3.2, 58);
    ctx.fillRect(1.8, -31, 3.2, 58);

    // Side air intake vents
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(-16, -2, 3, 12);
    ctx.fillRect(13, -2, 3, 12);

    // Tinted panoramic glass cockpit
    const glassGrad = ctx.createLinearGradient(-11, -14, 11, 14);
    glassGrad.addColorStop(0, '#38bdf8');
    glassGrad.addColorStop(0.28, '#0f172a');
    glassGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.quadraticCurveTo(11, -14, 12, -2);
    ctx.lineTo(10, 12);
    ctx.lineTo(-10, 12);
    ctx.lineTo(-12, -2);
    ctx.quadraticCurveTo(-11, -14, 0, -17);
    ctx.closePath();
    ctx.fill();
    // Diagonal glass gloss reflection
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.moveTo(-9, -11);
    ctx.lineTo(-2, -13);
    ctx.lineTo(-8, 6);
    ctx.lineTo(-11, 3);
    ctx.closePath();
    ctx.fill();

    // Carbon-fiber rear GT wing spoiler
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-20, 22, 40, 7, 2.5);
    ctx.fill();
    ctx.strokeStyle = player.accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing LED headlights
    ctx.fillStyle = '#fef9c3';
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(-14, -29, 7, 3.5, 1.5);
    ctx.roundRect(7, -29, 7, 3.5, 1.5);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Rear neon tail/brake light bar
    const isBraking = player.effects.crash > 0 || player.effects.slow > 0;
    ctx.fillStyle = isBraking ? '#ff1744' : '#fb7185';
    ctx.shadowColor = isBraking ? '#ff1744' : '#f43f5e';
    ctx.shadowBlur = isBraking ? 14 : 6;
    ctx.fillRect(-13, 27.5, 26, 2.6);
    ctx.shadowBlur = 0;

    // Shield energy dome with counter-rotating rings
    if (player.effects.shield > 0) {
      const pulse = 1 + 0.04 * Math.sin(player.vfxTime * 8);
      const r = 38 * pulse;
      const shGrad = ctx.createRadialGradient(-10, -14, 4, 0, 0, r);
      shGrad.addColorStop(0, 'rgba(167, 243, 208, 0.35)');
      shGrad.addColorStop(0.7, 'rgba(16, 185, 129, 0.16)');
      shGrad.addColorStop(1, 'rgba(34, 211, 238, 0.38)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(110, 231, 183, 0.95)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Counter-rotating dashed energy rings
      ctx.save();
      ctx.rotate(player.vfxTime * 2.4);
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-player.vfxTime * 1.8);
      ctx.setLineDash([8, 12]);
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);

      // Specular highlight arc
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r - 4, -Math.PI * 0.82, -Math.PI * 0.45);
      ctx.stroke();
    }

    // Crystalline ice prison when frozen
    if (player.effects.freeze > 0) {
      const icePts = [
        [-22, -32], [-6, -42], [12, -38], [26, -24],
        [29, 4], [22, 32], [6, 40], [-16, 36],
        [-28, 14], [-27, -14]
      ];
      ctx.beginPath();
      icePts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();

      const iceGrad = ctx.createLinearGradient(-26, -38, 26, 38);
      iceGrad.addColorStop(0, 'rgba(224, 242, 254, 0.78)');
      iceGrad.addColorStop(0.45, 'rgba(125, 211, 252, 0.48)');
      iceGrad.addColorStop(1, 'rgba(2, 132, 199, 0.62)');
      ctx.fillStyle = iceGrad;
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Diagonal white specular streaks
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.moveTo(-18, -28);
      ctx.lineTo(-8, -32);
      ctx.lineTo(-22, 10);
      ctx.lineTo(-26, 4);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(4, -33);
      ctx.lineTo(14, -30);
      ctx.lineTo(-4, 30);
      ctx.lineTo(-12, 28);
      ctx.closePath();
      ctx.fill();

      // Inner frost cracks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-10, -8);
      ctx.lineTo(2, -1);
      ctx.lineTo(14, -10);
      ctx.moveTo(2, -1);
      ctx.lineTo(7, 14);
      ctx.moveTo(2, -1);
      ctx.lineTo(-14, 16);
      ctx.stroke();
    }

    ctx.restore();
  }

  // --- Main Game Loop ---
  function loop(timestamp) {
    if (!lastFrameTime) lastFrameTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastFrameTime) / 1000);
    lastFrameTime = timestamp;

    if (phase === 'racing') {
      raceElapsedSec += dt;
      updatePlayer(players.p1, dt);
      if (phase === 'racing') {
        updatePlayer(players.p2, dt);
      }
      if (phase === 'racing') {
        checkWinner();
      }
      updateHUD(players.p1);
      updateHUD(players.p2);
    }

    drawRoad(players.p1);
    drawRoad(players.p2);

    requestAnimationFrame(loop);
  }

  // --- Event Bindings ---
  function bindEvents() {
    el.btnSound.addEventListener('click', () => {
      const muted = sound.toggleMute();
      el.btnSound.textContent = muted ? '🔇 เสียง: ปิด' : '🔊 เสียง: เปิด';
    });

    // Setup option buttons
    document.querySelectorAll('.cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        CONFIG.category = btn.dataset.cat;
      });
    });

    document.querySelectorAll('.dist-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.dist-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        CONFIG.targetDistance = Number(btn.dataset.dist);
      });
    });

    document.querySelectorAll('.time-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        CONFIG.memorizeSeconds = Number(btn.dataset.time);
      });
    });

    el.btnToFlashcards.addEventListener('click', () => {
      sound.init();
      showFlashcards(true);
    });

    el.btnBackToSetup.addEventListener('click', () => {
      clearMemorizeTimers();
      el.flashcardModal.style.display = 'none';
      el.setupModal.style.display = 'flex';
      phase = 'setup';
    });

    el.btnSpeakAll.addEventListener('click', speakAllFlashcards);
    el.btnStartRace.addEventListener('click', beginCountdownAndRace);

    // Finish buttons
    el.btnReviewCards.addEventListener('click', () => showFlashcards(false));
    el.btnPlayAgain.addEventListener('click', beginCountdownAndRace);
    el.btnNewCategory.addEventListener('click', () => {
      el.finishModal.style.display = 'none';
      el.setupModal.style.display = 'flex';
      phase = 'setup';
    });

    // Multi-touch pointer controls
    const bindSteer = (id, playerKey, delta) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sound.init();
        moveLane(playerKey, delta);
      });
    };
    bindSteer('p1LeftBtn', 'p1', -1);
    bindSteer('p1RightBtn', 'p1', 1);
    bindSteer('p2LeftBtn', 'p2', -1);
    bindSteer('p2RightBtn', 'p2', 1);

    // Direct tap on canvas lane
    ['p1', 'p2'].forEach(key => {
      const canvas = players[key].canvas;
      if (!canvas) return;
      canvas.addEventListener('pointerdown', (e) => {
        if (phase !== 'racing') return;
        e.preventDefault();
        sound.init();
        const rect = canvas.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const laneIdx = Math.floor((relX / rect.width) * 3);
        setLaneDirect(key, laneIdx);
      });
    });

    // Item rack click
    document.querySelectorAll('.item-slot').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sound.init();
        const pKey = btn.dataset.player;
        const slotIdx = Number(btn.dataset.slot);
        useItem(pKey, slotIdx);
      });
    });

    // Keyboard controls
    document.addEventListener('keydown', (e) => {
      if (phase !== 'racing') return;
      const k = e.key.toLowerCase();
      if (k === 'a') moveLane('p1', -1);
      else if (k === 'd') moveLane('p1', 1);
      else if (k === '1') useItem('p1', 0);
      else if (k === '2') useItem('p1', 1);
      else if (k === '3') useItem('p1', 2);
      else if (k === '4') useItem('p1', 3);
      else if (e.key === 'ArrowLeft') { e.preventDefault(); moveLane('p2', -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); moveLane('p2', 1); }
      else if (k === '7') useItem('p2', 0);
      else if (k === '8') useItem('p2', 1);
      else if (k === '9') useItem('p2', 2);
      else if (k === '0') useItem('p2', 3);
    });
  }

  // --- Boot ---
  setupCanvases();
  bindEvents();
  requestAnimationFrame(loop);
})();
