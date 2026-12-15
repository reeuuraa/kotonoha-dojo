// みるみる古文単語道場 300＋敬語30 — メインアプリケーション
(function () {
  const CHAPTERS = [
    { id: 0, badge: "全範囲", name: "全330語コンプリート", range: "1〜300 + 敬語30" },
    { id: 1, badge: "第1章", name: "読解必修語", range: "No.1〜50（50語）" },
    { id: 2, badge: "第2章", name: "入試必修語", range: "No.51〜150（100語）" },
    { id: 3, badge: "第3章", name: "入試重要語", range: "No.151〜250（100語）" },
    { id: 4, badge: "第4章", name: "入試攻略語", range: "No.251〜300（50語）" },
    { id: 5, badge: "敬語", name: "最重要敬語", range: "敬語1〜30（30語）" }
  ];

  const appState = {
    view: "home", // 'home' | 'ranking' | 'profile' | 'wordbook' | 'quiz' | 'cloze' | 'survival' | 'blitz' | 'match' | 'keigo' | 'flashcard' | 'result'
    scopeMode: "test", // 'test' (ページ別24回) | 'chapter' (章別5章)
    selectedTestId: 1,
    selectedChapter: 1,
    questionCount: 10,
    direction: "k2m", // 'k2m' (古文→現代語) | 'm2k' (現代語→古文)
    clozeSubMode: "fill", // 'fill' (空欄に古文単語) | 'context' (傍線部の意味を文脈から選ぶ)
    nepStage: "five", // 'five' (ファイブリーグ) | 'bomber' (ハイパーボンバー) | 'trolley' (トロッコアドベンチャー)
    keigoSubMode: "type", // 'type' (敬語の種類判別) | 'meaning' (現代語訳)
    rankCategory: "xp", // 'xp' | 'blitz' | 'tests'
    rankShowNpc: true,
    cloudRankRows: null,
    cloudRankLoading: false,
    gachaTab: "all", // 'all' | 'theme' | 'effect' | 'decor'
    redSheet: false,
    wbSearch: "",
    wbChapter: 0,
    wbTestId: 0, // 0 = すべて, 1..24 = 第N回ページ範囲
    wbFilter: "all", // 'all' | 'weak' | 'unlearned' | 'mastered'
    session: null
  };

  const root = document.getElementById("appRoot");
  const modalRoot = document.getElementById("modalRoot");
  const toastRoot = document.getElementById("toastRoot");

  function showToast(icon, title, sub, isLevelUp = false) {
    if (!toastRoot) return;
    const el = document.createElement("div");
    el.className = `toast-card ${isLevelUp ? "level-up" : ""}`;
    el.innerHTML = `
      <span style="font-size:1.65rem;line-height:1;">${icon}</span>
      <div>
        <div style="font-weight:800;font-size:0.92rem;">${esc(title)}</div>
        ${sub ? `<div style="font-size:0.78rem;opacity:0.9;">${esc(sub)}</div>` : ""}
      </div>
    `;
    toastRoot.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  function syncTopAccountPill() {
    const acct = window.KobunProfile.getActiveAccount();
    const prog = window.KobunGacha.ensureGachaState(window.KobunStorage.loadProgress());
    const lv = window.KobunProfile.getLevelInfo(prog.xp);
    const avEl = document.getElementById("navAvatar");
    const nmEl = document.getElementById("navName");
    const lvEl = document.getElementById("navLv");
    const cnEl = document.getElementById("navCoins");
    if (avEl) avEl.textContent = acct ? acct.avatar : "🌸";
    if (nmEl) nmEl.textContent = acct ? acct.name : "入門";
    if (lvEl) lvEl.textContent = `Lv.${lv.level}`;
    if (cnEl) cnEl.textContent = prog.coins;
    window.KobunGacha.applyEquippedCosmetics(prog);
  }

  function handleProgressEffects(res) {
    if (!res) return;
    if (res.missionBonus > 0) {
      window.KobunSound.fanfare();
      spawnSakura(18);
      showToast("🎯", "今日のミッション全達成！", `ボーナス +${res.missionBonus} XP ＆ 🪙 +200小判！`, true);
    }
    if (res.unlocked && res.unlocked.length > 0) {
      res.unlocked.forEach((ach) => {
        showToast(ach.icon, `実績解除：${ach.name}`, `${ach.desc}（+50 XP / 🪙+50）`);
      });
    }
    if (res.leveledUp > 0) {
      const t = window.KobunProfile.getTitleByLevel(res.leveledUp);
      window.KobunSound.fanfare();
      spawnSakura(26);
      showToast("🎉", `LEVEL UP! Lv.${res.leveledUp} 到達！`, `新称号：${t.icon} ${t.name}`, true);
    }
    syncTopAccountPill();
  }

  // ユーティリティ
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function formatWordNo(item) {
    return item.chapter === 5 ? `No.${item.id}（敬${item.keigoNum}）` : `No.${item.id}`;
  }

  function getWordsByChapter(chId) {
    const all = window.KobunStorage.getMergedWords();
    if (chId === 0) return all;
    return all.filter((w) => w.chapter === chId);
  }

  function getActiveScope() {
    if (appState.scopeMode === "test") {
      const t = (window.KOBUN_TESTS || []).find((x) => x.id === appState.selectedTestId) || window.KOBUN_TESTS[0];
      const words = window.KobunStorage.getWordsForTest(t.id);
      return {
        isTest: true,
        test: t,
        testId: t.id,
        label: `${t.label}（${t.pages}）`,
        shortName: `${t.label} ${t.pages}`,
        words
      };
    }
    const ch = CHAPTERS.find((c) => c.id === appState.selectedChapter) || CHAPTERS[0];
    return {
      isTest: false,
      test: null,
      testId: null,
      label: `${ch.badge} ${ch.name}`,
      shortName: ch.name,
      words: getWordsByChapter(ch.id)
    };
  }

  function getWeakWords() {
    const all = window.KobunStorage.getMergedWords();
    const prog = window.KobunStorage.loadProgress();
    return all.filter((w) => prog.words[w.id] && prog.words[w.id].weak);
  }

  function spawnSakura(count = 16) {
    if (window.KobunGacha) {
      window.KobunGacha.playEffect(null, count);
      return;
    }
    for (let i = 0; i < count; i++) {
      const p = document.createElement("div");
      p.className = "petal";
      p.style.left = `${Math.random() * 100}vw`;
      p.style.animationDuration = `${2.2 + Math.random() * 2.2}s`;
      p.style.animationDelay = `${Math.random() * 0.45}s`;
      p.style.transform = `scale(${0.7 + Math.random() * 0.7})`;
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 4800);
    }
  }

  function stopTimers() {
    if (appState.session && appState.session.timerId) {
      clearInterval(appState.session.timerId);
      appState.session.timerId = null;
    }
  }

  function setActiveNav(tab) {
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.classList.toggle("active", el.dataset.nav === tab);
    });
  }

  // =========================================================================
  // テーマ・効果音トグル
  // =========================================================================
  function initTopControls() {
    const savedTheme = localStorage.getItem("kobun300_theme") || "light";
    if (savedTheme === "dark") document.documentElement.setAttribute("data-theme", "dark");

    const btnTheme = document.getElementById("btnThemeToggle");
    const syncThemeIcon = () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      btnTheme.textContent = isDark ? "☀️" : "🌙";
    };
    syncThemeIcon();
    btnTheme.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("kobun300_theme", "light");
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("kobun300_theme", "dark");
      }
      syncThemeIcon();
    });

    const btnSound = document.getElementById("btnSoundToggle");
    const syncSoundIcon = () => {
      btnSound.textContent = window.KobunSound.isMuted() ? "🔇" : "🔊";
    };
    syncSoundIcon();
    btnSound.addEventListener("click", () => {
      window.KobunSound.toggleMute();
      syncSoundIcon();
      if (!window.KobunSound.isMuted()) window.KobunSound.flip();
    });

    document.getElementById("btnHomeBrand").addEventListener("click", () => goHome());
    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopTimers();
        const target = btn.dataset.nav;
        if (target === "exam_quick") {
          const scope = getActiveScope();
          startExam(scope.words, scope.label, scope.testId, scope.isTest ? scope.test.pages : "");
          return;
        }
        appState.view = target;
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  function goHome() {
    stopTimers();
    appState.view = "home";
    render();
  }

  // =========================================================================
  // ホーム画面
  // =========================================================================
  function renderHome() {
    setActiveNav("home");
    const all = window.KobunStorage.getMergedWords();
    const prog = window.KobunStorage.loadProgress();
    const rank = window.KobunStorage.getRank(prog.xp);
    const masteredTotal = all.filter((w) => (prog.words[w.id]?.level || 0) >= 2).length;
    const weakList = getWeakWords();

    const tests = window.KOBUN_TESTS || [];
    const scope = getActiveScope();

    const testCardsHtml = tests.map((t) => {
      const words = window.KobunStorage.getWordsForTest(t.id);
      const mastered = words.filter((w) => (prog.words[w.id]?.level || 0) >= 2).length;
      const pct = words.length ? Math.round((mastered / words.length) * 100) : 0;
      const sc = prog.testScores ? prog.testScores[t.id] : null;
      const isSel = appState.selectedTestId === t.id;
      const scoreBadge = sc
        ? `<span class="test-score-pill ${sc.bestPct === 100 ? "perfect" : ""}">${sc.bestPct === 100 ? "満点" : `${sc.bestPct}%`}</span>`
        : "";
      return `
        <button class="test-card ${isSel ? "selected" : ""}" data-select-test="${t.id}" type="button">
          <div class="test-card-top">
            <span class="test-num">${esc(t.label)}</span>
            ${scoreBadge}
          </div>
          <div class="test-pages">${esc(t.pages)}</div>
          <div class="test-sub">
            <span>No.${t.startId}〜${t.endId}（${words.length}語）</span>
            <span>${pct}%</span>
          </div>
          <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
        </button>
      `;
    }).join("");

    const chCardsHtml = CHAPTERS.map((ch) => {
      const words = getWordsByChapter(ch.id);
      const mastered = words.filter((w) => (prog.words[w.id]?.level || 0) >= 2).length;
      const pct = words.length ? Math.round((mastered / words.length) * 100) : 0;
      const isSel = appState.selectedChapter === ch.id;
      return `
        <button class="chapter-card ${isSel ? "selected" : ""}" data-select-ch="${ch.id}" type="button">
          ${pct >= 90 ? `<span class="chapter-hanko">極</span>` : ""}
          <span class="chapter-badge">${esc(ch.badge)}</span>
          <div class="chapter-name">${esc(ch.name)}</div>
          <div class="chapter-meta">
            <span>${esc(ch.range)}</span>
            <strong>${pct}%</strong>
          </div>
          <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
        </button>
      `;
    }).join("");

    const curTestScore = scope.isTest && prog.testScores ? prog.testScores[scope.testId] : null;
    const acct = window.KobunProfile.getActiveAccount();
    const lvInfo = window.KobunProfile.getLevelInfo(prog.xp);
    const missions = window.KobunProfile.getDailyMissions(prog);
    const daily = window.KobunProfile.ensureDailyState(prog);
    const omikujiWord = daily.omikuji ? all.find((w) => w.id === daily.omikuji.wordId) : null;
    const myBoard = window.KobunProfile.getLeaderboard("xp", appState.rankShowNpc, all);
    const myRankEntry = myBoard.find((r) => r.isSelf);

    root.innerHTML = `
      <section class="hero-banner">
        <div>
          <div class="hero-eyebrow">
            ${acct ? esc(acct.avatar) : "🌸"} ${acct ? esc(acct.name) : "名無しの歌人"}
            ・Lv.${lvInfo.level} ${lvInfo.title.icon} ${esc(lvInfo.title.name)}
            ${myRankEntry ? `・番付 ${myRankEntry.rank}位` : ""}
          </div>
          <h1>ことのは道場｜古文単語300＋敬語30 攻略ゲーム</h1>
          <p class="hero-desc">
            ${acct && acct.goal ? `目標：${esc(acct.goal)} ／ ` : ""}全24回の小テスト範囲（p24〜p287）＆5章構成に完全対応！
          </p>
          <div class="hero-level-bar">
            <div class="hero-level-meta">
              <span><strong>Lv.${lvInfo.level}</strong>（総計 ${prog.xp} XP）</span>
              <span>次のレベルまであと <strong>${lvInfo.needXp - lvInfo.currentXp} XP</strong></span>
            </div>
            <div class="hero-xp-track"><div class="hero-xp-fill" style="width:${lvInfo.pct}%"></div></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
            ${acct && !acct.passwordHash
              ? `<button class="btn btn-primary btn-sm" id="btnHomeSetPass" type="button">🔒 パスワードを設定する</button>`
              : `<button class="btn btn-ghost btn-sm" id="btnHomeSetPass" style="color:#1e1b18;" type="button">🔒 パスワード変更</button>`}
            <button class="btn btn-ghost btn-sm" id="btnHomeLogin" style="color:#1e1b18;" type="button">🔑 ログイン／別アカウント</button>
          </div>
        </div>
        <div class="hero-stats">
          <div class="hero-stat-box">
            <div class="hero-stat-val">${masteredTotal}<span style="font-size:0.85rem;opacity:0.75;">/${all.length}</span></div>
            <div class="hero-stat-lbl">定着済み</div>
          </div>
          <div class="hero-stat-box">
            <div class="hero-stat-val">${prog.streakDays}<span style="font-size:0.85rem;">日</span></div>
            <div class="hero-stat-lbl">連続学習</div>
          </div>
          <div class="hero-stat-box">
            <div class="hero-stat-val">${(prog.badges || []).length}<span style="font-size:0.85rem;opacity:0.75;">/${window.KobunProfile.ACHIEVEMENTS.length}</span></div>
            <div class="hero-stat-lbl">実績バッジ</div>
          </div>
        </div>
      </section>

      <section class="daily-row">
        <div class="daily-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="font-family:var(--font-serif);font-size:1.02rem;">🎯 今日のデイリーミッション</strong>
            <span class="tag ${daily.claimedBonus ? "tag-matcha" : "tag-yamabuki"}">${daily.claimedBonus ? "全達成ボーナス獲得済！" : "全達成で +300 XP"}</span>
          </div>
          ${missions.map((m) => `
            <div class="mission-item ${m.done ? "done" : ""}">
              <span>${m.done ? "✅" : "⬜"} ${esc(m.title)}</span>
              <strong>${m.current}/${m.target}</strong>
            </div>
          `).join("")}
        </div>

        <div class="omikuji-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-family:var(--font-serif);font-size:1.02rem;">🎋 今日の古文おみくじ</strong>
            <span class="tag tag-yamabuki">1日1回</span>
          </div>
          ${daily.omikuji && omikujiWord ? `
            <div>
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
                <span class="omikuji-fortune">${esc(daily.omikuji.label)}</span>
                <span style="font-size:0.8rem;font-weight:700;color:var(--matcha);">+${daily.omikuji.bonusXp} XP 獲得済み</span>
              </div>
              <div style="font-size:0.8rem;color:var(--ink-muted);margin-bottom:6px;">${esc(daily.omikuji.msg)}</div>
              <div style="background:var(--surface);border-radius:10px;padding:8px 10px;font-size:0.84rem;border:1px solid var(--border);">
                開運の1語：<strong>${esc(omikujiWord.word)}</strong>（${esc(omikujiWord.meanings[0])}）
              </div>
            </div>
          ` : `
            <p style="margin:0;font-size:0.84rem;color:var(--ink-muted);">
              運勢と「今日の開運古文単語」＆ボーナスXPをゲットしよう！
            </p>
            <button class="btn btn-primary btn-sm" id="btnDrawOmikuji" type="button">🎋 おみくじを引く</button>
          `}
        </div>
      </section>

      <div class="section-head">
        <h2 class="section-title">1. 出題範囲を選ぶ</h2>
        <div class="scope-tabs">
          <button class="scope-tab ${appState.scopeMode === "test" ? "active" : ""}" data-scope="test" type="button">📅 ページ別テスト（全24回）</button>
          <button class="scope-tab ${appState.scopeMode === "chapter" ? "active" : ""}" data-scope="chapter" type="button">📚 章別（全5章）</button>
        </div>
      </div>

      ${appState.scopeMode === "test" ? `
        <div class="selected-test-bar">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="tag tag-shu">選択中のテスト範囲</span>
              <strong style="font-family:var(--font-serif);font-size:1.18rem;">${esc(scope.test.label)}：${esc(scope.test.pages)}</strong>
              <span class="tag tag-ai">No.${scope.test.startId}〜${scope.test.endId}</span>
              <span class="tag">${esc(scope.test.chapterName)}・${scope.words.length}語</span>
              ${curTestScore ? `<span class="tag tag-matcha">最高 ${curTestScore.bestCorrect}/${curTestScore.total}問（${curTestScore.bestPct}%）</span>` : ""}
            </div>
            <div style="font-size:0.82rem;color:var(--ink-muted);">
              収録単語：${esc(scope.words.slice(0, 6).map((w) => w.word).join("・"))}${scope.words.length > 6 ? " ほか" : ""}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="btnStartPaperExam" type="button">📝 本番確認テスト（100点）</button>
            <button class="btn btn-ai btn-sm" id="btnStartMockTest" type="button">🎴 全${scope.words.length}問四択</button>
            <button class="btn btn-ghost btn-sm" id="btnTestRedSheet" type="button">🟥 赤シート</button>
            <button class="btn btn-ghost btn-sm" id="btnEditTestWords" type="button">✏ 範囲調整</button>
          </div>
        </div>
        <div class="test-grid">${testCardsHtml}</div>
      ` : `
        <div class="chapter-grid">${chCardsHtml}</div>
      `}

      <div class="section-head">
        <h2 class="section-title">2. ゲームモードを選んで出陣！</h2>
        <span class="section-sub">選択範囲：<strong>${esc(scope.label)}（${scope.words.length}語）</strong></span>
      </div>

      <div class="option-strip">
        <div class="option-group">
          <label>出題数：</label>
          <div class="seg-group">
            ${[10, 20, 50].map((n) => `
              <button class="seg-btn ${appState.questionCount === n ? "active" : ""}" data-qcount="${n}" type="button">${n}問</button>
            `).join("")}
            <button class="seg-btn ${appState.questionCount === 999 ? "active" : ""}" data-qcount="999" type="button">範囲の全問</button>
          </div>
        </div>
        <div class="option-group">
          <label>出題方向：</label>
          <div class="seg-group">
            <button class="seg-btn ${appState.direction === "k2m" ? "active" : ""}" data-dir="k2m" type="button">古文 → 現代語訳</button>
            <button class="seg-btn ${appState.direction === "m2k" ? "active" : ""}" data-dir="m2k" type="button">現代語訳 → 古文</button>
          </div>
        </div>
      </div>

      <div class="mode-grid">
        <button class="mode-card" style="--mode-accent:#b91c1c;--mode-bg:#fee2e2;" data-start="exam" type="button">
          <div class="mode-icon">📝</div>
          <div class="mode-title">確認テスト実践編（100点満点）</div>
          <p class="mode-desc">学校の本番テスト完全再現！［1］訳語5択マッチ(20点)＋［2］例文［訳］4択(40点)＋［3］例文［訳］記述(40点)で赤ペン採点！</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}・全15問</span><span>テストを受ける →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:var(--shu);--mode-bg:var(--shu-light);" data-start="quiz" type="button">
          <div class="mode-icon">🎴</div>
          <div class="mode-title">かるた四択道場</div>
          <p class="mode-desc">テンポよく四択に答えてコンボを狙おう！解答ごとに「イメージの核・覚え方・例文」で確実に定着。</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}・${appState.questionCount === 999 ? `全${scope.words.length}問` : `${Math.min(appState.questionCount, scope.words.length)}問`}</span><span>挑戦する →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:#b85a2b;--mode-bg:#fcefe7;" data-start="cloze" type="button">
          <div class="mode-icon">✍️</div>
          <div class="mode-title">例文穴埋め道場</div>
          <p class="mode-desc">実際の古文例文を使った実践問題！「空欄に古文単語を入れる」と「傍線部の意味を文脈から当てる」の2モード搭載。</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}・${appState.questionCount === 999 ? `全${scope.words.length}問` : `${Math.min(appState.questionCount, scope.words.length)}問`}</span><span>実践する →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:var(--yamabuki);--mode-bg:var(--yamabuki-light);" data-start="blitz" type="button">
          <div class="mode-icon">⚡</div>
          <div class="mode-title">一閃！60秒タイムアタック</div>
          <p class="mode-desc">制限時間60秒で何語撃破できるか勝負！連続正解でフィーバー倍率（最大×3）が発動。</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}</span><span>出陣する →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:var(--matcha);--mode-bg:var(--matcha-light);" data-start="match" type="button">
          <div class="mode-icon">🃏</div>
          <div class="mode-title">かるたペア結び</div>
          <p class="mode-desc">並んだ12枚の札から「古文単語」と「現代語訳」のペアを素早く見つけ出す視覚トレーニング！</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}</span><span>遊んで覚える →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:var(--fuji);--mode-bg:var(--fuji-light);" data-start="keigo" type="button">
          <div class="mode-icon">⛩️</div>
          <div class="mode-title">敬語30 マスター道場</div>
          <p class="mode-desc">入試で最も差がつく最重要敬語30（第23・24回 p266〜p287）を特訓！「尊敬・謙譲・丁寧」を完全攻略。</p>
          <div class="mode-footer"><span>${scope.isTest && scope.test.chapter === 5 ? esc(scope.shortName) : "敬語30専用モード"}</span><span>特訓する →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:var(--ai);--mode-bg:var(--ai-light);" data-start="flashcard" type="button">
          <div class="mode-icon">📖</div>
          <div class="mode-title">めくり暗記帳</div>
          <p class="mode-desc">カードをめくって「完璧／あやふや／まだ」で自己採点。テスト直前のスキマ総復習にぴったり！</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}（${scope.words.length}枚）</span><span>めくる →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:#1d4ed8;--mode-bg:#e0e7ff;" data-start="nepleague" type="button">
          <div class="mode-icon">📺</div>
          <div class="mode-title">ネプリーグ道場（3大ステージ）</div>
          <p class="mode-desc">人気テレビ番組風！🚂ファイブリーグ（1文字ずつ完成）・💣ハイパーボンバー（爆弾解除）・🛒トロッコアドベンチャー（究極の2択5連突破）！</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}・3ステージ</span><span>収録開始 →</span></div>
        </button>

        <button class="mode-card" style="--mode-accent:#8b1e3f;--mode-bg:#fae8ee;" data-start="survival" type="button">
          <div class="mode-icon">👹</div>
          <div class="mode-title">総合サバイバル道場</div>
          <p class="mode-desc">ライフ3（❤️❤️❤️）の本番模擬バトル！四択・例文穴埋め・傍線部読解・敬語がランダムMIXで出題。突破で+150 XP！</p>
          <div class="mode-footer"><span>${esc(scope.shortName)}・ライフ3</span><span>挑む →</span></div>
        </button>
      </div>

      ${weakList.length > 0 ? `
        <div class="weak-banner">
          <div>
            <strong>🔥 苦手単語が ${weakList.length} 語登録されています</strong>
            <div style="font-size:0.82rem;color:var(--ink-muted);">間違えた単語や「まだ・あやふや」の単語だけを集中特訓できます。</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="btnWeakQuiz" type="button">苦手だけ四択特訓</button>
            <button class="btn btn-ai btn-sm" id="btnWeakCloze" type="button">苦手だけ例文穴埋め</button>
            <button class="btn btn-ghost btn-sm" id="btnWeakFlash" type="button">苦手めくり帳</button>
          </div>
        </div>
      ` : ""}

      <div class="notice-foot">
        ※ことのは道場は、高校古文・大学入試の重要単語300語＋敬語30語を5章・全24回の学習範囲で効率よく覚えるためのオリジナルWeb学習ゲームです。
        お手元のテキストの並び順に合わせて「✏ 範囲調整」や「単語帳」から各単語の訳・メモを自由に編集することもできます。
      </div>
    `;

    const btnHomeSetPass = document.getElementById("btnHomeSetPass");
    if (btnHomeSetPass) {
      btnHomeSetPass.addEventListener("click", () => {
        if (acct) openPasswordModal(acct);
        else openAccountModal(null, false, "register");
      });
    }
    const btnHomeLogin = document.getElementById("btnHomeLogin");
    if (btnHomeLogin) {
      btnHomeLogin.addEventListener("click", () => openAccountModal(null, false, "login"));
    }

    const btnOmikuji = document.getElementById("btnDrawOmikuji");
    if (btnOmikuji) {
      btnOmikuji.addEventListener("click", () => {
        const r = window.KobunProfile.drawOmikuji(all);
        window.KobunSound.fanfare();
        spawnSakura(16);
        showToast("🎋", `今日の運勢：${r.omikuji.label}！`, `+${r.omikuji.bonusXp} XP ＆ 🪙 +${r.omikuji.bonusXp}小判！`, true);
        if (r.leveledUp) handleProgressEffects({ leveledUp: r.leveledUp });
        else syncTopAccountPill();
        renderHome();
      });
    }

    root.querySelectorAll("[data-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.scopeMode = btn.dataset.scope;
        renderHome();
      });
    });

    root.querySelectorAll("[data-select-test]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.selectedTestId = Number(btn.dataset.selectTest);
        renderHome();
      });
    });

    root.querySelectorAll("[data-select-ch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.selectedChapter = Number(btn.dataset.selectCh);
        renderHome();
      });
    });

    root.querySelectorAll("[data-qcount]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.questionCount = Number(btn.dataset.qcount);
        renderHome();
      });
    });

    root.querySelectorAll("[data-dir]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.direction = btn.dataset.dir;
        renderHome();
      });
    });

    const btnPaperExam = document.getElementById("btnStartPaperExam");
    if (btnPaperExam) {
      btnPaperExam.addEventListener("click", () => {
        startExam(scope.words, scope.label, scope.testId, scope.isTest ? scope.test.pages : "");
      });
    }
    const btnMock = document.getElementById("btnStartMockTest");
    if (btnMock) {
      btnMock.addEventListener("click", () => {
        startQuiz(scope.words, `🎴 ${scope.label} 全問四択`, scope.words.length, scope.testId);
      });
    }
    const btnTestRed = document.getElementById("btnTestRedSheet");
    if (btnTestRed) {
      btnTestRed.addEventListener("click", () => {
        appState.wbTestId = scope.testId;
        appState.wbChapter = 0;
        appState.redSheet = true;
        appState.view = "wordbook";
        render();
      });
    }
    const btnEditTest = document.getElementById("btnEditTestWords");
    if (btnEditTest) {
      btnEditTest.addEventListener("click", () => openTestRangeModal(scope.testId));
    }

    root.querySelectorAll("[data-start]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.start;
        if (mode === "exam") startExam(scope.words, scope.label, scope.testId, scope.isTest ? scope.test.pages : "");
        else if (mode === "quiz") startQuiz(scope.words, scope.label, appState.questionCount === 999 ? scope.words.length : null, scope.testId);
        else if (mode === "cloze") startCloze(scope.words, scope.label, appState.clozeSubMode, appState.questionCount === 999 ? scope.words.length : null, scope.testId);
        else if (mode === "blitz") startBlitz(scope.words, scope.label);
        else if (mode === "match") startMatch(scope.words, scope.label);
        else if (mode === "keigo") {
          if (scope.isTest && scope.test.chapter === 5) {
            startKeigoMode(appState.keigoSubMode, scope.words, scope.testId);
          } else {
            startKeigoMode();
          }
        }
        else if (mode === "flashcard") startFlashcard(scope.words, scope.label);
        else if (mode === "nepleague") startNepLeague(scope.words, scope.label, appState.nepStage);
        else if (mode === "survival") startSurvival(scope.words, scope.label, scope.testId);
      });
    });

    const btnWeakQuiz = document.getElementById("btnWeakQuiz");
    if (btnWeakQuiz) {
      btnWeakQuiz.addEventListener("click", () => startQuiz(weakList, "🔥 苦手集中特訓"));
    }
    const btnWeakCloze = document.getElementById("btnWeakCloze");
    if (btnWeakCloze) {
      btnWeakCloze.addEventListener("click", () => startCloze(weakList, "🔥 苦手例文穴埋め", appState.clozeSubMode));
    }
    const btnWeakFlash = document.getElementById("btnWeakFlash");
    if (btnWeakFlash) {
      btnWeakFlash.addEventListener("click", () => startFlashcard(weakList, "🔥 苦手めくり帳"));
    }
  }

  // =========================================================================
  // 賢い選択肢生成（同じ品詞・同じ章を優先して教育的なダミー選択肢を作る）
  // =========================================================================
  function buildChoices(target, pool, allWords, direction) {
    const labelOf = (w) => (direction === "k2m" ? w.meanings.join(" ／ ") : w.word);
    const targetLabel = labelOf(target);

    const samePos = pool.filter((w) => w.id !== target.id && w.word !== target.word && w.pos.split("・")[0] === target.pos.split("・")[0]);
    const otherPool = pool.filter((w) => w.id !== target.id && w.word !== target.word);
    const fallback = allWords.filter((w) => w.id !== target.id && w.word !== target.word);

    const picked = [target];
    const usedLabels = new Set([targetLabel]);

    for (const source of [shuffle(samePos), shuffle(otherPool), shuffle(fallback)]) {
      for (const cand of source) {
        if (picked.length >= 4) break;
        const lbl = labelOf(cand);
        if (!usedLabels.has(lbl)) {
          usedLabels.add(lbl);
          picked.push(cand);
        }
      }
      if (picked.length >= 4) break;
    }

    return shuffle(picked).map((w) => ({
      wordId: w.id,
      text: labelOf(w),
      sub: direction === "m2k" && w.kanji ? `（${w.kanji}）` : "",
      isCorrect: w.id === target.id
    }));
  }

  // =========================================================================
  // モード1：かるた四択道場
  // =========================================================================
  function startQuiz(pool, label, forceCount = null, testId = null) {
    stopTimers();
    const all = window.KobunStorage.getMergedWords();
    const count = forceCount ? Math.min(forceCount, pool.length) : Math.min(appState.questionCount, pool.length);
    const questions = shuffle(pool).slice(0, count);

    appState.session = {
      mode: "quiz",
      testId,
      label,
      pool,
      all,
      direction: appState.direction,
      questions,
      index: 0,
      score: 0,
      correctCount: 0,
      combo: 0,
      maxCombo: 0,
      answered: false,
      selectedIdx: -1,
      missed: [],
      choices: buildChoices(questions[0], pool, all, appState.direction)
    };
    appState.view = "quiz";
    render();
  }

  function renderQuiz() {
    setActiveNav("");
    const s = appState.session;
    const q = s.questions[s.index];
    const pct = Math.round(((s.index + (s.answered ? 1 : 0)) / s.questions.length) * 100);
    const prog = window.KobunStorage.loadProgress();
    const isWeak = Boolean(prog.words[q.id]?.weak);

    const promptMain = s.direction === "k2m" ? q.word : q.meanings.join(" ／ ");
    const promptKanji = s.direction === "k2m" && q.kanji ? `【${q.kanji}】` : "";
    const promptSub = s.direction === "k2m" ? "この古文単語の正しい意味を選ぼう" : "この意味にあてはまる古文単語を選ぼう";

    root.innerHTML = `
      <div class="game-shell">
        <div class="game-hud">
          <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← 道場へ戻る</button>
          <div class="hud-pills">
            <span class="hud-pill">🎴 ${esc(s.label)}</span>
            <span class="hud-pill">${s.index + 1} / ${s.questions.length}問</span>
            <span class="hud-pill ${s.combo >= 3 ? "combo-hot" : ""}">🔥 ${s.combo}コンボ</span>
            <span class="hud-pill">⭐ ${s.score}点</span>
          </div>
        </div>

        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>

        <div class="karuta-stage">
          <div class="karuta-meta">
            <span class="tag tag-ai">${esc(formatWordNo(q))}</span>
            <span class="tag">${esc(q.pos)}</span>
            ${q.keigoType ? `<span class="tag tag-fuji">敬語</span>` : ""}
            ${isWeak ? `<span class="tag tag-shu">苦手マーク</span>` : ""}
          </div>
          <div class="karuta-word" style="${s.direction === "m2k" ? "font-size:clamp(1.3rem,3vw,1.9rem);" : ""}">${esc(promptMain)}</div>
          ${promptKanji ? `<div class="karuta-kanji">${esc(promptKanji)}</div>` : ""}
          <div class="karuta-prompt">${esc(promptSub)}</div>
        </div>

        <div class="choices-grid">
          ${s.choices.map((c, idx) => {
            let cls = "";
            if (s.answered) {
              if (c.isCorrect) cls = "correct";
              else if (idx === s.selectedIdx) cls = "wrong";
            }
            return `
              <button class="choice-card ${cls}" data-choice="${idx}" ${s.answered ? "disabled" : ""} type="button">
                <span class="choice-key">${idx + 1}</span>
                <span>${esc(c.text)}${c.sub ? `<span style="opacity:0.7;font-size:0.85em;">${esc(c.sub)}</span>` : ""}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${s.answered ? renderFeedbackHtml(q, s.choices[s.selectedIdx]?.isCorrect, isWeak, s.index + 1 < s.questions.length) : ""}
      </div>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    root.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizAnswer(Number(btn.dataset.choice)));
    });
    bindFeedbackButtons(q, () => nextQuizQuestion());
  }

  function renderFeedbackHtml(q, isCorrect, isWeak, hasNext) {
    return `
      <div class="feedback-card ${isCorrect ? "is-correct" : "is-wrong"}">
        <div class="feedback-header">
          <div class="feedback-verdict ${isCorrect ? "ok" : "ng"}">
            ${isCorrect ? "◎ 正解！お見事！" : "✕ 惜しい！ここで覚えよう"}
          </div>
          <button class="btn btn-ghost btn-sm" id="btnToggleWeak" type="button">
            ${isWeak ? "★ 苦手登録中" : "☆ 苦手に入れる"}
          </button>
        </div>

        <div style="margin-bottom:10px;font-size:0.95rem;">
          <strong style="font-family:var(--font-serif);font-size:1.15rem;">${esc(q.word)}</strong>
          ${q.kanji ? `<span style="color:var(--ink-muted);">【${esc(q.kanji)}】</span>` : ""}
          ：<strong>${esc(q.meanings.join(" ／ "))}</strong>
        </div>

        <div class="kp-grid">
          <div class="kp-box"><span class="kp-label kp-key">イメージの核</span>${esc(q.core)}</div>
          <div class="kp-box"><span class="kp-label kp-point">覚え方ヒント</span>${esc(q.tip)}</div>
          ${q.keigoType ? `<div class="kp-box"><span class="kp-label kp-keigo">${esc(q.keigoType)}</span>敬意の対象：${esc(q.target)}</div>` : ""}
          <div class="kp-box"><span class="kp-label kp-ex">例文</span>「${esc(q.example.kobun)}」→ ${esc(q.example.modern)}</div>
        </div>

        <div class="feedback-actions">
          <span style="font-size:0.78rem;color:var(--ink-faint);">Enter / Space で次へ</span>
          <button class="btn btn-primary" id="btnNextQ" type="button">
            ${hasNext ? "次の問題へ →" : "結果を見る 🏯"}
          </button>
        </div>
      </div>
    `;
  }

  function bindFeedbackButtons(q, onNext) {
    const btnNext = document.getElementById("btnNextQ");
    if (btnNext) btnNext.addEventListener("click", onNext);
    const btnWeak = document.getElementById("btnToggleWeak");
    if (btnWeak) {
      btnWeak.addEventListener("click", () => {
        const nowWeak = window.KobunStorage.toggleWeak(q.id);
        btnWeak.textContent = nowWeak ? "★ 苦手登録中" : "☆ 苦手に入れる";
      });
    }
  }

  function handleQuizAnswer(choiceIdx) {
    const s = appState.session;
    if (!s || s.answered) return;
    s.answered = true;
    s.selectedIdx = choiceIdx;
    const q = s.questions[s.index];
    const ok = Boolean(s.choices[choiceIdx]?.isCorrect);

    if (ok) {
      s.correctCount += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.score += 100 + Math.min(s.combo - 1, 10) * 15;
      window.KobunSound.correct(s.combo);
      if (s.combo > 0 && s.combo % 5 === 0) spawnSakura(14);
    } else {
      s.combo = 0;
      s.missed.push(q);
      if (s.mode === "survival") s.lives -= 1;
      window.KobunSound.wrong();
    }
    const res = window.KobunStorage.recordAnswer(q.id, ok, ok ? 14 : 2, {
      mode: s.mode === "survival" && (s.curKind === "fill" || s.curKind === "context") ? "cloze" : s.mode,
      combo: s.combo
    });
    handleProgressEffects(res);
    render();
  }

  function nextQuizQuestion() {
    const s = appState.session;
    if (s.index + 1 >= s.questions.length) {
      showResult();
      return;
    }
    s.index += 1;
    s.answered = false;
    s.selectedIdx = -1;
    s.choices = buildChoices(s.questions[s.index], s.pool, s.all, s.direction);
    render();
  }

  // =========================================================================
  // モード1B：例文穴埋め＆傍線部読解道場
  // =========================================================================
  const CLOZE_SPECIAL = {
    47: "え見えず",
    48: "な語りそ",
    49: "さらに",
    138: "つゆ",
    139: "よも",
    220: "とみの",
    231: "ひがごと",
    246: "ゆめ",
    247: "をさをさ",
    250: "けしからぬ",
    286: "おほかた",
    293: "かずならぬ",
    297: "ひとやりならぬ",
    300: "あへず"
  };

  const KANA_ROWS = {
    "く": "[かきくけこ]",
    "ぐ": "[がぎぐげご]",
    "す": "[さしすせそ]",
    "ず": "(?:ざ|じ|ず|ぜ|ぞ|ぬ|ね)",
    "つ": "[たちつてと]",
    "づ": "[だぢづでど]",
    "ぬ": "[なにぬねの]",
    "ふ": "[はひふへほ]",
    "ぶ": "[ばびぶべぼ]",
    "む": "[まみむめも]",
    "ゆ": "[やいゆえよ]",
    "る": "[らりるれろ]",
    "し": "(?:し(?:き|く|けれ|かる|かり|から)?|く|き|けれ|かる|かり|から|う)",
    "り": "(?:ら|り|る|れ|に|なる|なれ|なら)"
  };

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function extractClozeSpan(item) {
    const kobun = item.example?.kobun || "";
    let matchText = null;

    if (CLOZE_SPECIAL[item.id] && kobun.includes(CLOZE_SPECIAL[item.id])) {
      matchText = CLOZE_SPECIAL[item.id];
    }

    if (!matchText) {
      const cleaned = item.word.replace(/〔[^〕]+〕/g, "").replace(/～.*/g, "");
      const parts = cleaned.split("・").map((s) => s.trim()).filter(Boolean);
      for (const p of parts) {
        if (p.endsWith("なり") && p.length >= 3) {
          const rx = new RegExp(escapeRegex(p.slice(0, -2)) + "(?:なら|なり|に|なる|なれ)");
          const m = kobun.match(rx);
          if (m) { matchText = m[0]; break; }
        }
        if (kobun.includes(p)) {
          // 形容詞の連体形・連用形（例：うつくし→うつくしき）も丸ごと取る
          if (p.endsWith("し")) {
            const rxAdj = new RegExp(escapeRegex(p.slice(0, -1)) + KANA_ROWS["し"]);
            const ma = kobun.match(rxAdj);
            if (ma) { matchText = ma[0]; break; }
          }
          matchText = p;
          break;
        }
        const last = p.slice(-1);
        const stem = p.slice(0, -1);
        if (KANA_ROWS[last] && stem.length >= 1) {
          const rx = new RegExp(escapeRegex(stem) + KANA_ROWS[last]);
          const m = kobun.match(rx);
          if (m) { matchText = m[0]; break; }
        }
        if (p.length === 2 && last === "る" && kobun.includes(stem)) {
          matchText = stem;
          break;
        }
      }
    }

    if (!matchText) {
      return { before: kobun, target: item.word, after: "", found: false };
    }
    const idx = kobun.indexOf(matchText);
    return {
      before: kobun.slice(0, idx),
      target: matchText,
      after: kobun.slice(idx + matchText.length),
      found: true
    };
  }

  function startCloze(pool, label, subMode = appState.clozeSubMode, forceCount = null, testId = null) {
    stopTimers();
    appState.clozeSubMode = subMode;
    const all = window.KobunStorage.getMergedWords();
    const count = forceCount ? Math.min(forceCount, pool.length) : Math.min(appState.questionCount, pool.length);
    const questions = shuffle(pool).slice(0, count);
    const dir = subMode === "fill" ? "m2k" : "k2m";

    appState.session = {
      mode: "cloze",
      subMode,
      testId,
      label,
      pool,
      all,
      direction: dir,
      questions,
      index: 0,
      score: 0,
      correctCount: 0,
      combo: 0,
      maxCombo: 0,
      answered: false,
      selectedIdx: -1,
      missed: [],
      choices: buildChoices(questions[0], pool, all, dir)
    };
    appState.view = "cloze";
    render();
  }

  function renderCloze() {
    setActiveNav("");
    const s = appState.session;
    const q = s.questions[s.index];
    const span = extractClozeSpan(q);
    const pct = Math.round(((s.index + (s.answered ? 1 : 0)) / s.questions.length) * 100);
    const prog = window.KobunStorage.loadProgress();
    const isWeak = Boolean(prog.words[q.id]?.weak);
    const wasCorrect = s.answered && Boolean(s.choices[s.selectedIdx]?.isCorrect);

    let sentenceHtml = "";
    if (s.subMode === "fill") {
      const blankContent = s.answered ? esc(span.target) : "　？　";
      const blankCls = s.answered ? (wasCorrect ? "filled-ok" : "filled-ng") : "";
      sentenceHtml = span.found
        ? `${esc(span.before)}<span class="cloze-blank ${blankCls}">${blankContent}</span>${esc(span.after)}`
        : `${esc(q.example.kobun)} <span class="cloze-blank ${blankCls}">${blankContent}</span>`;
    } else {
      sentenceHtml = span.found
        ? `${esc(span.before)}<span class="cloze-underline">${esc(span.target)}</span>${esc(span.after)}`
        : esc(q.example.kobun);
    }

    root.innerHTML = `
      <div class="game-shell">
        <div class="game-hud">
          <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← 道場へ戻る</button>
          <div class="seg-group">
            <button class="seg-btn ${s.subMode === "fill" ? "active" : ""}" data-csub="fill" type="button">空欄に古文単語</button>
            <button class="seg-btn ${s.subMode === "context" ? "active" : ""}" data-csub="context" type="button">傍線部の意味を当てる</button>
          </div>
          <div class="hud-pills">
            <span class="hud-pill">${s.index + 1} / ${s.questions.length}問</span>
            <span class="hud-pill ${s.combo >= 3 ? "combo-hot" : ""}">🔥 ${s.combo}コンボ</span>
            <span class="hud-pill">⭐ ${s.score}点</span>
          </div>
        </div>

        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>

        <div class="karuta-stage">
          <div class="karuta-meta">
            <span class="tag tag-yamabuki">✍️ 例文実践</span>
            <span class="tag tag-ai">${esc(formatWordNo(q))}</span>
            <span class="tag">${esc(q.pos)}</span>
            ${q.keigoType ? `<span class="tag tag-fuji">敬語</span>` : ""}
          </div>

          <div class="cloze-sentence">${sentenceHtml}</div>

          ${s.subMode === "fill" ? `
            <div class="cloze-modern-box">現代語訳：${esc(q.example.modern)}</div>
            <div class="karuta-prompt">空欄に入る古文単語を選ぼう（活用前の見出し語）</div>
          ` : `
            ${s.answered ? `<div class="cloze-modern-box">現代語訳：${esc(q.example.modern)}</div>` : ""}
            <div class="karuta-prompt">例文の文脈から、傍線部の古文単語の意味を選ぼう！</div>
          `}
        </div>

        <div class="choices-grid">
          ${s.choices.map((c, idx) => {
            let cls = "";
            if (s.answered) {
              if (c.isCorrect) cls = "correct";
              else if (idx === s.selectedIdx) cls = "wrong";
            }
            return `
              <button class="choice-card ${cls}" data-choice="${idx}" ${s.answered ? "disabled" : ""} type="button">
                <span class="choice-key">${idx + 1}</span>
                <span>${esc(c.text)}${c.sub ? `<span style="opacity:0.7;font-size:0.85em;">${esc(c.sub)}</span>` : ""}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${s.answered ? renderFeedbackHtml(q, wasCorrect, isWeak, s.index + 1 < s.questions.length) : ""}
      </div>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    root.querySelectorAll("[data-csub]").forEach((btn) => {
      btn.addEventListener("click", () => startCloze(s.pool, s.label, btn.dataset.csub, s.questions.length, s.testId));
    });
    root.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizAnswer(Number(btn.dataset.choice)));
    });
    bindFeedbackButtons(q, () => nextQuizQuestion());
  }

  // =========================================================================
  // モード2：一閃！60秒タイムアタック
  // =========================================================================
  function startBlitz(pool, label) {
    stopTimers();
    const all = window.KobunStorage.getMergedWords();
    const deck = shuffle(pool);
    const first = deck[0];

    appState.session = {
      mode: "blitz",
      label,
      pool,
      all,
      deck,
      deckIdx: 0,
      current: first,
      choices: buildChoices(first, pool, all, appState.direction),
      timeLeft: 60,
      score: 0,
      correctCount: 0,
      totalTried: 0,
      combo: 0,
      maxCombo: 0,
      missed: [],
      lastFlash: null, // { ok, text }
      timerId: null
    };

    appState.session.timerId = setInterval(() => {
      if (!appState.session || appState.view !== "blitz") return;
      appState.session.timeLeft -= 1;
      const tEl = document.getElementById("blitzTimerVal");
      if (tEl) {
        tEl.textContent = `${appState.session.timeLeft}秒`;
        const pill = tEl.closest(".hud-pill");
        if (pill) pill.classList.toggle("timer-warn", appState.session.timeLeft <= 10);
      }
      if (appState.session.timeLeft <= 0) {
        stopTimers();
        const isRecord = window.KobunStorage.updateBlitzBest(appState.session.score);
        appState.session.isNewRecord = isRecord;
        showResult();
      }
    }, 1000);

    appState.view = "blitz";
    render();
  }

  function renderBlitz() {
    setActiveNav("");
    const s = appState.session;
    const q = s.current;
    const mult = s.combo >= 10 ? 3 : s.combo >= 5 ? 2 : 1;
    const promptMain = appState.direction === "k2m" ? q.word : q.meanings.join(" ／ ");
    const promptKanji = appState.direction === "k2m" && q.kanji ? `【${q.kanji}】` : "";

    root.innerHTML = `
      <div class="game-shell">
        <div class="game-hud">
          <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← 中断して戻る</button>
          <div class="hud-pills">
            <span class="hud-pill ${s.timeLeft <= 10 ? "timer-warn" : ""}">⏱ <span id="blitzTimerVal">${s.timeLeft}秒</span></span>
            <span class="hud-pill ${s.combo >= 5 ? "combo-hot" : ""}">🔥 ${s.combo}コンボ（×${mult}）</span>
            <span class="hud-pill">⚡ ${s.score}点</span>
          </div>
        </div>

        <div class="karuta-stage">
          <div class="karuta-meta">
            <span class="tag tag-yamabuki">一閃タイムアタック</span>
            <span class="tag">${esc(q.pos)}</span>
            ${mult >= 2 ? `<span class="tag tag-shu">🌸 FEVER ×${mult}</span>` : ""}
          </div>
          <div class="karuta-word" style="${appState.direction === "m2k" ? "font-size:clamp(1.3rem,3vw,1.9rem);" : ""}">${esc(promptMain)}</div>
          ${promptKanji ? `<div class="karuta-kanji">${esc(promptKanji)}</div>` : ""}
          ${s.lastFlash ? `<div style="margin-top:8px;font-weight:700;color:${s.lastFlash.ok ? "var(--matcha)" : "var(--shu)"};">${esc(s.lastFlash.text)}</div>` : `<div class="karuta-prompt">素早く選べ！（キー 1〜4 対応）</div>`}
        </div>

        <div class="choices-grid">
          ${s.choices.map((c, idx) => `
            <button class="choice-card" data-blitz-choice="${idx}" type="button">
              <span class="choice-key">${idx + 1}</span>
              <span>${esc(c.text)}${c.sub ? `<span style="opacity:0.7;font-size:0.85em;">${esc(c.sub)}</span>` : ""}</span>
            </button>
          `).join("")}
        </div>
      </div>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    root.querySelectorAll("[data-blitz-choice]").forEach((btn) => {
      btn.addEventListener("click", () => handleBlitzAnswer(Number(btn.dataset.blitzChoice)));
    });
  }

  function handleBlitzAnswer(choiceIdx) {
    const s = appState.session;
    if (!s || appState.view !== "blitz") return;
    const q = s.current;
    const ok = Boolean(s.choices[choiceIdx]?.isCorrect);
    s.totalTried += 1;

    if (ok) {
      s.correctCount += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      const mult = s.combo >= 10 ? 3 : s.combo >= 5 ? 2 : 1;
      const pts = 100 * mult;
      s.score += pts;
      s.lastFlash = { ok: true, text: `◎ +${pts}点！（${q.word}＝${q.meanings[0]}）` };
      window.KobunSound.correct(s.combo);
      if (s.combo === 5 || s.combo === 10 || s.combo === 15) spawnSakura(16);
    } else {
      s.combo = 0;
      if (!s.missed.find((m) => m.id === q.id)) s.missed.push(q);
      s.lastFlash = { ok: false, text: `✕ 正解は「${q.word}＝${q.meanings[0]}」` };
      window.KobunSound.wrong();
    }
    const res = window.KobunStorage.recordAnswer(q.id, ok, ok ? 8 : 2, { mode: "blitz", combo: s.combo });
    handleProgressEffects(res);

    s.deckIdx += 1;
    if (s.deckIdx >= s.deck.length) {
      s.deck = shuffle(s.pool);
      s.deckIdx = 0;
    }
    s.current = s.deck[s.deckIdx];
    s.choices = buildChoices(s.current, s.pool, s.all, appState.direction);
    renderBlitz();
  }

  // =========================================================================
  // モード3：かるたペア結び（神経衰弱・マッチゲーム）
  // =========================================================================
  function startMatch(pool, label) {
    stopTimers();
    const totalRounds = Math.min(3, Math.max(1, Math.floor(pool.length / 6)));
    const selected = shuffle(pool).slice(0, totalRounds * 6);

    appState.session = {
      mode: "match",
      label,
      pool,
      selectedWords: selected,
      round: 0,
      totalRounds,
      tiles: [],
      pickedIdx: null,
      wrongPair: null,
      matchedCount: 0,
      mistakes: 0,
      correctCount: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      missed: [],
      startTime: Date.now()
    };

    setupMatchRound();
    appState.view = "match";
    render();
  }

  function setupMatchRound() {
    const s = appState.session;
    const chunk = s.selectedWords.slice(s.round * 6, s.round * 6 + 6);
    const tiles = [];
    chunk.forEach((w) => {
      tiles.push({ pairId: w.id, type: "word", text: w.word, sub: w.kanji ? `【${w.kanji}】` : "", wordObj: w, matched: false });
      tiles.push({ pairId: w.id, type: "meaning", text: w.meanings[0], sub: w.meanings[1] ? `／${w.meanings[1]}` : "", wordObj: w, matched: false });
    });
    s.tiles = shuffle(tiles);
    s.pickedIdx = null;
    s.wrongPair = null;
    s.matchedCount = 0;
  }

  function renderMatch() {
    setActiveNav("");
    const s = appState.session;

    root.innerHTML = `
      <div class="game-shell">
        <div class="game-hud">
          <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← 道場へ戻る</button>
          <div class="hud-pills">
            <span class="hud-pill">🃏 ${esc(s.label)}</span>
            <span class="hud-pill">第 ${s.round + 1} / ${s.totalRounds} 局</span>
            <span class="hud-pill ${s.combo >= 3 ? "combo-hot" : ""}">🔥 ${s.combo}連続</span>
            <span class="hud-pill">⭐ ${s.score}点</span>
          </div>
        </div>

        <p style="text-align:center;font-size:0.9rem;color:var(--ink-muted);margin:0 0 14px;">
          「古文単語の札」と「現代語訳の札」をペアにして消そう！
        </p>

        <div class="match-grid">
          ${s.tiles.map((t, idx) => {
            const isSel = s.pickedIdx === idx;
            const isWrong = s.wrongPair && s.wrongPair.includes(idx);
            return `
              <button
                class="match-tile type-${t.type} ${isSel ? "selected" : ""} ${t.matched ? "matched" : ""} ${isWrong ? "wrong-flash" : ""}"
                data-tile="${idx}"
                ${t.matched ? "disabled" : ""}
                type="button"
              >
                <span class="tile-corner">${t.type === "word" ? "古文" : "現代語"}</span>
                <div>${esc(t.text)}</div>
                ${t.sub ? `<div style="font-size:0.74rem;color:var(--ink-muted);margin-top:3px;font-weight:400;">${esc(t.sub)}</div>` : ""}
              </button>
            `;
          }).join("")}
        </div>
      </div>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    root.querySelectorAll("[data-tile]").forEach((btn) => {
      btn.addEventListener("click", () => handleMatchPick(Number(btn.dataset.tile)));
    });
  }

  function handleMatchPick(idx) {
    const s = appState.session;
    if (!s || s.wrongPair) return;
    const tile = s.tiles[idx];
    if (!tile || tile.matched) return;

    if (s.pickedIdx === null) {
      s.pickedIdx = idx;
      window.KobunSound.flip();
      renderMatch();
      return;
    }

    if (s.pickedIdx === idx) {
      s.pickedIdx = null;
      renderMatch();
      return;
    }

    const first = s.tiles[s.pickedIdx];
    if (first.type === tile.type) {
      s.pickedIdx = idx;
      window.KobunSound.flip();
      renderMatch();
      return;
    }

    if (first.pairId === tile.pairId) {
      first.matched = true;
      tile.matched = true;
      s.pickedIdx = null;
      s.matchedCount += 1;
      s.correctCount += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.score += 120 + (s.combo - 1) * 20;
      window.KobunSound.match();
      window.KobunStorage.recordAnswer(tile.wordObj.id, true, 10);

      if (s.matchedCount >= 6) {
        spawnSakura(12);
        if (s.round + 1 < s.totalRounds) {
          setTimeout(() => {
            s.round += 1;
            setupMatchRound();
            renderMatch();
          }, 550);
        } else {
          setTimeout(() => showResult(), 500);
        }
      }
      renderMatch();
    } else {
      const prevIdx = s.pickedIdx;
      s.wrongPair = [prevIdx, idx];
      s.pickedIdx = null;
      s.combo = 0;
      s.mistakes += 1;
      if (!s.missed.find((m) => m.id === first.wordObj.id)) s.missed.push(first.wordObj);
      window.KobunSound.wrong();
      window.KobunStorage.recordAnswer(first.wordObj.id, false, 2);
      renderMatch();
      setTimeout(() => {
        if (appState.session === s) {
          s.wrongPair = null;
          renderMatch();
        }
      }, 480);
    }
  }

  // =========================================================================
  // モード4：敬語30 マスター道場（種類判別 ＆ 現代語訳）
  // =========================================================================
  const KEIGO_TYPES = ["尊敬", "謙譲", "尊敬・謙譲", "謙譲・丁寧"];

  function startKeigoMode(subMode = appState.keigoSubMode, customPool = null, testId = null) {
    stopTimers();
    appState.keigoSubMode = subMode;
    const allKeigo = getWordsByChapter(5);
    const sourcePool = customPool && customPool.length ? customPool : allKeigo;
    const count = customPool && customPool.length ? customPool.length : Math.min(appState.questionCount === 999 ? sourcePool.length : appState.questionCount, sourcePool.length);
    const questions = shuffle(sourcePool).slice(0, count);
    const testObj = testId ? (window.KOBUN_TESTS || []).find((t) => t.id === testId) : null;

    appState.session = {
      mode: "keigo",
      testId,
      subMode,
      label: testObj
        ? `⛩️ ${testObj.label}（${testObj.pages}）敬語`
        : customPool
          ? "🔥 敬語ミス復習リベンジ"
          : subMode === "type"
            ? "⛩️ 敬語30：種類判別"
            : "⛩️ 敬語30：現代語訳",
      pool: allKeigo,
      all: allKeigo,
      questions,
      index: 0,
      score: 0,
      correctCount: 0,
      combo: 0,
      maxCombo: 0,
      answered: false,
      selectedIdx: -1,
      missed: [],
      choices: buildKeigoChoices(questions[0], allKeigo, subMode)
    };
    appState.view = "keigo";
    render();
  }

  function buildKeigoChoices(target, keigoWords, subMode) {
    if (subMode === "type") {
      return KEIGO_TYPES.map((t) => ({
        text: t + "語",
        raw: t,
        isCorrect: target.keigoType === t
      }));
    }
    return buildChoices(target, keigoWords, keigoWords, "k2m");
  }

  function renderKeigo() {
    setActiveNav("");
    const s = appState.session;
    const q = s.questions[s.index];
    const pct = Math.round(((s.index + (s.answered ? 1 : 0)) / s.questions.length) * 100);
    const prog = window.KobunStorage.loadProgress();
    const isWeak = Boolean(prog.words[q.id]?.weak);

    root.innerHTML = `
      <div class="game-shell">
        <div class="game-hud">
          <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← 道場へ戻る</button>
          <div class="seg-group">
            <button class="seg-btn ${s.subMode === "type" ? "active" : ""}" data-ksub="type" type="button">敬語の種類を判別</button>
            <button class="seg-btn ${s.subMode === "meaning" ? "active" : ""}" data-ksub="meaning" type="button">現代語訳を当てる</button>
          </div>
          <div class="hud-pills">
            <span class="hud-pill">${s.index + 1} / ${s.questions.length}問</span>
            <span class="hud-pill ${s.combo >= 3 ? "combo-hot" : ""}">🔥 ${s.combo}コンボ</span>
          </div>
        </div>

        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>

        <div class="karuta-stage">
          <div class="karuta-meta">
            <span class="tag tag-fuji">最重要敬語 ${q.keigoNum} / 30</span>
            <span class="tag">${esc(q.pos)}</span>
          </div>
          <div class="karuta-word">${esc(q.word)}</div>
          <div class="karuta-kanji">【${esc(q.kanji)}】</div>
          <div class="karuta-prompt">
            ${s.subMode === "type" ? "この敬語の分類（尊敬・謙譲・丁寧）を選ぼう！" : "この敬語の現代語訳を選ぼう！"}
          </div>
        </div>

        <div class="choices-grid">
          ${s.choices.map((c, idx) => {
            let cls = "";
            if (s.answered) {
              if (c.isCorrect) cls = "correct";
              else if (idx === s.selectedIdx) cls = "wrong";
            }
            return `
              <button class="choice-card ${cls}" data-kchoice="${idx}" ${s.answered ? "disabled" : ""} type="button">
                <span class="choice-key">${idx + 1}</span>
                <span>${esc(c.text)}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${s.answered ? renderFeedbackHtml(q, s.choices[s.selectedIdx]?.isCorrect, isWeak, s.index + 1 < s.questions.length) : ""}
      </div>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    root.querySelectorAll("[data-ksub]").forEach((btn) => {
      btn.addEventListener("click", () => startKeigoMode(btn.dataset.ksub));
    });
    root.querySelectorAll("[data-kchoice]").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizAnswer(Number(btn.dataset.kchoice)));
    });
    bindFeedbackButtons(q, () => {
      if (s.index + 1 >= s.questions.length) {
        showResult();
        return;
      }
      s.index += 1;
      s.answered = false;
      s.selectedIdx = -1;
      s.choices = buildKeigoChoices(s.questions[s.index], s.pool, s.subMode);
      render();
    });
  }

  // =========================================================================
  // モード5：めくり暗記帳（フラッシュカード）
  // =========================================================================
  function startFlashcard(pool, label) {
    stopTimers();
    const deck = shuffle(pool);
    appState.session = {
      mode: "flashcard",
      label,
      deck,
      index: 0,
      flipped: false,
      masteredInSession: 0,
      againList: []
    };
    appState.view = "flashcard";
    render();
  }

  function renderFlashcard() {
    setActiveNav("");
    const s = appState.session;
    const q = s.deck[s.index];
    const pct = Math.round((s.index / s.deck.length) * 100);

    root.innerHTML = `
      <div class="game-shell">
        <div class="game-hud">
          <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← 道場へ戻る</button>
          <div class="hud-pills">
            <span class="hud-pill">📖 ${esc(s.label)}</span>
            <span class="hud-pill">${s.index + 1} / ${s.deck.length}枚</span>
          </div>
        </div>

        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>

        <div class="flashcard-wrap">
          <div class="flashcard ${s.flipped ? "flipped" : ""}" id="flashcardEl">
            <div class="flash-face flash-front">
              <div class="karuta-meta">
                <span class="tag tag-ai">${esc(formatWordNo(q))}</span>
                <span class="tag">${esc(q.pos)}</span>
                ${q.keigoType ? `<span class="tag tag-fuji">敬語</span>` : ""}
              </div>
              <div class="karuta-word">${esc(q.word)}</div>
              ${q.kanji ? `<div class="karuta-kanji">【${esc(q.kanji)}】</div>` : ""}
              <div class="flash-hint-tap">カードをクリック（または Space キー）で答えを見る</div>
            </div>

            <div class="flash-face flash-back">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong style="font-family:var(--font-serif);font-size:1.35rem;">${esc(q.word)} ${q.kanji ? `【${esc(q.kanji)}】` : ""}</strong>
                  <span class="tag">${esc(q.pos)}</span>
                </div>
                <div style="font-size:1.1rem;font-weight:700;color:var(--shu);margin-bottom:12px;">
                  ${esc(q.meanings.join(" ／ "))}
                </div>
                <div class="kp-grid">
                  <div class="kp-box"><span class="kp-label kp-key">イメージの核</span>${esc(q.core)}</div>
                  <div class="kp-box"><span class="kp-label kp-point">覚え方ヒント</span>${esc(q.tip)}</div>
                  ${q.keigoType ? `<div class="kp-box"><span class="kp-label kp-keigo">${esc(q.keigoType)}</span>${esc(q.target)}</div>` : ""}
                  <div class="kp-box"><span class="kp-label kp-ex">例文</span>「${esc(q.example.kobun)}」→ ${esc(q.example.modern)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        ${s.flipped ? `
          <div class="rating-row">
            <button class="rate-btn again" data-rate="again" type="button">💦 まだ（苦手登録）[1]</button>
            <button class="rate-btn fuzzy" data-rate="fuzzy" type="button">🤔 あやふや [2]</button>
            <button class="rate-btn master" data-rate="master" type="button">✨ 完璧！ [3]</button>
          </div>
        ` : `
          <div style="text-align:center;">
            <button class="btn btn-ai" id="btnFlipCard" type="button">カードをめくる（Space）</button>
          </div>
        `}
      </div>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    const toggleFlip = () => {
      s.flipped = !s.flipped;
      window.KobunSound.flip();
      renderFlashcard();
    };
    document.getElementById("flashcardEl").addEventListener("click", toggleFlip);
    const btnFlip = document.getElementById("btnFlipCard");
    if (btnFlip) btnFlip.addEventListener("click", toggleFlip);

    root.querySelectorAll("[data-rate]").forEach((btn) => {
      btn.addEventListener("click", () => handleFlashRate(btn.dataset.rate));
    });
  }

  function handleFlashRate(rating) {
    const s = appState.session;
    const q = s.deck[s.index];
    const res = window.KobunStorage.setWordRating(q.id, rating);
    handleProgressEffects(res);
    if (rating === "master") {
      s.masteredInSession += 1;
      window.KobunSound.correct(2);
    } else {
      if (!s.againList.find((x) => x.id === q.id)) s.againList.push(q);
      window.KobunSound.flip();
    }

    if (s.index + 1 >= s.deck.length) {
      s.correctCount = s.masteredInSession;
      s.questions = s.deck;
      s.missed = s.againList;
      s.score = s.masteredInSession * 100;
      s.maxCombo = s.masteredInSession;
      showResult();
      return;
    }
    s.index += 1;
    s.flipped = false;
    renderFlashcard();
  }

  // =========================================================================
  // 📺 ネプリーグ道場（ファイブリーグ / ハイパーボンバー / トロッコアドベンチャー）
  // =========================================================================
  function startNepLeague(pool, label, stage = "five") {
    stopTimers();
    appState.nepStage = stage;
    const all = window.KobunStorage.getMergedWords();

    if (stage === "five") {
      const rounds = window.KobunNepLeague.buildFiveLeaguePool(pool, all, 5);
      appState.session = {
        mode: "nepleague",
        stage: "five",
        label,
        pool,
        all,
        rounds,
        index: 0,
        timeLeft: 20,
        status: "playing", // 'playing' | 'ok' | 'ng'
        score: 0,
        correctCount: 0,
        missed: [],
        timerId: null
      };
      appState.session.timerId = setInterval(() => {
        const s = appState.session;
        if (!s || appState.view !== "nepleague" || s.stage !== "five" || s.status !== "playing") return;
        s.timeLeft -= 1;
        const el = document.getElementById("nepTimerText");
        if (el) el.textContent = `${s.timeLeft}秒`;
        if (s.timeLeft <= 5 && s.timeLeft > 0) window.KobunSound.tick();
        if (s.timeLeft <= 0) finishFiveRound(false);
      }, 1000);
    } else if (stage === "bomber") {
      const rounds = window.KobunNepLeague.buildBomberStage(pool, all);
      appState.session = {
        mode: "nepleague",
        stage: "bomber",
        label,
        pool,
        all,
        rounds,
        index: 0,
        timeMs: 14000,
        maxMs: 14000,
        status: "playing", // 'playing' | 'cleared' | 'exploded'
        score: 0,
        correctCount: 0,
        missed: [],
        flashMsg: "",
        timerId: null
      };
      appState.session.timerId = setInterval(() => {
        const s = appState.session;
        if (!s || appState.view !== "nepleague" || s.stage !== "bomber" || s.status !== "playing") return;
        s.timeMs = Math.max(0, s.timeMs - 100);
        const secEl = document.getElementById("bomberSecVal");
        const barEl = document.getElementById("bomberFuseFill");
        if (secEl) secEl.textContent = (s.timeMs / 1000).toFixed(1) + "秒";
        if (barEl) barEl.style.width = `${Math.min(100, (s.timeMs / s.maxMs) * 100)}%`;
        if (s.timeMs <= 3000 && s.timeMs > 0 && s.timeMs % 500 === 0) window.KobunSound.tick();
        if (s.timeMs <= 0) {
          s.status = "exploded";
          stopTimers();
          window.KobunSound.boom();
          const q = s.rounds[s.index].word;
          if (!s.missed.find((m) => m.id === q.id)) s.missed.push(q);
          renderNepLeague();
        }
      }, 100);
    } else {
      const rounds = window.KobunNepLeague.buildTrolleyStage(pool, all);
      appState.session = {
        mode: "nepleague",
        stage: "trolley",
        label,
        pool,
        all,
        rounds,
        index: 0,
        timeLeft: 10,
        status: "playing", // 'playing' | 'cleared' | 'fell'
        pickedSide: null,
        score: 0,
        correctCount: 0,
        missed: [],
        timerId: null
      };
      appState.session.timerId = setInterval(() => {
        const s = appState.session;
        if (!s || appState.view !== "nepleague" || s.stage !== "trolley" || s.status !== "playing") return;
        s.timeLeft -= 1;
        const el = document.getElementById("nepTimerText");
        if (el) el.textContent = `${s.timeLeft}秒`;
        if (s.timeLeft <= 3 && s.timeLeft > 0) window.KobunSound.tick();
        if (s.timeLeft <= 0) handleTrolleyPick("timeout");
      }, 1000);
    }

    appState.view = "nepleague";
    render();
  }

  function finishFiveRound(isOk) {
    const s = appState.session;
    if (!s || s.status !== "playing") return;
    const r = s.rounds[s.index];
    s.status = isOk ? "ok" : "ng";
    if (isOk) {
      s.correctCount += 1;
      s.score += 200 + s.timeLeft * 10;
      window.KobunSound.correct(s.correctCount);
      spawnSakura(10);
    } else {
      s.missed.push(r.word);
      window.KobunSound.wrong();
    }
    const res = window.KobunStorage.recordAnswer(r.word.id, isOk, isOk ? 16 : 2, { mode: "quiz", combo: s.correctCount });
    handleProgressEffects(res);
    renderNepLeague();
  }

  function handleTrolleyPick(side) {
    const s = appState.session;
    if (!s || s.stage !== "trolley" || s.status !== "playing") return;
    const r = s.rounds[s.index];
    s.pickedSide = side;
    const ok = side === "left" ? r.left.isCorrect : side === "right" ? r.right.isCorrect : false;

    const res = window.KobunStorage.recordAnswer(r.word.id, ok, ok ? 16 : 2, { mode: "quiz", combo: ok ? s.correctCount + 1 : 0 });
    handleProgressEffects(res);

    if (ok) {
      s.correctCount += 1;
      s.score += 250;
      window.KobunSound.trolleyGo();
      if (s.index + 1 >= s.rounds.length) {
        s.status = "cleared";
        stopTimers();
        const prog = window.KobunGacha.ensureGachaState(window.KobunStorage.loadProgress());
        prog.coins += 150;
        window.KobunStorage.saveProgress(prog);
        const ses = window.KobunStorage.recordSessionComplete("quiz", { bonusXp: 150, maxCombo: 5 });
        handleProgressEffects(ses);
        window.KobunSound.fanfare();
        spawnSakura(30);
        showToast("💎", "トロッコアドベンチャー制覇！", "お宝ボーナス +150 XP ＆ 🪙 +150小判！", true);
        renderNepLeague();
      } else {
        s.index += 1;
        s.timeLeft = 10;
        s.pickedSide = null;
        renderNepLeague();
      }
    } else {
      s.status = "fell";
      s.missed.push(r.word);
      stopTimers();
      window.KobunSound.boom();
      renderNepLeague();
    }
  }

  function renderNepLeague() {
    setActiveNav("");
    const s = appState.session;
    const stageNavHtml = `
      <div class="game-hud">
        <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← ホームへ戻る</button>
        <div class="hud-pills">
          <span class="hud-pill">📺 ${esc(s.label)}</span>
          <span class="hud-pill">⭐ ${s.score}点</span>
        </div>
      </div>
      <div class="nep-stage-tabs">
        <button class="nep-tab ${s.stage === "five" ? "active" : ""}" data-nstage="five" type="button">🚂 ファイブリーグ</button>
        <button class="nep-tab ${s.stage === "bomber" ? "active" : ""}" data-nstage="bomber" type="button">💣 ハイパーボンバー</button>
        <button class="nep-tab ${s.stage === "trolley" ? "active" : ""}" data-nstage="trolley" type="button">🛒 トロッコ2択</button>
      </div>
    `;

    let bodyHtml = "";

    if (s.stage === "five") {
      const r = s.rounds[s.index];
      const prog = window.KobunStorage.loadProgress();
      const isWeak = Boolean(prog.words[r.word.id]?.weak);
      bodyHtml = `
        <div class="nep-studio">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
            <span class="tag tag-yamabuki">🚂 ファイブリーグ 第${s.index + 1}/${s.rounds.length}問</span>
            <span class="tag tag-shu">⏱ <span id="nepTimerText">${s.timeLeft}秒</span></span>
          </div>
          <div style="font-size:0.86rem;opacity:0.85;">この意味にあてはまる古文単語（${r.chars.length}文字）を完成させろ！</div>
          <div style="font-family:var(--font-serif);font-size:clamp(1.35rem,3.4vw,1.9rem);font-weight:800;margin:8px 0 4px;">
            「${esc(r.word.meanings.join(" ／ "))}」
          </div>
          <div style="font-size:0.82rem;opacity:0.8;">ヒント：${esc(r.word.pos)} ／ 核：${esc(r.word.core)}</div>

          <div class="five-slots">
            ${r.slots.map((slot, si) => {
              const showCh = s.status === "ng" ? r.chars[si] : (slot ? slot.ch : "");
              const cls = s.status === "ok" ? "ok" : s.status === "ng" ? "ng" : slot ? "filled" : "";
              return `<button class="five-box ${cls}" data-fslot="${si}" ${s.status !== "playing" ? "disabled" : ""} type="button">${esc(showCh)}</button>`;
            }).join("")}
          </div>

          ${s.status === "playing" ? `
            <div style="display:flex;justify-content:center;gap:8px;margin-top:6px;">
              <button class="btn btn-ghost btn-sm" id="btnFiveBack" style="color:#1e1b18;" type="button">⌫ 1文字戻す</button>
              <button class="btn btn-ghost btn-sm" id="btnFiveClear" style="color:#1e1b18;" type="button">クリア</button>
            </div>
          ` : `
            <div style="font-size:1.15rem;font-weight:800;color:${s.status === "ok" ? "#86efac" : "#fca5a5"};margin-top:6px;">
              ${s.status === "ok" ? "🎉 CLEAR!! 正解！" : `💥 TIME UP / MISS！ 正解は「${esc(r.answer)}」`}
            </div>
          `}
        </div>

        ${s.status === "playing" ? `
          <div class="kana-pad">
            ${r.tiles.map((t) => `
              <button class="kana-key" data-ftile="${t.id}" ${t.used ? "disabled" : ""} type="button">${esc(t.ch)}</button>
            `).join("")}
          </div>
        ` : renderFeedbackHtml(r.word, s.status === "ok", isWeak, s.index + 1 < s.rounds.length)}
      `;
    } else if (s.stage === "bomber") {
      const r = s.rounds[Math.min(s.index, s.rounds.length - 1)];
      const secText = (s.timeMs / 1000).toFixed(1) + "秒";
      const pct = Math.min(100, (s.timeMs / s.maxMs) * 100);
      bodyHtml = `
        <div class="nep-studio">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="tag tag-yamabuki">💣 ハイパーボンバー</span>
            <span class="tag tag-matcha">解除 ${s.correctCount} / ${s.rounds.length} 問</span>
          </div>

          <div class="bomber-fuse-wrap">
            <div class="bomber-bomb ${s.timeMs <= 4000 ? "danger" : ""}">${s.status === "exploded" ? "💥" : s.status === "cleared" ? "🎉" : "💣"}</div>
            <div style="font-family:var(--font-serif);font-size:1.6rem;font-weight:800;color:${s.timeMs <= 4000 ? "#fca5a5" : "#fde047"};" id="bomberSecVal">${secText}</div>
            <div class="fuse-track"><div class="fuse-fill" id="bomberFuseFill" style="width:${pct}%"></div></div>
          </div>

          ${s.status === "playing" ? `
            <div style="font-family:var(--font-serif);font-size:clamp(1.8rem,4.5vw,2.6rem);font-weight:800;margin:12px 0 4px;">
              ${esc(r.word.word)} ${r.word.kanji ? `<span style="font-size:0.55em;opacity:0.8;">【${esc(r.word.kanji)}】</span>` : ""}
            </div>
            <div style="font-size:0.85rem;color:#fde047;min-height:1.4em;">${esc(s.flashMsg || "爆弾が爆発する前に5問連続で撃破せよ！（正解で+3秒）")}</div>
          ` : s.status === "cleared" ? `
            <h2 style="font-family:var(--font-serif);color:#86efac;margin:10px 0 6px;">🎉 ハイパーボンバー完全解除！！</h2>
            <p style="margin:0 0 14px;opacity:0.9;">ボーナス +100 XP ＆ 🪙 +100小判 獲得！</p>
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="btnNepRetry" type="button">💣 もう一度挑む</button>
              <button class="btn btn-ai" id="btnNepGoTrolley" type="button">🛒 トロッコ2択へ進む →</button>
            </div>
          ` : `
            <h2 style="font-family:var(--font-serif);color:#fca5a5;margin:10px 0 6px;">💥 ボンバー爆発！！</h2>
            <p style="margin:0 0 12px;">ラストの単語：<strong>${esc(r.word.word)}</strong> ＝ ${esc(r.word.meanings.join(" ／ "))}</p>
            <button class="btn btn-primary" id="btnNepRetry" type="button">🔥 リベンジする</button>
          `}
        </div>

        ${s.status === "playing" ? `
          <div class="choices-grid">
            ${r.choices.map((c, ci) => `
              <button class="choice-card" data-bchoice="${ci}" type="button">
                <span class="choice-key">${ci + 1}</span>
                <span>${esc(c.text)}</span>
              </button>
            `).join("")}
          </div>
        ` : ""}
      `;
    } else {
      const r = s.rounds[Math.min(s.index, s.rounds.length - 1)];
      bodyHtml = `
        <div class="nep-studio">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span class="tag tag-yamabuki">🛒 トロッコアドベンチャー</span>
            ${s.status === "playing" ? `<span class="tag tag-shu">⏱ <span id="nepTimerText">${s.timeLeft}秒</span></span>` : ""}
          </div>

          <div class="trolley-track">
            ${s.rounds.map((_, i) => `
              <span class="trolley-node ${i < s.correctCount ? "cleared" : i === s.index && s.status === "playing" ? "current" : ""}">
                ${i < s.correctCount ? "✓" : i === s.index && s.status === "playing" ? "🛒" : i + 1}
              </span>
            `).join(`<span style="opacity:0.45;">━</span>`)}
            <span style="opacity:0.45;">━</span>
            <span class="trolley-node ${s.status === "cleared" ? "cleared" : ""}">💎</span>
          </div>

          ${s.status === "playing" ? `
            <div style="font-size:0.84rem;opacity:0.85;">第${s.index + 1}関門！正しい意味のレールへ飛び込め！（← / → キー対応）</div>
            <div style="font-family:var(--font-serif);font-size:clamp(1.9rem,4.8vw,2.7rem);font-weight:800;margin:10px 0 6px;">
              ${esc(r.word.word)} ${r.word.kanji ? `<span style="font-size:0.52em;opacity:0.8;">【${esc(r.word.kanji)}】</span>` : ""}
            </div>
            <div class="trolley-gates">
              <button class="trolley-gate left" data-tside="left" type="button">
                <span style="font-size:0.82rem;opacity:0.85;">⬅️ 左のレール</span>
                <span>${esc(r.left.text)}</span>
              </button>
              <button class="trolley-gate right" data-tside="right" type="button">
                <span style="font-size:0.82rem;opacity:0.85;">右のレール ➡️</span>
                <span>${esc(r.right.text)}</span>
              </button>
            </div>
          ` : s.status === "cleared" ? `
            <div style="font-size:3rem;margin:6px 0;">💎🛒✨</div>
            <h2 style="font-family:var(--font-serif);color:#fde047;margin:4px 0 8px;">全5関門突破！お宝ゲット！！</h2>
            <p style="margin:0 0 16px;">パーフェクトボーナス +150 XP ＆ 🪙 +150小判 獲得！</p>
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="btnNepRetry" type="button">🛒 もう一度トロッコに乗る</button>
              <button class="btn btn-ghost" id="btnNepHome" style="color:#1e1b18;" type="button">ホームへ戻る</button>
            </div>
          ` : `
            <div style="font-size:2.8rem;margin:6px 0;">💥🛒</div>
            <h2 style="font-family:var(--font-serif);color:#fca5a5;margin:4px 0 8px;">トロッコ落下…！（${s.correctCount}/5問突破）</h2>
            <p style="margin:0 0 6px;"><strong>${esc(r.word.word)}</strong> ＝ <strong style="color:#86efac;">${esc(r.word.meanings.join(" ／ "))}</strong></p>
            <p style="font-size:0.84rem;opacity:0.88;margin:0 0 16px;">💡 ${esc(r.word.core)} ／ ${esc(r.word.tip)}</p>
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="btnNepRetry" type="button">🔥 もう一度リベンジ</button>
              <button class="btn btn-ghost" id="btnNepHome" style="color:#1e1b18;" type="button">ホームへ戻る</button>
            </div>
          `}
        </div>
      `;
    }

    root.innerHTML = `<div class="game-shell">${stageNavHtml}${bodyHtml}</div>`;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    root.querySelectorAll("[data-nstage]").forEach((btn) => {
      btn.addEventListener("click", () => startNepLeague(s.pool, s.label, btn.dataset.nstage));
    });

    const btnRetry = document.getElementById("btnNepRetry");
    if (btnRetry) btnRetry.addEventListener("click", () => startNepLeague(s.pool, s.label, s.stage));
    const btnHome = document.getElementById("btnNepHome");
    if (btnHome) btnHome.addEventListener("click", goHome);
    const btnGoTrolley = document.getElementById("btnNepGoTrolley");
    if (btnGoTrolley) btnGoTrolley.addEventListener("click", () => startNepLeague(s.pool, s.label, "trolley"));

    if (s.stage === "five") {
      const r = s.rounds[s.index];
      if (s.status === "playing") {
        root.querySelectorAll("[data-ftile]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const tid = Number(btn.dataset.ftile);
            const tile = r.tiles.find((t) => t.id === tid);
            const emptyIdx = r.slots.findIndex((sl) => sl === null);
            if (!tile || tile.used || emptyIdx < 0) return;
            tile.used = true;
            r.slots[emptyIdx] = { tileId: tile.id, ch: tile.ch };
            window.KobunSound.flip();
            if (r.slots.every((sl) => sl !== null)) {
              const built = r.slots.map((sl) => sl.ch).join("");
              finishFiveRound(built === r.answer);
            } else {
              renderNepLeague();
            }
          });
        });

        root.querySelectorAll("[data-fslot]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const si = Number(btn.dataset.fslot);
            const sl = r.slots[si];
            if (!sl) return;
            const tile = r.tiles.find((t) => t.id === sl.tileId);
            if (tile) tile.used = false;
            r.slots[si] = null;
            renderNepLeague();
          });
        });

        const btnBack = document.getElementById("btnFiveBack");
        if (btnBack) {
          btnBack.addEventListener("click", () => {
            for (let i = r.slots.length - 1; i >= 0; i--) {
              if (r.slots[i]) {
                const tile = r.tiles.find((t) => t.id === r.slots[i].tileId);
                if (tile) tile.used = false;
                r.slots[i] = null;
                renderNepLeague();
                break;
              }
            }
          });
        }
        const btnClr = document.getElementById("btnFiveClear");
        if (btnClr) {
          btnClr.addEventListener("click", () => {
            r.slots.fill(null);
            r.tiles.forEach((t) => { t.used = false; });
            renderNepLeague();
          });
        }
      } else {
        bindFeedbackButtons(r.word, () => {
          if (s.index + 1 >= s.rounds.length) {
            stopTimers();
            s.questions = s.rounds.map((x) => x.word);
            s.maxCombo = s.correctCount;
            showResult();
            return;
          }
          s.index += 1;
          s.timeLeft = 20;
          s.status = "playing";
          renderNepLeague();
        });
      }
    } else if (s.stage === "bomber" && s.status === "playing") {
      const r = s.rounds[s.index];
      root.querySelectorAll("[data-bchoice]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const ci = Number(btn.dataset.bchoice);
          const ok = Boolean(r.choices[ci]?.isCorrect);
          const res = window.KobunStorage.recordAnswer(r.word.id, ok, ok ? 12 : 2, { mode: "quiz", combo: ok ? s.correctCount + 1 : 0 });
          handleProgressEffects(res);
          if (ok) {
            s.correctCount += 1;
            s.score += 200;
            s.timeMs = Math.min(s.maxMs, s.timeMs + 3000);
            s.flashMsg = `⚡ 解除！（${r.word.word}＝${r.word.meanings[0]}）+3秒！`;
            window.KobunSound.correct(s.correctCount);
            if (s.index + 1 >= s.rounds.length) {
              s.status = "cleared";
              stopTimers();
              const prog = window.KobunGacha.ensureGachaState(window.KobunStorage.loadProgress());
              prog.coins += 100;
              window.KobunStorage.saveProgress(prog);
              const ses = window.KobunStorage.recordSessionComplete("quiz", { bonusXp: 100, maxCombo: 5 });
              handleProgressEffects(ses);
              window.KobunSound.fanfare();
              spawnSakura(26);
              showToast("💣", "ハイパーボンバー解除成功！", "+100 XP ＆ 🪙 +100小判 獲得！", true);
            } else {
              s.index += 1;
            }
          } else {
            s.timeMs = Math.max(0, s.timeMs - 2000);
            s.flashMsg = `💥 ミス！-2秒！（${r.word.word}をもう一度狙え）`;
            if (!s.missed.find((m) => m.id === r.word.id)) s.missed.push(r.word);
            window.KobunSound.wrong();
          }
          renderNepLeague();
        });
      });
    } else if (s.stage === "trolley" && s.status === "playing") {
      root.querySelectorAll("[data-tside]").forEach((btn) => {
        btn.addEventListener("click", () => handleTrolleyPick(btn.dataset.tside));
      });
    }
  }

  // =========================================================================
  // モード6：👹 総合サバイバル道場（ライフ3・四択＋例文穴埋め＋傍線部＋敬語MIX）
  // =========================================================================
  function buildSurvivalRound(q, pool, all) {
    const kinds = q.chapter === 5 ? ["fill", "context", "keigoType", "k2m"] : ["fill", "context", "k2m", "m2k"];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    let choices;
    if (kind === "keigoType") choices = buildKeigoChoices(q, getWordsByChapter(5), "type");
    else if (kind === "fill" || kind === "m2k") choices = buildChoices(q, pool, all, "m2k");
    else choices = buildChoices(q, pool, all, "k2m");
    return { kind, choices };
  }

  function startSurvival(pool, label, testId = null) {
    stopTimers();
    const all = window.KobunStorage.getMergedWords();
    const count = Math.min(15, pool.length);
    const questions = shuffle(pool).slice(0, count);
    const first = buildSurvivalRound(questions[0], pool, all);

    appState.session = {
      mode: "survival",
      testId,
      label: `👹 ${label} サバイバル`,
      pool,
      all,
      questions,
      index: 0,
      lives: 3,
      maxLives: 3,
      score: 0,
      correctCount: 0,
      combo: 0,
      maxCombo: 0,
      answered: false,
      selectedIdx: -1,
      missed: [],
      curKind: first.kind,
      choices: first.choices
    };
    appState.view = "survival";
    render();
  }

  function nextSurvivalQuestion() {
    const s = appState.session;
    if (s.lives <= 0 || s.index + 1 >= s.questions.length) {
      s.survivalCleared = s.lives > 0;
      showResult();
      return;
    }
    s.index += 1;
    s.answered = false;
    s.selectedIdx = -1;
    const nxt = buildSurvivalRound(s.questions[s.index], s.pool, s.all);
    s.curKind = nxt.kind;
    s.choices = nxt.choices;
    render();
  }

  function renderSurvival() {
    setActiveNav("");
    const s = appState.session;
    const q = s.questions[s.index];
    const pct = Math.round(((s.index + (s.answered ? 1 : 0)) / s.questions.length) * 100);
    const prog = window.KobunStorage.loadProgress();
    const isWeak = Boolean(prog.words[q.id]?.weak);
    const wasCorrect = s.answered && Boolean(s.choices[s.selectedIdx]?.isCorrect);
    const hearts = "❤️".repeat(Math.max(0, s.lives)) + "🖤".repeat(Math.max(0, s.maxLives - s.lives));
    const span = extractClozeSpan(q);

    let kindBadge = "単語四択";
    let bodyHtml = "";
    if (s.curKind === "fill") {
      kindBadge = "✍️ 例文穴埋め";
      const blankContent = s.answered ? esc(span.target) : "　？　";
      const blankCls = s.answered ? (wasCorrect ? "filled-ok" : "filled-ng") : "";
      const sent = span.found
        ? `${esc(span.before)}<span class="cloze-blank ${blankCls}">${blankContent}</span>${esc(span.after)}`
        : `${esc(q.example.kobun)} <span class="cloze-blank ${blankCls}">${blankContent}</span>`;
      bodyHtml = `
        <div class="cloze-sentence">${sent}</div>
        <div class="cloze-modern-box">現代語訳：${esc(q.example.modern)}</div>
        <div class="karuta-prompt">空欄に入る古文単語を選べ！</div>
      `;
    } else if (s.curKind === "context") {
      kindBadge = "📖 傍線部読解";
      const sent = span.found
        ? `${esc(span.before)}<span class="cloze-underline">${esc(span.target)}</span>${esc(span.after)}`
        : esc(q.example.kobun);
      bodyHtml = `
        <div class="cloze-sentence">${sent}</div>
        ${s.answered ? `<div class="cloze-modern-box">現代語訳：${esc(q.example.modern)}</div>` : ""}
        <div class="karuta-prompt">文脈から傍線部の意味を選べ！</div>
      `;
    } else if (s.curKind === "keigoType") {
      kindBadge = "⛩️ 敬語判別";
      bodyHtml = `
        <div class="karuta-word">${esc(q.word)}</div>
        ${q.kanji ? `<div class="karuta-kanji">【${esc(q.kanji)}】</div>` : ""}
        <div class="karuta-prompt">この敬語の種類（尊敬・謙譲・丁寧）を選べ！</div>
      `;
    } else if (s.curKind === "m2k") {
      kindBadge = "🔄 現代語→古文";
      bodyHtml = `
        <div class="karuta-word" style="font-size:clamp(1.3rem,3vw,1.9rem);">${esc(q.meanings.join(" ／ "))}</div>
        <div class="karuta-prompt">この意味にあてはまる古文単語を選べ！</div>
      `;
    } else {
      kindBadge = "🎴 古文→現代語";
      bodyHtml = `
        <div class="karuta-word">${esc(q.word)}</div>
        ${q.kanji ? `<div class="karuta-kanji">【${esc(q.kanji)}】</div>` : ""}
        <div class="karuta-prompt">この古文単語の意味を選べ！</div>
      `;
    }

    const isGameOver = s.answered && s.lives <= 0;

    root.innerHTML = `
      <div class="game-shell">
        <div class="game-hud">
          <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← 道場へ戻る</button>
          <div class="hud-pills">
            <span class="hud-pill" style="letter-spacing:2px;">${hearts}</span>
            <span class="hud-pill">${s.index + 1} / ${s.questions.length}問</span>
            <span class="hud-pill ${s.combo >= 3 ? "combo-hot" : ""}">🔥 ${s.combo}コンボ</span>
            <span class="hud-pill">⭐ ${s.score}点</span>
          </div>
        </div>

        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>

        <div class="karuta-stage">
          <div class="karuta-meta">
            <span class="tag tag-shu">👹 サバイバル</span>
            <span class="tag tag-yamabuki">${kindBadge}</span>
            <span class="tag tag-ai">${esc(formatWordNo(q))}</span>
          </div>
          ${bodyHtml}
        </div>

        <div class="choices-grid">
          ${s.choices.map((c, idx) => {
            let cls = "";
            if (s.answered) {
              if (c.isCorrect) cls = "correct";
              else if (idx === s.selectedIdx) cls = "wrong";
            }
            return `
              <button class="choice-card ${cls}" data-choice="${idx}" ${s.answered ? "disabled" : ""} type="button">
                <span class="choice-key">${idx + 1}</span>
                <span>${esc(c.text)}${c.sub ? `<span style="opacity:0.7;font-size:0.85em;">${esc(c.sub)}</span>` : ""}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${s.answered ? renderFeedbackHtml(q, wasCorrect, isWeak, !isGameOver && s.index + 1 < s.questions.length) : ""}
      </div>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    root.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.addEventListener("click", () => handleQuizAnswer(Number(btn.dataset.choice)));
    });
    bindFeedbackButtons(q, () => nextSurvivalQuestion());
  }

  // =========================================================================
  // リザルト画面
  // =========================================================================
  function showResult() {
    stopTimers();
    appState.view = "result";
    const s = appState.session;
    const total = s.mode === "blitz" ? Math.max(1, s.totalTried) : s.mode === "match" ? s.totalRounds * 6 : s.questions.length;
    const acc = Math.round((s.correctCount / total) * 100);
    if (s.testId && (s.mode === "quiz" || s.mode === "cloze" || s.mode === "keigo")) {
      window.KobunStorage.recordTestScore(s.testId, s.correctCount, total);
    }
    const survCleared = s.mode === "survival" && s.lives > 0;
    const res = window.KobunStorage.recordSessionComplete(s.mode, {
      maxCombo: s.maxCombo || 0,
      perfectQuiz10: (s.mode === "quiz" || s.mode === "cloze" || s.mode === "keigo") && total >= 10 && acc === 100,
      cleared: survCleared,
      bonusXp: survCleared ? 150 : 0
    });
    handleProgressEffects(res);
    if (acc >= 80 || s.isNewRecord || survCleared) {
      window.KobunSound.fanfare();
      spawnSakura(24);
    }
    render();
  }

  function renderResult() {
    setActiveNav("");
    const s = appState.session;
    const total = s.mode === "blitz" ? Math.max(1, s.totalTried) : s.mode === "match" ? s.totalRounds * 6 : s.questions.length;
    const acc = Math.round((s.correctCount / total) * 100);
    const stamp =
      s.mode === "survival" ? (s.lives > 0 ? "覇" : "惜") :
      acc >= 95 ? "極" : acc >= 80 ? "秀" : acc >= 60 ? "良" : "励";
    const comment =
      s.mode === "survival" && s.lives > 0 ? "👹 鬼道場突破！！全問クリアボーナス +150 XP 獲得！" :
      s.mode === "survival" && s.lives <= 0 ? "🖤 ライフが尽きた…！間違えた単語を復習してリベンジしよう！" :
      s.isNewRecord ? "🎉 新記録達成！見事な一閃でした！" :
      acc === 100 ? "パーフェクト！全問正解、お見事です！" :
      acc >= 80 ? "素晴らしい定着度です！この調子で進もう！" :
      acc >= 60 ? "いいペースです！間違えた単語を復習すると一気に伸びます。" :
      "ナイスチャレンジ！間違えた語は苦手リストに入っているので再挑戦しよう！";

    root.innerHTML = `
      <div class="game-shell">
        <div class="result-card">
          <div class="result-stamp">${stamp}</div>
          <h2 style="font-family:var(--font-serif);margin:0 0 6px;">${esc(s.label)} 結果</h2>
          <p style="margin:0;color:var(--ink-muted);">${esc(comment)}</p>

          <div class="result-metrics">
            <div class="metric-box">
              <div class="metric-val">${s.correctCount}<span style="font-size:0.9rem;">/${total}</span></div>
              <div class="metric-lbl">正解数（正答率 ${acc}%）</div>
            </div>
            <div class="metric-box">
              <div class="metric-val">${s.score}</div>
              <div class="metric-lbl">獲得スコア</div>
            </div>
            <div class="metric-box">
              <div class="metric-val">${s.maxCombo}</div>
              <div class="metric-lbl">最大コンボ</div>
            </div>
          </div>

          ${s.missed && s.missed.length > 0 ? `
            <div class="missed-list">
              <div style="font-weight:700;margin-bottom:8px;">📌 今回つまずいた単語（${s.missed.length}語・自動で苦手登録済み）</div>
              ${s.missed.map((w) => `
                <div class="missed-item">
                  <span><strong>${esc(w.word)}</strong> ${w.kanji ? `【${esc(w.kanji)}】` : ""}</span>
                  <span style="color:var(--ink-muted);">${esc(w.meanings.join(" ／ "))}</span>
                </div>
              `).join("")}
            </div>
          ` : ""}

          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            ${s.missed && s.missed.length > 0 ? `<button class="btn btn-primary" id="btnRetryMissed" type="button">🔥 間違えた${s.missed.length}語だけ再挑戦</button>` : ""}
            <button class="btn btn-ai" id="btnPlayAgain" type="button">もう一度挑戦する</button>
            <button class="btn btn-ghost" id="btnBackHome" type="button">道場ホームへ戻る</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById("btnBackHome").addEventListener("click", goHome);
    document.getElementById("btnPlayAgain").addEventListener("click", () => {
      if (s.mode === "quiz") startQuiz(s.pool, s.label, s.questions.length, s.testId);
      else if (s.mode === "cloze") startCloze(s.pool, s.label, s.subMode, s.questions.length, s.testId);
      else if (s.mode === "blitz") startBlitz(s.pool, s.label);
      else if (s.mode === "match") startMatch(s.pool, s.label);
      else if (s.mode === "keigo") startKeigoMode(s.subMode, s.testId ? window.KobunStorage.getWordsForTest(s.testId) : null, s.testId);
      else if (s.mode === "flashcard") startFlashcard(s.deck, s.label);
      else if (s.mode === "nepleague") startNepLeague(s.pool, s.label, s.stage);
      else if (s.mode === "survival") startSurvival(s.pool, s.label.replace(/^👹\s*|\s*サバイバル$/g, ""), s.testId);
    });
    const btnRetry = document.getElementById("btnRetryMissed");
    if (btnRetry) {
      btnRetry.addEventListener("click", () => {
        if (s.mode === "keigo") {
          startKeigoMode(s.subMode, s.missed);
        } else if (s.mode === "cloze") {
          startCloze(s.missed, "🔥 例文ミス復習リベンジ", s.subMode, s.missed.length);
        } else {
          startQuiz(s.missed, "🔥 ミス復習リベンジ", s.missed.length);
        }
      });
    }
  }

  // =========================================================================
  // 単語帳・赤シートモード＆カスタム編集
  // =========================================================================
  function renderWordbook() {
    setActiveNav("wordbook");
    const all = window.KobunStorage.getMergedWords();
    const prog = window.KobunStorage.loadProgress();
    const tests = window.KOBUN_TESTS || [];
    const q = appState.wbSearch.trim().toLowerCase();
    const testWordSet = appState.wbTestId > 0
      ? new Set(window.KobunStorage.getWordsForTest(appState.wbTestId).map((x) => x.id))
      : null;

    const filtered = all.filter((w) => {
      if (testWordSet && !testWordSet.has(w.id)) return false;
      if (!testWordSet && appState.wbChapter !== 0 && w.chapter !== appState.wbChapter) return false;
      const st = prog.words[w.id];
      const lvl = st?.level || 0;
      if (appState.wbFilter === "weak" && !st?.weak) return false;
      if (appState.wbFilter === "unlearned" && lvl >= 2) return false;
      if (appState.wbFilter === "mastered" && lvl < 2) return false;
      if (q) {
        const hay = `${w.id} ${w.word} ${w.kanji} ${w.meanings.join(" ")} ${w.core} ${w.tip}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    root.innerHTML = `
      <div class="section-head" style="margin-top:0;">
        <h2 class="section-title">単語帳・赤シート一覧（${filtered.length} / ${all.length}語）</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn ${appState.redSheet ? "btn-primary" : "btn-ghost"} btn-sm" id="btnRedSheet" type="button">
            🟥 赤シート ${appState.redSheet ? "ON（タップで表示）" : "OFF"}
          </button>
          <button class="btn btn-ghost btn-sm" id="btnDataTools" type="button">⚙ データ管理</button>
        </div>
      </div>

      <div class="toolbar">
        <input class="search-input" id="wbSearchInput" type="search" placeholder="単語・漢字・意味・番号で検索..." value="${esc(appState.wbSearch)}" />
        <select class="select-input" id="wbTestSel">
          <option value="0" ${appState.wbTestId === 0 ? "selected" : ""}>📅 ページ別テスト：指定なし</option>
          ${tests.map((t) => `<option value="${t.id}" ${appState.wbTestId === t.id ? "selected" : ""}>${esc(t.label)}（${esc(t.pages)}）</option>`).join("")}
        </select>
        <select class="select-input" id="wbChapterSel">
          ${CHAPTERS.map((c) => `<option value="${c.id}" ${appState.wbChapter === c.id ? "selected" : ""}>${esc(c.badge)} ${esc(c.name)}</option>`).join("")}
        </select>
        <select class="select-input" id="wbFilterSel">
          <option value="all" ${appState.wbFilter === "all" ? "selected" : ""}>すべて表示</option>
          <option value="weak" ${appState.wbFilter === "weak" ? "selected" : ""}>苦手マークのみ</option>
          <option value="unlearned" ${appState.wbFilter === "unlearned" ? "selected" : ""}>未定着のみ</option>
          <option value="mastered" ${appState.wbFilter === "mastered" ? "selected" : ""}>定着済みのみ</option>
        </select>
      </div>

      <div class="word-list ${appState.redSheet ? "red-sheet-on" : ""}">
        ${filtered.length === 0 ? `<div class="notice-foot">条件に一致する単語がありません。</div>` : filtered.map((w) => {
          const st = prog.words[w.id] || { level: 0, weak: false };
          const statusTag =
            st.level >= 2 ? `<span class="tag tag-matcha">定着</span>` :
            st.weak ? `<span class="tag tag-shu">苦手</span>` :
            `<span class="tag">未定着</span>`;
          return `
            <div class="word-row">
              <div class="word-num">${esc(formatWordNo(w))}</div>
              <div class="word-head-col">
                <div class="w-main">${esc(w.word)}</div>
                <div class="w-sub">${w.kanji ? `【${esc(w.kanji)}】` : ""}${esc(w.pos)} ${w.keigoType ? `・${esc(w.keigoType)}` : ""}</div>
              </div>
              <div class="word-mean-col">
                <div class="w-meanings"><span class="maskable">${esc(w.meanings.join(" ／ "))}</span></div>
                <div class="w-core">核：<span class="maskable">${esc(w.core)}</span></div>
              </div>
              <div class="word-actions-col" style="display:flex;align-items:center;gap:6px;">
                ${statusTag}
                <button class="btn btn-ghost btn-sm" data-inspect="${w.id}" type="button">詳細・編集</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;

    document.getElementById("btnRedSheet").addEventListener("click", () => {
      appState.redSheet = !appState.redSheet;
      renderWordbook();
    });

    const searchInput = document.getElementById("wbSearchInput");
    searchInput.addEventListener("input", (e) => {
      appState.wbSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderWordbook();
      const el = document.getElementById("wbSearchInput");
      if (el) {
        el.focus();
        el.setSelectionRange(pos, pos);
      }
    });

    document.getElementById("wbTestSel").addEventListener("change", (e) => {
      appState.wbTestId = Number(e.target.value);
      if (appState.wbTestId > 0) appState.wbChapter = 0;
      renderWordbook();
    });
    document.getElementById("wbChapterSel").addEventListener("change", (e) => {
      appState.wbChapter = Number(e.target.value);
      appState.wbTestId = 0;
      renderWordbook();
    });
    document.getElementById("wbFilterSel").addEventListener("change", (e) => {
      appState.wbFilter = e.target.value;
      renderWordbook();
    });

    root.querySelectorAll(".maskable").forEach((sp) => {
      sp.addEventListener("click", () => sp.classList.toggle("revealed"));
    });

    root.querySelectorAll("[data-inspect]").forEach((btn) => {
      btn.addEventListener("click", () => openWordModal(Number(btn.dataset.inspect)));
    });

    document.getElementById("btnDataTools").addEventListener("click", openDataToolsModal);
  }

  // ページ別テスト範囲の単語確認・カスタム調整モーダル
  function openTestRangeModal(testId) {
    const test = (window.KOBUN_TESTS || []).find((t) => t.id === testId);
    if (!test) return;
    const chapterWords = getWordsByChapter(test.chapter);
    const currentSet = new Set(window.KobunStorage.getWordsForTest(testId).map((w) => w.id));

    modalRoot.innerHTML = `
      <div class="modal-box" style="max-width:640px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="font-family:var(--font-serif);margin:0;">📅 ${esc(test.label)}（${esc(test.pages)}）の収録単語</h3>
          <button class="icon-btn" id="btnCloseModal" type="button">✕</button>
        </div>
        <p style="font-size:0.84rem;color:var(--ink-muted);margin:0 0 12px;">
          ${esc(test.chapterName)}の単語から、このテスト範囲に出題する語をチェックで自由に調整できます（現在 <strong id="checkedCountVal">${currentSet.size}</strong> 語選択中）。
        </p>

        <div class="checklist-scroll" id="testCheckList">
          ${chapterWords.map((w) => `
            <label class="check-word-item">
              <input type="checkbox" value="${w.id}" ${currentSet.has(w.id) ? "checked" : ""} />
              <span><strong>${esc(w.word)}</strong> <span style="color:var(--ink-faint);font-size:0.74rem;">${esc(formatWordNo(w))}</span></span>
            </label>
          `).join("")}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:16px;">
          <button class="btn btn-ghost btn-sm" id="btnResetTestRange" type="button">↩ 初期範囲に戻す</button>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-ghost btn-sm" id="btnCancelModal" type="button">閉じる</button>
            <button class="btn btn-primary btn-sm" id="btnSaveTestRange" type="button">この範囲を保存</button>
          </div>
        </div>
      </div>
    `;
    modalRoot.classList.remove("hidden");

    const close = () => modalRoot.classList.add("hidden");
    document.getElementById("btnCloseModal").addEventListener("click", close);
    document.getElementById("btnCancelModal").addEventListener("click", close);

    const listEl = document.getElementById("testCheckList");
    const countEl = document.getElementById("checkedCountVal");
    listEl.addEventListener("change", () => {
      countEl.textContent = listEl.querySelectorAll("input:checked").length;
    });

    document.getElementById("btnResetTestRange").addEventListener("click", () => {
      window.KobunStorage.resetTestOverride(testId);
      close();
      renderHome();
    });

    document.getElementById("btnSaveTestRange").addEventListener("click", () => {
      const ids = Array.from(listEl.querySelectorAll("input:checked")).map((el) => Number(el.value));
      if (ids.length === 0) {
        alert("少なくとも1語は選択してください。");
        return;
      }
      window.KobunStorage.saveTestOverride(testId, ids);
      close();
      renderHome();
    });
  }

  // 単語詳細＆カスタム編集モーダル
  function openWordModal(wordId) {
    const all = window.KobunStorage.getMergedWords();
    const w = all.find((x) => x.id === wordId);
    if (!w) return;
    const prog = window.KobunStorage.loadProgress();
    const isWeak = Boolean(prog.words[w.id]?.weak);

    modalRoot.innerHTML = `
      <div class="modal-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h3 style="font-family:var(--font-serif);margin:0;">${esc(formatWordNo(w))} ${esc(w.word)} ${w.kanji ? `【${esc(w.kanji)}】` : ""}</h3>
          <button class="icon-btn" id="btnCloseModal" type="button">✕</button>
        </div>

        <div class="kp-grid" style="margin-bottom:16px;">
          <div class="kp-box"><span class="kp-label kp-key">イメージの核</span>${esc(w.core)}</div>
          <div class="kp-box"><span class="kp-label kp-point">覚え方ヒント</span>${esc(w.tip)}</div>
          ${w.keigoType ? `<div class="kp-box"><span class="kp-label kp-keigo">${esc(w.keigoType)}</span>${esc(w.target)}</div>` : ""}
          <div class="kp-box"><span class="kp-label kp-ex">例文</span>「${esc(w.example.kobun)}」→ ${esc(w.example.modern)}</div>
        </div>

        <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;" />
        <div style="font-weight:700;font-size:0.88rem;margin-bottom:10px;">✏ この単語をカスタマイズ（お手元の書籍やテスト範囲に合わせて編集できます）</div>

        <form id="editWordForm">
          <div class="form-field">
            <label>見出し語</label>
            <input name="word" value="${esc(w.word)}" required />
          </div>
          <div class="form-field">
            <label>現代語訳（「／」区切りで複数入力可）</label>
            <input name="meanings" value="${esc(w.meanings.join("／"))}" required />
          </div>
          <div class="form-field">
            <label>イメージの核（Key）</label>
            <input name="core" value="${esc(w.core)}" />
          </div>
          <div class="form-field">
            <label>覚え方ヒント（Point）</label>
            <textarea name="tip" rows="2">${esc(w.tip)}</textarea>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px;">
            <button class="btn btn-ghost btn-sm" id="btnModalWeak" type="button">${isWeak ? "★ 苦手解除" : "☆ 苦手登録"}</button>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-ghost btn-sm" id="btnCancelModal" type="button">閉じる</button>
              <button class="btn btn-primary btn-sm" type="submit">変更を保存</button>
            </div>
          </div>
        </form>
      </div>
    `;
    modalRoot.classList.remove("hidden");

    const close = () => modalRoot.classList.add("hidden");
    document.getElementById("btnCloseModal").addEventListener("click", close);
    document.getElementById("btnCancelModal").addEventListener("click", close);
    document.getElementById("btnModalWeak").addEventListener("click", () => {
      window.KobunStorage.toggleWeak(w.id);
      close();
      renderWordbook();
    });
    document.getElementById("editWordForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const meanings = String(fd.get("meanings"))
        .split(/[／\/、,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      window.KobunStorage.saveOverride(w.id, {
        word: String(fd.get("word")).trim(),
        meanings: meanings.length ? meanings : w.meanings,
        core: String(fd.get("core")).trim(),
        tip: String(fd.get("tip")).trim()
      });
      close();
      renderWordbook();
    });
  }

  function openDataToolsModal() {
    modalRoot.innerHTML = `
      <div class="modal-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h3 style="font-family:var(--font-serif);margin:0;">⚙ 学習データ・カスタム管理</h3>
          <button class="icon-btn" id="btnCloseModal" type="button">✕</button>
        </div>
        <p style="font-size:0.86rem;color:var(--ink-muted);margin-top:0;">
          学習履歴やカスタム編集はブラウザ内に自動保存されます。CSV書き出しや初期化を行えます。
        </p>
        <div style="display:grid;gap:10px;">
          <button class="btn btn-ai" id="btnExportCsv" type="button">📥 全330語をCSVで書き出す</button>
          <button class="btn btn-ghost" id="btnResetCustom" type="button">↩ カスタム編集を初期状態に戻す</button>
          <button class="btn btn-ghost" style="color:var(--shu);border-color:var(--shu);" id="btnResetProg" type="button">🗑 学習履歴をすべてリセット</button>
        </div>
      </div>
    `;
    modalRoot.classList.remove("hidden");
    const close = () => modalRoot.classList.add("hidden");
    document.getElementById("btnCloseModal").addEventListener("click", close);

    document.getElementById("btnExportCsv").addEventListener("click", () => {
      const all = window.KobunStorage.getMergedWords();
      const lines = ["番号,章,古文単語,漢字,品詞,意味,イメージの核,覚え方ヒント"];
      all.forEach((w) => {
        const cols = [formatWordNo(w), w.chapter, w.word, w.kanji, w.pos, w.meanings.join("／"), w.core, w.tip]
          .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`);
        lines.push(cols.join(","));
      });
      const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "kobun300_keigo30.csv";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("btnResetCustom").addEventListener("click", () => {
      if (confirm("単語のカスタム編集をすべて元に戻しますか？")) {
        window.KobunStorage.resetOverrides();
        close();
        renderWordbook();
      }
    });

    document.getElementById("btnResetProg").addEventListener("click", () => {
      if (confirm("学習履歴・XP・苦手リストをすべて初期化しますか？")) {
        window.KobunStorage.resetProgress();
        close();
        goHome();
      }
    });
  }

  // =========================================================================
  // 📝 確認テスト実践編（100点満点：大問1(20点)＋大問2(40点)＋大問3(40点)）
  // =========================================================================
  const CIRCLED = ["①", "②", "③", "④", "⑤"];

  function startExam(pool, label, testId = null, pages = "") {
    stopTimers();
    const all = window.KobunStorage.getMergedWords();
    appState.session = {
      mode: "exam",
      exam: window.KobunExam.createExam(pool, all, label, testId, pages)
    };
    appState.view = "exam";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderExamKobunHtml(item) {
    const span = extractClozeSpan(item);
    return span.found
      ? `${esc(span.before)}<span class="cloze-underline">${esc(span.target)}</span>${esc(span.after)}`
      : esc(item.example.kobun);
  }

  function renderExam() {
    setActiveNav("exam_quick");
    const ex = appState.session.exam;
    const acct = window.KobunProfile.getActiveAccount();
    const tests = window.KOBUN_TESTS || [];
    const usedOpts = new Set(ex.sec1.map((q) => q.selectedOptIdx).filter((v) => v >= 0));
    const roundTitle = ex.testId ? `第${ex.testId}回` : "実践編";

    const unansweredCount =
      ex.sec1.filter((q) => q.selectedOptIdx < 0).length +
      ex.sec2.filter((q) => q.selectedIdx < 0).length +
      ex.sec3.filter((q) => !String(q.userInput || "").trim()).length;

    root.innerHTML = `
      <div style="max-width:860px;margin:0 auto 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-ghost btn-sm" id="btnQuitGame" type="button">← ホームへ戻る</button>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select class="select-input" id="examQuickRange" aria-label="テスト範囲を切替">
            ${tests.map((t) => `<option value="${t.id}" ${ex.testId === t.id ? "selected" : ""}>${esc(t.label)}（${esc(t.pages)} / No.${t.startId}〜${t.endId}）</option>`).join("")}
          </select>
          <button class="btn btn-ghost btn-sm" id="btnRegenExamTop" type="button">🔄 別問題を作る</button>
        </div>
      </div>

      <article class="exam-paper">
        <div class="exam-header-box">
          <div class="exam-round-cell">${esc(roundTitle)}</div>
          <div class="exam-title-cell">
            <div style="font-size:0.75rem;color:var(--ink-muted);">ことのは道場・古文単語300＋敬語30</div>
            <div style="font-family:var(--font-serif);font-weight:800;font-size:1.08rem;">
              確認テスト実践編【${esc(ex.label)}】
            </div>
            <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:2px;">
              氏名：<strong>${acct ? esc(acct.avatar + " " + acct.name) : "入門生"}</strong>
            </div>
          </div>
          <div class="exam-score-cell">
            <div style="font-size:0.72rem;color:var(--ink-muted);">得点</div>
            ${ex.graded
              ? `<div class="exam-red-score">${ex.score}<span style="font-size:0.9rem;color:var(--ink-muted);">/100</span></div>`
              : `<div style="font-family:var(--font-serif);font-size:1.3rem;font-weight:700;color:var(--ink-faint);">　 / 100</div>`}
          </div>
        </div>

        <!-- 大問1：訳語マッチング（重複ゼロ・動的配点） -->
        <section class="exam-sec">
          <h3 class="exam-sec-head">
            <span class="exam-sec-num">1</span>
            <span>次の古語の訳語としてあてはまるものを、それぞれ後の①〜${CIRCLED[ex.sec1Options.length - 1] || "⑤"}から選べ。（各${ex.layout.p1}点・計${ex.sec1.length * ex.layout.p1}点）</span>
          </h3>

          <div class="exam-word-bank">
            ${ex.sec1Options.map((o, idx) => `
              <span><strong>${CIRCLED[idx]}</strong> ${esc(o.text)}</span>
            `).join("")}
          </div>

          ${ex.sec1.map((q, qi) => `
            <div class="exam-match-row">
              <div class="exam-match-word">
                <span style="color:var(--ink-muted);font-size:0.85rem;margin-right:6px;">${qi + 1}</span>
                ${esc(q.word.word)}
                ${q.word.kanji ? `<span style="font-size:0.78rem;color:var(--ink-muted);font-weight:400;">【${esc(q.word.kanji)}】</span>` : ""}
              </div>
              <div class="num-btn-row">
                ${ex.sec1Options.map((_, oi) => {
                  const sym = CIRCLED[oi];
                  let cls = "";
                  if (ex.graded) {
                    if (oi === q.correctOptIdx) cls = "grade-ok";
                    else if (oi === q.selectedOptIdx) cls = "grade-ng";
                  } else {
                    if (oi === q.selectedOptIdx) cls = "picked";
                    else if (usedOpts.has(oi)) cls = "used-elsewhere";
                  }
                  return `<button class="num-btn ${cls}" data-s1q="${qi}" data-s1o="${oi}" ${ex.graded ? "disabled" : ""} type="button">${sym}</button>`;
                }).join("")}
                ${ex.graded ? `<span class="red-mark ${q.isCorrect ? "ok" : "ng"}" style="margin-left:6px;align-self:center;">${q.isCorrect ? `⭕ +${ex.layout.p1}` : `❌ 正解:${CIRCLED[q.correctOptIdx]}`}</span>` : ""}
              </div>
            </div>
          `).join("")}
        </section>

        <!-- 大問2：例文［訳］空欄 四択 -->
        <section class="exam-sec">
          <h3 class="exam-sec-head">
            <span class="exam-sec-num">2</span>
            <span>次の各文の［訳］の空欄にあてはまる語句を、それぞれ後の①〜④から選べ。（各${ex.layout.p2}点・計${ex.sec2.length * ex.layout.p2}点）</span>
          </h3>

          ${ex.sec2.map((q, qi) => `
            <div class="exam-q-card ${ex.graded ? (q.isCorrect ? "graded-ok" : "graded-ng") : ""}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span class="tag tag-ai">問${qi + 1}（${esc(formatWordNo(q.word))}）</span>
                ${ex.graded ? `<span class="red-mark ${q.isCorrect ? "ok" : "ng"}">${q.isCorrect ? `⭕ +${ex.layout.p2}点` : `❌ 正解：${esc(q.blank.target)}`}</span>` : ""}
              </div>
              <div class="exam-kobun-line">${renderExamKobunHtml(q.word)}</div>
              <div class="exam-modern-line">
                <span class="exam-yaku-tag">訳</span>
                ${esc(q.blank.before)}<span class="exam-blank-slot">${ex.graded ? esc(q.blank.target) : "　　　"}</span>${esc(q.blank.after)}
              </div>
              <div class="exam-choice-grid">
                ${q.choices.map((c, ci) => {
                  let cls = "";
                  if (ex.graded) {
                    if (c.isCorrect) cls = "grade-ok";
                    else if (ci === q.selectedIdx) cls = "grade-ng";
                  } else if (ci === q.selectedIdx) {
                    cls = "picked";
                  }
                  return `
                    <button class="exam-opt-btn ${cls}" data-s2q="${qi}" data-s2c="${ci}" ${ex.graded ? "disabled" : ""} type="button">
                      <strong>${CIRCLED[ci]}</strong>
                      <span>${esc(c.text)}</span>
                    </button>
                  `;
                }).join("")}
              </div>
              ${ex.graded ? `<div style="font-size:0.8rem;color:var(--ink-muted);margin-top:8px;">💡 <strong>${esc(q.word.word)}</strong>：${esc(q.word.meanings.join("／"))}（核：${esc(q.word.core)}）</div>` : ""}
            </div>
          `).join("")}
        </section>

        <!-- 大問3：例文［訳］空欄 記述 -->
        <section class="exam-sec">
          <h3 class="exam-sec-head">
            <span class="exam-sec-num">3</span>
            <span>次の各文の［訳］の空欄にあてはまる語句を、それぞれ答えよ。（各${ex.layout.p3}点・計${ex.sec3.length * ex.layout.p3}点）</span>
          </h3>

          ${ex.sec3.map((q, qi) => `
            <div class="exam-q-card ${ex.graded ? (q.isCorrect ? "graded-ok" : "graded-ng") : ""}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:8px;flex-wrap:wrap;">
                <span class="tag tag-ai">問${qi + 1}（${esc(formatWordNo(q.word))}）</span>
                ${ex.graded ? `
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="red-mark ${q.isCorrect ? "ok" : "ng"}">${q.isCorrect ? `⭕ +${ex.layout.p3}点` : "❌ 0点"}</span>
                    <button class="btn btn-ghost btn-sm" data-s3-toggle="${qi}" style="padding:3px 9px;font-size:0.74rem;" type="button">
                      ${q.isCorrect ? "×に修正" : "○にする（自己採点）"}
                    </button>
                  </div>
                ` : ""}
              </div>
              <div class="exam-kobun-line">${renderExamKobunHtml(q.word)}</div>
              <div class="exam-modern-line">
                <span class="exam-yaku-tag">訳</span>
                ${esc(q.blank.before)}<span class="exam-blank-slot">${ex.graded ? esc(q.blank.target) : "　　　"}</span>${esc(q.blank.after)}
              </div>

              ${!ex.graded ? `
                <input
                  class="exam-write-input"
                  type="text"
                  data-s3-input="${qi}"
                  placeholder="空欄に入る現代語訳を入力..."
                  value="${esc(q.userInput)}"
                  autocomplete="off"
                />
              ` : `
                <div style="font-size:0.9rem;margin-top:6px;">
                  <div>あなたの解答：<strong>${q.userInput ? esc(q.userInput) : "（未記入）"}</strong></div>
                  <div style="color:var(--matcha);font-weight:700;">模範解答：${esc(q.blank.target)}（${esc(q.word.meanings.join("／"))}）</div>
                  <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:4px;">💡 核：${esc(q.word.core)} ／ ${esc(q.word.tip)}</div>
                </div>
              `}
            </div>
          `).join("")}
        </section>

        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:16px;">
          ${!ex.graded ? `
            <button class="btn btn-primary" id="btnGradeExam" type="button" style="min-width:240px;font-size:1rem;padding:13px 26px;">
              🔴 採点する（100点満点）${unansweredCount > 0 ? `（残り${unansweredCount}問）` : ""}
            </button>
          ` : `
            ${ex.missed && ex.missed.length > 0 ? `<button class="btn btn-primary" id="btnExamRetryMissed" type="button">🔥 間違えた${ex.missed.length}語を四択で復習</button>` : ""}
            <button class="btn btn-ai" id="btnRegenExamBottom" type="button">🔄 同じ範囲で別パターンテスト</button>
            <button class="btn btn-ghost" id="btnExamGoHome" type="button">道場ホームへ戻る</button>
          `}
        </div>
      </article>
    `;

    document.getElementById("btnQuitGame").addEventListener("click", goHome);
    document.getElementById("examQuickRange").addEventListener("change", (e) => {
      const tid = Number(e.target.value);
      const t = tests.find((x) => x.id === tid);
      if (!t) return;
      appState.selectedTestId = tid;
      appState.scopeMode = "test";
      startExam(window.KobunStorage.getWordsForTest(tid), `${t.label}（${t.pages}）`, tid, t.pages);
    });

    const regen = () => startExam(ex.pool, ex.label, ex.testId, ex.pages);
    document.getElementById("btnRegenExamTop").addEventListener("click", regen);

    if (!ex.graded) {
      root.querySelectorAll("[data-s1q]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const qi = Number(btn.dataset.s1q);
          const oi = Number(btn.dataset.s1o);
          ex.sec1[qi].selectedOptIdx = ex.sec1[qi].selectedOptIdx === oi ? -1 : oi;
          window.KobunSound.flip();
          renderExam();
        });
      });

      root.querySelectorAll("[data-s2q]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ex.sec2[Number(btn.dataset.s2q)].selectedIdx = Number(btn.dataset.s2c);
          window.KobunSound.flip();
          renderExam();
        });
      });

      root.querySelectorAll("[data-s3-input]").forEach((inp) => {
        inp.addEventListener("input", () => {
          ex.sec3[Number(inp.dataset.s3Input)].userInput = inp.value;
        });
      });

      document.getElementById("btnGradeExam").addEventListener("click", () => {
        const curUnanswered =
          ex.sec1.filter((q) => q.selectedOptIdx < 0).length +
          ex.sec2.filter((q) => q.selectedIdx < 0).length +
          ex.sec3.filter((q) => !String(q.userInput || "").trim()).length;
        if (curUnanswered > 0 && !confirm(`まだ未解答が ${curUnanswered} 問ありますが、このまま採点しますか？`)) {
          return;
        }
        window.KobunExam.gradeExam(ex);

        // 全15問の学習履歴＆小判＆経験値を記録！
        const allItems = [...ex.sec1, ...ex.sec2, ...ex.sec3];
        let lastRes = null;
        let correctCnt = 0;
        allItems.forEach((q) => {
          if (q.isCorrect) correctCnt += 1;
          lastRes = window.KobunStorage.recordAnswer(q.word.id, q.isCorrect, q.isCorrect ? 12 : 2, { mode: "cloze", combo: 0 });
        });
        if (ex.testId) {
          window.KobunStorage.recordTestScore(ex.testId, ex.score, 100);
        }
        const sesRes = window.KobunStorage.recordSessionComplete("cloze", {
          perfectQuiz10: ex.score === 100,
          bonusXp: ex.score === 100 ? 150 : ex.score >= 80 ? 80 : 30
        });
        handleProgressEffects(lastRes);
        handleProgressEffects(sesRes);

        if (ex.score >= 80) {
          window.KobunSound.fanfare();
          spawnSakura(ex.score === 100 ? 30 : 20);
        } else {
          window.KobunSound.match();
        }
        showToast("📝", `採点完了！ ${ex.score} / 100点`, ex.score === 100 ? "満点おめでとう！ボーナス獲得！" : "赤ペン解説で復習しよう！", ex.score === 100);
        renderExam();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    } else {
      root.querySelectorAll("[data-s3-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const qi = Number(btn.dataset.s3Toggle);
          const q = ex.sec3[qi];
          q.overrideCorrect = !q.isCorrect;
          window.KobunExam.recalcScore(ex);
          if (ex.testId) window.KobunStorage.recordTestScore(ex.testId, ex.score, 100);
          renderExam();
        });
      });
      const btnRetry = document.getElementById("btnExamRetryMissed");
      if (btnRetry) btnRetry.addEventListener("click", () => startQuiz(ex.missed, "🔥 確認テストミス復習", ex.missed.length));
      document.getElementById("btnRegenExamBottom").addEventListener("click", regen);
      document.getElementById("btnExamGoHome").addEventListener("click", goHome);
    }
  }

  // =========================================================================
  // 🎰 和風きせかえガチャ＆ワードローブ画面
  // =========================================================================
  function renderGacha() {
    setActiveNav("gacha");
    const prog = window.KobunGacha.ensureGachaState(window.KobunStorage.loadProgress());
    const inv = new Set(prog.inventory);
    const eq = prog.equipped;
    const allItems = window.KobunGacha.ITEMS;
    const ownedCount = allItems.filter((i) => inv.has(i.id)).length;
    const filtered = appState.gachaTab === "all" ? allItems : allItems.filter((i) => i.cat === appState.gachaTab);

    const catLabel = { theme: "🎨 テーマ", effect: "✨ エフェクト", decor: "🖼 バナー装飾" };

    root.innerHTML = `
      <section class="gacha-stage">
        <div class="gacha-chest">🎰</div>
        <h1 style="font-family:var(--font-serif);margin:0 0 6px;font-size:clamp(1.4rem,3vw,2rem);">平安きせかえガチャ</h1>
        <p style="margin:0;opacity:0.9;font-size:0.9rem;">
          古文単語を覚えて貯めた「🪙 小判」で、ホーム画面のテーマ色・和柄装飾・正解エフェクトを当てよう！
        </p>

        <div class="gacha-rates">
          <span><span class="rarity-pill rarity-R">R</span> 56%</span>
          <span><span class="rarity-pill rarity-SR">SR</span> 30%</span>
          <span><span class="rarity-pill rarity-SSR">SSR</span> 11%</span>
          <span><span class="rarity-pill rarity-UR">UR</span> 3%</span>
          <span style="opacity:0.85;">※かぶりは小判還元！</span>
        </div>

        <div style="font-size:1.15rem;font-weight:800;margin-bottom:16px;">
          所持小判：🪙 <span style="color:#fde047;font-size:1.45rem;">${prog.coins}</span> 枚
          <span style="font-size:0.82rem;opacity:0.8;margin-left:10px;">コレクション ${ownedCount} / ${allItems.length} 種</span>
        </div>

        <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;">
          <button class="btn btn-primary" id="btnPull1" type="button" style="min-width:190px;">
            🎴 1回引く（🪙 ${window.KobunGacha.COST_SINGLE}）
          </button>
          <button class="btn" id="btnPull10" type="button" style="min-width:230px;background:linear-gradient(135deg,#f59e0b,#ec4899);color:#fff;box-shadow:0 6px 20px rgba(236,72,153,0.4);">
            ✨ 10連ガチャ（🪙 ${window.KobunGacha.COST_TEN}・SR以上1枠確定！）
          </button>
        </div>
      </section>

      <div class="toolbar" style="justify-content:space-between;">
        <div style="font-size:0.84rem;">
          <strong>🪙 小判の貯め方：</strong>
          正解ごとに +8〜12枚 ／ おみくじ +50〜100枚 ／ 10問満点 +80枚 ／ サバイバル突破 +120枚 ／ ミッション全達成 +200枚
        </div>
        <button class="btn btn-ghost btn-sm" id="btnTestEquippedFx" type="button">✨ 装備中エフェクトを再生</button>
      </div>

      <div class="section-head">
        <h2 class="section-title">👘 きせかえワードローブ（${ownedCount} / ${allItems.length}）</h2>
        <div class="seg-group">
          <button class="seg-btn ${appState.gachaTab === "all" ? "active" : ""}" data-gtab="all" type="button">すべて</button>
          <button class="seg-btn ${appState.gachaTab === "theme" ? "active" : ""}" data-gtab="theme" type="button">🎨 テーマ</button>
          <button class="seg-btn ${appState.gachaTab === "effect" ? "active" : ""}" data-gtab="effect" type="button">✨ エフェクト</button>
          <button class="seg-btn ${appState.gachaTab === "decor" ? "active" : ""}" data-gtab="decor" type="button">🖼 バナー装飾</button>
        </div>
      </div>

      <div class="wardrobe-grid">
        ${filtered.map((item) => {
          const owned = inv.has(item.id);
          const isEq = eq[item.cat] === item.id;
          return `
            <div class="cosmetic-card ${isEq ? "equipped" : ""} ${!owned ? "locked" : ""}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="rarity-pill rarity-${item.rarity}">${item.rarity}</span>
                <span class="tag">${catLabel[item.cat]}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:1.55rem;">${item.icon}</span>
                <strong style="font-family:var(--font-serif);font-size:1rem;">${esc(item.name)}</strong>
              </div>
              <div style="font-size:0.78rem;color:var(--ink-muted);flex:1;">${esc(item.desc)}</div>
              ${item.preview ? `
                <div class="swatch-row">
                  ${item.preview.map((c) => `<span class="swatch-dot" style="background:${c};"></span>`).join("")}
                </div>
              ` : ""}
              <div style="display:flex;gap:6px;margin-top:4px;">
                ${!owned
                  ? `<span class="tag">🔒 ガチャで入手</span>`
                  : isEq
                    ? `<span class="tag tag-shu">✨ 装備中</span>`
                    : `<button class="btn btn-ai btn-sm" data-equip="${item.id}" type="button">装備する</button>`}
                ${owned && item.cat === "effect"
                  ? `<button class="btn btn-ghost btn-sm" data-preview-fx="${item.id}" type="button">試す</button>`
                  : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;

    document.getElementById("btnPull1").addEventListener("click", () => runGachaPull(1));
    document.getElementById("btnPull10").addEventListener("click", () => runGachaPull(10));
    document.getElementById("btnTestEquippedFx").addEventListener("click", () => {
      window.KobunSound.fanfare();
      window.KobunGacha.playEffect(null, 24);
    });

    root.querySelectorAll("[data-gtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.gachaTab = btn.dataset.gtab;
        renderGacha();
      });
    });

    root.querySelectorAll("[data-equip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.equip;
        window.KobunGacha.equip(id);
        const item = window.KobunGacha.getItem(id);
        window.KobunSound.match();
        if (item.cat === "effect") window.KobunGacha.playEffect(id, 22);
        showToast(item.icon, `「${item.name}」を装備しました！`, "ホーム画面にすぐ反映されます！");
        renderGacha();
      });
    });

    root.querySelectorAll("[data-preview-fx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.KobunSound.correct(3);
        window.KobunGacha.playEffect(btn.dataset.previewFx, 22);
      });
    });
  }

  function runGachaPull(count) {
    const res = window.KobunGacha.pull(count);
    if (!res.ok) {
      alert(res.error);
      return;
    }
    syncTopAccountPill();
    window.KobunSound.gacha(res.bestRarity);
    if (res.bestRarity === "UR") window.KobunGacha.playEffect("fx_hanabi", 28);
    else if (res.bestRarity === "SSR") window.KobunGacha.playEffect("fx_meteor", 20);
    else if (res.bestRarity === "SR") window.KobunGacha.playEffect("fx_gold", 22);
    else window.KobunGacha.playEffect(null, 14);

    const catName = { theme: "テーマ", effect: "エフェクト", decor: "装飾" };
    const headline =
      res.bestRarity === "UR" ? "🌈 神話レア（UR）降臨！！" :
      res.bestRarity === "SSR" ? "✨ 極レア（SSR）的中！！" :
      res.bestRarity === "SR" ? "🔮 スーパーレア（SR）獲得！" :
      "🎴 ガチャ結果";

    modalRoot.innerHTML = `
      <div class="modal-box" style="max-width:680px;text-align:center;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h3 style="font-family:var(--font-serif);margin:0;">${headline}</h3>
          <button class="icon-btn" id="btnCloseModal" type="button">✕</button>
        </div>
        ${res.totalRefund > 0 ? `<div style="font-size:0.82rem;color:var(--yamabuki);font-weight:700;margin-bottom:6px;">重複アイテム分として 🪙 +${res.totalRefund} 小判が還元されました！</div>` : ""}

        <div class="gacha-results-grid">
          ${res.results.map((r, i) => `
            <div class="gacha-drop-card drop-${r.item.rarity}" style="animation-delay:${i * 0.05}s;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span class="rarity-pill rarity-${r.item.rarity}">${r.item.rarity}</span>
                ${r.isNew ? `<span class="tag tag-shu" style="font-size:0.65rem;">NEW!</span>` : `<span class="tag" style="font-size:0.65rem;">🪙+${r.refund}</span>`}
              </div>
              <div style="font-size:2rem;margin:4px 0;">${r.item.icon}</div>
              <div style="font-family:var(--font-serif);font-weight:700;font-size:0.86rem;line-height:1.3;">${esc(r.item.name)}</div>
              <div style="font-size:0.7rem;color:var(--ink-muted);margin:3px 0 8px;">${catName[r.item.cat]}</div>
              <button class="btn btn-ai btn-sm" data-modal-equip="${r.item.id}" style="width:100%;padding:4px 8px;font-size:0.74rem;" type="button">いま装備する</button>
            </div>
          `).join("")}
        </div>

        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-ghost" id="btnCloseGachaRes" type="button">閉じる</button>
          ${res.coinsLeft >= window.KobunGacha.COST_SINGLE ? `<button class="btn btn-primary" id="btnPullAgain1" type="button">もう1回引く（🪙100）</button>` : ""}
        </div>
      </div>
    `;
    modalRoot.classList.remove("hidden");

    const close = () => {
      modalRoot.classList.add("hidden");
      renderGacha();
    };
    document.getElementById("btnCloseModal").addEventListener("click", close);
    document.getElementById("btnCloseGachaRes").addEventListener("click", close);
    const btnAgain = document.getElementById("btnPullAgain1");
    if (btnAgain) btnAgain.addEventListener("click", () => runGachaPull(1));

    modalRoot.querySelectorAll("[data-modal-equip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.modalEquip;
        window.KobunGacha.equip(id);
        const item = window.KobunGacha.getItem(id);
        btn.textContent = "✨ 装備済み";
        btn.disabled = true;
        if (item.cat === "effect") window.KobunGacha.playEffect(id, 20);
        showToast(item.icon, `「${item.name}」を装備！`, "デザインが変わりました！");
      });
    });
  }

  // =========================================================================
  // 番付（パブリックランキング）画面
  // =========================================================================
  function loadCloudRankingAsync() {
    if (!window.KobunCloud || appState.cloudRankLoading) return;
    appState.cloudRankLoading = true;
    window.KobunCloud.fetchPublicRanking(appState.rankCategory).then((res) => {
      appState.cloudRankLoading = false;
      appState.cloudRankRows = res.ok ? res.rows : null;
      if (appState.view === "ranking") renderRanking(true);
    }).catch(() => {
      appState.cloudRankLoading = false;
    });
  }

  function renderRanking(skipFetch = false) {
    setActiveNav("ranking");
    if (!skipFetch && window.KobunCloud) {
      loadCloudRankingAsync();
    }
    const all = window.KobunStorage.getMergedWords();
    const isCloudLive = window.KobunCloud && window.KobunCloud.isAvailable() && Array.isArray(appState.cloudRankRows);
    const board = window.KobunProfile.getLeaderboard(
      appState.rankCategory,
      appState.rankShowNpc,
      all,
      isCloudLive ? appState.cloudRankRows : null
    );
    const selfRow = board.find((r) => r.isSelf);
    const unit = appState.rankCategory === "blitz" ? "点" : appState.rankCategory === "tests" ? "回" : " XP";
    const friends = window.KobunProfile.loadFriends();

    root.innerHTML = `
      <div class="section-head" style="margin-top:0;">
        <h2 class="section-title">🏆 道場番付（${isCloudLive ? "🌐 全国パブリック" : "ランキング"}）</h2>
        <div class="seg-group">
          <button class="seg-btn ${appState.rankCategory === "xp" ? "active" : ""}" data-rcat="xp" type="button">⭐ 総XP・レベル</button>
          <button class="seg-btn ${appState.rankCategory === "blitz" ? "active" : ""}" data-rcat="blitz" type="button">⚡ 一閃60秒</button>
          <button class="seg-btn ${appState.rankCategory === "tests" ? "active" : ""}" data-rcat="tests" type="button">💯 テスト満点数</button>
        </div>
      </div>

      <div class="selected-test-bar" style="border-color:var(--ai);">
        <div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
            <span class="tag ${isCloudLive ? "tag-matcha" : "tag-yamabuki"}">${isCloudLive ? "🌐 クラウド公開ランキング稼働中" : "📡 ローカル＆友達コード番付"}</span>
            <span style="font-size:0.8rem;color:var(--ink-muted);">あなたの現在の順位</span>
          </div>
          <div style="font-family:var(--font-serif);font-size:1.38rem;font-weight:800;">
            ${selfRow ? `${selfRow.avatar} ${esc(selfRow.name)}：第 <span style="color:var(--shu);">${selfRow.rank}</span> 位（${selfRow.metricVal}${unit}）` : "ログインすると全国番付に載ります！"}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <label style="font-size:0.84rem;font-weight:600;display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="chkShowNpc" ${appState.rankShowNpc ? "checked" : ""} /> 平安文豪ライバルを表示
          </label>
          ${isCloudLive
            ? `<button class="btn btn-ai btn-sm" id="btnRefreshCloudRank" type="button">🔄 最新に更新</button>`
            : `<button class="btn btn-ai btn-sm" id="btnCopyRankCode" type="button">📤 自分の番付コードをコピー</button>
               <button class="btn btn-primary btn-sm" id="btnAddFriendCode" type="button">➕ 友達を番付に追加</button>`}
        </div>
      </div>

      <div class="rank-list">
        ${board.map((r) => {
          const medal = r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : `${r.rank}`;
          const badge = r.isSelf ? `<span class="tag tag-shu">あなた</span>`
            : r.isCloud ? `<span class="tag tag-matcha">全国プレイヤー</span>`
            : r.isFriend ? `<span class="tag tag-matcha">友達</span>`
            : r.isNpc ? `<span class="tag">平安ライバル</span>`
            : `<span class="tag tag-ai">同端末</span>`;
          return `
            <div class="rank-row ${r.isSelf ? "is-self" : ""}">
              <div class="rank-pos">${medal}</div>
              <div class="rank-avatar">${esc(r.avatar)}</div>
              <div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong>${esc(r.name)}</strong>
                  <span class="tag tag-yamabuki">Lv.${r.level}</span>
                  ${badge}
                </div>
                <div style="font-size:0.78rem;color:var(--ink-muted);">
                  定着 ${r.mastered}/330語 ・ 満点テスト ${r.perfectTests}回 ・ 一閃 ${r.blitzBest}点
                </div>
              </div>
              <div class="rank-score">
                ${r.metricVal}${unit}
                ${r.isFriend ? `<div><button class="btn btn-ghost btn-sm" data-rm-friend="${esc(r.id)}" style="padding:2px 8px;font-size:0.7rem;margin-top:4px;" type="button">削除</button></div>` : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <div class="notice-foot">
        ${isCloudLive
          ? "🌐 Netlify Database と連携中！パスワード付きアカウントでログインした全国すべてのプレイヤーがリアルタイムに番付へ反映されます。"
          : `💡 静的公開モードでは、自分の番付コードをコピーしてLINE等で友達と送り合うだけでクラスメイト番付が作れます（登録中の友達：${friends.length}人）。GitHub連携デプロイを行うと自動で全国クラウド番付に切り替わります！`}
      </div>
    `;

    root.querySelectorAll("[data-rcat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.rankCategory = btn.dataset.rcat;
        renderRanking();
      });
    });

    document.getElementById("chkShowNpc").addEventListener("change", (e) => {
      appState.rankShowNpc = e.target.checked;
      renderRanking(true);
    });

    const btnRefresh = document.getElementById("btnRefreshCloudRank");
    if (btnRefresh) {
      btnRefresh.addEventListener("click", () => {
        window.KobunCloud.syncNow().finally(() => loadCloudRankingAsync());
      });
    }

    const btnCopyRank = document.getElementById("btnCopyRankCode");
    if (btnCopyRank) {
      btnCopyRank.addEventListener("click", () => {
        const code = window.KobunProfile.buildMyRankCode(all);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(() => {
            showToast("📤", "番付コードをコピーしました！", "友達に送って対戦しよう！");
          }).catch(() => prompt("以下の番付コードをコピーして友達に送ってください：", code));
        } else {
          prompt("以下の番付コードをコピーして友達に送ってください：", code);
        }
      });
    }

    const btnAddFr = document.getElementById("btnAddFriendCode");
    if (btnAddFr) {
      btnAddFr.addEventListener("click", () => {
        modalRoot.innerHTML = `
          <div class="modal-box">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <h3 style="font-family:var(--font-serif);margin:0;">➕ 友達の番付コードを追加</h3>
              <button class="icon-btn" id="btnCloseModal" type="button">✕</button>
            </div>
            <p style="font-size:0.85rem;color:var(--ink-muted);margin-top:0;">
              友達から送られた「KOTONOHA-RANK-...」のコードを貼り付けると番付表に表示されます。
            </p>
            <form id="friendCodeForm">
              <div class="form-field">
                <label>番付コード</label>
                <textarea name="code" rows="3" placeholder="KOTONOHA-RANK-..." required></textarea>
              </div>
              <div style="display:flex;justify-content:flex-end;gap:8px;">
                <button class="btn btn-ghost btn-sm" id="btnCancelModal" type="button">閉じる</button>
                <button class="btn btn-primary btn-sm" type="submit">番付に追加</button>
              </div>
            </form>
          </div>
        `;
        modalRoot.classList.remove("hidden");
        const close = () => modalRoot.classList.add("hidden");
        document.getElementById("btnCloseModal").addEventListener("click", close);
        document.getElementById("btnCancelModal").addEventListener("click", close);
        document.getElementById("friendCodeForm").addEventListener("submit", (e) => {
          e.preventDefault();
          const code = new FormData(e.target).get("code");
          const res = window.KobunProfile.importFriendRankCode(code);
          if (!res.ok) {
            alert(res.error);
            return;
          }
          close();
          showToast("🤝", `${res.entry.name}さんを番付に追加！`, "スコアを競い合おう！");
          renderRanking(true);
        });
      });
    }

    root.querySelectorAll("[data-rm-friend]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.KobunProfile.removeFriend(btn.dataset.rmFriend);
        renderRanking(true);
      });
    });
  }

  // =========================================================================
  // マイページ・パスワード認証・アカウント管理・実績バッジ画面
  // =========================================================================
  function renderProfile() {
    setActiveNav("profile");
    const all = window.KobunStorage.getMergedWords();
    const acct = window.KobunProfile.getActiveAccount();
    const accounts = window.KobunProfile.loadAccounts();
    const prog = window.KobunStorage.loadProgress();
    const lv = window.KobunProfile.getLevelInfo(prog.xp);
    const mastered = all.filter((w) => (prog.words[w.id]?.level || 0) >= 2).length;
    const accPct = prog.totalAnswered ? Math.round((prog.totalCorrect / prog.totalAnswered) * 100) : 0;
    const badgeSet = new Set(prog.badges || []);
    const cloudOn = window.KobunCloud && window.KobunCloud.isAvailable();

    root.innerHTML = `
      <section class="hero-banner">
        <div>
          <div class="hero-eyebrow">
            ${acct && acct.cloudSynced && cloudOn ? "☁️ クラウド保存中" : "💾 アカウント保護中"}
            ${acct && acct.username ? `・ID: @${esc(acct.username)}` : ""}
            ${acct && acct.passwordHash ? "・🔒 パスワード設定済" : "・🔓 パスワード未設定"}
          </div>
          <h1 style="display:flex;align-items:center;gap:10px;">
            <span>${acct ? esc(acct.avatar) : "🌸"}</span>
            <span>${acct ? esc(acct.name) : "名無しの歌人"}</span>
          </h1>
          <p class="hero-desc">
            称号：<strong>${lv.title.icon} ${esc(lv.title.name)}</strong> ／ 目標：${acct ? esc(acct.goal) : ""}
          </p>
          <div class="hero-level-bar">
            <div class="hero-level-meta">
              <span><strong>Lv.${lv.level}</strong>（${prog.xp} XP）</span>
              <span>次のLvまで ${lv.needXp - lv.currentXp} XP</span>
            </div>
            <div class="hero-xp-track"><div class="hero-xp-fill" style="width:${lv.pct}%"></div></div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;z-index:1;">
          <button class="btn btn-ghost btn-sm" id="btnEditMyProfile" style="color:#1e1b18;" type="button">✏ プロフィール編集</button>
          <button class="btn btn-ghost btn-sm" id="btnChangePass" style="color:#1e1b18;" type="button">🔒 パスワード設定・変更</button>
          <button class="btn btn-primary btn-sm" id="btnOpenLoginModal" type="button">🔑 ログイン／新規作成</button>
          <button class="btn btn-ghost btn-sm" id="btnLogoutAcct" style="color:#1e1b18;" type="button">🚪 ログアウト</button>
        </div>
      </section>

      <div class="result-metrics" style="margin-top:0;">
        <div class="metric-box">
          <div class="metric-val">${mastered}<span style="font-size:0.9rem;">/330</span></div>
          <div class="metric-lbl">定着済み単語</div>
        </div>
        <div class="metric-box">
          <div class="metric-val">${prog.totalAnswered}<span style="font-size:0.9rem;">問</span></div>
          <div class="metric-lbl">累計解答（正答率 ${accPct}%）</div>
        </div>
        <div class="metric-box">
          <div class="metric-val">${badgeSet.size}<span style="font-size:0.9rem;">/${window.KobunProfile.ACHIEVEMENTS.length}</span></div>
          <div class="metric-lbl">実績バッジ</div>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">👥 この端末のアカウント切替（${accounts.length}人）</h2>
        <span class="section-sub">パスワード設定済みアカウントは切替時にパスワード確認を行います</span>
      </div>
      <div class="chapter-grid">
        ${accounts.map((a) => {
          const ap = window.KobunStorage.loadProgressForAccount(a.id);
          const alv = window.KobunProfile.getLevelInfo(ap.xp);
          const isCur = acct && a.id === acct.id;
          return `
            <div class="chapter-card ${isCur ? "selected" : ""}" style="display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:1.5rem;">${esc(a.avatar)}</span>
                <span class="tag tag-yamabuki">Lv.${alv.level}</span>
              </div>
              <div class="chapter-name">${esc(a.name)} ${a.passwordHash ? "🔒" : ""}</div>
              <div style="font-size:0.76rem;color:var(--ink-muted);">@${esc(a.username || a.name)} ／ ${ap.xp} XP</div>
              <div style="display:flex;gap:6px;margin-top:4px;">
                ${isCur
                  ? `<span class="tag tag-shu">使用中</span>`
                  : `<button class="btn btn-ai btn-sm" data-sw-acct="${esc(a.id)}" type="button">切り替える</button>
                     <button class="btn btn-ghost btn-sm" data-del-acct="${esc(a.id)}" type="button">削除</button>`}
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <div class="section-head">
        <h2 class="section-title">🏆 実績バッジコレクション（${badgeSet.size} / ${window.KobunProfile.ACHIEVEMENTS.length}）</h2>
        <span class="section-sub">解除するごとに +50 XP ＆ 🪙 +50小判ボーナス！</span>
      </div>
      <div class="badge-grid">
        ${window.KobunProfile.ACHIEVEMENTS.map((ach) => {
          const ok = badgeSet.has(ach.id);
          return `
            <div class="badge-card ${ok ? "unlocked" : "locked"}">
              <div class="badge-icon">${ach.icon}</div>
              <div>
                <div style="font-weight:800;font-size:0.88rem;">${esc(ach.name)}</div>
                <div style="font-size:0.75rem;color:var(--ink-muted);">${esc(ach.desc)}</div>
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <div class="section-head">
        <h2 class="section-title">📲 データ保存・引き継ぎ（スマホ⇔PC間移行）</h2>
      </div>
      <div class="toolbar">
        ${cloudOn && acct && acct.cloudSynced ? `<button class="btn btn-matcha btn-sm" id="btnManualSync" type="button">☁️ いまクラウドへ保存</button>` : ""}
        <button class="btn btn-ai btn-sm" id="btnCopySaveCode" type="button">📤 引き継ぎコードをコピー</button>
        <button class="btn btn-ghost btn-sm" id="btnImportSaveCode" type="button">📥 引き継ぎコードから復元</button>
      </div>
    `;

    document.getElementById("btnEditMyProfile").addEventListener("click", () => openAccountModal(acct, false, "edit"));
    document.getElementById("btnOpenLoginModal").addEventListener("click", () => openAccountModal(null, false, "login"));
    document.getElementById("btnChangePass").addEventListener("click", () => openPasswordModal(acct));
    document.getElementById("btnLogoutAcct").addEventListener("click", () => {
      if (window.KobunCloud) window.KobunCloud.setToken("");
      showToast("🚪", "ログアウトしました", "別のID・パスワードでログインできます。");
      openAccountModal(null, false, "login");
    });

    const btnSync = document.getElementById("btnManualSync");
    if (btnSync) {
      btnSync.addEventListener("click", async () => {
        const r = await window.KobunCloud.syncNow();
        if (r && r.ok) showToast("☁️", "クラウドに保存しました！", "どの端末からでもIDとパスワードで続きから遊べます。");
        else alert("同期に失敗しました。ログイン状態を確認してください。");
      });
    }

    root.querySelectorAll("[data-sw-acct]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = accounts.find((a) => a.id === btn.dataset.swAcct);
        if (!target) return;
        if (target.passwordHash) {
          const pw = prompt(`「${target.name}」のパスワードを入力してください：`);
          if (pw === null) return;
          const h = await window.KobunCloud.hashLocalPassword(target.username || target.name, pw);
          if (h !== target.passwordHash) {
            alert("パスワードが違います。");
            return;
          }
        }
        window.KobunProfile.switchAccount(target.id);
        syncTopAccountPill();
        renderProfile();
      });
    });

    root.querySelectorAll("[data-del-acct]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (confirm("このアカウントの端末内学習データを削除しますか？")) {
          window.KobunProfile.deleteAccount(btn.dataset.delAcct);
          syncTopAccountPill();
          renderProfile();
        }
      });
    });

    document.getElementById("btnCopySaveCode").addEventListener("click", () => {
      const code = window.KobunProfile.exportAccountBackup();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => {
          showToast("📲", "引き継ぎコードをコピーしました！", "別のスマホ・PCで「復元」から読み込めます。");
        }).catch(() => prompt("以下の引き継ぎコードを保存してください：", code));
      } else {
        prompt("以下の引き継ぎコードを保存してください：", code);
      }
    });

    document.getElementById("btnImportSaveCode").addEventListener("click", () => {
      const code = prompt("引き継ぎコード（KOTONOHA-SAVE-...）を貼り付けてください：");
      if (!code) return;
      const res = window.KobunProfile.importAccountBackup(code);
      if (!res.ok) {
        alert(res.error);
        return;
      }
      syncTopAccountPill();
      showToast("✨", `${res.account.name}さんを復元しました！`, "学習データを引き継ぎました。");
      renderProfile();
    });
  }

  // パスワード設定・変更モーダル
  function openPasswordModal(acct) {
    if (!acct) return;
    const hasPw = Boolean(acct.passwordHash);
    modalRoot.innerHTML = `
      <div class="modal-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="font-family:var(--font-serif);margin:0;">🔒 パスワードの${hasPw ? "変更" : "設定"}</h3>
          <button class="icon-btn" id="btnCloseModal" type="button">✕</button>
        </div>
        <p style="font-size:0.84rem;color:var(--ink-muted);margin:0 0 14px;">
          アカウント（@${esc(acct.username || acct.name)}）に4文字以上のパスワードを設定します。パスワードは暗号化（ハッシュ化）して安全に保存されます。
        </p>
        <form id="pwForm">
          ${hasPw ? `
            <div class="form-field">
              <label>現在のパスワード</label>
              <input name="curPw" type="password" minlength="4" required />
            </div>
          ` : ""}
          <div class="form-field">
            <label>新しいパスワード（4文字以上）</label>
            <input name="newPw" type="password" minlength="4" required />
          </div>
          <div class="form-field">
            <label>新しいパスワード（確認）</label>
            <input name="newPw2" type="password" minlength="4" required />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
            <button class="btn btn-ghost btn-sm" id="btnCancelModal" type="button">閉じる</button>
            <button class="btn btn-primary btn-sm" type="submit">パスワードを保存</button>
          </div>
        </form>
      </div>
    `;
    modalRoot.classList.remove("hidden");
    const close = () => modalRoot.classList.add("hidden");
    document.getElementById("btnCloseModal").addEventListener("click", close);
    document.getElementById("btnCancelModal").addEventListener("click", close);

    document.getElementById("pwForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const curPw = String(fd.get("curPw") || "");
      const newPw = String(fd.get("newPw") || "");
      const newPw2 = String(fd.get("newPw2") || "");
      if (newPw !== newPw2) {
        alert("新しいパスワードが一致しません。");
        return;
      }
      const uname = acct.username || acct.name;
      if (hasPw) {
        const curHash = await window.KobunCloud.hashLocalPassword(uname, curPw);
        if (curHash !== acct.passwordHash) {
          alert("現在のパスワードが正しくありません。");
          return;
        }
        if (acct.cloudSynced && window.KobunCloud.isAvailable()) {
          const r = await window.KobunCloud.changePasswordCloud(curPw, newPw);
          if (!r.ok && !r.offline) {
            alert(r.error || "クラウドのパスワード変更に失敗しました。");
            return;
          }
        }
      }
      const newHash = await window.KobunCloud.hashLocalPassword(uname, newPw);
      window.KobunProfile.updateAccount(acct.id, { passwordHash: newHash, username: uname.toLowerCase() });
      close();
      showToast("🔒", "パスワードを保存しました！", "アカウントが保護されました。");
      renderProfile();
    });
  }

  // メール不要アカウント作成・ログイン・編集モーダル（ID＋パスワード対応）
  function openAccountModal(editAcct, isFirstVisit, initialTab = "register") {
    let tab = editAcct ? "edit" : initialTab; // 'register' | 'login' | 'edit'
    let selectedAvatar = editAcct ? editAcct.avatar : window.KobunProfile.AVATARS[0];
    const goals = window.KobunProfile.GOALS;
    const cloudOn = window.KobunCloud && window.KobunCloud.isAvailable();

    function drawModal() {
      modalRoot.innerHTML = `
        <div class="modal-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="font-family:var(--font-serif);margin:0;">
              ${tab === "edit" ? "✏ プロフィールを編集" : isFirstVisit ? "🌸 ことのは道場へようこそ！" : tab === "login" ? "🔑 アカウントにログイン" : "🆕 新規アカウント作成"}
            </h3>
            ${!isFirstVisit ? `<button class="icon-btn" id="btnCloseModal" type="button">✕</button>` : ""}
          </div>

          ${tab !== "edit" ? `
            <div class="seg-group" style="width:100%;display:grid;grid-template-columns:1fr 1fr;margin-bottom:12px;">
              <button class="seg-btn ${tab === "register" ? "active" : ""}" data-atab="register" type="button">🆕 新規登録（メール不要）</button>
              <button class="seg-btn ${tab === "login" ? "active" : ""}" data-atab="login" type="button">🔑 ログイン</button>
            </div>
          ` : ""}

          ${tab === "login" ? `
            <p style="font-size:0.84rem;color:var(--ink-muted);margin:0 0 12px;">
              ユーザーIDとパスワードを入力してログインします（${cloudOn ? "☁️ クラウド保存対応" : "💾 この端末の保存データからログイン"}）。
            </p>
            <form id="loginForm">
              <div class="form-field">
                <label>ユーザーID</label>
                <input name="username" maxlength="20" placeholder="例：sakura123" required />
              </div>
              <div class="form-field">
                <label>パスワード</label>
                <input name="password" type="password" minlength="4" placeholder="4文字以上" required />
              </div>
              <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
                ${!isFirstVisit ? `<button class="btn btn-ghost btn-sm" id="btnCancelModal" type="button">閉じる</button>` : ""}
                <button class="btn btn-primary" type="submit">ログインする</button>
              </div>
            </form>
          ` : `
            <p style="font-size:0.84rem;color:var(--ink-muted);margin:0 0 12px;">
              ${tab === "edit"
                ? "ニックネーム・アバター・目標を変更できます。"
                : `メールアドレス不要！ユーザーIDとパスワードを設定すると、レベル・テスト結果・ガチャ・${cloudOn ? "全国公開ランキング" : "番付ランキング"}がしっかり保存されます。`}
            </p>
            <form id="acctForm">
              <div class="form-field">
                <label>アバターを選ぶ</label>
                <div class="avatar-grid" id="avatarPicker">
                  ${window.KobunProfile.AVATARS.map((av) => `
                    <button class="avatar-opt ${av === selectedAvatar ? "selected" : ""}" data-av="${av}" type="button">${av}</button>
                  `).join("")}
                </div>
              </div>
              ${tab === "register" ? `
                <div class="form-field">
                  <label>ユーザーID（ログイン用・スペースなし2〜20文字）</label>
                  <input name="username" maxlength="20" placeholder="例：sakura_2026" required />
                </div>
                <div class="form-field">
                  <label>パスワード（4文字以上・アカウント保護用）</label>
                  <input name="password" type="password" minlength="4" placeholder="忘れないパスワードを設定" required />
                </div>
              ` : ""}
              <div class="form-field">
                <label>表示ニックネーム（番付に表示されます・最大14文字）</label>
                <input name="name" maxlength="14" placeholder="例：さくら、源氏マスター" value="${editAcct ? esc(editAcct.name) : ""}" required />
              </div>
              <div class="form-field">
                <label>目標ひとこと</label>
                <select name="goal">
                  ${goals.map((g) => `<option value="${esc(g)}" ${editAcct && editAcct.goal === g ? "selected" : ""}>${esc(g)}</option>`).join("")}
                </select>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:16px;flex-wrap:wrap;">
                ${isFirstVisit
                  ? `<button class="btn btn-ghost btn-sm" id="btnGuestStart" type="button">あとで設定してすぐ遊ぶ</button>`
                  : `<button class="btn btn-ghost btn-sm" id="btnCancelModal" type="button">閉じる</button>`}
                <button class="btn btn-primary" type="submit">${tab === "edit" ? "保存する" : "このアカウントで入門！"}</button>
              </div>
            </form>
          `}
        </div>
      `;
      modalRoot.classList.remove("hidden");

      const close = () => modalRoot.classList.add("hidden");
      const btnClose = document.getElementById("btnCloseModal");
      if (btnClose) btnClose.addEventListener("click", close);
      const btnCancel = document.getElementById("btnCancelModal");
      if (btnCancel) btnCancel.addEventListener("click", close);

      modalRoot.querySelectorAll("[data-atab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          tab = btn.dataset.atab;
          drawModal();
        });
      });

      const btnGuest = document.getElementById("btnGuestStart");
      if (btnGuest) {
        btnGuest.addEventListener("click", () => {
          window.KobunProfile.createAccount({ username: "guest_" + Date.now().toString(36), name: "入門生", avatar: "🌸", goal: goals[0] });
          close();
          syncTopAccountPill();
          render();
        });
      }

      const avPicker = document.getElementById("avatarPicker");
      if (avPicker) {
        avPicker.addEventListener("click", (e) => {
          const btn = e.target.closest("[data-av]");
          if (!btn) return;
          selectedAvatar = btn.dataset.av;
          document.querySelectorAll("#avatarPicker .avatar-opt").forEach((el) => {
            el.classList.toggle("selected", el.dataset.av === selectedAvatar);
          });
        });
      }

      const loginForm = document.getElementById("loginForm");
      if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const username = String(fd.get("username") || "").trim().toLowerCase();
          const password = String(fd.get("password") || "");

          // 1) クラウドが有効ならクラウドへログイン
          if (window.KobunCloud && await window.KobunCloud.checkHealth()) {
            const res = await window.KobunCloud.loginCloud({ username, password });
            if (res.ok) {
              const localHash = await window.KobunCloud.hashLocalPassword(username, password);
              const acct = window.KobunProfile.createAccount({
                username: res.user.username,
                name: res.user.displayName,
                avatar: res.user.avatar,
                goal: res.user.goal,
                passwordHash: localHash,
                cloudSynced: true
              });
              if (res.progress && typeof res.progress === "object") {
                window.KobunStorage.saveProgressForAccount(acct.id, res.progress);
              }
              close();
              syncTopAccountPill();
              showToast(acct.avatar, `おかえりなさい、${acct.name}さん！`, "☁️ クラウドから学習データを復元しました！");
              render();
              return;
            } else if (!res.offline) {
              alert(res.error || "ユーザーIDまたはパスワードが違います。");
              return;
            }
          }

          // 2) ローカル端末内のアカウントでパスワード照合
          const localAcct = window.KobunProfile.findAccountByUsername(username);
          if (!localAcct) {
            alert("そのユーザーIDのアカウントはこの端末に見つかりませんでした。");
            return;
          }
          if (localAcct.passwordHash) {
            const h = await window.KobunCloud.hashLocalPassword(username, password);
            if (h !== localAcct.passwordHash) {
              alert("パスワードが違います。");
              return;
            }
          }
          window.KobunProfile.switchAccount(localAcct.id);
          close();
          syncTopAccountPill();
          showToast(localAcct.avatar, `おかえりなさい、${localAcct.name}さん！`, "ログインしました。");
          render();
        });
      }

      const acctForm = document.getElementById("acctForm");
      if (acctForm) {
        acctForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const name = String(fd.get("name") || "").trim();
          const goal = String(fd.get("goal") || "").trim();

          if (tab === "edit" && editAcct) {
            window.KobunProfile.updateAccount(editAcct.id, { name, avatar: selectedAvatar, goal });
            if (editAcct.cloudSynced && window.KobunCloud) window.KobunCloud.scheduleSync();
            close();
            syncTopAccountPill();
            render();
            return;
          }

          const username = String(fd.get("username") || "").trim().toLowerCase();
          const password = String(fd.get("password") || "");
          if (username.length < 2 || /\s/.test(username)) {
            alert("ユーザーIDはスペースなしの2〜20文字で入力してください。");
            return;
          }
          if (password.length < 4) {
            alert("パスワードは4文字以上で設定してください。");
            return;
          }

          const localHash = await window.KobunCloud.hashLocalPassword(username, password);
          let cloudSynced = false;

          // クラウドが稼働中ならサーバーへアカウント作成！
          if (window.KobunCloud && await window.KobunCloud.checkHealth()) {
            const curProg = window.KobunStorage.loadProgress();
            const allW = window.KobunStorage.getMergedWords();
            const masteredCount = allW.filter((w) => (curProg.words[w.id]?.level || 0) >= 2).length;
            const perfectTests = Object.values(curProg.testScores || {}).filter((s) => s.bestPct === 100).length;
            const res = await window.KobunCloud.registerCloud({
              username, password, displayName: name, avatar: selectedAvatar, goal,
              progress: curProg, masteredCount, perfectTests
            });
            if (!res.ok && !res.offline) {
              alert(res.error || "登録に失敗しました。");
              return;
            }
            if (res.ok) cloudSynced = true;
          } else if (window.KobunProfile.findAccountByUsername(username)) {
            alert("そのユーザーIDはすでにこの端末に登録されています。別のIDにするか「ログイン」してください。");
            return;
          }

          window.KobunProfile.createAccount({
            username,
            name,
            avatar: selectedAvatar,
            goal,
            passwordHash: localHash,
            cloudSynced
          });
          close();
          syncTopAccountPill();
          showToast(
            selectedAvatar,
            `${name}さん、ようこそ！`,
            cloudSynced ? "☁️ クラウド保存＆全国番付に登録されました！" : "🔒 パスワード付きアカウントを作成しました！"
          );
          render();
        });
      }
    }

    drawModal();
  }

  modalRoot.addEventListener("click", (e) => {
    if (e.target === modalRoot) modalRoot.classList.add("hidden");
  });

  // =========================================================================
  // キーボードショートカット
  // =========================================================================
  document.addEventListener("keydown", (e) => {
    if (!modalRoot.classList.contains("hidden")) {
      if (e.key === "Escape") modalRoot.classList.add("hidden");
      return;
    }
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;

    const s = appState.session;
    if (appState.view === "quiz" || appState.view === "cloze" || appState.view === "survival" || appState.view === "keigo") {
      if (!s.answered && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < s.choices.length) handleQuizAnswer(idx);
      } else if (s.answered && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        if (appState.view === "quiz" || appState.view === "cloze") nextQuizQuestion();
        else if (appState.view === "survival") nextSurvivalQuestion();
        else {
          if (s.index + 1 >= s.questions.length) showResult();
          else {
            s.index += 1;
            s.answered = false;
            s.selectedIdx = -1;
            s.choices = buildKeigoChoices(s.questions[s.index], s.pool, s.subMode);
            render();
          }
        }
      }
    } else if (appState.view === "nepleague") {
      if (s.stage === "trolley" && s.status === "playing") {
        if (e.key === "ArrowLeft" || e.key === "1") handleTrolleyPick("left");
        else if (e.key === "ArrowRight" || e.key === "2") handleTrolleyPick("right");
      } else if (s.stage === "five" && s.status !== "playing" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        const btnNext = document.getElementById("btnNextQ");
        if (btnNext) btnNext.click();
      }
    } else if (appState.view === "blitz") {
      if (["1", "2", "3", "4"].includes(e.key)) {
        handleBlitzAnswer(Number(e.key) - 1);
      }
    } else if (appState.view === "flashcard") {
      if (e.key === " ") {
        e.preventDefault();
        s.flipped = !s.flipped;
        window.KobunSound.flip();
        renderFlashcard();
      } else if (s.flipped && e.key === "1") handleFlashRate("again");
      else if (s.flipped && e.key === "2") handleFlashRate("fuzzy");
      else if (s.flipped && e.key === "3") handleFlashRate("master");
    }
  });

  // =========================================================================
  // メインレンダラー
  // =========================================================================
  function render() {
    syncTopAccountPill();
    switch (appState.view) {
      case "home": renderHome(); break;
      case "exam": renderExam(); break;
      case "gacha": renderGacha(); break;
      case "ranking": renderRanking(); break;
      case "profile": renderProfile(); break;
      case "wordbook": renderWordbook(); break;
      case "quiz": renderQuiz(); break;
      case "cloze": renderCloze(); break;
      case "nepleague": renderNepLeague(); break;
      case "survival": renderSurvival(); break;
      case "blitz": renderBlitz(); break;
      case "match": renderMatch(); break;
      case "keigo": renderKeigo(); break;
      case "flashcard": renderFlashcard(); break;
      case "result": renderResult(); break;
      default: renderHome();
    }
  }

  initTopControls();
  render();
  if (window.KobunCloud) {
    window.KobunCloud.checkHealth().then((ok) => {
      if (ok && appState.view === "ranking") renderRanking();
    });
  }
  if (window.KobunProfile.loadAccounts().length === 0) {
    openAccountModal(null, true, "register");
  }
})();
