// アカウント別学習履歴・苦手リスト・テスト成績・カスタム単語の永続化ストレージ
window.KobunStorage = (function () {
  const LEGACY_PROGRESS_KEY = "kobun300_progress_v1";
  const CUSTOM_KEY = "kobun300_custom_overrides_v1";
  const TEST_MAP_KEY = "kobun300_test_custom_ranges_v1";

  const DEFAULT_STATE = {
    words: {},
    testScores: {},
    badges: [],
    daily: null,
    coins: 150,
    inventory: ["theme_default", "fx_sakura", "dec_none"],
    equipped: { theme: "theme_default", effect: "fx_sakura", decor: "dec_none" },
    gachaPulls: 0,
    xp: 0,
    streakDays: 0,
    lastStudyDate: "",
    blitzBest: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    sessionsCleared: 0,
    clozeCleared: 0,
    survivalCleared: 0,
    bestComboAllTime: 0
  };

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function getProgressKey(accountId) {
    const id = accountId || (window.KobunProfile ? window.KobunProfile.getActiveAccountId() : "");
    return id ? `kobun300_prog_${id}` : LEGACY_PROGRESS_KEY;
  }

  function loadProgressForAccount(accountId) {
    try {
      const key = getProgressKey(accountId);
      let raw = localStorage.getItem(key);
      // 初回アカウント作成時に旧データがあれば自動移行
      if (!raw && key !== LEGACY_PROGRESS_KEY) {
        const legacy = localStorage.getItem(LEGACY_PROGRESS_KEY);
        if (legacy) {
          localStorage.setItem(key, legacy);
          localStorage.removeItem(LEGACY_PROGRESS_KEY);
          raw = legacy;
        }
      }
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
      const parsed = JSON.parse(raw);
      return Object.assign(JSON.parse(JSON.stringify(DEFAULT_STATE)), parsed);
    } catch {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  function saveProgressForAccount(accountId, state) {
    localStorage.setItem(getProgressKey(accountId), JSON.stringify(state));
    if (!accountId && window.KobunCloud) {
      window.KobunCloud.scheduleSync();
    }
  }

  function loadProgress() {
    return loadProgressForAccount(null);
  }

  function saveProgress(state) {
    saveProgressForAccount(null, state);
  }

  function touchStreak(state) {
    const today = todayStr();
    if (state.lastStudyDate === today) return;
    if (state.lastStudyDate) {
      const prev = new Date(state.lastStudyDate + "T00:00:00");
      const cur = new Date(today + "T00:00:00");
      const diff = Math.round((cur - prev) / 86400000);
      state.streakDays = diff === 1 ? state.streakDays + 1 : 1;
    } else {
      state.streakDays = 1;
    }
    state.lastStudyDate = today;
  }

  function recordAnswer(wordId, isCorrect, xpGain = 10, meta = {}) {
    const state = loadProgress();
    touchStreak(state);
    const prevLv = window.KobunProfile ? window.KobunProfile.getLevelInfo(state.xp).level : 1;

    const cur = state.words[wordId] || { level: 0, correct: 0, wrong: 0, weak: false, lastSeen: 0 };
    if (typeof state.coins !== "number") state.coins = 150;
    state.totalAnswered += 1;
    let coinsGain = 0;
    if (isCorrect) {
      cur.correct += 1;
      cur.level = Math.min(3, cur.level + 1);
      if (cur.level >= 2) cur.weak = false;
      state.totalCorrect += 1;
      state.xp += xpGain;
      coinsGain = 8 + (meta.combo && meta.combo >= 3 ? 4 : 0);
    } else {
      cur.wrong += 1;
      cur.level = Math.max(0, cur.level - 1);
      cur.weak = true;
      state.xp += 2;
      coinsGain = 2;
    }
    state.coins += coinsGain;
    cur.lastSeen = Date.now();
    state.words[wordId] = cur;

    if (meta.combo && meta.combo > (state.bestComboAllTime || 0)) {
      state.bestComboAllTime = meta.combo;
    }

    // デイリーミッション進捗更新
    let missionBonus = 0;
    if (window.KobunProfile) {
      const d = window.KobunProfile.ensureDailyState(state);
      d.answeredToday += 1;
      if (isCorrect && meta.mode === "cloze") d.clozeCorrectToday += 1;
      if (meta.combo && meta.combo > d.bestComboToday) d.bestComboToday = meta.combo;
      const ms = window.KobunProfile.getDailyMissions(state);
      if (!d.claimedBonus && ms.every((m) => m.done)) {
        d.claimedBonus = true;
        missionBonus = 300;
        state.xp += missionBonus;
        state.coins += 200;
      }
    }

    const newLv = window.KobunProfile ? window.KobunProfile.getLevelInfo(state.xp).level : 1;
    saveProgress(state);
    return {
      state,
      leveledUp: newLv > prevLv ? newLv : 0,
      missionBonus
    };
  }

  function recordSessionComplete(mode, stats = {}) {
    const state = loadProgress();
    const prevLv = window.KobunProfile ? window.KobunProfile.getLevelInfo(state.xp).level : 1;
    state.sessionsCleared = (state.sessionsCleared || 0) + 1;
    if (mode === "cloze") state.clozeCleared = (state.clozeCleared || 0) + 1;
    if (mode === "survival" && stats.cleared) state.survivalCleared = (state.survivalCleared || 0) + 1;
    if (stats.maxCombo && stats.maxCombo > (state.bestComboAllTime || 0)) {
      state.bestComboAllTime = stats.maxCombo;
    }
    if (typeof state.coins !== "number") state.coins = 150;
    if (stats.bonusXp) state.xp += stats.bonusXp;
    let bonusCoins = 0;
    if (stats.perfectQuiz10) bonusCoins += 80;
    if (mode === "survival" && stats.cleared) bonusCoins += 120;

    let unlocked = [];
    if (window.KobunProfile) {
      unlocked = window.KobunProfile.evaluateAchievements(state, getMergedWords(), stats);
      if (unlocked.length > 0) {
        state.xp += unlocked.length * 50;
        bonusCoins += unlocked.length * 50;
      }
    }
    state.coins += bonusCoins;
    const newLv = window.KobunProfile ? window.KobunProfile.getLevelInfo(state.xp).level : 1;
    saveProgress(state);
    return {
      state,
      unlocked,
      bonusCoins,
      leveledUp: newLv > prevLv ? newLv : 0
    };
  }

  function setWordRating(wordId, rating) {
    const state = loadProgress();
    touchStreak(state);
    const prevLv = window.KobunProfile ? window.KobunProfile.getLevelInfo(state.xp).level : 1;
    const cur = state.words[wordId] || { level: 0, correct: 0, wrong: 0, weak: false, lastSeen: 0 };
    if (typeof state.coins !== "number") state.coins = 150;
    if (rating === "again") {
      cur.level = 0;
      cur.weak = true;
      cur.wrong += 1;
      state.xp += 2;
      state.coins += 2;
    } else if (rating === "fuzzy") {
      cur.level = 1;
      cur.weak = true;
      state.xp += 5;
      state.coins += 3;
    } else {
      cur.level = 3;
      cur.weak = false;
      cur.correct += 1;
      state.xp += 12;
      state.coins += 6;
    }
    cur.lastSeen = Date.now();
    state.words[wordId] = cur;
    if (window.KobunProfile) {
      const d = window.KobunProfile.ensureDailyState(state);
      d.answeredToday += 1;
    }
    const newLv = window.KobunProfile ? window.KobunProfile.getLevelInfo(state.xp).level : 1;
    saveProgress(state);
    return { state, leveledUp: newLv > prevLv ? newLv : 0 };
  }

  function toggleWeak(wordId) {
    const state = loadProgress();
    const cur = state.words[wordId] || { level: 0, correct: 0, wrong: 0, weak: false, lastSeen: 0 };
    cur.weak = !cur.weak;
    state.words[wordId] = cur;
    saveProgress(state);
    return cur.weak;
  }

  function updateBlitzBest(score) {
    const state = loadProgress();
    if (score > state.blitzBest) {
      state.blitzBest = score;
      saveProgress(state);
      return true;
    }
    return false;
  }

  function recordTestScore(testId, correct, total) {
    const state = loadProgress();
    state.testScores = state.testScores || {};
    const pct = total ? Math.round((correct / total) * 100) : 0;
    const prev = state.testScores[testId] || { bestPct: 0, bestCorrect: 0, total, attempts: 0, lastDate: "" };
    prev.attempts += 1;
    prev.lastDate = todayStr();
    if (pct >= prev.bestPct) {
      prev.bestPct = pct;
      prev.bestCorrect = correct;
      prev.total = total;
    }
    state.testScores[testId] = prev;
    saveProgress(state);
    return prev;
  }

  function loadTestOverrides() {
    try {
      return JSON.parse(localStorage.getItem(TEST_MAP_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveTestOverride(testId, wordIds) {
    const map = loadTestOverrides();
    map[testId] = wordIds;
    localStorage.setItem(TEST_MAP_KEY, JSON.stringify(map));
  }

  function resetTestOverride(testId) {
    const map = loadTestOverrides();
    delete map[testId];
    localStorage.setItem(TEST_MAP_KEY, JSON.stringify(map));
  }

  function getWordsForTest(testId) {
    const test = (window.KOBUN_TESTS || []).find((t) => t.id === testId);
    if (!test) return [];
    const all = getMergedWords();
    const ov = loadTestOverrides();
    if (Array.isArray(ov[testId]) && ov[testId].length > 0) {
      const idSet = new Set(ov[testId]);
      return all.filter((w) => idSet.has(w.id));
    }
    return all.filter((w) => w.id >= test.startId && w.id <= test.endId);
  }

  function getRank(xp) {
    if (window.KobunProfile) {
      const info = window.KobunProfile.getLevelInfo(xp);
      return { title: info.title.name, icon: info.title.icon, level: info.level };
    }
    return { title: "入門", icon: "🌱", level: 1 };
  }

  function loadOverrides() {
    try {
      return JSON.parse(localStorage.getItem(CUSTOM_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveOverride(id, patch) {
    const map = loadOverrides();
    map[id] = Object.assign(map[id] || {}, patch);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(map));
  }

  function resetOverrides() {
    localStorage.removeItem(CUSTOM_KEY);
  }

  function resetProgress() {
    localStorage.removeItem(getProgressKey(null));
  }

  function getMergedWords() {
    const overrides = loadOverrides();
    return (window.KOBUN_DATA || []).map((item) => {
      const ov = overrides[item.id];
      return ov ? Object.assign({}, item, ov) : item;
    });
  }

  return {
    loadProgress,
    saveProgress,
    loadProgressForAccount,
    saveProgressForAccount,
    recordAnswer,
    recordSessionComplete,
    setWordRating,
    toggleWeak,
    updateBlitzBest,
    recordTestScore,
    loadTestOverrides,
    saveTestOverride,
    resetTestOverride,
    getWordsForTest,
    getRank,
    loadOverrides,
    saveOverride,
    resetOverrides,
    resetProgress,
    getMergedWords
  };
})();
