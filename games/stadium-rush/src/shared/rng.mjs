// Seeded random numbers. Pure integer maths, so the browser and the server get identical sequences.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Turn any string seed into a 32-bit integer (FNV-1a)
export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export const range = (r, a, b) => a + (b - a) * r();
export const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
