import { DurableObject } from "cloudflare:workers";
import "./movement.js";

const Movement = globalThis.VulkanMovement;
if (!Movement) throw new Error("VulkanMovement failed to load");

const SESSION_TTL = 30 * 24 * 60 * 60;
const AUTH_WINDOW = 15 * 60;
const AUTH_LIMIT = 10;
const PASSWORD_ITERATIONS = 100000;
const MAX_BODY = 16384;
const MAX_PLAYERS = 8;
const MATCH_MS = 10 * 60 * 1000;
const KILL_LIMIT = 25;
const ORIGIN = "https://enzolas140-ai.github.io";
const MAPS = new Set(["caldera", "forge", "obsidian"]);
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const WEAPONS = [
  { id: "lava-scythes", kind: "melee", damage: 38, cooldown: 420, range: 3.35, ammo: 0, reserve: 0 },
  { id: "ember-rifle", kind: "hitscan", damage: 18, cooldown: 115, range: 76, ammo: 30, reserve: 150, reloadMs: 1750, radius: 0.76 },
  { id: "cinder-shotgun", kind: "scatter", damage: 10, pellets: 7, cooldown: 760, range: 23, ammo: 8, reserve: 48, reloadMs: 2200, radius: 1.05 },
  { id: "obsidian-rail", kind: "hitscan", damage: 72, cooldown: 1150, range: 110, ammo: 5, reserve: 25, reloadMs: 2600, radius: 0.65 },
  { id: "forge-pistol", kind: "hitscan", damage: 27, cooldown: 260, range: 62, ammo: 12, reserve: 72, reloadMs: 1350, radius: 0.7 },
];

