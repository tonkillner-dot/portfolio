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
  let raceElapsedSec = 0;
  let lastFrameTime = 0;
  let memorizeTimerId = null;
  let memorizeRemaining = 0;
  let speakAllToken = 0;
  let countdownTimerId = null;
  let quizTimerId = null;
  let quizRemaining = 10;
  let resumeTimeoutId = null;

  let activeGift = {
    collectorKey: null,
    responderKey: null,
    wordObj: null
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
      spawnGiftTimer: 4.5,
      spawnStarTimer: 1.8,
      obstacles: [], // { lane, y, kind }
      gifts: [],     // { lane, y, pulse }
      stars: [],     // { lane, y }
      floatTexts: [], // { x, y, text, color, life }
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

  function randomItem() {
    return ITEM_KEYS[Math.floor(Math.random() * ITEM_KEYS.length)];
  }

  function grantItem(player, itemId) {
    const chosen = itemId || randomItem();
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
        btn.textContent = `${def.icon} ${def.name}`;
        btn.title = `กดเพื่อใช้ ${def.name}`;
      } else {
        btn.classList.remove('filled');
        btn.classList.add('empty');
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

    if (itemId === 'nitro') {
      player.effects.nitro = Math.max(player.effects.nitro, 4.5);
      spawnFloat(player, '🔥 ไนโตร x1.6!', '#ffbe0b');
    } else if (itemId === 'shield') {
      player.effects.shield = Math.max(player.effects.shield, 7.0);
      spawnFloat(player, '🛡️ เกราะป้องกัน!', '#6ee7b7');
    } else if (itemId === 'freeze') {
      if (opp.effects.shield > 0) {
        opp.effects.shield = 0;
        spawnFloat(opp, '🛡️ กันน้ำแข็งได้!', '#6ee7b7');
        spawnFloat(player, 'โดนเกราะกันไว้!', '#94a3b8');
      } else {
        opp.effects.freeze = Math.max(opp.effects.freeze, 3.5);
        opp.effects.shake = 0.35;
        spawnFloat(opp, '🧊 ถูกแช่แข็ง 3.5s!', '#bae6fd');
        spawnFloat(player, 'แช่แข็งคู่แข่ง!', '#38bdf8');
      }
    } else if (itemId === 'rock') {
      const lanes = shuffleArray([0, 1, 2]).slice(0, 2);
      lanes.forEach((ln, i) => {
        opp.obstacles.push({ lane: ln, y: -40 - i * 85, kind: 'rock' });
      });
      spawnFloat(opp, '🪨 ระวังหิน!', '#fda4af');
      spawnFloat(player, 'ส่งหินใส่อีกฝั่ง!', '#ffbe0b');
    } else if (itemId === 'missile') {
      if (opp.effects.shield > 0) {
        opp.effects.shield = 0;
        spawnFloat(opp, '🛡️ กันมิสไซล์ได้!', '#6ee7b7');
        spawnFloat(player, 'โดนเกราะกันไว้!', '#94a3b8');
      } else {
        opp.distance = Math.max(0, opp.distance - 60);
        opp.effects.shake = 0.45;
        opp.effects.crash = Math.max(opp.effects.crash, 0.9);
        spawnFloat(opp, '🚀 โดนมิสไซล์ -60m!', '#ff6b7a');
        spawnFloat(player, 'ยิงมิสไซล์โดน!', '#ffbe0b');
      }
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
    if (useNewWords || roundWords.length === 0) {
      roundWords = pickRoundWords(CONFIG.category, 10);
    }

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
    player.spawnObsTimer = 1.0 + Math.random() * 0.5;
    player.spawnGiftTimer = 4.2 + Math.random() * 1.2;
    player.spawnStarTimer = 1.4 + Math.random() * 0.8;
    player.effects = { nitro: 0, shield: 0, freeze: 0, slow: 0, crash: 0, shake: 0 };
    renderItemRack(player);
    updateHUD(player);
  }

  function beginCountdownAndRace() {
    clearMemorizeTimers();
    if (resumeTimeoutId) clearTimeout(resumeTimeoutId);
    if (quizTimerId) clearInterval(quizTimerId);
    if (countdownTimerId) clearInterval(countdownTimerId);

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

  function triggerGiftBox(collectorKey) {
    if (phase !== 'racing') return;
    phase = 'gift_decide';
    sound.playGiftPickup();
    setPausePills(false);

    const collector = players[collectorKey];
    const oppKey = getOpponentKey(collectorKey);
    collector.giftsCollected++;
    const wordObj = roundWords[Math.floor(Math.random() * roundWords.length)];

    activeGift = {
      collectorKey,
      responderKey: null,
      wordObj
    };

    const overlay = getGiftOverlay(collectorKey);
    overlay.innerHTML = `
      <div class="side-gift-card">
        <div class="gift-banner ${collectorKey}">🎁 คุณเก็บกล่องของขวัญได้!</div>
        <div class="step-tag">ขั้นที่ 1 จาก 2: เลือกกลยุทธ์ที่ฝั่งของคุณ</div>
        <div class="word-showcase">
          <div class="word-en">${escapeHtml(wordObj.word)}</div>
          <button class="speak-word-btn" id="btnSideSpeakDecide" type="button">🔊 ฟังเสียงคำอ่าน</button>
        </div>
        <p class="decide-hint">จำคำนี้ได้ไหม? เลือกเลยว่าจะตอบเองหรือโยนไปแกล้งอีกฝั่ง!</p>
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
      startGiftQuiz(collectorKey);
    });
    overlay.querySelector('#btnSideThrowOpp').addEventListener('click', () => {
      if (phase !== 'gift_decide') return;
      sound.playThrowWord();
      startGiftQuiz(oppKey);
    });

    renderWaitOverlay(
      oppKey,
      '⏳',
      `รอ ${collector.label} ตัดสินใจ...`,
      `${collector.label} เก็บกล่องของขวัญได้! กำลังเลือกว่าจะเล่นเองหรือโยนคำศัพท์มาให้คุณ`
    );

    speakEnglishWord(wordObj.word);
  }

  function startGiftQuiz(responderKey) {
    activeGift.responderKey = responderKey;
    phase = 'gift_quiz';

    const responder = players[responderKey];
    const watcherKey = getOpponentKey(responderKey);
    const wordObj = activeGift.wordObj;
    const isThrown = responderKey !== activeGift.collectorKey;

    const overlay = getGiftOverlay(responderKey);
    overlay.innerHTML = `
      <div class="side-gift-card ${isThrown ? 'thrown' : ''}">
        <div class="quiz-top-bar">
          <div class="gift-banner compact ${isThrown ? 'thrown-banner' : responderKey}">
            ${isThrown ? '😈 โดนโยนคำศัพท์มา! ตาคุณตอบ!' : '🙋‍♂️ ตาคุณตอบคำถาม!'}
          </div>
          <div class="quiz-timer" id="sideQuizTimer">10 วิ</div>
        </div>
        <div class="step-tag">ขั้นที่ 2 จาก 2: คำศัพท์นี้แปลว่าอะไร?</div>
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
      responder.distance = Math.min(CONFIG.targetDistance, responder.distance + 60);
      responder.effects.nitro = Math.max(responder.effects.nitro, 2.0);
      const rewardText = grantItem(responder);

      resultIcon = '🎉';
      resultTitleClass = 'ok';
      resultTitleText = 'ตอบถูกต้อง!';
      effectText = `${rewardText} + พุ่งไปข้างหน้า +60 m!`;
      watcherTitle = `${responder.label} ตอบถูก!`;
      watcherNote = `${rewardText} + พุ่ง +60 m!`;
    } else {
      sound.playWrong();
      responder.wrongCount++;

      // Random penalty for the responder
      const roll = Math.random();
      let penaltyText = '';
      if (roll < 0.34) {
        responder.effects.freeze = Math.max(responder.effects.freeze, 4.0);
        penaltyText = '🧊 โดนทำโทษ: ถูกแช่แข็ง 4 วินาที!';
        spawnFloat(responder, '🧊 แช่แข็ง 4s!', '#bae6fd');
      } else if (roll < 0.67) {
        responder.effects.slow = Math.max(responder.effects.slow, 5.0);
        penaltyText = '🐢 โดนทำโทษ: รถช้าลง 5 วินาที!';
        spawnFloat(responder, '🐢 รถช้าลง 5s!', '#fda4af');
      } else {
        responder.distance = Math.max(0, responder.distance - 50);
        responder.effects.shake = 0.4;
        penaltyText = '💥 โดนทำโทษ: รถถอยหลัง -50 m!';
        spawnFloat(responder, '💥 ถอยหลัง -50m!', '#ff6b7a');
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
    // Tick down effect timers
    Object.keys(player.effects).forEach(k => {
      if (player.effects[k] > 0) {
        player.effects[k] = Math.max(0, player.effects[k] - dt);
      }
    });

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

    // Spawn gift boxes (triggers 2-step English challenge)
    player.spawnGiftTimer -= dt;
    if (player.spawnGiftTimer <= 0 && player.speed > 5) {
      const ln = Math.floor(Math.random() * 3);
      // Avoid placing right inside existing obstacle y range
      player.gifts.push({ lane: ln, y: -55, pulse: Math.random() * Math.PI * 2 });
      player.spawnGiftTimer = 4.6 + Math.random() * 2.0;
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
          spawnFloat(player, '🛡️ ชนทะลุ!', '#6ee7b7');
        } else {
          player.effects.crash = 1.1;
          player.effects.shake = 0.3;
          sound.playCrash();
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
        triggerGiftBox(player.key);
        return; // Pause immediately for gift duel
      }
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

    // Grass shoulders
    ctx.fillStyle = '#183d3d';
    ctx.fillRect(0, 0, w, h);

    const { roadLeft, roadRight, roadWidth, laneWidth } = getRoadBounds(player);

    // Asphalt road
    ctx.fillStyle = '#252a3d';
    ctx.fillRect(roadLeft, 0, roadWidth, h);

    // Red-white racing curbs
    const curbW = 7;
    const stripeH = 30;
    const offset = player.roadScroll % (stripeH * 2);
    for (let y = -stripeH * 2 + offset; y < h + stripeH; y += stripeH) {
      const isRed = Math.floor((y - offset) / stripeH) % 2 === 0;
      ctx.fillStyle = isRed ? '#ef4444' : '#f8fafc';
      ctx.fillRect(roadLeft - curbW, y, curbW, stripeH);
      ctx.fillRect(roadRight, y, curbW, stripeH);
    }

    // Lane dashed dividers
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 24]);
    ctx.lineDashOffset = -player.roadScroll * 0.8;
    for (let ln = 1; ln <= 2; ln++) {
      const lx = roadLeft + laneWidth * ln;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, h);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw stars
    player.stars.forEach(st => {
      const x = getLaneX(player, st.lane);
      ctx.font = '26px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⭐', x, st.y);
    });

    // Draw gift boxes with glowing golden halo
    player.gifts.forEach(g => {
      const x = getLaneX(player, g.lane);
      const r = 22 + Math.sin(g.pulse) * 4;
      const grad = ctx.createRadialGradient(x, g.y, 4, x, g.y, r);
      grad.addColorStop(0, 'rgba(255, 215, 0, 0.85)');
      grad.addColorStop(1, 'rgba(255, 190, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, g.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '32px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎁', x, g.y);
    });

    // Draw obstacles
    player.obstacles.forEach(obs => {
      const x = getLaneX(player, obs.lane);
      if (obs.kind === 'cone') {
        ctx.font = '30px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🚧', x, obs.y);
      } else if (obs.kind === 'rock') {
        ctx.font = '30px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🪨', x, obs.y);
      } else {
        ctx.fillStyle = '#111827';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, obs.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    });

    // Draw car
    drawCar(ctx, player, getLaneX(player, player.visualLane), getCarY(player));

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

  function drawCar(ctx, player, x, y) {
    ctx.save();
    ctx.translate(x, y);

    // Subtle tilt when switching lanes
    const tilt = (player.lane - player.visualLane) * 0.25;
    ctx.rotate(tilt);

    // Nitro flames behind car
    if (player.effects.nitro > 0) {
      ctx.fillStyle = '#ff6b00';
      ctx.beginPath();
      ctx.moveTo(-10, 26);
      ctx.lineTo(0, 48 + Math.random() * 14);
      ctx.lineTo(10, 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffdd00';
      ctx.beginPath();
      ctx.moveTo(-5, 26);
      ctx.lineTo(0, 38 + Math.random() * 8);
      ctx.lineTo(5, 26);
      ctx.closePath();
      ctx.fill();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(-20, -28, 40, 58, 12);
    ctx.fill();

    // Wheels
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-21, -22, 6, 15);
    ctx.fillRect(15, -22, 6, 15);
    ctx.fillRect(-21, 9, 6, 15);
    ctx.fillRect(15, 9, 6, 15);

    // Car Body
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.roundRect(-17, -30, 34, 58, 10);
    ctx.fill();

    // Racing stripe
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-3, -29, 6, 56);

    // Windshield & cabin
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-12, -13, 24, 24, 6);
    ctx.fill();
    ctx.fillStyle = player.accent;
    ctx.beginPath();
    ctx.roundRect(-10, -7, 20, 12, 4);
    ctx.fill();

    // Headlights
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-13, -30, 7, 4);
    ctx.fillRect(6, -30, 7, 4);

    // Shield bubble
    if (player.effects.shield > 0) {
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.9)';
      ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Freeze ice block
    if (player.effects.freeze > 0) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-26, -36, 52, 72, 12);
      ctx.fill();
      ctx.stroke();
      ctx.font = '24px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🧊', 0, 0);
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
