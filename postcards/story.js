// Draws a 1080×1920 Instagram/WhatsApp story PNG of a postcard, in the Mashabiki pack style:
// team-colour sunburst, thin rosette lining, perforated stamp, postmark and a scannable QR code.
(function () {
  const W = 1080, H = 1920, PAPER = "#f3ead8", INK = "#2a2118";

  const loadImg = (src) => new Promise((res) => {
    if (!src) return res(null);
    const im = new Image(); im.decoding = "async";
    im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
  });
  const svgImg = (svg) => loadImg("data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" ')));

  function font(ctx, weight, size, family, stretch) {
    ctx.font = `${weight} ${size}px ${family}`;
    if ("fontStretch" in ctx) ctx.fontStretch = stretch || "normal";
  }
  function wrap(ctx, text, maxW) {
    const words = text.split(/\s+/), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  function fitText(ctx, text, maxW, size, weight, family, stretch, min = 40) {
    let s = size; font(ctx, weight, s, family, stretch);
    while (ctx.measureText(text).width > maxW && s > min) { s -= 4; font(ctx, weight, s, family, stretch); }
    return s;
  }
  function cover(ctx, im, x, y, w, h) {
    const r = Math.max(w / im.width, h / im.height), sw = w / r, sh = h / r;
    ctx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
  }
  function rosette(ctx, x, y, s, petal = "#e7a08f", core = "#b0402f") {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = petal; ctx.strokeStyle = core; ctx.lineWidth = s * .09;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2); ctx.beginPath();
      ctx.ellipse(0, -s * .42, s * .17, s * .3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, s * .17, 0, Math.PI * 2); ctx.fillStyle = core; ctx.fill();
    ctx.restore();
  }
  // Thin double line with rosettes running along it: the "lining" from the packs
  function lining(ctx, x, y, w, h, step, size, line = "rgba(243,234,216,.85)") {
    ctx.save(); ctx.strokeStyle = line; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h); ctx.strokeRect(x + size * 1.4, y + size * 1.4, w - size * 2.8, h - size * 2.8);
    const m = size * .7;
    const nx = Math.max(2, Math.round(w / step)), ny = Math.max(2, Math.round(h / step));
    for (let i = 0; i <= nx; i++) { const px = x + m + (w - 2 * m) * i / nx; rosette(ctx, px, y + m, size); rosette(ctx, px, y + h - m, size); }
    for (let i = 1; i < ny; i++) { const py = y + m + (h - 2 * m) * i / ny; rosette(ctx, x + m, py, size); rosette(ctx, x + w - m, py, size); }
    ctx.restore();
  }
  // Perforated stamp drawn on its own canvas so the holes are real cut-outs
  function stamp(art, w, h, bg, label) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d"), r = w * .045, gap = r * 2.7;
    x.fillStyle = PAPER; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = "destination-out";
    for (let px = gap / 2; px < w; px += gap) { x.beginPath(); x.arc(px, 0, r, 0, 7); x.arc(px, h, r, 0, 7); x.fill(); }
    for (let py = gap / 2; py < h; py += gap) { x.beginPath(); x.arc(0, py, r, 0, 7); x.arc(w, py, r, 0, 7); x.fill(); }
    x.globalCompositeOperation = "source-over";
    const p = w * .1;
    x.fillStyle = bg; x.fillRect(p, p, w - 2 * p, h - 2 * p);
    if (art) { x.save(); x.beginPath(); x.rect(p, p, w - 2 * p, h - 2 * p); x.clip(); cover(x, art, p, p, w - 2 * p, h - 2 * p); x.restore(); }
    x.strokeStyle = "rgba(42,33,24,.3)"; x.lineWidth = 2; x.strokeRect(p, p, w - 2 * p, h - 2 * p);
    if (label) { font(x, 900, w * .13, "Archivo, sans-serif", "expanded"); x.fillStyle = "#fff"; x.shadowColor = "rgba(0,0,0,.7)"; x.shadowBlur = 6; x.fillText(label, p + w * .05, h - p - w * .06); }
    return c;
  }
  function qr(ctx, text, x, y, size) {
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), quiet = 3, cell = size / (n + quiet * 2);
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(x, y, size, size, 18); ctx.fill();
    ctx.fillStyle = "#111";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(Math.floor(x + (c + quiet) * cell), Math.floor(y + (r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
  }

  async function make({ artifact: a, place, placeId, url, artSVG }) {
    await Promise.all([document.fonts.load('900 80px "Archivo"'), document.fonts.load('600 30px "Inter"')]).catch(() => {});
    const [photo, art] = await Promise.all([
      loadImg(`/assets/places/${placeId}.jpg`),
      a.img ? loadImg("/" + a.img.replace(/^\//, "")) : svgImg(artSVG(a)),
    ]);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    const cols = a.bg.length > 1 ? a.bg : [a.bg[0], "#141414"];

    // Sunburst in the artifact's colours, darkened toward the edges
    ctx.fillStyle = "#1b1410"; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, 760);
    for (let i = 0; i < 32; i++) {
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 1900, i * Math.PI / 16, (i + 1) * Math.PI / 16); ctx.closePath();
      ctx.fillStyle = cols[i % cols.length]; ctx.fill();
    }
    ctx.restore();
    let g = ctx.createRadialGradient(W / 2, 760, 80, W / 2, 900, 1300);
    g.addColorStop(0, "rgba(27,20,16,.25)"); g.addColorStop(1, "rgba(27,20,16,.9)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Fine grain
    ctx.fillStyle = "rgba(255,255,255,.035)";
    for (let i = 0; i < 2600; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);

    lining(ctx, 34, 34, W - 68, H - 68, 72, 22);

    // Header
    ctx.textAlign = "center"; ctx.fillStyle = PAPER;
    font(ctx, 900, 56, "Archivo, sans-serif", "expanded"); ctx.fillText("MASHABIKI", W / 2, 150);
    font(ctx, 700, 24, "Inter, sans-serif"); ctx.fillStyle = "#f2c14e";
    ctx.fillText("POSTCARDS  ·  ROAD TO 2027", W / 2, 192);

    // The postcard, tilted slightly
    const px = 110, py = 250, pw = 860, ph = 1150;
    ctx.save(); ctx.translate(W / 2, py + ph / 2); ctx.rotate(-0.025); ctx.translate(-W / 2, -(py + ph / 2));
    ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24;
    ctx.fillStyle = PAPER; ctx.fillRect(px, py, pw, ph);
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // Photo with warm vintage grade
    const ix = px + 30, iy = py + 30, iw = pw - 60, ih = 760;
    ctx.fillStyle = "#6d5a40"; ctx.fillRect(ix, iy, iw, ih);
    if (photo) { ctx.save(); ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip(); cover(ctx, photo, ix, iy, iw, ih); ctx.restore(); }
    ctx.save(); ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = "rgba(196,140,70,.55)"; ctx.fillRect(ix, iy, iw, ih); ctx.restore();
    g = ctx.createLinearGradient(0, iy + ih * .45, 0, iy + ih);
    g.addColorStop(0, "rgba(20,12,6,0)"); g.addColorStop(1, "rgba(20,12,6,.8)");
    ctx.fillStyle = g; ctx.fillRect(ix, iy, iw, ih);
    lining(ctx, ix + 14, iy + 14, iw - 28, ih - 28, 64, 14, "rgba(243,234,216,.9)");

    // Postmark + stamp
    ctx.save(); ctx.translate(ix + iw - 250, iy + 130); ctx.rotate(-.25);
    ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 74, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 58, 0, 7); ctx.lineWidth = 2; ctx.stroke();
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-260, -24 + k * 16); ctx.lineTo(-84, -24 + k * 16); ctx.lineWidth = 5; ctx.stroke(); }
    ctx.fillStyle = "rgba(255,255,255,.88)"; ctx.textAlign = "center";
    font(ctx, 900, 17, "Archivo, sans-serif", "expanded"); ctx.fillText("ROAD TO", 0, -8); ctx.fillText("2027", 0, 14);
    font(ctx, 700, 13, "Inter, sans-serif"); ctx.fillText(place.where.toUpperCase().slice(0, 16), 0, 36);
    ctx.restore();
    const st = stamp(art, 170, 212, cols[0], a.code);
    ctx.save(); ctx.translate(ix + iw - 120, iy + 150); ctx.rotate(.06); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
    ctx.drawImage(st, -85, -106); ctx.restore();

    // Greetings from ___
    ctx.textAlign = "left";
    font(ctx, "italic 400", 44, "Georgia, serif"); ctx.fillStyle = "#f2c14e";
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 8; ctx.fillText("Greetings from", ix + 52, iy + ih - 200); ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
    const name = place.name.toUpperCase();
    fitText(ctx, name, iw - 104, 118, 900, "Archivo, sans-serif", "expanded", 56);
    ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillText(name, ix + 52 + 10, iy + ih - 100 + 10);
    ctx.fillStyle = a.ink || "#006b45"; ctx.fillText(name, ix + 52 + 5, iy + ih - 100 + 5);
    ctx.fillStyle = PAPER; ctx.fillText(name, ix + 52, iy + ih - 100);
    font(ctx, 700, 22, "Inter, sans-serif"); ctx.fillStyle = "rgba(243,234,216,.85)";
    ctx.fillText(place.where.toUpperCase() + "  ·  " + place.caption.toUpperCase(), ix + 54, iy + ih - 62);

    // Message
    ctx.fillStyle = "#3b2d1f"; font(ctx, "italic 400", 36, "Georgia, serif");
    let ty = iy + ih + 70;
    for (const l of wrap(ctx, place.fact, iw - 40).slice(0, 4)) { ctx.fillText(l, ix + 20, ty); ty += 50; }
    ctx.strokeStyle = "rgba(42,33,24,.14)"; ctx.lineWidth = 2;
    for (let yy = iy + ih + 84; yy < py + ph - 40; yy += 50) { ctx.beginPath(); ctx.moveTo(ix + 20, yy); ctx.lineTo(ix + iw - 20, yy); ctx.stroke(); }
    font(ctx, 600, 26, "Inter, sans-serif"); ctx.fillStyle = "#b0402f";
    ty += 6; for (const l of wrap(ctx, "✦ " + place.tip, iw - 40).slice(0, 2)) { ctx.fillText(l, ix + 20, ty); ty += 38; }
    ctx.restore();

    // Footer: what I ripped + QR to the postcard page
    const fy = 1470;
    qr(ctx, url, 96, fy, 300);
    ctx.textAlign = "left"; ctx.fillStyle = "#f2c14e";
    font(ctx, 700, 24, "Inter, sans-serif"); ctx.fillText("I RIPPED", 432, fy + 46);
    ctx.fillStyle = PAPER;
    const t = a.title.toUpperCase();
    const ts = fitText(ctx, t, 560, 58, 900, "Archivo, sans-serif", "expanded", 34);
    const tl = wrap(ctx, t, 560).slice(0, 2); tl.forEach((l, i) => ctx.fillText(l, 432, fy + 46 + ts * 1.05 * (i + 1)));
    let fy2 = fy + 46 + ts * 1.05 * tl.length + 48;
    font(ctx, 500, 26, "Inter, sans-serif"); ctx.fillStyle = "rgba(243,234,216,.8)";
    for (const l of wrap(ctx, "Scan to see the postcard and rip your own pack", 540)) { ctx.fillText(l, 432, fy2); fy2 += 36; }
    font(ctx, 800, 26, "Inter, sans-serif"); ctx.fillStyle = "#f2c14e";
    ctx.fillText(url.replace(/^https?:\/\//, ""), 432, Math.min(fy2 + 12, fy + 296));

    return new Promise((res) => c.toBlob(res, "image/png"));
  }

  window.MashabikiStory = { make };
})();
