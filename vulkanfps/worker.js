import { DurableObject } from "cloudflare:workers";

const MAX_PLAYERS = 8;
const ROOM_CODE = /^[A-Z0-9]{4,8}$/;
const WEAPONS = [
  { damage: 24, cooldown: 190, range: 52 },
  { damage: 13, cooldown: 88, range: 62 },
  { damage: 9, cooldown: 720, range: 22, pellets: 5 }
];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Cache-Control": "no-store" };

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json({ error: "WebSocket upgrade required" }, { status: 426, headers: cors });
    }

    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= MAX_PLAYERS) {
      const pairFull = new WebSocketPair();
      pairFull[1].accept();
      pairFull[1].send(JSON.stringify({ type: "room-full" }));
      pairFull[1].close(1013, "Room is full");
      return new Response(null, { status: 101, webSocket: pairFull[0] });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const url = new URL(request.url);
    const requestedName = (url.searchParams.get("name") || "PILOTO").replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 16) || "PILOTO";
    const current = sockets.map(ws => {
      try { return ws.deserializeAttachment(); } catch { return null; }
    }).filter(Boolean);
    const redCount = current.filter(p => p.team === "red").length;
    const blueCount = current.filter(p => p.team === "blue").length;
    const team = redCount <= blueCount ? "red" : "blue";
    const spawn = team === "red" ? { x: -16, z: 8 } : { x: 16, z: -8 };
    const player = {
      id: crypto.randomUUID(),
      name: requestedName,
      team,
      x: spawn.x + (Math.random() - 0.5) * 3,
      z: spawn.z + (Math.random() - 0.5) * 3,
      yaw: team === "red" ? 0 : Math.PI,
      pitch: 0,
      hp: 100,
      kills: 0,
      deaths: 0,
      weapon: 0,
      lastShot: 0,
      lastInputAt: Date.now(),
      alive: true
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(player);
    server.send(JSON.stringify({ type: "welcome", self: player.id, room: url.pathname.split("/").pop(), players: [...current, player] }));
    this.broadcast({ type: "snapshot", players: [...current, player] });
    console.log(JSON.stringify({ event: "player_joined", player: player.id, room: url.pathname.split("/").pop(), count: current.length + 1 }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    let input;
    try {
      if (typeof message !== "string" || message.length > 2048) return;
      input = JSON.parse(message);
    } catch {
      return;
    }
    if (input.type !== "input") return;

    let player;
    try { player = ws.deserializeAttachment(); } catch { return; }
    if (!player || !player.id) return;
    const now = Date.now();
    const dt = Math.max(0.015, Math.min(0.09, (now - player.lastInputAt) / 1000));
    player.lastInputAt = now;

    const yaw = Number(input.yaw);
    const pitch = Number(input.pitch);
    const forward = clamp(Number(input.forward) || 0, -1, 1);
    const strafe = clamp(Number(input.strafe) || 0, -1, 1);
    player.yaw = Number.isFinite(yaw) ? yaw : player.yaw;
    player.pitch = Number.isFinite(pitch) ? clamp(pitch, -1.42, 1.42) : player.pitch;
    const length = Math.hypot(forward, strafe);
    const f = length > 1 ? forward / length : forward;
    const s = length > 1 ? strafe / length : strafe;
    const speed = input.sprint ? 11.5 : 8.3;
    // Keep server movement and camera-relative client movement in the same basis.
    const dx = -Math.sin(player.yaw) * f + Math.cos(player.yaw) * s;
    const dz = -Math.cos(player.yaw) * f - Math.sin(player.yaw) * s;
    player.x = clamp(player.x + dx * speed * dt, -45, 45);
    player.z = clamp(player.z + dz * speed * dt, -45, 45);
    player.weapon = clamp(Math.floor(Number(input.weapon) || 0), 0, WEAPONS.length - 1);

    if (input.fire && player.hp > 0) {
      const weapon = WEAPONS[player.weapon];
      if (now - player.lastShot >= weapon.cooldown) {
        player.lastShot = now;
        const shot = this.resolveShot(player, weapon);
        if (shot) {
          const victim = shot.victim;
          victim.hp -= weapon.damage * (weapon.pellets || 1);
          let killed = false;
          if (victim.hp <= 0) {
            killed = true;
            player.kills += 1;
            victim.deaths += 1;
            victim.hp = 100;
            victim.x = victim.team === "red" ? -16 : 16;
            victim.z = victim.team === "red" ? 8 : -8;
          }
          this.broadcast({
            type: "kill",
            killer: player.id,
            victim: victim.id,
            killed,
            damage: weapon.damage * (weapon.pellets || 1)
          });
        }
      }
    }

    ws.serializeAttachment(player);
    this.broadcastSnapshot();
  }

  resolveShot(shooter, weapon) {
    const dirX = -Math.sin(shooter.yaw) * Math.cos(shooter.pitch);
    const dirY = Math.sin(shooter.pitch);
    const dirZ = -Math.cos(shooter.yaw) * Math.cos(shooter.pitch);
    let best = null;
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === null) continue;
      let target;
      try { target = socket.deserializeAttachment(); } catch { continue; }
      if (!target || target.id === shooter.id || target.hp <= 0) continue;
      const dx = target.x - shooter.x;
      const dy = 1.1 - (1.55 + 0.25);
      const dz = target.z - shooter.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > weapon.range || dist < 0.5) continue;
      const dot = (dx * dirX + dy * dirY + dz * dirZ) / dist;
      if (dot < (weapon.pellets ? 0.965 : 0.988)) continue;
      if (!best || dist < best.distance) best = { victim: target, distance: dist, socket };
    }
    if (best) {
      best.socket.serializeAttachment(best.victim);
      return best;
    }
    return null;
  }

  broadcastSnapshot() {
    const players = this.ctx.getWebSockets().map(socket => {
      try { return socket.deserializeAttachment(); } catch { return null; }
    }).filter(Boolean);
    this.broadcast({ type: "snapshot", players });
  }

  broadcast(payload) {
    const message = JSON.stringify(payload);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        if (socket.readyState === WebSocket.OPEN) socket.send(message);
      } catch {}
    }
  }

  webSocketClose(ws, code, reason) {
    let player = null;
    try { player = ws.deserializeAttachment(); } catch {}
    console.log(JSON.stringify({ event: "player_left", player: player?.id, code, reason }));
    this.broadcastSnapshot();
  }

  webSocketError(ws, error) {
    console.error(JSON.stringify({ event: "websocket_error", error: String(error) }));
    try { ws.close(1011, "socket error"); } catch {}
    this.broadcastSnapshot();
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/health") {
      return Response.json({ ok: true, game: "VulkanFPS", rooms: "Durable Objects", maxPlayers: MAX_PLAYERS }, { headers: cors });
    }
    const match = url.pathname.match(/^\/room\/([A-Z0-9]{4,8})$/i);
    if (!match) return Response.json({ error: "Use /room/CODIGO" }, { status: 404, headers: cors });
    const roomCode = match[1].toUpperCase();
    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json({ game: "VulkanFPS", room: roomCode, websocket: true }, { headers: cors });
    }
    const room = env.GAME_ROOMS.getByName(roomCode);
    return room.fetch(request);
  }
};