/* Mashabiki dropdowns: every <select> gets a button and an option list drawn in the site's style.
   The real <select> stays in the form (hidden), so form values, `required` and change listeners keep working.
   An <option data-swatch="css background"> shows a colour dot or flag next to its label.
   Works on selects added later too (sign-up, create a club): a MutationObserver upgrades them. */
(() => {
  let uid = 0, open = null;

  function enhance(select) {
    if (select.dataset.msel || select.multiple || select.size > 1) return;
    select.dataset.msel = "1";
    const id = "msel-" + (++uid);
    const wrap = document.createElement("div");
    wrap.className = "msel";
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add("msel-native");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "msel-btn";
    btn.id = id + "-btn";
    btn.setAttribute("role", "combobox");
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", id + "-list");
    // Keep the field's name for screen readers: the <label> text or the select's own aria-label
    const label = select.closest("label");
    const name = select.getAttribute("aria-label") || (label && [...label.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(" ").trim());
    if (name) btn.setAttribute("aria-label", name);
    btn.innerHTML = `<span class="msel-val"></span><svg class="msel-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg>`;
    wrap.appendChild(btn);
    // A <label> wrapping the select would send its clicks to the hidden select: send them to the button instead
    if (label) label.addEventListener("click", e => { if (!wrap.contains(e.target)) { e.preventDefault(); btn.focus(); } });

    const list = document.createElement("ul");
    list.className = "msel-list";
    list.id = id + "-list";
    list.setAttribute("role", "listbox");
    list.tabIndex = -1;
    if (name) list.setAttribute("aria-label", name);
    document.body.appendChild(list);   // on <body>, so modals with overflow can't clip it

    const state = { select, wrap, btn, list, active: -1 };
    const opts = () => [...select.options];
    function render() {
      list.innerHTML = opts().map((o, i) => {
        const sw = o.dataset.swatch ? `<i class="msel-sw" style="background:${o.dataset.swatch.replace(/"/g, "")}"></i>` : "";
        return `<li role="option" id="${id}-o${i}" data-i="${i}" aria-selected="${o.selected}" class="${o.value === "" ? "is-placeholder" : ""}${o.disabled ? " is-disabled" : ""}"${o.disabled ? ' aria-disabled="true"' : ""}>${sw}<span></span><svg class="msel-tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg></li>`;
      }).join("");
      list.querySelectorAll("li > span").forEach((s, i) => { s.textContent = opts()[i].text; });
      sync();
    }
    function sync() {
      const o = select.options[select.selectedIndex];
      const val = btn.querySelector(".msel-val");
      val.textContent = o ? o.text : "";
      const sw = o && o.dataset.swatch;
      val.style.setProperty("--sw", sw ? sw.replace(/"/g, "") : "none");
      val.classList.toggle("has-sw", !!sw);
      btn.classList.toggle("is-placeholder", !o || o.value === "");
      list.querySelectorAll("li").forEach((li, i) => li.setAttribute("aria-selected", String(i === select.selectedIndex)));
    }
    state.render = render; state.sync = sync;
    render();

    btn.addEventListener("click", () => (open === state ? close(true) : show(state)));
    btn.addEventListener("keydown", e => {
      if (open !== state) {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(state); }
        else if (e.key.length === 1) typeahead(state, e.key, true);
        return;
      }
      const n = opts().length;
      const step = d => { let i = state.active; for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!opts()[i].disabled) return i; } return state.active; };
      if (e.key === "ArrowDown") { e.preventDefault(); move(state, step(1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(state, step(-1)); }
      else if (e.key === "Home") { e.preventDefault(); state.active = n - 1; move(state, step(1)); }
      else if (e.key === "End") { e.preventDefault(); state.active = 0; move(state, step(-1)); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(state, state.active); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === "Tab") close(false);
      else if (e.key.length === 1) typeahead(state, e.key, false);
    });
    list.addEventListener("mousedown", e => e.preventDefault());   // keep focus on the button
    list.addEventListener("click", e => { const li = e.target.closest("li"); if (li) choose(state, +li.dataset.i); });
    list.addEventListener("mousemove", e => { const li = e.target.closest("li"); if (li && +li.dataset.i !== state.active) move(state, +li.dataset.i, false); });

    // Value set in code, or options replaced: redraw
    select.addEventListener("change", sync);
    new MutationObserver(render).observe(select, { childList: true, subtree: true, characterData: true });
    // `required` and empty: point at our button instead of the hidden select
    select.addEventListener("invalid", e => {
      e.preventDefault();
      btn.classList.add("is-invalid");
      btn.focus();
    });
    select.addEventListener("change", () => btn.classList.remove("is-invalid"));
  }

  let typed = "", typedAt = 0;
  function typeahead(s, ch, pick) {
    const now = Date.now(); typed = (now - typedAt > 700 ? "" : typed) + ch.toLowerCase(); typedAt = now;
    const o = [...s.select.options];
    const start = Math.max(0, s.open ? s.active : s.select.selectedIndex);
    const order = o.map((_, k) => (start + (typed.length === 1 ? 1 : 0) + k) % o.length);
    const i = order.find(k => !o[k].disabled && o[k].text.toLowerCase().startsWith(typed));
    if (i == null) return;
    if (pick) { set(s, i); } else move(s, i);
  }

  function place(s) {
    const r = s.btn.getBoundingClientRect(), vh = window.innerHeight, gap = 8;
    s.list.style.minWidth = r.width + "px";
    s.list.style.left = Math.max(8, Math.min(r.left, window.innerWidth - s.list.offsetWidth - 8)) + "px";
    const below = vh - r.bottom - gap - 12, above = r.top - gap - 12;
    const up = below < Math.min(240, s.list.scrollHeight) && above > below;
    s.list.style.maxHeight = Math.max(160, Math.min(320, up ? above : below)) + "px";
    s.list.style.top = up ? "" : (r.bottom + gap) + "px";
    s.list.style.bottom = up ? (vh - r.top + gap) + "px" : "";
    s.list.classList.toggle("is-up", up);
  }
  function show(s) {
    if (open) close(false);
    open = s; s.open = true;
    s.wrap.classList.add("is-open");
    s.btn.setAttribute("aria-expanded", "true");
    s.list.classList.add("is-open");
    place(s);
    move(s, Math.max(0, s.select.selectedIndex));
  }
  function close(refocus) {
    const s = open; if (!s) return;
    open = null; s.open = false;
    s.wrap.classList.remove("is-open");
    s.btn.setAttribute("aria-expanded", "false");
    s.btn.removeAttribute("aria-activedescendant");
    s.list.classList.remove("is-open");
    if (refocus) s.btn.focus();
  }
  function move(s, i, scroll = true) {
    s.active = i;
    s.list.querySelectorAll("li").forEach((li, k) => li.classList.toggle("is-active", k === i));
    const li = s.list.children[i];
    if (li) { s.btn.setAttribute("aria-activedescendant", li.id); if (scroll) li.scrollIntoView({ block: "nearest" }); }
  }
  function set(s, i) {
    if (s.select.options[i].disabled || s.select.selectedIndex === i) { s.sync(); return; }
    s.select.selectedIndex = i;
    s.select.dispatchEvent(new Event("input", { bubbles: true }));
    s.select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function choose(s, i) { if (i < 0 || s.select.options[i].disabled) return; set(s, i); close(true); }

  document.addEventListener("mousedown", e => { if (open && !open.wrap.contains(e.target) && !open.list.contains(e.target)) close(false); });
  window.addEventListener("resize", () => open && place(open));
  document.addEventListener("scroll", e => { if (open && !open.list.contains(e.target)) place(open); }, true);

  // Lists of selects that were removed from the page (re-rendered forms) are cleaned up
  function sweep() {
    document.querySelectorAll(".msel-list").forEach(l => {
      const btn = document.querySelector(`[aria-controls="${l.id}"]`);
      if (!btn) { if (open && open.list === l) open = null; l.remove(); }
    });
  }
  function scan(root) {
    if (root.tagName === "SELECT") enhance(root);
    else if (root.querySelectorAll) root.querySelectorAll("select").forEach(enhance);
  }
  scan(document);
  new MutationObserver(muts => {
    let removed = false;
    for (const m of muts) { m.addedNodes.forEach(n => n.nodeType === 1 && scan(n)); if (m.removedNodes.length) removed = true; }
    if (removed) sweep();
  }).observe(document.body, { childList: true, subtree: true });
})();