function isRecord(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
function clamp(value, min, max) { return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min)); }
function safeJson(value) { try { return JSON.parse(value || "{}"); } catch { return {}; } }
function hex(bytes) { return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join(""); }
function fromHex(value) { return new Uint8Array(value.match(/.{2}/g).map(x => parseInt(x, 16))); }
function b64url(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function digest(text) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}
async function passwordHash(password, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" }, key, 256
  );
  return { salt: hex(salt), hash: hex(new Uint8Array(bits)) };
}
function equalHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function cors(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = new Set([env.APP_ORIGIN || ORIGIN, "http://localhost:8787", "http://127.0.0.1:8787"]);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (origin && allowed.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
function respond(request, env, data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(request, env), ...extra },
  });
}
async function bodyJson(request) {
  const size = Number(request.headers.get("Content-Length") || 0);
  if (size > MAX_BODY) throw new Error("BODY_TOO_LARGE");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Error("BODY_TOO_LARGE");
  let value;
  try { value = JSON.parse(text || "{}"); } catch { throw new Error("INVALID_JSON"); }
  if (!isRecord(value)) throw new Error("INVALID_JSON");
  return value;
}
function validUsername(value) { return typeof value === "string" && /^[A-Za-z0-9_-]{3,16}$/.test(value); }
function validPassword(value) { return typeof value === "string" && value.length >= 12 && value.length <= 128; }
async function rateState(request, env, username) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = await digest(ip);
  const since = Math.floor(Date.now() / 1000) - AUTH_WINDOW;
  const row = await env.GAME_DB.prepare(
    "SELECT COUNT(*) AS count FROM auth_attempts WHERE username_key = ? AND ip_hash = ? AND attempted_at >= ?"
  ).bind(username.toLowerCase(), ipHash, since).first();
  return { blocked: Number(row && row.count || 0) >= AUTH_LIMIT, ipHash };
}
async function recordAttempt(db, username, ipHash, success) {
  const now = Math.floor(Date.now() / 1000);
  await db.batch([
    db.prepare("INSERT INTO auth_attempts (username_key, ip_hash, succeeded, attempted_at) VALUES (?, ?, ?, ?)")
      .bind(username.toLowerCase(), ipHash, success ? 1 : 0, now),
    db.prepare("DELETE FROM auth_attempts WHERE attempted_at < ?").bind(now - 86400),
  ]);
}
async function createSession(db, playerId) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const token = b64url(raw);
  const tokenHash = await digest(token);
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + SESSION_TTL;
  await db.prepare("INSERT INTO sessions (token_hash, player_id, expires_at, last_used_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, playerId, expiresAt, now).run();
  return { token, expiresAt };
}
async function authenticate(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const match = auth.match(/^Bearer ([A-Za-z0-9_-]{32,80})$/);
  if (!match) return null;
  const hash = await digest(match[1]);
  const now = Math.floor(Date.now() / 1000);
  const player = await env.GAME_DB.prepare(
    "SELECT p.player_id,p.username,p.level,p.xp,p.credits,p.rating,p.rank_tier,p.wins,p.losses,p.kills,p.deaths,p.assists,p.is_banned " +
    "FROM sessions s JOIN players p ON p.player_id=s.player_id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(hash, now).first();
  if (!player || player.is_banned) return null;
  await env.GAME_DB.prepare("UPDATE sessions SET last_used_at=? WHERE token_hash=?").bind(now, hash).run();
  return player;
}
function safePlayer(p) {
  return {
    id: p.player_id, username: p.username, level: p.level, xp: p.xp, credits: p.credits,
    rating: p.rating, rank: p.rank_tier, wins: p.wins, losses: p.losses,
    kills: p.kills, deaths: p.deaths, assists: p.assists,
  };
}
function rankTier(rating) {
  if (rating >= 2400) return "PRIMORDIAL";
  if (rating >= 2050) return "CALDERA";
  if (rating >= 1750) return "MAGMAHEART";
  if (rating >= 1450) return "OBSIDIAN";
  if (rating >= 1200) return "BASALT";
  return "EMBER";
}

async function register(request, env) {
  const data = await bodyJson(request);
  const username = typeof data.username === "string" ? data.username.trim() : "";
  if (!validUsername(username)) return respond(request, env, { error: "USERNAME_INVALID" }, 400);
  if (!validPassword(data.password)) return respond(request, env, { error: "PASSWORD_INVALID" }, 400);
  const rate = await rateState(request, env, username);
  if (rate.blocked) return respond(request, env, { error: "AUTH_RATE_LIMIT" }, 429);
  const password = await passwordHash(data.password);
  const playerId = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  try {
    await env.GAME_DB.batch([
      env.GAME_DB.prepare(
        "INSERT INTO players (player_id,username,password_salt,password_hash,level,xp,credits,rating,rank_tier,created_at,updated_at,last_seen_at) " +
        "VALUES (?,?,?,?,1,0,750,1000,'EMBER',?,?,?)"
      ).bind(playerId, username, password.salt, password.hash, now, now, now),
      env.GAME_DB.prepare(
        "INSERT INTO wallet_ledger (transaction_id,player_id,delta_credits,balance_after,reason,reference_id,created_at) " +
        "VALUES (?,?,750,750,'starter-grant',?,?)"
      ).bind(crypto.randomUUID(), playerId, "welcome:" + playerId, now),
      env.GAME_DB.prepare(
        "INSERT OR IGNORE INTO player_inventory (player_id,item_id,obtained_from) " +
        "SELECT ?,item_id,'starter' FROM cosmetic_catalog WHERE is_default=1 AND enabled=1"
      ).bind(playerId),
      env.GAME_DB.prepare(
        "INSERT OR IGNORE INTO player_loadout (player_id,loadout_slot,item_id) " +
        "SELECT ?, CASE item_type WHEN 'character_skin' THEN 'character' WHEN 'scythe_skin' THEN 'melee' " +
        "WHEN 'weapon_skin' THEN 'primary' WHEN 'gloves' THEN 'gloves' WHEN 'banner' THEN 'banner' " +
        "WHEN 'finisher' THEN 'finisher' WHEN 'emote' THEN 'emote' END,item_id " +
        "FROM cosmetic_catalog WHERE is_default=1 AND enabled=1"
      ).bind(playerId),
    ]);
  } catch (error) {
    if (String(error).includes("UNIQUE")) {
      await recordAttempt(env.GAME_DB, username, rate.ipHash, false);
      return respond(request, env, { error: "USERNAME_TAKEN" }, 409);
    }
    throw error;
  }
  await recordAttempt(env.GAME_DB, username, rate.ipHash, true);
  const session = await createSession(env.GAME_DB, playerId);
  const player = await env.GAME_DB.prepare(
    "SELECT player_id,username,level,xp,credits,rating,rank_tier,wins,losses,kills,deaths,assists FROM players WHERE player_id=?"
  ).bind(playerId).first();
  return respond(request, env, { session, player: safePlayer(player) }, 201);
}

async function login(request, env) {
  const data = await bodyJson(request);
  const username = typeof data.username === "string" ? data.username.trim() : "";
  if (!username || username.length > 16 || typeof data.password !== "string" || data.password.length > 128) {
    return respond(request, env, { error: "CREDENTIALS_INVALID" }, 400);
  }
  const rate = await rateState(request, env, username);
  if (rate.blocked) return respond(request, env, { error: "AUTH_RATE_LIMIT" }, 429);
  const player = await env.GAME_DB.prepare(
    "SELECT player_id,username,password_salt,password_hash,is_banned FROM players WHERE username=? COLLATE NOCASE"
  ).bind(username).first();
  let valid = false;
  if (player && !player.is_banned) {
    const candidate = await passwordHash(data.password, player.password_salt);
    valid = equalHex(candidate.hash, player.password_hash);
  }
  if (!valid) {
    await recordAttempt(env.GAME_DB, username, rate.ipHash, false);
    return respond(request, env, { error: "CREDENTIALS_INVALID" }, 401);
  }
  await recordAttempt(env.GAME_DB, username, rate.ipHash, true);
  const now = Math.floor(Date.now() / 1000);
  await env.GAME_DB.prepare("UPDATE players SET last_seen_at=?,updated_at=? WHERE player_id=?")
    .bind(now, now, player.player_id).run();
  const session = await createSession(env.GAME_DB, player.player_id);
  const full = await env.GAME_DB.prepare(
    "SELECT player_id,username,level,xp,credits,rating,rank_tier,wins,losses,kills,deaths,assists FROM players WHERE player_id=?"
  ).bind(player.player_id).first();
  return respond(request, env, { session, player: safePlayer(full) });
}
async function logout(request, env) {
  const match = (request.headers.get("Authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{32,80})$/);
  if (match) await env.GAME_DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await digest(match[1])).run();
  return respond(request, env, { ok: true });
}
async function catalog(request, env) {
  const result = await env.GAME_DB.prepare(
    "SELECT item_id,display_name,item_type,rarity,price_credits,preview_model,preview_thumbnail,metadata_json,is_default " +
    "FROM cosmetic_catalog WHERE enabled=1 ORDER BY rarity,display_name"
  ).all();
  return respond(request, env, { items: result.results.map(item => ({
    itemId: item.item_id, name: item.display_name, type: item.item_type, rarity: item.rarity,
    price: item.price_credits, model: item.preview_model, thumbnail: item.preview_thumbnail,
    metadata: safeJson(item.metadata_json), isDefault: Boolean(item.is_default),
  })) });
}
async function inventory(request, env, player) {
  const [items, loadout, balance] = await Promise.all([
    env.GAME_DB.prepare(
      "SELECT c.item_id,c.display_name,c.item_type,c.rarity,c.preview_model,c.preview_thumbnail,i.obtained_from,i.obtained_at " +
      "FROM player_inventory i JOIN cosmetic_catalog c ON c.item_id=i.item_id WHERE i.player_id=? ORDER BY i.obtained_at DESC"
    ).bind(player.player_id).all(),
    env.GAME_DB.prepare(
      "SELECT l.loadout_slot,c.item_id,c.display_name,c.item_type,c.rarity,c.preview_model,c.preview_thumbnail " +
      "FROM player_loadout l JOIN cosmetic_catalog c ON c.item_id=l.item_id WHERE l.player_id=?"
    ).bind(player.player_id).all(),
    env.GAME_DB.prepare("SELECT credits FROM players WHERE player_id=?").bind(player.player_id).first(),
  ]);
  return respond(request, env, { credits: balance?.credits || 0, items: items.results, loadout: loadout.results });
}
async function purchase(request, env, player) {
  const data = await bodyJson(request);
  const itemId = data.itemId;
  const requestId = data.requestId;
  if (typeof itemId !== "string" || itemId.length > 80 ||
      typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) {
    return respond(request, env, { error: "PURCHASE_REQUEST_INVALID" }, 400);
  }
  const item = await env.GAME_DB.prepare("SELECT item_id,price_credits FROM cosmetic_catalog WHERE item_id=? AND enabled=1")
    .bind(itemId).first();
  if (!item) return respond(request, env, { error: "ITEM_NOT_FOUND" }, 404);
  const reference = "purchase:" + requestId + ":" + itemId;
  const transactionId = crypto.randomUUID();
  const results = await env.GAME_DB.batch([
    env.GAME_DB.prepare(
      "UPDATE players SET credits=credits-?,updated_at=unixepoch() WHERE player_id=? AND credits>=? " +
      "AND NOT EXISTS (SELECT 1 FROM player_inventory WHERE player_id=? AND item_id=?) " +
      "AND NOT EXISTS (SELECT 1 FROM wallet_ledger WHERE player_id=? AND reference_id=?)"
    ).bind(item.price_credits, player.player_id, item.price_credits, player.player_id, itemId, player.player_id, reference),
    env.GAME_DB.prepare(
      "INSERT INTO wallet_ledger (transaction_id,player_id,delta_credits,balance_after,reason,reference_id) " +
      "SELECT ?,player_id,?,credits,'purchase',? FROM players WHERE player_id=? AND changes()=1"
    ).bind(transactionId, -item.price_credits, reference, player.player_id),
    env.GAME_DB.prepare(
      "INSERT OR IGNORE INTO player_inventory (player_id,item_id,obtained_from) SELECT ?,?,'store' WHERE changes()=1"
    ).bind(player.player_id, itemId),
  ]);
  if (Number(results[0]?.meta?.changes || 0) !== 1) {
    const owned = await env.GAME_DB.prepare("SELECT 1 FROM player_inventory WHERE player_id=? AND item_id=?")
      .bind(player.player_id, itemId).first();
    const balance = await env.GAME_DB.prepare("SELECT credits FROM players WHERE player_id=?")
      .bind(player.player_id).first();
    if (owned) return respond(request, env, { error: "ITEM_ALREADY_OWNED", credits: balance?.credits || 0 }, 409);
    if (Number(balance?.credits || 0) < item.price_credits) {
      return respond(request, env, { error: "NOT_ENOUGH_CREDITS", credits: balance?.credits || 0 }, 400);
    }
    return respond(request, env, { error: "PURCHASE_NOT_APPLIED" }, 409);
  }
  const balance = await env.GAME_DB.prepare("SELECT credits FROM players WHERE player_id=?")
    .bind(player.player_id).first();
  return respond(request, env, { ok: true, itemId, credits: balance.credits, transactionId });
}
const SLOTS = {
  character: ["character_skin"], melee: ["scythe_skin"], primary: ["weapon_skin"],
  secondary: ["weapon_skin"], gloves: ["gloves"], banner: ["banner"],
  finisher: ["finisher"], emote: ["emote"],
};
async function equip(request, env, player) {
  const data = await bodyJson(request);
  if (!Object.hasOwn(SLOTS, data.slot) || typeof data.itemId !== "string") {
    return respond(request, env, { error: "LOADOUT_INVALID" }, 400);
  }
  const item = await env.GAME_DB.prepare(
    "SELECT c.item_id,c.item_type FROM player_inventory i JOIN cosmetic_catalog c ON c.item_id=i.item_id " +
    "WHERE i.player_id=? AND i.item_id=? AND c.enabled=1"
  ).bind(player.player_id, data.itemId).first();
  if (!item || !SLOTS[data.slot].includes(item.item_type)) {
    return respond(request, env, { error: "ITEM_NOT_OWNED_OR_WRONG_SLOT" }, 403);
  }
  await env.GAME_DB.prepare(
    "INSERT INTO player_loadout (player_id,loadout_slot,item_id,equipped_at) VALUES (?,?,?,unixepoch()) " +
    "ON CONFLICT(player_id,loadout_slot) DO UPDATE SET item_id=excluded.item_id,equipped_at=unixepoch()"
  ).bind(player.player_id, data.slot, data.itemId).run();
  return respond(request, env, { ok: true, slot: data.slot, itemId: data.itemId });
}
async function leaderboard(request, env) {
  const url = new URL(request.url);
  const season = (url.searchParams.get("season") || "caldera-preseason").slice(0, 40);
  const limit = clamp(Number(url.searchParams.get("limit")) || 50, 1, 100);
  const result = await env.GAME_DB.prepare(
    "SELECT player_id,username,level,rating,rank_tier,wins,losses,kills,deaths,assists FROM players " +
    "WHERE season_id=? AND is_banned=0 ORDER BY rating DESC,wins DESC,kills DESC,created_at ASC LIMIT ?"
  ).bind(season, limit).all();
  return respond(request, env, { season, players: result.results.map((p, index) => ({ ...p, position: index + 1 })) });
}
function roomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(random, n => alphabet[n % alphabet.length]).join("");
}
async function issueWebSocketTicket(request, env, player) {
  const raw = crypto.getRandomValues(new Uint8Array(24));
  const ticket = b64url(raw);
  const ticketHash = await digest(ticket);
  const now = Math.floor(Date.now() / 1000);
  await env.GAME_DB.prepare(
    "INSERT INTO websocket_tickets (ticket_hash,player_id,expires_at,created_at) VALUES (?,?,?,?)"
  ).bind(ticketHash, player.player_id, now + 45, now).run();
  await env.GAME_DB.prepare("DELETE FROM websocket_tickets WHERE expires_at < ? OR consumed_at IS NOT NULL")
    .bind(now - 60).run();
  return respond(request, env, { ticket, expiresIn: 45 });
}

async function consumeWebSocketTicket(request, env, ticket) {
  if (typeof ticket !== "string" || !/^[A-Za-z0-9_-]{28,48}$/.test(ticket)) return null;
  const ticketHash = await digest(ticket);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.GAME_DB.prepare(
    "SELECT p.player_id,p.username,p.rating,p.is_banned FROM websocket_tickets t " +
    "JOIN players p ON p.player_id=t.player_id WHERE t.ticket_hash=? AND t.expires_at>? AND t.consumed_at IS NULL"
  ).bind(ticketHash, now).first();
  if (!row || row.is_banned) return null;
  const used = await env.GAME_DB.prepare(
    "UPDATE websocket_tickets SET consumed_at=? WHERE ticket_hash=? AND expires_at>? AND consumed_at IS NULL"
  ).bind(now, ticketHash, now).run();
  if (Number(used.meta?.changes || 0) !== 1) return null;
  return row;
}

async function createRoom(request, env) {
  const data = await bodyJson(request);
  const map = MAPS.has(data.map) ? data.map : "caldera";
  if (data.mode === "ranked") return respond(request, env, { error: "RANKED_MATCHMAKING_NOT_READY" }, 503);
  const mode = "casual";
  return respond(request, env, { roomCode: roomCode(), map, mode, maxPlayers: MAX_PLAYERS });
}
async function joinRoom(request, env, player, code) {
  const url = new URL(request.url);
  const map = MAPS.has(url.searchParams.get("map")) ? url.searchParams.get("map") : "caldera";
  const mode = "casual"; // Ranked is only enabled through validated matchmaking, never a client query parameter.
  const headers = new Headers(request.headers);
  headers.set("X-Vulkan-Player-Id", player.player_id);
  headers.set("X-Vulkan-Player-Name", player.username);
  headers.set("X-Vulkan-Player-Rating", String(player.rating));
  headers.set("X-Vulkan-Map", map);
  headers.set("X-Vulkan-Mode", mode);
  return env.MATCH_ROOMS.getByName(code).fetch(new Request(request, { headers }));
}

export class MatchRoom extends DurableObject {
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json({ error: "WebSocket upgrade required" }, { status: 426 });
    }
    const playerId = request.headers.get("X-Vulkan-Player-Id");
    const playerName = request.headers.get("X-Vulkan-Player-Name");
    if (!playerId || !playerName) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    let room = await this.ctx.storage.get("room");
    if (!room) {
      room = {
        id: crypto.randomUUID(), code: new URL(request.url).pathname.split("/").pop(),
        map: request.headers.get("X-Vulkan-Map") || "caldera",
        mode: request.headers.get("X-Vulkan-Mode") || "casual",
        status: "active", startedAt: Date.now(), settled: false,
      };
      await this.ctx.storage.put("room", room);
      await this.ctx.storage.setAlarm(room.startedAt + MATCH_MS);
    }
    if (room.status !== "active") return Response.json({ error: "MATCH_FINISHED" }, { status: 410 });
    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= MAX_PLAYERS) return Response.json({ error: "ROOM_FULL" }, { status: 409 });
    if (sockets.some(socket => socket.deserializeAttachment()?.playerId === playerId)) {
      return Response.json({ error: "ALREADY_IN_ROOM" }, { status: 409 });
    }
    const current = sockets.map(socket => socket.deserializeAttachment()).filter(Boolean);
    const red = current.filter(p => p.team === "red").length;
    const blue = current.filter(p => p.team === "blue").length;
    const team = red <= blue ? "red" : "blue";
    const spawn = team === "red" ? { x: -14, z: 4, yaw: 0 } : { x: 14, z: -4, yaw: Math.PI };
    const state = {
      playerId, name: playerName.slice(0, 16), rating: clamp(Number(request.headers.get("X-Vulkan-Player-Rating")) || 1000, 0, 5000),
      team, move: Movement.createMovementState({ x: spawn.x, z: spawn.z, yaw: spawn.yaw }),
      hp: 100, shield: 50, kills: 0, deaths: 0, assists: 0, score: 0, weapon: 0,
      ammo: WEAPONS.map(w => w.ammo), reserve: WEAPONS.map(w => w.reserve),
      lastInputAt: Date.now(), rateWindowAt: Date.now(), inputCount: 0, lastSeq: -1,
      lastJumpHeld: false, lastCrouchHeld: false, lastDashHeld: false, lastFireHeld: false,
      lastShotAt: 0, lastScytheAt: 0, scytheCombo: 0, reloadUntil: 0, respawnAt: 0, alive: true,
    };
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(state);
    server.send(JSON.stringify({ type: "welcome", playerId, room, players: this.snapshot() }));
    this.broadcast({ type: "snapshot", room, players: this.snapshot() });
    return new Response(null, { status: 101, webSocket: client });
  }
  snapshot() {
    return this.ctx.getWebSockets().map(socket => {
      const p = socket.deserializeAttachment();
      if (!p) return null;
      return {
        id: p.playerId, name: p.name, team: p.team,
        x: p.move.x, y: p.move.y, z: p.move.z, yaw: p.move.yaw, pitch: p.move.pitch || 0,
        hp: p.hp, shield: p.shield, kills: p.kills, deaths: p.deaths, assists: p.assists,
        score: p.score, weapon: p.weapon, alive: p.alive,
        sliding: p.move.sliding, crouched: p.move.crouched, dashing: p.move.dashTime > 0,
      };
    }).filter(Boolean);
  }
  async webSocketMessage(ws, message) {
    try {
      await this.processInput(ws, message);
    } catch (error) {
      console.error(JSON.stringify({ event: "match_input_error", error: String(error) }));
      try { ws.send(JSON.stringify({ type: "error", code: "INPUT_REJECTED" })); } catch {}
    }
  }
  async processInput(ws, message) {
    if (typeof message !== "string" || message.length > 4096) return;
    let input;
    try { input = JSON.parse(message); } catch { return; }
    if (!isRecord(input) || input.type !== "input" || !Number.isInteger(input.seq)) return;
    const p = ws.deserializeAttachment();
    if (!p || input.seq <= p.lastSeq) return;
    p.lastSeq = input.seq;
    const now = Date.now();
    if (now - p.rateWindowAt >= 1000) { p.rateWindowAt = now; p.inputCount = 0; }
    if (++p.inputCount > 75) { ws.serializeAttachment(p); return; }
    if (!p.alive && now >= p.respawnAt) this.respawn(p);
    if (!p.alive) { ws.serializeAttachment(p); return; }
    p.weapon = Number.isInteger(input.weapon) ? clamp(input.weapon, 0, WEAPONS.length - 1) : p.weapon;
    const requestedYaw = Number(input.yaw);
    const requestedPitch = Number(input.pitch);
    const maxTurn = 12.5 * Math.max(0.001, (now - p.lastInputAt) / 1000);
    if (Number.isFinite(requestedYaw)) {
      const deltaYaw = Math.atan2(Math.sin(requestedYaw - p.move.yaw), Math.cos(requestedYaw - p.move.yaw));
      p.move.yaw += clamp(deltaYaw, -maxTurn, maxTurn);
    }
    if (Number.isFinite(requestedPitch)) {
      const currentPitch = Number.isFinite(p.move.pitch) ? p.move.pitch : 0;
      const maxPitch = 10.0 * Math.max(0.001, (now - p.lastInputAt) / 1000);
      p.move.pitch = clamp(
        currentPitch + clamp(requestedPitch - currentPitch, -maxPitch, maxPitch),
        -1.35, 1.35
      );
    }
    const dt = clamp((now - p.lastInputAt) / 1000, 1 / 120, 0.05);
    p.lastInputAt = now;
    const jump = input.jumpHeld === true;
    const crouch = input.crouchHeld === true;
    const dash = input.dashHeld === true;
    Movement.stepMovement(p.move, {
      forward: clamp(Number(input.forward) || 0, -1, 1),
      strafe: clamp(Number(input.strafe) || 0, -1, 1),
      jumpHeld: jump, jumpPressed: jump && !p.lastJumpHeld,
      crouchHeld: crouch, slidePressed: crouch && !p.lastCrouchHeld,
      dashPressed: dash && !p.lastDashHeld, sprintHeld: input.sprintHeld === true,
    }, dt, {
      resolveMotion(position, delta, capsule) {
        const bounds = 27.3;
        let x = position.x + delta.x;
        let z = position.z + delta.z;
        const radius = Math.hypot(x, z);
        if (radius > bounds) {
          const scale = bounds / radius;
          x *= scale;
          z *= scale;
        }
        const playerRadius = capsule.sliding ? 0.42 : capsule.crouched ? 0.46 : 0.52;
        for (let index = 0; index < 8; index++) {
          const angle = (index / 8) * Math.PI * 2 + Math.PI / 8;
          const ox = Math.cos(angle) * 19.5;
          const oz = Math.sin(angle) * 19.5;
          const dx = x - ox;
          const dz = z - oz;
          const minDistance = 1.65 + playerRadius;
          const distance = Math.hypot(dx, dz);
          if (distance < minDistance && distance > 0.0001) {
            const scale = minDistance / distance;
            const pushedX = ox + dx * scale;
            const pushedZ = oz + dz * scale;
            const tryX = Math.hypot(pushedX - position.x, z - position.z);
            const tryZ = Math.hypot(x - position.x, pushedZ - position.z);
            if (tryX >= tryZ) x = pushedX;
            else z = pushedZ;
          }
        }
        let y = position.y + delta.y;
        const grounded = y <= 0;
        if (grounded) y = 0;
        return { x, y, z, grounded, hitCeiling: false };
      },
    });
    p.lastJumpHeld = jump; p.lastCrouchHeld = crouch; p.lastDashHeld = dash;
    if (p.reloadUntil && now >= p.reloadUntil) this.completeReload(p);
    if (input.reloadPressed === true) this.startReload(p, now);
    const firing = input.fireHeld === true;
    const pressed = firing && !p.lastFireHeld;
    p.lastFireHeld = firing;
    const events = [];
    if (p.weapon === 0) {
      if (firing && now - p.lastScytheAt >= WEAPONS[0].cooldown) {
        p.lastScytheAt = now;
        p.scytheCombo = p.scytheCombo % 3 + 1;
        const victim = this.findTarget(p, WEAPONS[0]);
        events.push({ type: "scythe-swing", player: p.playerId, combo: p.scytheCombo, hit: Boolean(victim) });
        if (victim) this.damage(p, victim, WEAPONS[0].damage + (p.move.dashTime > 0 ? 24 : 0), "lava-scythes", events);
      }
    } else if (firing) {
      this.fire(p, now, events);
    }
    ws.serializeAttachment(p);
    this.broadcast({ type: "snapshot", room: await this.ctx.storage.get("room"), players: this.snapshot(), events });
    const room = await this.ctx.storage.get("room");
    if (p.kills >= KILL_LIMIT) await this.finishMatch(room);
  }
  startReload(p, now) {
    const weapon = WEAPONS[p.weapon];
    if (!weapon?.reloadMs || p.reloadUntil > now || p.ammo[p.weapon] >= weapon.ammo || p.reserve[p.weapon] <= 0) return;
    p.reloadUntil = now + weapon.reloadMs;
  }
  completeReload(p) {
    const weapon = WEAPONS[p.weapon];
    if (!weapon) return;
    const count = Math.min(weapon.ammo - p.ammo[p.weapon], p.reserve[p.weapon]);
    p.ammo[p.weapon] += count;
    p.reserve[p.weapon] -= count;
    p.reloadUntil = 0;
  }
  fire(p, now, events) {
    const weapon = WEAPONS[p.weapon];
    if (!weapon || weapon.kind === "melee" || p.reloadUntil > now || p.ammo[p.weapon] <= 0 ||
        now - p.lastShotAt < weapon.cooldown) return;
    p.lastShotAt = now;
    p.ammo[p.weapon]--;
    const victim = this.findTarget(p, weapon);
    events.push({ type: "shot", player: p.playerId, weapon: weapon.id, hit: Boolean(victim) });
    if (victim) this.damage(p, victim, weapon.damage * (weapon.pellets || 1), weapon.id, events);
  }
  findTarget(shooter, weapon) {
    const yaw = shooter.move.yaw, pitch = shooter.move.pitch || 0;
    const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
    let best = null;
    for (const socket of this.ctx.getWebSockets()) {
      const target = socket.deserializeAttachment();
      if (!target || target.playerId === shooter.playerId || !target.alive) continue;
      const dx = target.move.x - shooter.move.x;
      const dy = (target.move.y + 1.05) - (shooter.move.y + 1.55);
      const dz = target.move.z - shooter.move.z;
      const projection = dx * dir.x + dy * dir.y + dz * dir.z;
      if (projection <= 0 || projection > weapon.range) continue;
      const px = dx - projection * dir.x, py = dy - projection * dir.y, pz = dz - projection * dir.z;
      const radius = weapon.radius || 1.2;
      if (Math.hypot(px, py, pz) <= radius && (!best || projection < best.distance)) {
        best = { player: target, socket, distance: projection };
      }
    }
    return best?.player || null;
  }
  damage(attacker, victim, damage, weaponId, events) {
    const absorbed = Math.min(victim.shield, damage);
    victim.shield -= absorbed;
    victim.hp = Math.max(0, victim.hp - (damage - absorbed));
    events.push({ type: "damage", attacker: attacker.playerId, victim: victim.playerId, amount: damage, hp: victim.hp, shield: victim.shield, weapon: weaponId });
    if (victim.hp <= 0) {
      victim.alive = false;
      victim.deaths++;
      victim.respawnAt = Date.now() + 3000;
      attacker.kills++;
      attacker.score += 100;
      events.push({ type: "elimination", attacker: attacker.playerId, victim: victim.playerId, weapon: weaponId });
    }
    for (const socket of this.ctx.getWebSockets()) {
      try {
        const attached = socket.deserializeAttachment();
        if (attached && attached.playerId === victim.playerId) socket.serializeAttachment(victim);
      } catch {}
    }
  }
  respawn(p) {
    const spawn = p.team === "red" ? { x: -14, z: 4, yaw: 0 } : { x: 14, z: -4, yaw: Math.PI };
    p.move = Movement.createMovementState({ x: spawn.x, z: spawn.z, yaw: spawn.yaw });
    p.hp = 100; p.shield = 50; p.alive = true; p.respawnAt = 0;
  }
  broadcast(payload) {
    const text = JSON.stringify(payload);
    for (const socket of this.ctx.getWebSockets()) {
      try { if (socket.readyState === WebSocket.OPEN) socket.send(text); } catch {}
    }
  }
  async finishMatch(room) {
    if (!room || room.status !== "active" || room.settled) return;
    const currentPlayers = this.snapshot();
    if (currentPlayers.length < 2) {
      room.status = "abandoned";
      room.endedAt = Date.now();
      room.settled = true;
      await this.ctx.storage.put("room", room);
      await this.ctx.storage.deleteAlarm();
      this.broadcast({ type: "match-abandoned", reason: "not-enough-players" });
      return;
    }
    room.status = "finished";
    room.endedAt = Date.now();
    await this.ctx.storage.put("room", room);
    const players = currentPlayers.sort((a, b) => b.kills - a.kills || b.score - a.score);
    const winnerPlayer = players[0] || null;
    const winner = winnerPlayer?.id || null;
    const winningTeam = winnerPlayer?.team || null;
    await this.env.GAME_DB.prepare(
      "INSERT OR IGNORE INTO matches (match_id,mode,map_id,season_id,status,started_at,ended_at,winning_team,result_hash) " +
      "VALUES (?,?,?,'caldera-preseason','finished',?,?,?,?)"
    ).bind(room.id, room.mode, room.map, Math.floor(room.startedAt / 1000), Math.floor(room.endedAt / 1000),
      winningTeam, await digest(JSON.stringify(players))).run();
    for (let i = 0; i < players.length; i++) {
      const p = players[i], won = p.id === winner;
      const xp = 60 + p.kills * 18 + (won ? 100 : 0);
      const credits = 45 + p.kills * 7 + (won ? 75 : 0);
      const ratingDelta = room.mode === "ranked" ? (won ? 24 : -12) : 0;
      const reference = "match:" + room.id + ":reward";
      await this.env.GAME_DB.batch([
        this.env.GAME_DB.prepare(
          "INSERT OR IGNORE INTO match_participants (match_id,player_id,team,kills,deaths,assists,xp_earned,credits_earned,rating_before,rating_after,placement) " +
          "VALUES (?,?,?,?,?,0,?,?,?,?,?)"
        ).bind(room.id, p.id, p.team || null, p.kills, p.deaths, xp, credits, p.rating || 1000, Math.max(0, (p.rating || 1000) + ratingDelta), i + 1),
        this.env.GAME_DB.prepare(
          "UPDATE players SET kills=kills+?,deaths=deaths+?,wins=wins+?,losses=losses+?,xp=xp+?," +
          "level=MIN(100,1+CAST((xp+?)/500 AS INTEGER)),rating=MAX(0,rating+?)," +
          "rank_tier=CASE WHEN rating+? >= 2400 THEN 'PRIMORDIAL' WHEN rating+? >= 2050 THEN 'CALDERA' " +
          "WHEN rating+? >= 1750 THEN 'MAGMAHEART' WHEN rating+? >= 1450 THEN 'OBSIDIAN' " +
          "WHEN rating+? >= 1200 THEN 'BASALT' ELSE 'EMBER' END,updated_at=unixepoch() " +
          "WHERE player_id=? AND changes()=1"
        ).bind(p.kills, p.deaths, won ? 1 : 0, won ? 0 : 1, xp, xp, ratingDelta,
          ratingDelta, ratingDelta, ratingDelta, ratingDelta, ratingDelta, p.id),
        this.env.GAME_DB.prepare(
          "UPDATE players SET credits=credits+?,updated_at=unixepoch() WHERE player_id=? " +
          "AND NOT EXISTS (SELECT 1 FROM wallet_ledger WHERE player_id=? AND reference_id=?)"
        ).bind(credits, p.id, p.id, reference),
        this.env.GAME_DB.prepare(
          "INSERT INTO wallet_ledger (transaction_id,player_id,delta_credits,balance_after,reason,reference_id) " +
          "SELECT ?,player_id,?,credits,'match-reward',? FROM players WHERE player_id=? AND changes()=1"
        ).bind(crypto.randomUUID(), credits, reference, p.id),
      ]);
    }
    room.settled = true;
    await this.ctx.storage.put("room", room);
    await this.ctx.storage.deleteAlarm();
    this.broadcast({ type: "match-finished", room, standings: players });
  }
  async alarm() {
    const room = await this.ctx.storage.get("room");
    if (room?.status === "active") await this.finishMatch(room);
  }
  async webSocketClose(ws, code) {
    try { console.log(JSON.stringify({ event: "player_left", player: ws.deserializeAttachment()?.playerId, code })); } catch {}
    this.broadcast({ type: "snapshot", players: this.snapshot() });
  }
  async webSocketError(ws, error) {
    console.error(JSON.stringify({ event: "websocket_error", error: String(error) }));
    try { ws.close(1011, "socket error"); } catch {}
    this.broadcast({ type: "snapshot", players: this.snapshot() });
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request, env) });
    try {
      if (path === "/health") return respond(request, env, { ok: true, service: "vulkanfps-rebuild-api", stage: "development" });
      if (path === "/api/register" && request.method === "POST") return register(request, env);
      if (path === "/api/login" && request.method === "POST") return login(request, env);
      if (path === "/api/logout" && request.method === "POST") return logout(request, env);
      if (path === "/api/catalog" && request.method === "GET") return catalog(request, env);
      if (path === "/api/leaderboard" && request.method === "GET") return leaderboard(request, env);
      const wsMatch = path.match(/^\/ws\/room\/([A-Z2-9]{6})$/);
      if (wsMatch && request.method === "GET" && request.headers.get("Upgrade") === "websocket") {
        const player = await consumeWebSocketTicket(request, env, new URL(request.url).searchParams.get("ticket"));
        if (!player) return respond(request, env, { error: "WS_TICKET_INVALID_OR_EXPIRED" }, 401);
        return joinRoom(request, env, player, wsMatch[1]);
      }
      const player = await authenticate(request, env);
      if (!player) return respond(request, env, { error: "AUTH_REQUIRED" }, 401);
      if (path === "/api/me" && request.method === "GET") return respond(request, env, { player: safePlayer(player) });
      if (path === "/api/inventory" && request.method === "GET") return inventory(request, env, player);
      if (path === "/api/purchase" && request.method === "POST") return purchase(request, env, player);
      if (path === "/api/loadout" && request.method === "PUT") return equip(request, env, player);
      if (path === "/api/rooms" && request.method === "POST") return createRoom(request, env, player);
      if (path === "/api/ws-ticket" && request.method === "POST") return issueWebSocketTicket(request, env, player);
      return respond(request, env, { error: "NOT_FOUND" }, 404);
    } catch (error) {
      console.error(JSON.stringify({ event: "request_error", path, error: String(error) }));
      if (String(error).includes("BODY_TOO_LARGE")) return respond(request, env, { error: "BODY_TOO_LARGE" }, 413);
      if (String(error).includes("INVALID_JSON")) return respond(request, env, { error: "INVALID_JSON" }, 400);
      return respond(request, env, { error: "INTERNAL_ERROR" }, 500);
    }
  },
};
