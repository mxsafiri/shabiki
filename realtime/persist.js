// Saving finished National Battles. Without DATABASE_URL (local testing) nothing is saved.
export async function saveMatch(results) {
  if (!process.env.DATABASE_URL) return { saved: false, rewards: {} };
  const { saveBattle } = await import("../api/_lib/games.js");
  return saveBattle(results);
}
