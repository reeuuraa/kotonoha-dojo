// ことのは道場 クラウドAPI（パスワード認証・学習データ保存・パブリックランキング）
import crypto from "node:crypto";
import { getDatabase } from "@netlify/database";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 32).toString("hex");
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(String(expectedHex || ""), "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function normalizeUsername(raw) {
  return String(raw || "").trim().toLowerCase();
}

async function getAuthedUsername(req, db) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  const rows = await db.sql`SELECT username FROM kotonoha_sessions WHERE token = ${token} LIMIT 1`;
  return rows.length ? rows[0].username : null;
}

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");

  try {
    const db = getDatabase();

    // 稼働確認
    if (path === "/api/health" && req.method === "GET") {
      await db.sql`SELECT 1`;
      return json({ ok: true, mode: "cloud" });
    }

    // パブリックランキング取得（全ユーザー公開）
    if (path === "/api/ranking" && req.method === "GET") {
      const cat = url.searchParams.get("category") || "xp";
      let rows;
      if (cat === "blitz") {
        rows = await db.sql`
          SELECT username, display_name, avatar, xp, blitz_best, perfect_tests, mastered_count
          FROM kotonoha_users
          ORDER BY blitz_best DESC, xp DESC
          LIMIT 50
        `;
      } else if (cat === "tests") {
        rows = await db.sql`
          SELECT username, display_name, avatar, xp, blitz_best, perfect_tests, mastered_count
          FROM kotonoha_users
          ORDER BY perfect_tests DESC, xp DESC
          LIMIT 50
        `;
      } else {
        rows = await db.sql`
          SELECT username, display_name, avatar, xp, blitz_best, perfect_tests, mastered_count
          FROM kotonoha_users
          ORDER BY xp DESC, mastered_count DESC
          LIMIT 50
        `;
      }
      return json({ ok: true, rows });
    }

    // 新規登録（メール不要：ユーザーID＋パスワード）
    if (path === "/api/auth/register" && req.method === "POST") {
      const body = await req.json();
      const username = normalizeUsername(body.username);
      const password = String(body.password || "");
      const displayName = String(body.displayName || username).trim().slice(0, 14);
      const avatar = String(body.avatar || "🌸").slice(0, 4);
      const goal = String(body.goal || "").trim().slice(0, 28);
      const progress = body.progress && typeof body.progress === "object" ? body.progress : {};

      if (username.length < 2 || username.length > 20 || /\s/.test(username)) {
        return json({ ok: false, error: "ユーザーIDはスペースなしの2〜20文字で入力してください。" }, 400);
      }
      if (password.length < 4) {
        return json({ ok: false, error: "パスワードは4文字以上で設定してください。" }, 400);
      }

      const existing = await db.sql`SELECT username FROM kotonoha_users WHERE username = ${username} LIMIT 1`;
      if (existing.length > 0) {
        return json({ ok: false, error: "そのユーザーIDはすでに使われています。別のIDを選んでください。" }, 409);
      }

      const salt = crypto.randomBytes(16).toString("hex");
      const hash = hashPassword(password, salt);
      const xp = Math.max(0, Math.floor(Number(progress.xp) || 0));
      const blitzBest = Math.max(0, Math.floor(Number(progress.blitzBest) || 0));
      const perfectTests = Math.max(0, Math.floor(Number(body.perfectTests) || 0));
      const masteredCount = Math.max(0, Math.floor(Number(body.masteredCount) || 0));

      await db.sql`
        INSERT INTO kotonoha_users (
          username, password_salt, password_hash, display_name, avatar, goal,
          xp, blitz_best, perfect_tests, mastered_count, progress_json
        ) VALUES (
          ${username}, ${salt}, ${hash}, ${displayName}, ${avatar}, ${goal},
          ${xp}, ${blitzBest}, ${perfectTests}, ${masteredCount}, ${JSON.stringify(progress)}
        )
      `;

      const token = crypto.randomBytes(32).toString("hex");
      await db.sql`INSERT INTO kotonoha_sessions (token, username) VALUES (${token}, ${username})`;

      return json({
        ok: true,
        token,
        user: { username, displayName, avatar, goal },
        progress
      }, 201);
    }

    // ログイン（ID＋パスワード）
    if (path === "/api/auth/login" && req.method === "POST") {
      const body = await req.json();
      const username = normalizeUsername(body.username);
      const password = String(body.password || "");

      const rows = await db.sql`SELECT * FROM kotonoha_users WHERE username = ${username} LIMIT 1`;
      if (rows.length === 0) {
        return json({ ok: false, error: "ユーザーIDまたはパスワードが違います。" }, 401);
      }
      const row = rows[0];
      if (!verifyPassword(password, row.password_salt, row.password_hash)) {
        return json({ ok: false, error: "ユーザーIDまたはパスワードが違います。" }, 401);
      }

      const token = crypto.randomBytes(32).toString("hex");
      await db.sql`INSERT INTO kotonoha_sessions (token, username) VALUES (${token}, ${username})`;

      let progress = {};
      try { progress = JSON.parse(row.progress_json || "{}"); } catch {}

      return json({
        ok: true,
        token,
        user: {
          username: row.username,
          displayName: row.display_name,
          avatar: row.avatar,
          goal: row.goal
        },
        progress
      });
    }

    // パスワード変更
    if (path === "/api/auth/password" && req.method === "POST") {
      const username = await getAuthedUsername(req, db);
      if (!username) return json({ ok: false, error: "ログインが必要です。" }, 401);
      const body = await req.json();
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      if (newPassword.length < 4) {
        return json({ ok: false, error: "新しいパスワードは4文字以上にしてください。" }, 400);
      }

      const rows = await db.sql`SELECT password_salt, password_hash FROM kotonoha_users WHERE username = ${username} LIMIT 1`;
      if (!rows.length || !verifyPassword(currentPassword, rows[0].password_salt, rows[0].password_hash)) {
        return json({ ok: false, error: "現在のパスワードが正しくありません。" }, 403);
      }

      const newSalt = crypto.randomBytes(16).toString("hex");
      const newHash = hashPassword(newPassword, newSalt);
      await db.sql`
        UPDATE kotonoha_users
        SET password_salt = ${newSalt}, password_hash = ${newHash}, updated_at = NOW()
        WHERE username = ${username}
      `;
      return json({ ok: true });
    }

    // 学習データ＆プロフィール同期（クラウド保存＆ランキング即時反映）
    if (path === "/api/sync" && req.method === "POST") {
      const username = await getAuthedUsername(req, db);
      if (!username) return json({ ok: false, error: "ログインが必要です。" }, 401);
      const body = await req.json();
      const progress = body.progress && typeof body.progress === "object" ? body.progress : {};
      const displayName = String(body.displayName || username).trim().slice(0, 14);
      const avatar = String(body.avatar || "🌸").slice(0, 4);
      const goal = String(body.goal || "").trim().slice(0, 28);
      const xp = Math.max(0, Math.floor(Number(progress.xp) || 0));
      const blitzBest = Math.max(0, Math.floor(Number(progress.blitzBest) || 0));
      const perfectTests = Math.max(0, Math.floor(Number(body.perfectTests) || 0));
      const masteredCount = Math.max(0, Math.floor(Number(body.masteredCount) || 0));

      await db.sql`
        UPDATE kotonoha_users
        SET display_name = ${displayName},
            avatar = ${avatar},
            goal = ${goal},
            xp = ${xp},
            blitz_best = ${blitzBest},
            perfect_tests = ${perfectTests},
            mastered_count = ${masteredCount},
            progress_json = ${JSON.stringify(progress)},
            updated_at = NOW()
        WHERE username = ${username}
      `;
      return json({ ok: true });
    }

    return json({ ok: false, error: "Not found" }, 404);
  } catch (err) {
    return json({ ok: false, error: "サーバーエラーが発生しました。", detail: String(err?.message || err) }, 500);
  }
};

export const config = {
  path: [
    "/api/health",
    "/api/ranking",
    "/api/auth/register",
    "/api/auth/login",
    "/api/auth/password",
    "/api/sync"
  ]
};
