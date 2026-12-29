// sound.js - Web Audio API Sound Effects for English Nitro P.3
// จัดทำโดย ครูนภรัฐ - ไม่ต้องใช้ไฟล์เสียงภายนอก โหลดเร็ว เล่นได้ทุกอุปกรณ์

class SoundManager {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }

  playTone(freq, duration, type = 'sine', gainVal = 0.16, startOffset = 0) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime + startOffset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch (e) {
      // Ignore audio errors
    }
  }

  playCountdown(isGo = false) {
    if (isGo) {
      this.playTone(784, 0.12, 'triangle', 0.22, 0);
      this.playTone(1046.5, 0.42, 'triangle', 0.25, 0.1);
    } else {
      this.playTone(440, 0.16, 'sine', 0.18, 0);
    }
  }

  playLaneSwitch() {
    this.playTone(320, 0.06, 'sine', 0.08, 0);
    this.playTone(440, 0.05, 'sine', 0.06, 0.02);
  }

  playCrash() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.28);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    } catch (e) {}
  }

  playGiftPickup() {
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((f, i) => {
      this.playTone(f, 0.18, 'triangle', 0.18, i * 0.055);
    });
  }

  playCoinPickup() {
    this.playTone(880, 0.08, 'sine', 0.14, 0);
    this.playTone(1318.5, 0.14, 'sine', 0.14, 0.05);
  }

  playThrowWord() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.38);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.42);
    } catch (e) {}
  }

  playCorrect() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.playTone(f, 0.18, 'triangle', 0.2, i * 0.07);
    });
  }

  playWrong() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.42);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    } catch (e) {}
  }

  playItemAcquired() {
    const notes = [659.25, 880, 1174.66];
    notes.forEach((f, i) => {
      this.playTone(f, 0.16, 'sine', 0.2, i * 0.06);
    });
  }

  playItemUse(type) {
    if (type === 'nitro') {
      this.playTone(220, 0.12, 'sawtooth', 0.16, 0);
      this.playTone(440, 0.24, 'sawtooth', 0.18, 0.06);
      this.playTone(660, 0.28, 'triangle', 0.16, 0.12);
    } else if (type === 'shield') {
      this.playTone(523.25, 0.18, 'sine', 0.18, 0);
      this.playTone(783.99, 0.28, 'sine', 0.18, 0.08);
    } else if (type === 'freeze') {
      this.playTone(1400, 0.14, 'triangle', 0.16, 0);
      this.playTone(1850, 0.22, 'sine', 0.15, 0.07);
      this.playTone(1100, 0.28, 'triangle', 0.12, 0.14);
    } else {
      this.playTone(300, 0.1, 'square', 0.12, 0);
      this.playTone(180, 0.22, 'sawtooth', 0.16, 0.06);
    }
  }

  playVictory() {
    const melody = [
      { f: 523.25, d: 0.14, t: 0 },
      { f: 659.25, d: 0.14, t: 0.14 },
      { f: 783.99, d: 0.14, t: 0.28 },
      { f: 1046.5, d: 0.32, t: 0.42 },
      { f: 783.99, d: 0.14, t: 0.72 },
      { f: 1046.5, d: 0.55, t: 0.86 }
    ];
    melody.forEach(n => this.playTone(n.f, n.d, 'triangle', 0.24, n.t));
  }
}
