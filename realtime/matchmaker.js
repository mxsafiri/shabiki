// National Battle matchmaking. One queue per nation. A room is two nations with the same number of
// players (1 v 1 up to 4 v 4), so team totals compare fairly. No bots: if nobody from another nation is
// waiting, players keep waiting (the client offers a practice run meanwhile).
export const TEAM_SIZE = 4;
export const FILL_WAIT_MS = 20_000;      // after this, start with whatever balanced teams we have

export function createMatchmaker({ teamSize = TEAM_SIZE, fillWaitMs = FILL_WAIT_MS } = {}) {
  const queues = new Map();              // nation -> [{ id, since, ...player }]
  const q = (n) => { if (!queues.has(n)) queues.set(n, []); return queues.get(n); };
  return {
    join(player, nation, now = Date.now()) {
      this.leave(player.id);
      q(nation).push({ ...player, nation, since: now });
    },
    leave(id) {
      for (const list of queues.values()) { const i = list.findIndex(p => p.id === id); if (i >= 0) list.splice(i, 1); }
    },
    counts() { const o = {}; for (const [n, l] of queues) if (l.length) o[n] = l.length; return o; },
    position(id) { for (const [n, l] of queues) { const i = l.findIndex(p => p.id === id); if (i >= 0) return { nation: n, index: i, since: l[i].since }; } return null; },
    // Returns rooms to start now: [{ nations: [a, b], teams: { a: [...], b: [...] } }]
    tick(now = Date.now()) {
      const rooms = [];
      for (;;) {
        const waiting = [...queues.entries()].filter(([, l]) => l.length > 0);
        if (waiting.length < 2) break;
        // Pair the two nations that can field the most balanced players; ties go to whoever waited longest
        let best = null;
        for (let i = 0; i < waiting.length; i++) for (let j = i + 1; j < waiting.length; j++) {
          const [na, la] = waiting[i], [nb, lb] = waiting[j];
          const size = Math.min(la.length, lb.length, teamSize);
          const oldest = Math.min(la[0].since, lb[0].since);
          if (!best || size > best.size || (size === best.size && oldest < best.oldest)) best = { na, nb, la, lb, size, oldest };
        }
        const full = best.size >= teamSize;
        const waitedLongEnough = now - best.oldest >= fillWaitMs;
        if (!full && !waitedLongEnough) break;
        rooms.push({ nations: [best.na, best.nb], teams: { [best.na]: best.la.splice(0, best.size), [best.nb]: best.lb.splice(0, best.size) } });
      }
      return rooms;
    },
  };
}
