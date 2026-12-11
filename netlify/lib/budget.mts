// All the Me That I Was: 2026 - v 00.10-a
// A daily ceiling on AI calls across all visitors, so nobody can run the credits dry.
// It is a guard, not an account: the count is approximate and kept per UTC day in Netlify Blobs.
import { getStore } from "@netlify/blobs";

const DAILY_LIMIT = 60; // roughly the credits the app may spend on AI in one day
const COST: Record<string, number> = { reading: 1, ask: 0.4 };

export async function withinBudget(kind: "reading" | "ask"): Promise<boolean> {
  try {
    const store = getStore({ name: "daily-budget", consistency: "strong" });
    const key = new Date().toISOString().slice(0, 10);
    const spent = Number((await store.get(key, { type: "json" }))?.spent) || 0;
    if (spent + COST[kind] > DAILY_LIMIT) return false;
    await store.setJSON(key, { spent: Math.round((spent + COST[kind]) * 10) / 10 });
    return true;
  } catch (error) {
    // if the counter cannot be reached, let the person through rather than lock everyone out
    console.error("budget check unavailable:", error instanceof Error ? error.name : "unknown");
    return true;
  }
}

export const RESTING = "The readers have read all they can today and are resting until tomorrow. The invented sample year can still be opened and read.";
