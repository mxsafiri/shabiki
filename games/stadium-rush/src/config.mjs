// Device-aware quality. Picked once from the screen and GPU hints; drops a tier at run time
// if the frame rate stays low (see game.mjs).
export function pickQuality() {
  const saved = localStorage.getItem("rush_quality");
  const mobile = matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 700;
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  let tier = mobile ? (mem >= 6 && cores >= 8 ? 1 : 0) : 2;
  if (saved !== null && saved !== "") tier = Math.max(0, Math.min(2, Number(saved)));
  return QUALITY[tier];
}
export const QUALITY = [
  { tier: 0, name: "Lite", pixelRatio: 1, shadows: false, shadowSize: 512, crowdRows: 7, beams: false, particles: 300, antialias: false },
  { tier: 1, name: "Balanced", pixelRatio: 1.5, shadows: true, shadowSize: 1024, crowdRows: 10, beams: false, particles: 600, antialias: true },
  { tier: 2, name: "High", pixelRatio: 2, shadows: true, shadowSize: 2048, crowdRows: 14, beams: false, particles: 900, antialias: true },
];
