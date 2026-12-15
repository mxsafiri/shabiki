// Stadium Rush real-time match server: matchmaking, rooms and authoritative match state over WebSockets.
//   PORT=3101 AUTH_SECRET=... DATABASE_URL=... ALLOWED_ORIGINS=https://shabiki-lilac.vercel.app node realtime/server.js
// Browsers join with a ticket from POST /api/games/ticket (signed with the same AUTH_SECRET).
import http from "node:http";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { WebSocketServer } from "ws";
import { createMatchmaker } from "./matchmaker.js";
import { Room } from "./room.js";
import { saveMatch } from "./persist.js";
import { isNation } from "../games/stadium-rush/js/sim/nations.js";

const require = createRequire(import.meta.url);
const { verify } = require("../api/_lib/gameTicket.js");

const PORT = Number(process.env.PORT || 3101);
const PROD = process.env.NODE_ENV === "production";
const SECRET = process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 32 ? process.env.AUTH_SECRET
  : PROD ? (() => { throw new Error("AUTH_SECRET is not set"); })() : "dev-only-secret-change-me-dev-only-secret";
const ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
const originOk = (o) => !ORIGINS.length ? !PROD || !o : ORIGINS.includes(o);

const conns = new Map();         // player id -> ws
const playerRoom = new Map();    // player id -> Room
const rooms = new Map();
const mm = createMatchmaker({
  teamSize: Number(process.env.TEAM_SIZE || 4),
  fillWaitMs: Number(process.env.FILL_WAIT_MS || 20000),
});
const stats = { started: Date.now(), matches: 0 };

function send(id, msg) { const ws = conns.get(id); if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, online: conns.size, rooms: rooms.size, queue: mm.counts(), matches: stats.matches }));
  }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: 4096,
  verifyClient: ({ origin }, cb) => originOk(origin) ? cb(true) : cb(false, 403, "Origin not allowed") });

wss.on("connection", (ws) => {
  let me = null;
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });
  const helloTimer = setTimeout(() => { if (!me) ws.close(4001, "No ticket"); }, 5000);
  ws.on("message", (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== "string") return;
    if (!me) {
      if (m.t !== "hello") return;
      const t = verify(m.ticket, SECRET);
      if (!t) { ws.send(JSON.stringify({ t: "error", code: "ticket", msg: "Your match ticket expired. Try again." })); return ws.close(4001, "Bad ticket"); }
      clearTimeout(helloTimer);
      me = { id: t.uid, uid: t.guest ? null : t.uid, name: t.name, guest: !!t.guest };
      const old = conns.get(me.id); if (old && old !== ws) old.close(4000, "Opened in another tab");
      conns.set(me.id, ws);
      ws.send(JSON.stringify({ t: "welcome", id: me.id, name: me.name, guest: me.guest, now: Date.now() }));
      const room = playerRoom.get(me.id);
      if (room && room.reconnect(me.id)) return;
      return;
    }
    switch (m.t) {
      case "ping": ws.send(JSON.stringify({ t: "pong", c: m.c, s: Date.now() })); break;
      case "queue": {
        if (playerRoom.has(me.id) || !isNation(m.nation)) return;
        mm.join(me, m.nation);
        ws.send(JSON.stringify({ t: "queued", nation: m.nation, counts: mm.counts() }));
        break;
      }
      case "leave": mm.leave(me.id); break;
      case "ready": { const r = playerRoom.get(me.id); if (r) r.ready(me.id); break; }
      case "in": { const r = playerRoom.get(me.id); if (r) r.input(me.id, m.k, m.a); break; }
    }
  });
  ws.on("close", () => {
    clearTimeout(helloTimer);
    if (!me || conns.get(me.id) !== ws) return;
    conns.delete(me.id);
    mm.leave(me.id);
    const r = playerRoom.get(me.id); if (r) r.disconnect(me.id);
  });
});

// Matchmaking every half second; queue updates to waiting players every 2 s
let qTick = 0;
setInterval(() => {
  for (const spec of mm.tick()) {
    const id = crypto.randomBytes(6).toString("hex");
    const room = new Room({ id, ...spec, send, onEnd: endRoom });
    rooms.set(id, room);
    for (const p of room.players.values()) playerRoom.set(p.id, room);
    room.broadcast(room.lobbyMsg());
  }
  if (++qTick % 4 === 0) {
    const counts = mm.counts();
    for (const id of conns.keys()) { const pos = mm.position(id); if (pos) send(id, { t: "queued", nation: pos.nation, counts, waited: Date.now() - pos.since }); }
  }
}, 500);
// Rooms run at 60 Hz
setInterval(() => { for (const r of rooms.values()) r.update(); }, 1000 / 60);
// Drop dead connections
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) ws.terminate(); else { ws.isAlive = false; ws.ping(); } } }, 15000);

async function endRoom(room, results) {
  rooms.delete(room.id);
  for (const id of room.players.keys()) if (playerRoom.get(id) === room) playerRoom.delete(id);
  if (!results) return;
  stats.matches++;
  let rewards = {};
  try { rewards = (await saveMatch(results)).rewards || {}; }
  catch (e) { console.error("saving match failed", room.id, e); }
  const msg = room.publicResults(rewards);
  for (const id of room.players.keys()) send(id, msg);
}

server.listen(PORT, () => console.log(`Stadium Rush match server on :${PORT}${ORIGINS.length ? " for " + ORIGINS.join(", ") : ""}`));
