// ことのは道場 クラウド同期＆パスワードハッシュクライアント
// Netlify Functions + Netlify Database が有効な場合はクラウド保存＆全国公開ランキングを自動使用し、
// 静的公開・オフライン環境では端末内パスワード保存＆番付コードへシームレスにフォールバックします。
window.KobunCloud = (function () {
  const TOKEN_KEY = "kotonoha_cloud_token_v1";
  let cloudAvailable = false;
  let checked = false;
  let syncTimer = null;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || "";
  }

  function setToken(t) {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  }

  // SHA-256 パスワードハッシュ（ローカル端末内保存時にも生パスワードを残さない）
  async function hashLocalPassword(username, password) {
    const raw = `kotonoha::${String(username || "").trim().toLowerCase()}::${String(password || "")}`;
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    // 非HTTPS/古いブラウザ向けフォールバックハッシュ
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return "fnv_" + (h >>> 0).toString(16);
  }

  async function checkHealth() {
    if (checked) return cloudAvailable;
    checked = true;
    if (location.protocol === "file:") {
      cloudAvailable = false;
      return false;
    }
    try {
      const res = await fetch("/api/health", { method: "GET" });
      if (res.ok) {
        const data = await res.json();
        cloudAvailable = Boolean(data && data.ok);
      } else {
        cloudAvailable = false;
      }
    } catch {
      cloudAvailable = false;
    }
    return cloudAvailable;
  }

  function isAvailable() {
    return cloudAvailable;
  }

  async function apiPost(path, payload, useAuth = false) {
    const headers = { "Content-Type": "application/json" };
    if (useAuth && getToken()) headers["Authorization"] = `Bearer ${getToken()}`;
    const res = await fetch(path, {
      method: "POST",
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({ ok: false, error: "通信エラー" }));
    return Object.assign({ status: res.status }, data);
  }

  async function registerCloud({ username, password, displayName, avatar, goal, progress, masteredCount, perfectTests }) {
    if (!(await checkHealth())) return { ok: false, offline: true };
    const data = await apiPost("/api/auth/register", {
      username, password, displayName, avatar, goal, progress, masteredCount, perfectTests
    });
    if (data.ok && data.token) setToken(data.token);
    return data;
  }

  async function loginCloud({ username, password }) {
    if (!(await checkHealth())) return { ok: false, offline: true };
    const data = await apiPost("/api/auth/login", { username, password });
    if (data.ok && data.token) setToken(data.token);
    return data;
  }

  async function changePasswordCloud(currentPassword, newPassword) {
    if (!(await checkHealth()) || !getToken()) return { ok: false, offline: true };
    return apiPost("/api/auth/password", { currentPassword, newPassword }, true);
  }

  function scheduleSync() {
    if (!cloudAvailable || !getToken()) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncNow().catch(() => {});
    }, 1200);
  }

  async function syncNow() {
    if (!cloudAvailable || !getToken()) return { ok: false, offline: true };
    const acct = window.KobunProfile ? window.KobunProfile.getActiveAccount() : null;
    if (!acct || !acct.cloudSynced) return { ok: false };
    const prog = window.KobunStorage.loadProgress();
    const all = window.KobunStorage.getMergedWords();
    const masteredCount = all.filter((w) => (prog.words[w.id]?.level || 0) >= 2).length;
    const perfectTests = Object.values(prog.testScores || {}).filter((s) => s.bestPct === 100).length;

    return apiPost("/api/sync", {
      displayName: acct.name,
      avatar: acct.avatar,
      goal: acct.goal,
      progress: prog,
      masteredCount,
      perfectTests
    }, true);
  }

  async function fetchPublicRanking(category = "xp") {
    if (!(await checkHealth())) return { ok: false, offline: true, rows: [] };
    try {
      const res = await fetch(`/api/ranking?category=${encodeURIComponent(category)}`);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.rows)) {
        return { ok: true, rows: data.rows };
      }
      return { ok: false, rows: [] };
    } catch {
      return { ok: false, rows: [] };
    }
  }

  return {
    getToken,
    setToken,
    hashLocalPassword,
    checkHealth,
    isAvailable,
    registerCloud,
    loginCloud,
    changePasswordCloud,
    scheduleSync,
    syncNow,
    fetchPublicRanking
  };
})();
