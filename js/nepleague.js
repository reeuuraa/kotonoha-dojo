// 📺 ネプリーグ道場（古文リーグ）エンジン
// 1) ファイブリーグ（1文字ずつ埋めて古文単語完成）
// 2) ハイパーボンバー（導火線タイマー爆弾解除リレー）
// 3) トロッコアドベンチャー（究極の左右2択5連突破）
window.KobunNepLeague = (function () {
  const DECOY_KANA = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだづでどばびぶべぼ";

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ファイブリーグ用：純粋なひらがな2〜6文字の見出し語を抽出
  function extractKanaAnswer(wordObj) {
    const raw = String(wordObj.word || "")
      .replace(/〔[^〕]+〕/g, "")
      .split("・")[0]
      .trim();
    if (/^[ぁ-ゖ]{2,6}$/.test(raw)) return raw;
    return null;
  }

  function buildFiveLeaguePool(pool, allWords, count = 5) {
    const pickFrom = (src, used) => {
      const out = [];
      for (const w of shuffle(src)) {
        if (used.has(w.id)) continue;
        const kana = extractKanaAnswer(w);
        if (!kana) continue;
        used.add(w.id);
        out.push({ word: w, answer: kana, chars: Array.from(kana) });
      }
      return out;
    };

    const used = new Set();
    let list = pickFrom(pool, used);
    if (list.length < count) {
      list = list.concat(pickFrom(allWords, used));
    }
    return list.slice(0, count).map((entry) => {
      const tiles = entry.chars.map((ch, idx) => ({ id: idx, ch, used: false }));
      const totalTiles = Math.max(10, entry.chars.length + 6);
      let nextId = entry.chars.length;
      while (tiles.length < totalTiles) {
        const ch = DECOY_KANA[Math.floor(Math.random() * DECOY_KANA.length)];
        tiles.push({ id: nextId++, ch, used: false });
      }
      return {
        word: entry.word,
        answer: entry.answer,
        chars: entry.chars,
        slots: new Array(entry.chars.length).fill(null), // { tileId, ch }
        tiles: shuffle(tiles)
      };
    });
  }

  // ハイパーボンバー用：5問の爆弾解除リレー
  function buildBomberStage(pool, allWords) {
    const unique = [];
    const seen = new Set();
    for (const src of [shuffle(pool), shuffle(allWords)]) {
      for (const w of src) {
        if (unique.length >= 5) break;
        if (seen.has(w.id)) continue;
        seen.add(w.id);
        unique.push(w);
      }
      if (unique.length >= 5) break;
    }

    return unique.map((target) => {
      const correct = target.meanings[0];
      const used = new Set([correct]);
      const choices = [{ text: correct, isCorrect: true }];
      for (const w of shuffle(allWords)) {
        if (choices.length >= 4) break;
        if (w.id === target.id) continue;
        const m = w.meanings[0];
        if (!used.has(m)) {
          used.add(m);
          choices.push({ text: m, isCorrect: false });
        }
      }
      return { word: target, choices: shuffle(choices) };
    });
  }

  // トロッコアドベンチャー用：5関門の究極2択（左レール vs 右レール）
  function buildTrolleyStage(pool, allWords) {
    const unique = [];
    const seen = new Set();
    for (const src of [shuffle(pool), shuffle(allWords)]) {
      for (const w of src) {
        if (unique.length >= 5) break;
        if (seen.has(w.id)) continue;
        seen.add(w.id);
        unique.push(w);
      }
      if (unique.length >= 5) break;
    }

    return unique.map((target) => {
      const correct = target.meanings.join(" ／ ");
      // 同じ品詞のまぎらわしいダミーを1つ選ぶ
      const samePos = shuffle(allWords.filter((w) => w.id !== target.id && w.word !== target.word && w.pos.split("・")[0] === target.pos.split("・")[0]));
      const fallback = shuffle(allWords.filter((w) => w.id !== target.id && w.word !== target.word));
      let decoy = "別の意味";
      for (const cand of [...samePos, ...fallback]) {
        const m = cand.meanings.join(" ／ ");
        if (m !== correct) {
          decoy = m;
          break;
        }
      }
      const leftIsCorrect = Math.random() < 0.5;
      return {
        word: target,
        left:  { text: leftIsCorrect ? correct : decoy, isCorrect: leftIsCorrect },
        right: { text: leftIsCorrect ? decoy : correct, isCorrect: !leftIsCorrect }
      };
    });
  }

  return {
    buildFiveLeaguePool,
    buildBomberStage,
    buildTrolleyStage
  };
})();
