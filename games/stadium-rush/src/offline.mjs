// Offline play: register the site's service worker (if this page is the first one opened) and ask it
// to save the game's models, textures and fonts so solo games work with no signal next time.
export function saveForOffline() {
  if (!("serviceWorker" in navigator) || !(location.protocol === "https:" || location.hostname === "localhost")) return;
  navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then((reg) => {
    if (reg.active) reg.active.postMessage("save-games");
  }).catch(() => {});
}

// True when a request failed for lack of a connection (not a server answer).
export const isOffline = (e) => !navigator.onLine || (e instanceof TypeError);
