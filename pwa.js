// Mashabiki as a phone app: registers the service worker and offers "Add to Home Screen".
// Android/Chrome: the browser's own install prompt. iPhone/iPad: a short guide (Share → Add to Home Screen),
// because Safari has no install button. Shown once a week at most, never inside the installed app.
(function () {
  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isApp = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isPhone = window.matchMedia("(max-width: 1100px)").matches && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
  document.documentElement.classList.toggle("is-app", isApp);
  if (isIOS) document.documentElement.classList.add("is-ios");

  const secure = location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname);
  if ("serviceWorker" in navigator && secure) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));

  let deferred = null;
  const listeners = new Set();
  const state = () => ({ isApp, isIOS, canInstall: !isApp && (!!deferred || isIOS) });
  const notify = () => listeners.forEach((f) => f(state()));

  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; notify(); maybeBanner(); });
  window.addEventListener("appinstalled", () => { deferred = null; hideBanner(); toastOnce("Mashabiki is on your home screen"); notify(); });

  // ---------- UI ----------
  const css = `
  .pwa-banner{position:fixed;left:12px;right:12px;bottom:calc(var(--pwa-bottom,16px) + env(safe-area-inset-bottom));z-index:120;display:flex;align-items:center;gap:12px;
    max-width:480px;margin:0 auto;padding:12px 12px 12px 12px;background:#fffdf5;color:#0b1530;border:2.5px solid #0b1530;border-radius:18px;box-shadow:0 6px 0 #0b1530,0 18px 40px rgba(0,0,0,.25);
    font:500 14px/1.35 Inter,system-ui,sans-serif;transform:translateY(calc(100% + 140px));visibility:hidden;pointer-events:none;transition:transform .35s cubic-bezier(.2,.9,.3,1.2),visibility 0s .35s}
  .pwa-banner.on{transform:none;visibility:visible;pointer-events:auto;transition:transform .35s cubic-bezier(.2,.9,.3,1.2),visibility 0s}
  .pwa-banner img{width:46px;height:46px;border-radius:12px;flex-shrink:0}
  .pwa-banner b{display:block;font:800 15px/1.2 Unbounded,Archivo,system-ui,sans-serif;letter-spacing:-.01em}
  .pwa-banner span{display:block;font-size:12.5px;opacity:.75;margin-top:2px}
  .pwa-banner .pwa-go{margin-left:auto;flex-shrink:0;font:800 14px Inter,system-ui,sans-serif;padding:10px 16px;border-radius:999px;border:2.5px solid #0b1530;background:#ffd400;color:#0b1530;box-shadow:0 3px 0 #0b1530;touch-action:manipulation}
  .pwa-banner .pwa-x{flex-shrink:0;width:30px;height:30px;border:0;background:none;font-size:22px;line-height:1;color:#0b1530;opacity:.55;touch-action:manipulation}
  .pwa-sheet{position:fixed;inset:0;z-index:130;display:none}
  .pwa-sheet.on{display:block}
  .pwa-sheet-bg{position:absolute;inset:0;background:rgba(5,10,25,.55);backdrop-filter:blur(3px)}
  .pwa-sheet-body{position:absolute;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;background:#fffdf5;color:#0b1530;border:2.5px solid #0b1530;border-radius:22px;
    padding:20px 18px 18px;box-shadow:0 6px 0 #0b1530;font:500 15px/1.45 Inter,system-ui,sans-serif;animation:pwaUp .35s cubic-bezier(.2,.9,.3,1.15)}
  @keyframes pwaUp{from{transform:translateY(60%);opacity:0}to{transform:none;opacity:1}}
  .pwa-sheet h3{margin:0 0 4px;font:900 20px/1.2 Unbounded,Archivo,system-ui,sans-serif}
  .pwa-sheet p{margin:0 0 14px;opacity:.75;font-size:14px}
  .pwa-sheet ol{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:10px}
  .pwa-sheet li{display:flex;align-items:center;gap:12px;padding:10px 12px;border:2px solid rgba(11,21,48,.12);border-radius:14px;background:#fff}
  .pwa-sheet li i{flex-shrink:0;width:28px;height:28px;border-radius:50%;background:#006b45;color:#fff;font:800 14px/28px Inter,sans-serif;text-align:center;font-style:normal}
  .pwa-sheet li svg{width:24px;height:24px;flex-shrink:0;margin-left:auto;stroke:#0a84ff;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .pwa-sheet button{width:100%;font:800 15px Inter,system-ui,sans-serif;padding:13px;border-radius:999px;border:2.5px solid #0b1530;background:#ffd400;color:#0b1530;box-shadow:0 3px 0 #0b1530}
  .pwa-hint{position:fixed;left:50%;bottom:calc(4px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:131;color:#fff;font:800 13px Inter,sans-serif;text-align:center;text-shadow:0 1px 4px rgba(0,0,0,.6);pointer-events:none;display:none}
  .pwa-sheet.on ~ .pwa-hint{display:block;animation:pwaBob 1.1s ease-in-out infinite}
  @keyframes pwaBob{50%{transform:translate(-50%,6px)}}
  @media (prefers-reduced-motion: reduce){.pwa-banner,.pwa-sheet-body,.pwa-hint{transition:none;animation:none}}`;

  const shareIcon = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  const addIcon = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  let banner = null, sheet = null;

  function mount() {
    if (document.getElementById("pwa-style")) return;
    const st = document.createElement("style"); st.id = "pwa-style"; st.textContent = css; document.head.appendChild(st);
    banner = document.createElement("div"); banner.className = "pwa-banner"; banner.setAttribute("role", "dialog"); banner.setAttribute("aria-label", "Install the Mashabiki app");
    banner.innerHTML = `<img src="/assets/icons/icon-192.png" alt=""><div><b>Get the Mashabiki app</b><span>Full screen, faster, and Stadium Rush one tap away.</span></div>
      <button type="button" class="pwa-go">Install</button><button type="button" class="pwa-x" aria-label="Not now">×</button>`;
    banner.querySelector(".pwa-go").addEventListener("click", () => { hideBanner(); install(); });
    banner.querySelector(".pwa-x").addEventListener("click", () => { hideBanner(); localStorage.setItem("pwa_dismissed", String(Date.now())); });
    sheet = document.createElement("div"); sheet.className = "pwa-sheet"; sheet.setAttribute("aria-hidden", "true");
    sheet.innerHTML = `<div class="pwa-sheet-bg"></div><div class="pwa-sheet-body" role="dialog" aria-modal="true" aria-labelledby="pwa-h">
      <h3 id="pwa-h">Add Mashabiki to your Home Screen</h3>
      <p>It opens full screen like an app, loads faster and keeps you signed in.</p>
      <ol><li><i>1</i><span>Tap the <b>Share</b> button in Safari's toolbar</span>${shareIcon}</li>
          <li><i>2</i><span>Scroll down and choose <b>Add to Home Screen</b></span>${addIcon}</li>
          <li><i>3</i><span>Tap <b>Add</b>, top right. Done!</span></li></ol>
      <button type="button">Got it</button></div>`;
    const hint = document.createElement("div"); hint.className = "pwa-hint"; hint.textContent = "Share button is down here ↓";
    const close = () => { sheet.classList.remove("on"); sheet.setAttribute("aria-hidden", "true"); };
    sheet.querySelector(".pwa-sheet-bg").addEventListener("click", close);
    sheet.querySelector("button").addEventListener("click", close);
    document.body.append(banner, sheet, hint);
  }

  async function install() {
    if (isApp) return;
    mount();
    if (deferred) {
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => null);
      deferred = null; notify();
      if (!choice || choice.outcome !== "accepted") localStorage.setItem("pwa_dismissed", String(Date.now()));
      return;
    }
    if (isIOS) { sheet.classList.add("on"); sheet.setAttribute("aria-hidden", "false"); sheet.querySelector("button").focus(); return; }
    toastOnce("Open your browser menu and choose “Install app” or “Add to Home screen”.");
  }

  function hideBanner() { if (banner) banner.classList.remove("on"); }
  function maybeBanner() {
    if (isApp || !isPhone || document.body.dataset.installBanner !== "on") return;
    if (!deferred && !isIOS) return;
    const last = Number(localStorage.getItem("pwa_dismissed") || 0);
    if (Date.now() - last < 7 * 864e5) return;
    mount();
    clearTimeout(maybeBanner.t);
    maybeBanner.t = setTimeout(() => { if (!document.querySelector(".modal.open, .pwa-sheet.on")) banner.classList.add("on"); }, 9000);
  }

  function toastOnce(msg) {
    const t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = "position:fixed;left:50%;top:calc(16px + env(safe-area-inset-top));transform:translateX(-50%);z-index:140;background:#0b1530;color:#fff;padding:10px 16px;border-radius:999px;font:700 13px Inter,system-ui,sans-serif;max-width:90vw;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.3)";
    document.body.appendChild(t); setTimeout(() => t.remove(), 4200);
  }

  window.MashabikiApp = { install, state, onChange(f) { listeners.add(f); f(state()); return () => listeners.delete(f); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", maybeBanner); else maybeBanner();
})();
