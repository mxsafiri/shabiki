// Connection to the Stadium Rush match server. Gets a ticket from the Shabiki API, connects, keeps the
// clock in sync, and reconnects (with a fresh ticket) if the connection drops during a match.
function guestKey() {
  let k = localStorage.getItem("sr_guestKey");
  if (!k) { const a = new Uint8Array(24); crypto.getRandomValues(a); k = btoa(String.fromCharCode(...a)).replace(/[+/=]/g, c => ({ "+": "-", "/": "_", "=": "" }[c])); localStorage.setItem("sr_guestKey", k); }
  return k;
}
export function createNet(handlers) {
  let ws = null, url = null, closedByUs = false, retries = 0, pingTimer = null;
  let offset = 0, rtt = 120;                 // server time ≈ Date.now() + offset
  const net = {
    connected: false, name: null, id: null, guest: true,
    get rtt() { return rtt; },
    serverNow: () => Date.now() + offset,
    async connect() {
      closedByUs = false;
      const r = await fetch("/api/game?op=ticket", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guestKey: guestKey() }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(data.error || "Couldn't reach the match server"), { code: data.code });
      url = data.url;
      await open(data.ticket);
    },
    send(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); },
    close() { closedByUs = true; clearInterval(pingTimer); if (ws) ws.close(); ws = null; net.connected = false; },
  };
  function retry() {
    if (closedByUs) return;
    if (retries++ < 5) {
      handlers.onReconnecting && handlers.onReconnecting();
      setTimeout(() => net.connect().catch(retry), 700 * retries);
    } else handlers.onClose && handlers.onClose("Lost connection to the match");
  }
  function open(ticket) {
    return new Promise((resolve, reject) => {
      const sock = new WebSocket(url);
      ws = sock;
      let welcomed = false;
      const fail = setTimeout(() => { if (!welcomed) { sock.close(); reject(new Error("The match server didn't answer")); } }, 8000);
      sock.onopen = () => sock.send(JSON.stringify({ t: "hello", ticket }));
      sock.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === "welcome") {
          welcomed = true; clearTimeout(fail); retries = 0;
          Object.assign(net, { connected: true, id: m.id, name: m.name, guest: m.guest });
          offset = m.now - Date.now();
          clearInterval(pingTimer);
          pingTimer = setInterval(() => net.send({ t: "ping", c: Date.now() }), 2000);
          net.send({ t: "ping", c: Date.now() });
          resolve();
        } else if (m.t === "pong") {
          const now = Date.now(), sample = now - m.c;
          rtt = rtt * 0.7 + sample * 0.3;
          offset = offset * 0.7 + (m.s + sample / 2 - now) * 0.3;
        }
        if (m.t === "error") { handlers.onError && handlers.onError(m); return; }
        handlers.onMessage(m);
      };
      sock.onclose = (ev) => {
        clearTimeout(fail); clearInterval(pingTimer);
        if (ws !== sock) return;
        net.connected = false;
        if (!welcomed) { reject(new Error("Couldn't connect to the match server")); return; }
        if (closedByUs || ev.code === 4000) { handlers.onClose && handlers.onClose(ev.code === 4000 ? "Opened in another tab" : null); return; }
        retry();   // unexpected drop: try to get back into the match
      };
    });
  }
  return net;
}
