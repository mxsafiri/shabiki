// A National Battle room: lobby → shared countdown → 90-second match → results.
// The server runs one copy of the game rules per player, fed only by that player's inputs, so the
// official positions and scores come from here, never from a browser.
import { makeCourse, createRun, step, summary, MATCH_TICKS, HZ, DT, ACTIONS, RULES_VERSION } from "../games/stadium-rush/js/sim/sim.js";
import crypto from "node:crypto";

export const LOBBY_MS = 8000;            // time to see the line-up before kick-off (all ready = sooner)
export const COUNTDOWN_MS = 3500;
export const INPUT_DELAY = 12;            // server simulates 200 ms behind real time, so late inputs still land on their tick
export const SNAPSHOT_EVERY = 6;          // 10 snapshots a second
const MAX_LEAD = 90;                      // inputs can't claim a tick more than 1.5 s ahead of the server

export class Room {
  constructor({ id, nations, teams, send, onEnd, now = Date.now }) {
    this.id = id; this.nations = nations; this.now = now;
    this.send = send; this.onEnd = onEnd;
    this.players = new Map();
    let num = 2;
    for (const n of nations) for (const p of teams[n]) this.players.set(p.id, { ...p, nation: n, ready: false, connected: true, number: num++, log: [], run: null, pending: [] });
    this.phase = "lobby";
    this.created = now();
    this.lobbyEnds = this.created + LOBBY_MS;
    this.seed = crypto.randomBytes(4).readUInt32LE(0);
    this.tick = 0;
  }
  roster() {
    return [...this.players.values()].map(p => ({ id: p.id, name: p.name, nation: p.nation, guest: p.guest, ready: p.ready, connected: p.connected, number: p.number }));
  }
  broadcast(msg) { for (const p of this.players.values()) if (p.connected) this.send(p.id, msg); }
  lobbyMsg() { return { t: "room", id: this.id, nations: this.nations, players: this.roster(), phase: this.phase, startsIn: Math.max(0, this.lobbyEnds - this.now()) }; }
  ready(id) {
    const p = this.players.get(id); if (!p || this.phase !== "lobby") return;
    p.ready = true;
    if ([...this.players.values()].every(p => p.ready || !p.connected)) this.lobbyEnds = Math.min(this.lobbyEnds, this.now() + 1500);
    this.broadcast(this.lobbyMsg());
  }
  disconnect(id) {
    const p = this.players.get(id); if (!p) return;
    p.connected = false;
    // In the lobby a leaver is simply removed; mid-match their runner keeps going (no inputs) so the
    // match stays fair, and they can reconnect and take control again.
    if (this.phase === "lobby") this.players.delete(id);
    this.broadcast({ t: "left", id, phase: this.phase });
    if (this.phase === "lobby") {
      const nations = new Set([...this.players.values()].map(p => p.nation));
      if (nations.size < 2) { this.phase = "cancelled"; this.broadcast({ t: "cancelled", reason: "The other nation's players left before kick-off" }); this.onEnd(this, null); }
      else this.broadcast(this.lobbyMsg());
    }
  }
  reconnect(id) {
    const p = this.players.get(id); if (!p || this.phase === "done" || this.phase === "cancelled") return false;
    p.connected = true;
    if (this.phase === "lobby") this.send(id, this.lobbyMsg());
    else this.send(id, this.startMsg(id));
    return true;
  }
  startMsg(id) {
    const p = this.players.get(id);
    return { t: "start", id: this.id, seed: this.seed, rules: RULES_VERSION, startsIn: this.startAt - this.now(), players: this.roster(), nations: this.nations,
      you: p.number, log: p.log };   // log lets a reconnecting player rebuild their run
  }
  input(id, k, a) {
    const p = this.players.get(id);
    if (!p || this.phase !== "live" || !ACTIONS.includes(a) || !Number.isInteger(k)) return;
    const serverTick = this.realTick();
    if (k > serverTick + MAX_LEAD || k >= MATCH_TICKS) return;
    if (p.pending.length > 40) return;
    // Same limit the replay check uses: at most 12 inputs in any second
    p.recent = (p.recent || []).filter(x => x > k - HZ);
    if (p.recent.length >= 12) return;
    p.recent.push(k);
    p.pending.push([k, a]);
  }
  realTick() { return Math.floor((this.now() - this.startAt) / (1000 * DT)); }
  update() {
    const t = this.now();
    if (this.phase === "lobby") {
      if (t >= this.lobbyEnds) {
        this.phase = "countdown";
        this.startAt = t + COUNTDOWN_MS;
        const course = makeCourse(this.seed);
        for (const p of this.players.values()) p.run = createRun(course);
        for (const p of this.players.values()) if (p.connected) this.send(p.id, this.startMsg(p.id));
      } else if (Math.floor((t - this.created) / 1000) !== this.lastLobbySec) {
        this.lastLobbySec = Math.floor((t - this.created) / 1000);
        this.broadcast(this.lobbyMsg());
      }
      return;
    }
    if (this.phase === "countdown" && t >= this.startAt) this.phase = "live";
    if (this.phase !== "live") return;
    const target = Math.min(MATCH_TICKS, this.realTick() - INPUT_DELAY);
    while (this.tick < target) {
      for (const p of this.players.values()) {
        // Inputs for this tick, or late ones (their tick already passed): apply now and tell the client
        let acts = "";
        if (p.pending.length) {
          p.pending.sort((x, y) => x[0] - y[0]);
          while (p.pending.length && p.pending[0][0] <= this.tick) {
            const [k, a] = p.pending.shift();
            if (p.log.length && p.log.length >= 2000) continue;
            acts += a; p.log.push([this.tick, a]);
            if (k !== this.tick) this.send(p.id, { t: "fix", k, at: this.tick, a });
          }
        }
        step(p.run, acts);
      }
      this.tick++;
      if (this.tick % SNAPSHOT_EVERY === 0) this.snapshot();
    }
    if (this.tick >= MATCH_TICKS) this.finish();
  }
  teamScores() {
    const s = Object.fromEntries(this.nations.map(n => [n, 0]));
    for (const p of this.players.values()) s[p.nation] += p.run ? p.run.score : 0;
    return s;
  }
  snapshot() {
    const ps = [];
    for (const p of this.players.values()) {
      const r = p.run;
      ps.push([p.id, +r.z.toFixed(2), +r.x.toFixed(2), +r.y.toFixed(2), r.score, (r.slide > 0 ? 1 : 0) | (r.stumble > 0 ? 2 : 0) | (p.connected ? 0 : 4), +r.speed.toFixed(1)]);
    }
    this.broadcast({ t: "state", k: this.tick, p: ps, team: this.teamScores() });
  }
  finish() {
    if (this.phase === "done") return;
    this.phase = "done";
    const team = this.teamScores();
    const [a, b] = this.nations;
    const winner = team[a] === team[b] ? null : team[a] > team[b] ? a : b;
    const players = [...this.players.values()].map(p => ({ id: p.id, uid: p.uid, name: p.name, nation: p.nation, guest: p.guest, connected: p.connected, log: p.log, ...summary(p.run) }))
      .sort((x, y) => y.score - x.score).map((p, i) => ({ ...p, rank: i + 1 }));
    const results = { id: this.id, seed: this.seed, nations: this.nations, team, winner, players };
    this.results = results;
    this.onEnd(this, results);
  }
  publicResults(rewards = {}) {
    const r = this.results;
    return { t: "end", id: r.id, nations: r.nations, team: r.team, winner: r.winner,
      players: r.players.map(p => ({ id: p.id, name: p.name, nation: p.nation, guest: p.guest, rank: p.rank, score: p.score, distance: p.distance, tokens: p.tokens, goals: p.goals, bestCombo: p.bestCombo, connected: p.connected, reward: rewards[p.id] || null })) };
  }
}
