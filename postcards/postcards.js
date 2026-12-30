// Postcard page: /p/<artifact-id> (or /postcards/?a=<artifact-id>&place=<place-id>)
(function () {
  const { list: ARTIFACTS, artSVG } = window.SHABIKI_ARTIFACTS;
  const { places: PLACES, byArtifact: BY } = window.SHABIKI_PLACES;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const qs = new URLSearchParams(location.search);
  const fromPath = (location.pathname.match(/^\/p\/([a-z0-9-]+)/i) || [])[1];
  let id = (qs.get("a") || fromPath || "tz-twiga").toLowerCase();
  if (!BY[id]) id = "tz-twiga";
  const a = ARTIFACTS.find((x) => x.id === id);
  const ids = BY[id];
  let current = Math.max(0, ids.indexOf(qs.get("place")));
  const SITE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : "https://mashabiki.app";   // links people share and scan
  const shareUrl = `${SITE}/p/${id}`;
  let credits = {};

  document.documentElement.style.setProperty("--accent", a.ink || "#006b45");
  document.title = `Postcards from ${a.club ? a.place : a.nation} · Mashabiki`;

  const stampHTML = (art, label) => `<span class="stamp" style="--s-bg:${art.bg[0]}"><span class="stamp-in">${
    art.img ? `<img src="/${art.img}" alt="" loading="lazy" />` : artSVG(art)}<span class="cc">${esc(art.code)}</span>${label ? `<span class="denom">${esc(label)}</span>` : ""}</span></span>`;

  function creditLine(pid) {
    const c = credits[pid]; if (!c) return "";
    return `Photo: <a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.author || "Wikimedia Commons")}</a>, ${esc(c.license)}`;
  }

  function render() {
    $("#pc-stamp").innerHTML = stampHTML(a, a.club ? "Ligi Kuu" : "2027");
    $("#pc-eyebrow").textContent = a.special ? "Greetings from the hosts" : "Greetings from";
    $("#pc-title").textContent = a.club ? a.title : a.special ? "East Africa" : a.nation;
    $("#pc-lore").textContent = a.lore;

    $("#pc-rail").innerHTML = ids.map((pid, i) => {
      const p = PLACES[pid];
      return `<button class="pc-card" type="button" data-i="${i}" aria-label="Postcard from ${esc(p.name)}. Tap to turn over.">
        <div class="pc-flip">
          <div class="pc-face pc-front">
            <div class="pc-photo-wrap"><div class="pc-photo" style="background-image:url('/assets/places/${pid}.jpg')"></div></div>
            <span class="pc-postmark">${a.club ? "Ligi<br>Kuu<br>" : "Road to<br>2027<br>"}${esc(p.where.split(",")[0])}</span>
            ${stampHTML(a)}
            <div class="pc-greet"><i>Greetings from</i><b>${esc(p.name)}</b><small>${esc(p.where)} · ${esc(p.caption)}</small></div>
          </div>
          <div class="pc-face pc-back-face">
            <div class="pc-back-head"><div><b>${esc(p.name)}</b><span>${esc(p.where)}</span></div>${stampHTML(a)}</div>
            <div class="pc-msg"><p>${esc(p.fact)}</p><p class="tip">${esc(p.tip)}</p></div>
            <div class="pc-sign"><em>Wish you were here! ✦</em><span class="credit" data-credit="${pid}">${creditLine(pid)}</span></div>
          </div>
        </div>
      </button>`;
    }).join("");
    $("#pc-dots").innerHTML = ids.map((_, i) => `<i class="${i === current ? "on" : ""}"></i>`).join("");

    $("#pc-others").innerHTML = ARTIFACTS.map((x) => `<a class="pc-other ${x.id === id ? "on" : ""}" href="/p/${x.id}">${stampHTML(x)}<span>${esc(x.club ? x.title : x.special ? "Hosts" : x.nation)}</span></a>`).join("");
  }

  function renderCredits() {
    document.querySelectorAll("[data-credit]").forEach((el) => { el.innerHTML = creditLine(el.dataset.credit); });
    $("#pc-credits").innerHTML = ids.filter((pid) => credits[pid]).map((pid) => `${esc(PLACES[pid].name)}: ${creditLine(pid)}`).join(" · ");
  }

  function toast(msg) {
    const t = $("#pc-toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  render();
  fetch("/assets/places/credits.json").then((r) => r.ok ? r.json() : {}).then((j) => { credits = j; renderCredits(); }).catch(() => {});

  const rail = $("#pc-rail");
  rail.addEventListener("click", (e) => {
    const card = e.target.closest(".pc-card"); if (!card || e.target.closest("a")) return;
    card.classList.toggle("flipped");
  });
  // Track which postcard is centred
  const io = new IntersectionObserver((ents) => {
    for (const en of ents) if (en.isIntersecting && en.intersectionRatio > .6) {
      current = +en.target.dataset.i;
      document.querySelectorAll("#pc-dots i").forEach((d, i) => d.classList.toggle("on", i === current));
      const u = new URL(location.href); u.searchParams.set("place", ids[current]); history.replaceState(null, "", u);
    }
  }, { root: rail, threshold: [.6] });
  rail.querySelectorAll(".pc-card").forEach((c) => io.observe(c));
  if (current) requestAnimationFrame(() => rail.children[current].scrollIntoView({ inline: "center", block: "nearest" }));

  $("#pc-link").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(shareUrl); toast("Link copied"); }
    catch { prompt("Copy this link", shareUrl); }
  });

  $("#pc-story").addEventListener("click", async (e) => {
    const btn = e.currentTarget, pid = ids[current], place = PLACES[pid];
    btn.disabled = true; btn.textContent = "Making your story…";
    try {
      const blob = await window.MashabikiStory.make({ artifact: a, place, placeId: pid, url: shareUrl, artSVG });
      if (!blob) throw new Error("no image");
      showSheet(blob, pid, place);
    } catch (err) { console.error(err); toast("Couldn't make the image. Try again."); }
    btn.disabled = false; btn.textContent = "Share to your story";
  });

  function showSheet(blob, pid, place) {
    const file = new File([blob], `mashabiki-${pid}.png`, { type: "image/png" });
    const url = URL.createObjectURL(blob);
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const el = document.createElement("div");
    el.className = "pc-sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Your story");
    el.innerHTML = `<div class="pc-sheet-in"><img src="${url}" alt="Story image: postcard from ${esc(place.name)}" />
      <div class="pc-actions">
        ${canShare ? `<button class="pc-btn pc-btn-main" data-act="share" type="button">Share</button>` : ""}
        <a class="pc-btn ${canShare ? "" : "pc-btn-main"}" href="${url}" download="mashabiki-${pid}.png">Save image</a>
        <button class="pc-btn" data-act="close" type="button">Close</button>
      </div>
      <p>${canShare ? "Pick Instagram or WhatsApp, then post it to your story." : "Save it, then add it to your Instagram or WhatsApp story."}</p></div>`;
    document.body.appendChild(el);
    const close = () => { el.remove(); URL.revokeObjectURL(url); };
    el.addEventListener("click", async (ev) => {
      const act = ev.target.closest("[data-act]")?.dataset.act;
      if (ev.target === el || act === "close") return close();
      if (act === "share") {
        try { await navigator.share({ files: [file], title: `Greetings from ${place.name}`, text: `Greetings from ${place.name}! ${shareUrl}` }); }
        catch (err) { if (err.name !== "AbortError") toast("Sharing didn't work. Use Save image instead."); }
      }
    });
  }
})();
