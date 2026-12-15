// メール不要アカウント・レベル・番付ランキング・デイリーミッション・おみくじ・実績バッジエンジン
window.KobunProfile = (function () {
  const ACCOUNTS_KEY = "kobun300_accounts_v2";
  const ACTIVE_KEY = "kobun300_active_account_v2";
  const FRIENDS_KEY = "kobun300_friend_ranks_v2";

  const AVATARS = ["🌸", "🦊", "🐱", "🐰", "🦉", "🐉", "🏯", "🎋", "⛩️", "🌙", "🍵", "📜"];

  const GOALS = [
    "毎回の小テストで満点！",
    "共通テスト古文で高得点！",
    "毎日コツコツ20問継続！",
    "全330語コンプリート！"
  ];

  // 平安ライバルNPC（番付表を盛り上げる文豪たち）
  const RIVAL_NPCS = [
    { id: "npc_1",  name: "見習い童",   avatar: "🌱", xp: 180,   blitzBest: 500,  perfectTests: 1,  mastered: 18,  isNpc: true },
    { id: "npc_2",  name: "在原業平",   avatar: "🎋", xp: 520,   blitzBest: 950,  perfectTests: 3,  mastered: 46,  isNpc: true },
    { id: "npc_3",  name: "小野小町",   avatar: "🌸", xp: 980,   blitzBest: 1350, perfectTests: 5,  mastered: 78,  isNpc: true },
    { id: "npc_4",  name: "紀貫之",     avatar: "📜", xp: 1550,  blitzBest: 1800, perfectTests: 8,  mastered: 112, isNpc: true },
    { id: "npc_5",  name: "和泉式部",   avatar: "🌙", xp: 2300,  blitzBest: 2300, perfectTests: 11, mastered: 148, isNpc: true },
    { id: "npc_6",  name: "鴨長明",     avatar: "🍵", xp: 3250,  blitzBest: 2850, perfectTests: 14, mastered: 182, isNpc: true },
    { id: "npc_7",  name: "吉田兼好",   avatar: "🦉", xp: 4500,  blitzBest: 3400, perfectTests: 16, mastered: 215, isNpc: true },
    { id: "npc_8",  name: "安倍晴明",   avatar: "🦊", xp: 6100,  blitzBest: 4100, perfectTests: 19, mastered: 250, isNpc: true },
    { id: "npc_9",  name: "菅原道真",   avatar: "⛩️", xp: 8200,  blitzBest: 4800, perfectTests: 21, mastered: 282, isNpc: true },
    { id: "npc_10", name: "清少納言",   avatar: "🏯", xp: 10800, blitzBest: 5600, perfectTests: 23, mastered: 310, isNpc: true },
    { id: "npc_11", name: "紫式部",     avatar: "🐉", xp: 14500, blitzBest: 6800, perfectTests: 24, mastered: 330, isNpc: true }
  ];

  // 実績バッジ（16種）
  const ACHIEVEMENTS = [
    { id: "first_clear",    icon: "🌱", name: "初陣",           desc: "はじめてゲームを1回クリアする" },
    { id: "combo_5",        icon: "🔥", name: "五連撃",         desc: "5コンボを達成する" },
    { id: "combo_10",       icon: "🌸", name: "桜吹雪の連撃",   desc: "10コンボを達成する" },
    { id: "perfect_quiz",   icon: "💯", name: "一発満点",       desc: "10問以上のクイズで正答率100%を達成" },
    { id: "test_perfect_1", icon: "📝", name: "小テスト満点",   desc: "24回テストのいずれかで満点を取る" },
    { id: "test_perfect_5", icon: "🏅", name: "五冠達成",       desc: "24回テストで5回以上満点を取る" },
    { id: "cloze_3",        icon: "✍️", name: "例文読解師",     desc: "例文穴埋め道場を3回クリアする" },
    { id: "survival_clear", icon: "👹", name: "鬼道場突破",     desc: "総合サバイバル道場をクリアする" },
    { id: "blitz_1500",     icon: "⚡", name: "電光石火",       desc: "60秒タイムアタックで1500点以上" },
    { id: "blitz_3000",     icon: "🌩️", name: "神速の一閃",     desc: "60秒タイムアタックで3000点以上" },
    { id: "master_50",      icon: "📗", name: "読解必修制覇",   desc: "定着済み単語が50語に到達" },
    { id: "master_150",     icon: "📘", name: "入試必修の極み", desc: "定着済み単語が150語に到達" },
    { id: "master_300",     icon: "📙", name: "古文単語300制覇",desc: "定着済み単語が300語に到達" },
    { id: "keigo_master",   icon: "⛩️", name: "敬語マスター",   desc: "最重要敬語30をすべて定着させる" },
    { id: "streak_3",       icon: "📅", name: "三日坊主卒業",   desc: "3日連続で学習する" },
    { id: "level_10",       icon: "👑", name: "平安歌人",       desc: "レベル10に到達する" }
  ];

  // レベル計算（Lv.1〜Lv.99）
  function xpForNextLevel(level) {
    return 80 + (level - 1) * 45;
  }

  function getLevelInfo(totalXp) {
    let lv = 1;
    let rem = Math.max(0, Math.floor(totalXp || 0));
    while (lv < 99) {
      const need = xpForNextLevel(lv);
      if (rem < need) {
        return {
          level: lv,
          currentXp: rem,
          needXp: need,
          pct: Math.round((rem / need) * 100),
          title: getTitleByLevel(lv)
        };
      }
      rem -= need;
      lv += 1;
    }
    return { level: 99, currentXp: 0, needXp: 1, pct: 100, title: getTitleByLevel(99) };
  }

  function getTitleByLevel(lv) {
    if (lv >= 50) return { name: "古文仙人", icon: "🐉" };
    if (lv >= 35) return { name: "関白", icon: "👑" };
    if (lv >= 24) return { name: "大納言", icon: "🏯" };
    if (lv >= 16) return { name: "物語博士", icon: "📜" };
    if (lv >= 10) return { name: "平安歌人", icon: "🎋" };
    if (lv >= 6)  return { name: "中伝", icon: "🌸" };
    if (lv >= 3)  return { name: "見習い書生", icon: "📖" };
    return { name: "入門", icon: "🌱" };
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  // アカウント管理（メール不要・端末内複数アカウント対応）
  function loadAccounts() {
    try {
      const arr = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveAccounts(list) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  }

  function getActiveAccountId() {
    return localStorage.getItem(ACTIVE_KEY) || "";
  }

  function getActiveAccount() {
    const list = loadAccounts();
    const activeId = getActiveAccountId();
    return list.find((a) => a.id === activeId) || list[0] || null;
  }

  function createAccount({ username, name, avatar, goal, passwordHash, cloudSynced }) {
    const list = loadAccounts();
    const cleanUser = String(username || name || "").trim().toLowerCase() || ("user_" + Date.now().toString(36));
    const existing = list.find((a) => a.username === cleanUser);
    if (existing) {
      existing.name = (name || existing.name).trim().slice(0, 14);
      existing.avatar = AVATARS.includes(avatar) ? avatar : existing.avatar;
      existing.goal = (goal || existing.goal).trim().slice(0, 28);
      if (passwordHash) existing.passwordHash = passwordHash;
      if (cloudSynced) existing.cloudSynced = true;
      saveAccounts(list);
      localStorage.setItem(ACTIVE_KEY, existing.id);
      return existing;
    }
    const id = "u_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const acct = {
      id,
      username: cleanUser,
      name: (name || username || "名無しの歌人").trim().slice(0, 14),
      avatar: AVATARS.includes(avatar) ? avatar : AVATARS[0],
      goal: (goal || GOALS[0]).trim().slice(0, 28),
      passwordHash: passwordHash || "",
      cloudSynced: Boolean(cloudSynced),
      createdAt: todayStr()
    };
    list.push(acct);
    saveAccounts(list);
    localStorage.setItem(ACTIVE_KEY, id);
    return acct;
  }

  function findAccountByUsername(username) {
    const u = String(username || "").trim().toLowerCase();
    return loadAccounts().find((a) => (a.username || a.name.toLowerCase()) === u) || null;
  }

  function updateAccount(id, patch) {
    const list = loadAccounts();
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    list[idx] = Object.assign({}, list[idx], patch);
    saveAccounts(list);
    return list[idx];
  }

  function switchAccount(id) {
    const list = loadAccounts();
    if (!list.some((a) => a.id === id)) return false;
    localStorage.setItem(ACTIVE_KEY, id);
    return true;
  }

  function deleteAccount(id) {
    let list = loadAccounts();
    if (list.length <= 1) return false;
    list = list.filter((a) => a.id !== id);
    saveAccounts(list);
    localStorage.removeItem("kobun300_prog_" + id);
    if (getActiveAccountId() === id && list[0]) {
      localStorage.setItem(ACTIVE_KEY, list[0].id);
    }
    return true;
  }

  // デイリーミッション（毎日3クエスト・日付ごとにリセット）
  function ensureDailyState(prog) {
    const today = todayStr();
    if (!prog.daily || prog.daily.date !== today) {
      prog.daily = {
        date: today,
        answeredToday: 0,
        clozeCorrectToday: 0,
        bestComboToday: 0,
        claimedBonus: false,
        omikuji: null // { fortune, bonusXp, wordId }
      };
    }
    return prog.daily;
  }

  function getDailyMissions(prog) {
    const d = ensureDailyState(prog);
    return [
      {
        id: "m_ans",
        title: "今日15問チャレンジしよう",
        current: Math.min(d.answeredToday, 15),
        target: 15,
        reward: 100,
        done: d.answeredToday >= 15
      },
      {
        id: "m_cloze",
        title: "例文穴埋め道場で5問正解",
        current: Math.min(d.clozeCorrectToday, 5),
        target: 5,
        reward: 120,
        done: d.clozeCorrectToday >= 5
      },
      {
        id: "m_combo",
        title: "5コンボ以上を達成しよう",
        current: Math.min(d.bestComboToday, 5),
        target: 5,
        reward: 80,
        done: d.bestComboToday >= 5
      }
    ];
  }

  // 今日の古文おみくじ（1日1回）
  function drawOmikuji(allWords) {
    const prog = window.KobunStorage.loadProgress();
    const d = ensureDailyState(prog);
    if (d.omikuji) return { alreadyDrawn: true, omikuji: d.omikuji };

    const roll = Math.random();
    const fortune =
      roll < 0.25 ? { label: "大吉", bonusXp: 100, msg: "最高の冴え！今日覚えた単語はテストにそのまま出るかも！？" } :
      roll < 0.65 ? { label: "中吉", bonusXp: 70,  msg: "集中力アップの吉日！例文穴埋めにも挑戦してみよう。" } :
                    { label: "吉",   bonusXp: 50,  msg: "千里の道も一歩から。コツコツ積み上げれば必ず伸びる！" };

    const pick = allWords[Math.floor(Math.random() * allWords.length)];
    d.omikuji = {
      label: fortune.label,
      bonusXp: fortune.bonusXp,
      msg: fortune.msg,
      wordId: pick.id
    };

    const prevLv = getLevelInfo(prog.xp).level;
    prog.xp += fortune.bonusXp;
    prog.coins = (typeof prog.coins === "number" ? prog.coins : 150) + fortune.bonusXp;
    const newLv = getLevelInfo(prog.xp).level;
    window.KobunStorage.saveProgress(prog);

    return {
      alreadyDrawn: false,
      omikuji: d.omikuji,
      leveledUp: newLv > prevLv ? newLv : 0
    };
  }

  // 実績解除チェック
  function evaluateAchievements(prog, allWords, extra = {}) {
    prog.badges = prog.badges || [];
    const have = new Set(prog.badges);
    const newlyUnlocked = [];

    const masteredCount = allWords.filter((w) => (prog.words[w.id]?.level || 0) >= 2).length;
    const keigoWords = allWords.filter((w) => w.chapter === 5);
    const keigoMastered = keigoWords.length > 0 && keigoWords.every((w) => (prog.words[w.id]?.level || 0) >= 2);
    const perfectTests = Object.values(prog.testScores || {}).filter((s) => s.bestPct === 100).length;
    const lv = getLevelInfo(prog.xp).level;

    const checks = {
      first_clear: (prog.sessionsCleared || 0) >= 1,
      combo_5: (prog.bestComboAllTime || 0) >= 5 || (extra.maxCombo || 0) >= 5,
      combo_10: (prog.bestComboAllTime || 0) >= 10 || (extra.maxCombo || 0) >= 10,
      perfect_quiz: Boolean(extra.perfectQuiz10),
      test_perfect_1: perfectTests >= 1,
      test_perfect_5: perfectTests >= 5,
      cloze_3: (prog.clozeCleared || 0) >= 3,
      survival_clear: (prog.survivalCleared || 0) >= 1,
      blitz_1500: (prog.blitzBest || 0) >= 1500,
      blitz_3000: (prog.blitzBest || 0) >= 3000,
      master_50: masteredCount >= 50,
      master_150: masteredCount >= 150,
      master_300: masteredCount >= 300,
      keigo_master: keigoMastered,
      streak_3: (prog.streakDays || 0) >= 3,
      level_10: lv >= 10
    };

    for (const ach of ACHIEVEMENTS) {
      if (!have.has(ach.id) && checks[ach.id]) {
        have.add(ach.id);
        prog.badges.push(ach.id);
        newlyUnlocked.push(ach);
      }
    }
    return newlyUnlocked;
  }

  // 友達番付コード（メール・サーバー不要で友達とスコア対戦！）
  function loadFriends() {
    try {
      const arr = JSON.parse(localStorage.getItem(FRIENDS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveFriends(list) {
    localStorage.setItem(FRIENDS_KEY, JSON.stringify(list));
  }

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  function decodeBase64Utf8(b64) {
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function buildMyRankCode(allWords) {
    const acct = getActiveAccount();
    const prog = window.KobunStorage.loadProgress();
    const mastered = allWords.filter((w) => (prog.words[w.id]?.level || 0) >= 2).length;
    const perfectTests = Object.values(prog.testScores || {}).filter((s) => s.bestPct === 100).length;
    const payload = {
      v: 1,
      id: acct ? acct.id : "guest",
      n: acct ? acct.name : "名無しの歌人",
      a: acct ? acct.avatar : "🌸",
      xp: prog.xp || 0,
      bb: prog.blitzBest || 0,
      pt: perfectTests,
      m: mastered
    };
    return "KOTONOHA-RANK-" + encodeBase64Utf8(JSON.stringify(payload));
  }

  function importFriendRankCode(code) {
    const clean = String(code || "").trim();
    let body = "";
    if (clean.startsWith("KOTONOHA-RANK-")) body = clean.slice("KOTONOHA-RANK-".length);
    else if (clean.startsWith("KOTAN-RANK-")) body = clean.slice("KOTAN-RANK-".length);
    else return { ok: false, error: "「KOTONOHA-RANK-」で始まる番付コードを入力してください。" };
    try {
      const data = JSON.parse(decodeBase64Utf8(body));
      if (!data.n || typeof data.xp !== "number") {
        return { ok: false, error: "コードの形式が正しくありません。" };
      }
      const friends = loadFriends();
      const entry = {
        id: "fr_" + (data.id || Date.now()),
        name: String(data.n).slice(0, 14),
        avatar: AVATARS.includes(data.a) ? data.a : "🌸",
        xp: Math.max(0, Math.floor(data.xp)),
        blitzBest: Math.max(0, Math.floor(data.bb || 0)),
        perfectTests: Math.max(0, Math.floor(data.pt || 0)),
        mastered: Math.max(0, Math.floor(data.m || 0)),
        isFriend: true
      };
      const idx = friends.findIndex((f) => f.id === entry.id || f.name === entry.name);
      if (idx >= 0) friends[idx] = entry;
      else friends.push(entry);
      saveFriends(friends);
      return { ok: true, entry };
    } catch {
      return { ok: false, error: "コードを読み込めませんでした。コピー漏れがないか確認してください。" };
    }
  }

  function removeFriend(id) {
    saveFriends(loadFriends().filter((f) => f.id !== id));
  }

  // アカウント引き継ぎコード（スマホ⇔PC間移行用）
  function exportAccountBackup() {
    const acct = getActiveAccount();
    const prog = window.KobunStorage.loadProgress();
    const payload = { v: 2, acct, prog };
    return "KOTONOHA-SAVE-" + encodeBase64Utf8(JSON.stringify(payload));
  }

  function importAccountBackup(code) {
    const clean = String(code || "").trim();
    let body = "";
    if (clean.startsWith("KOTONOHA-SAVE-")) body = clean.slice("KOTONOHA-SAVE-".length);
    else if (clean.startsWith("KOTAN-SAVE-")) body = clean.slice("KOTAN-SAVE-".length);
    else return { ok: false, error: "「KOTONOHA-SAVE-」で始まる引き継ぎコードを入力してください。" };
    try {
      const data = JSON.parse(decodeBase64Utf8(body));
      if (!data.acct || !data.prog) return { ok: false, error: "引き継ぎデータが壊れています。" };
      const created = createAccount({
        name: data.acct.name,
        avatar: data.acct.avatar,
        goal: data.acct.goal
      });
      window.KobunStorage.saveProgressForAccount(created.id, data.prog);
      return { ok: true, account: created };
    } catch {
      return { ok: false, error: "引き継ぎコードを読み込めませんでした。" };
    }
  }

  function getLeaderboard(category, includeNpcs, allWords, cloudRows = null) {
    const active = getActiveAccount();
    let rows = [];

    if (Array.isArray(cloudRows) && cloudRows.length > 0) {
      const selfUsername = active ? (active.username || "").toLowerCase() : "";
      rows = cloudRows.map((c) => ({
        id: "cloud_" + c.username,
        username: c.username,
        name: c.display_name || c.username,
        avatar: c.avatar || "🌸",
        xp: Number(c.xp) || 0,
        blitzBest: Number(c.blitz_best) || 0,
        perfectTests: Number(c.perfect_tests) || 0,
        mastered: Number(c.mastered_count) || 0,
        isSelf: Boolean(selfUsername && c.username === selfUsername),
        isCloud: true
      }));
      if (includeNpcs) rows = rows.concat(RIVAL_NPCS);
    } else {
      const localAccts = loadAccounts().map((a) => {
        const p = window.KobunStorage.loadProgressForAccount(a.id);
        const mastered = allWords.filter((w) => (p.words[w.id]?.level || 0) >= 2).length;
        const perfectTests = Object.values(p.testScores || {}).filter((s) => s.bestPct === 100).length;
        return {
          id: a.id,
          name: a.name,
          avatar: a.avatar,
          xp: p.xp || 0,
          blitzBest: p.blitzBest || 0,
          perfectTests,
          mastered,
          isSelf: active && a.id === active.id,
          isLocal: true
        };
      });
      const friends = loadFriends();
      rows = [
        ...localAccts,
        ...friends,
        ...(includeNpcs ? RIVAL_NPCS : [])
      ];
    }

    const key = category === "blitz" ? "blitzBest" : category === "tests" ? "perfectTests" : "xp";
    rows.sort((a, b) => (b[key] - a[key]) || (b.xp - a.xp));
    return rows.map((r, i) => Object.assign({}, r, {
      rank: i + 1,
      level: getLevelInfo(r.xp).level,
      metricVal: r[key]
    }));
  }

  return {
    AVATARS,
    GOALS,
    ACHIEVEMENTS,
    getLevelInfo,
    getTitleByLevel,
    loadAccounts,
    getActiveAccount,
    getActiveAccountId,
    createAccount,
    findAccountByUsername,
    updateAccount,
    switchAccount,
    deleteAccount,
    ensureDailyState,
    getDailyMissions,
    drawOmikuji,
    evaluateAchievements,
    buildMyRankCode,
    importFriendRankCode,
    removeFriend,
    loadFriends,
    exportAccountBackup,
    importAccountBackup,
    getLeaderboard
  };
})();
