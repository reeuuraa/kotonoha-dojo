// 和風シンセ効果音エンジン（Web Audio API・外部音声ファイル不要）
window.KobunSound = (function () {
  let ctx = null;
  let muted = localStorage.getItem("kobun300_muted") === "1";

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playNote(freq, startOffset, duration, type = "triangle", gainPeak = 0.14) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // 日本の陽旋法（D E G A B D）ベースでコンボに応じて音程が上がる琴風チャイム
  const SCALE = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];

  return {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      localStorage.setItem("kobun300_muted", muted ? "1" : "0");
      return muted;
    },
    correct(combo = 1) {
      const idx = Math.min(combo - 1, SCALE.length - 1);
      const base = SCALE[idx];
      playNote(base, 0, 0.22, "triangle", 0.14);
      playNote(base * 1.25, 0.06, 0.28, "sine", 0.11);
    },
    wrong() {
      playNote(195, 0, 0.16, "sawtooth", 0.07);
      playNote(155, 0.09, 0.22, "triangle", 0.09);
    },
    flip() {
      playNote(420, 0, 0.07, "sine", 0.05);
    },
    match() {
      playNote(659.25, 0, 0.18, "triangle", 0.12);
      playNote(987.77, 0.07, 0.26, "triangle", 0.12);
    },
    fanfare() {
      [587.33, 659.25, 880.0, 1174.66].forEach((f, i) => {
        playNote(f, i * 0.09, 0.42, "triangle", 0.13);
      });
    },
    gacha(rarity = "R") {
      if (rarity === "UR") {
        [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
          playNote(f, i * 0.075, 0.52, "triangle", 0.14);
          playNote(f * 0.5, i * 0.075, 0.45, "sine", 0.08);
        });
      } else if (rarity === "SSR") {
        [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
          playNote(f, i * 0.08, 0.46, "triangle", 0.14);
        });
      } else if (rarity === "SR") {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          playNote(f, i * 0.085, 0.36, "triangle", 0.13);
        });
      } else {
        playNote(587.33, 0, 0.22, "triangle", 0.12);
        playNote(880.0, 0.08, 0.32, "sine", 0.11);
      }
    },
    tick() {
      playNote(920, 0, 0.045, "square", 0.04);
    },
    boom() {
      playNote(130, 0, 0.35, "sawtooth", 0.14);
      playNote(82, 0.08, 0.45, "triangle", 0.16);
    },
    trolleyGo() {
      playNote(523.25, 0, 0.1, "triangle", 0.12);
      playNote(659.25, 0.08, 0.12, "triangle", 0.13);
      playNote(783.99, 0.16, 0.22, "triangle", 0.14);
    }
  };
})();
