// 和風きせかえガチャ（テーマ色・エフェクト・ホーム装飾 全24種＋小判システム）
window.KobunGacha = (function () {
  const COST_SINGLE = 100;
  const COST_TEN = 900;

  const RARITY_INFO = {
    R:   { label: "R",   name: "レア",       weight: 56, refund: 30,  color: "#3b7352" },
    SR:  { label: "SR",  name: "スーパーレア", weight: 30, refund: 60,  color: "#7c4dff" },
    SSR: { label: "SSR", name: "極レア",     weight: 11, refund: 120, color: "#d4941e" },
    UR:  { label: "UR",  name: "神話レア",   weight: 3,  refund: 250, color: "#e84393" }
  };

  const ITEMS = [
    // --- 🎨 ホーム画面テーマ（8種） ---
    { id: "theme_default",  cat: "theme", rarity: "R",   icon: "📜", name: "和紙と藍（標準）",     desc: "落ち着いた伝統和紙と藍色の基本デザイン。", starter: true,  preview: ["#f8f3ea", "#1e3a5f", "#c83e37"] },
    { id: "theme_sakura",   cat: "theme", rarity: "R",   icon: "🌸", name: "桜吹雪の平安京",       desc: "淡い桜色と紅梅が華やぐ春の宮廷デザイン。", preview: ["#fff3f6", "#b83b5e", "#e86f8c"] },
    { id: "theme_matcha",   cat: "theme", rarity: "R",   icon: "🍵", name: "抹茶と竹林",           desc: "目に優しい若草色と深い抹茶の癒やしテーマ。", preview: ["#f1f6ef", "#2d5a3c", "#5b8c5a"] },
    { id: "theme_momiji",   cat: "theme", rarity: "SR",  icon: "🍁", name: "龍田川の紅葉",         desc: "朱と琥珀が鮮やかに映える錦秋のテーマ。",   preview: ["#fdf3ea", "#8e291e", "#d46a28"] },
    { id: "theme_ukiyoe",   cat: "theme", rarity: "SR",  icon: "🌊", name: "葛飾・浮世絵の藍",     desc: "力強い群青と波しぶきのクールな和モダン。",   preview: ["#edf3f8", "#102e52", "#2b6cb0"] },
    { id: "theme_tsukiyo",  cat: "theme", rarity: "SR",  icon: "🌌", name: "月夜の十二単",         desc: "濃紺と藤紫が織りなす幻想的なナイトテーマ。", preview: ["#18162b", "#46357a", "#b497f0"] },
    { id: "theme_kinpaku",  cat: "theme", rarity: "SSR", icon: "✨", name: "金箔・源氏絵巻",       desc: "漆黒とまばゆい金箔が輝く極上の豪華テーマ！", preview: ["#1a1612", "#8b6516", "#f2c95d"] },
    { id: "theme_gokuraku", cat: "theme", rarity: "UR",  icon: "🌈", name: "虹彩・極楽浄土",       desc: "オーロラ和紙と虹色グラデが彩る伝説のテーマ！", preview: ["#f6f1ff", "#6a3093", "#ff6b9d"] },

    // --- ✨ 正解・祝福エフェクト（8種） ---
    { id: "fx_sakura",   cat: "effect", rarity: "R",   icon: "🌸", name: "桜吹雪（標準）",     desc: "ピンクの桜の花びらが舞い落ちる定番エフェクト。", starter: true },
    { id: "fx_momiji",   cat: "effect", rarity: "R",   icon: "🍁", name: "紅葉舞い",           desc: "真っ赤と黄金の紅葉がひらひらと舞い降りる。" },
    { id: "fx_snow",     cat: "effect", rarity: "R",   icon: "❄️", name: "淡雪（あわゆき）",   desc: "きらめく白銀の雪の結晶が静かに舞い散る。" },
    { id: "fx_tanzaku",  cat: "effect", rarity: "SR",  icon: "🎋", name: "七夕・五色短冊",     desc: "色とりどりの短冊と星がふわりと舞う祝福演出。" },
    { id: "fx_gold",     cat: "effect", rarity: "SR",  icon: "✨", name: "金箔シャワー",       desc: "まばゆい金箔片が画面いっぱいに降り注ぐ！" },
    { id: "fx_onibi",    cat: "effect", rarity: "SR",  icon: "🔥", name: "陰陽・蒼炎スパーク", desc: "安倍晴明のごとく蒼炎と朱炎の霊火が舞い上がる！" },
    { id: "fx_meteor",   cat: "effect", rarity: "SSR", icon: "🌠", name: "平安流星群",         desc: "輝く星々と光の尾が斜めに画面を駆け抜ける！" },
    { id: "fx_hanabi",   cat: "effect", rarity: "UR",  icon: "🎆", name: "大輪・平安花火",     desc: "画面各所でカラフルな和花火パーティクルが炸裂！！" },

    // --- 🖼 ホームバナー装飾・和柄（8種） ---
    { id: "dec_none",     cat: "decor", rarity: "R",   icon: "🎴", name: "標準の額",       desc: "すっきりシンプルな和モダンの基本バナー。", starter: true },
    { id: "dec_seigaiha", cat: "decor", rarity: "R",   icon: "🌊", name: "青海波の文様",   desc: "末広がりの吉祥柄「青海波」をバナーに施す。" },
    { id: "dec_asanoha",  cat: "decor", rarity: "R",   icon: "🔷", name: "麻の葉の文様",   desc: "健やかな成長を願う伝統の「麻の葉」幾何学模様。" },
    { id: "dec_sakura",   cat: "decor", rarity: "SR",  icon: "🌸", name: "桜紋・艶飾り",   desc: "桜の透かし文字と桃色の艶やかな光彩をまとう。" },
    { id: "dec_lantern",  cat: "decor", rarity: "SR",  icon: "🏮", name: "縁日・提灯あかり", desc: "温かな提灯の灯りグローと朱色の額縁デザイン。" },
    { id: "dec_torii",    cat: "decor", rarity: "SSR", icon: "⛩️", name: "朱雀の金鳥居",   desc: "朱と金の二重枠＋神々しいオーラが漂う特別枠！" },
    { id: "dec_dragon",   cat: "decor", rarity: "SSR", icon: "🐉", name: "昇り龍の絵巻",   desc: "「龍」の透かし文字と煌めく黄金ラインの覇者枠！" },
    { id: "dec_mikado",   cat: "decor", rarity: "UR",  icon: "👑", name: "帝の御簾（虹金）", desc: "虹色に煌めく動くシマー枠＆「帝」透かしの最高峰！" }
  ];

  const STARTER_IDS = ITEMS.filter((i) => i.starter).map((i) => i.id);
  const POOL_ITEMS = ITEMS.filter((i) => !i.starter);

  function ensureGachaState(prog) {
    if (typeof prog.coins !== "number") prog.coins = 150; // 初回プレゼント150小判！
    if (!Array.isArray(prog.inventory)) prog.inventory = STARTER_IDS.slice();
    STARTER_IDS.forEach((id) => {
      if (!prog.inventory.includes(id)) prog.inventory.push(id);
    });
    if (!prog.equipped) {
      prog.equipped = { theme: "theme_default", effect: "fx_sakura", decor: "dec_none" };
    }
    if (typeof prog.gachaPulls !== "number") prog.gachaPulls = 0;
    return prog;
  }

  function getItem(id) {
    return ITEMS.find((i) => i.id === id) || ITEMS[0];
  }

  function rollOne(minRarity = null) {
    const allowed = minRarity === "SR"
      ? ["SR", "SSR", "UR"]
      : ["R", "SR", "SSR", "UR"];
    const totalW = allowed.reduce((s, r) => s + RARITY_INFO[r].weight, 0);
    let roll = Math.random() * totalW;
    let pickedRarity = allowed[0];
    for (const r of allowed) {
      roll -= RARITY_INFO[r].weight;
      if (roll <= 0) {
        pickedRarity = r;
        break;
      }
    }
    const candidates = POOL_ITEMS.filter((i) => i.rarity === pickedRarity);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function pull(count = 1) {
    const cost = count === 10 ? COST_TEN : COST_SINGLE;
    const prog = ensureGachaState(window.KobunStorage.loadProgress());
    if (prog.coins < cost) {
      return { ok: false, error: `小判が足りません（必要：${cost}小判 ／ 所持：${prog.coins}小判）` };
    }
    prog.coins -= cost;
    prog.gachaPulls += count;

    const results = [];
    let totalRefund = 0;
    for (let i = 0; i < count; i++) {
      // 10連の10枠目はSR以上確定！
      const item = rollOne(count === 10 && i === count - 1 ? "SR" : null);
      const isNew = !prog.inventory.includes(item.id);
      if (isNew) {
        prog.inventory.push(item.id);
        results.push({ item, isNew: true, refund: 0 });
      } else {
        const ref = RARITY_INFO[item.rarity].refund;
        prog.coins += ref;
        totalRefund += ref;
        results.push({ item, isNew: false, refund: ref });
      }
    }

    window.KobunStorage.saveProgress(prog);
    return {
      ok: true,
      results,
      totalRefund,
      coinsLeft: prog.coins,
      bestRarity: results.some((r) => r.item.rarity === "UR") ? "UR"
        : results.some((r) => r.item.rarity === "SSR") ? "SSR"
        : results.some((r) => r.item.rarity === "SR") ? "SR" : "R"
    };
  }

  function equip(itemId) {
    const prog = ensureGachaState(window.KobunStorage.loadProgress());
    if (!prog.inventory.includes(itemId)) return false;
    const item = getItem(itemId);
    prog.equipped[item.cat] = item.id;
    window.KobunStorage.saveProgress(prog);
    applyEquippedCosmetics(prog);
    return true;
  }

  function applyEquippedCosmetics(prog) {
    const p = ensureGachaState(prog || window.KobunStorage.loadProgress());
    const themeId = p.equipped.theme || "theme_default";
    const decorId = p.equipped.decor || "dec_none";
    document.documentElement.setAttribute("data-cosmetic-theme", themeId);
    document.documentElement.setAttribute("data-cosmetic-decor", decorId);
  }

  // エフェクト発動エンジン（8種それぞれの演出！）
  function playEffect(effectId, intensity = 18) {
    const fx = effectId || (ensureGachaState(window.KobunStorage.loadProgress()).equipped.effect) || "fx_sakura";

    if (fx === "fx_hanabi") {
      // 画面数か所で和花火パーティクル炸裂！
      const colors = ["#ff5e7e", "#ffd166", "#06d6a0", "#4cc9f0", "#c77dff", "#ff9f1c"];
      const bursts = Math.min(5, Math.max(2, Math.round(intensity / 6)));
      for (let b = 0; b < bursts; b++) {
        setTimeout(() => {
          const cx = 18 + Math.random() * 64;
          const cy = 18 + Math.random() * 44;
          for (let k = 0; k < 14; k++) {
            const ang = (Math.PI * 2 * k) / 14 + Math.random() * 0.25;
            const dist = 55 + Math.random() * 95;
            const el = document.createElement("div");
            el.className = "fx-spark";
            el.style.left = `${cx}vw`;
            el.style.top = `${cy}vh`;
            el.style.background = colors[(b + k) % colors.length];
            el.style.setProperty("--dx", `${Math.cos(ang) * dist}px`);
            el.style.setProperty("--dy", `${Math.sin(ang) * dist}px`);
            document.body.appendChild(el);
            setTimeout(() => el.remove(), 1150);
          }
        }, b * 170);
      }
      return;
    }

    if (fx === "fx_meteor") {
      const count = Math.min(16, Math.max(6, Math.round(intensity * 0.7)));
      for (let i = 0; i < count; i++) {
        const el = document.createElement("div");
        el.className = "fx-meteor";
        el.style.left = `${20 + Math.random() * 90}vw`;
        el.style.top = `${-5 + Math.random() * 35}vh`;
        el.style.animationDelay = `${Math.random() * 0.7}s`;
        el.style.animationDuration = `${0.85 + Math.random() * 0.55}s`;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 2200);
      }
      return;
    }

    const emojiMap = {
      fx_momiji:  ["🍁", "🍂", "🟠"],
      fx_snow:    ["❄️", "❅", "✦"],
      fx_tanzaku: ["🎋", "⭐", "✨"],
      fx_gold:    ["✦", "✧", "✨"],
      fx_onibi:   ["🔥", "💠", "✨"]
    };

    for (let i = 0; i < intensity; i++) {
      const p = document.createElement("div");
      if (fx === "fx_sakura") {
        p.className = "petal";
        p.style.transform = `scale(${0.7 + Math.random() * 0.7})`;
      } else if (fx === "fx_gold") {
        p.className = "fx-foil";
        p.style.width = `${8 + Math.random() * 10}px`;
        p.style.height = `${8 + Math.random() * 10}px`;
      } else if (fx === "fx_onibi") {
        p.className = "fx-onibi-orb";
        p.style.background = i % 2 === 0 ? "#4cc9f0" : "#ff6b6b";
      } else {
        const arr = emojiMap[fx] || ["✨"];
        p.className = "fx-emoji";
        p.textContent = arr[i % arr.length];
        p.style.fontSize = `${16 + Math.random() * 14}px`;
      }
      p.style.left = `${Math.random() * 100}vw`;
      p.style.animationDuration = `${1.9 + Math.random() * 2.1}s`;
      p.style.animationDelay = `${Math.random() * 0.45}s`;
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 4600);
    }
  }

  return {
    COST_SINGLE,
    COST_TEN,
    RARITY_INFO,
    ITEMS,
    ensureGachaState,
    getItem,
    pull,
    equip,
    applyEquippedCosmetics,
    playEffect
  };
})();
