// Automated quality check for the live Home Upkeep Planner.
// Sends fixed sample homes to the live /api/plan (the same path reviewers use) and saves each raw response.
// Usage: node run_eval.mjs <firstId> <lastId>   e.g. node run_eval.mjs 1 8
// The live site allows 8 plans per 10 minutes, so run in two batches. Scoring is in score_eval.mjs.
import { writeFileSync, mkdirSync } from "node:fs";
import { PROFILES } from "./profiles.mjs";

const API = "https://home-upkeep-planner.vercel.app/api/plan";
const [a = 1, b = PROFILES.length] = process.argv.slice(2).map(Number);
mkdirSync(new URL("./results/", import.meta.url), { recursive: true });

const DAY = 864e5;
const fmtWhen = (daysAgo) => {
  if (daysAgo == null) return "date not remembered";
  const d = new Date(Date.now() - daysAgo * DAY);
  const ago = daysAgo === 1 ? "yesterday" : daysAgo < 14 ? `${daysAgo} days ago` : daysAgo < 60 ? `${Math.round(daysAgo / 7)} weeks ago` : `${Math.round(daysAgo / 30.4)} months ago`;
  return `on ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${ago}`;
};

for (const p of PROFILES.filter((p) => p.n >= a && p.n <= b)) {
  // Same text format the planner page builds from its form.
  const profile = [`City: ${p.city}`, `Household: ${p.household}`, `Service just done: ${p.service} (${fmtWhen(p.daysAgo)})`, `About the home: ${p.home}`].join("\n");
  const t0 = Date.now();
  let status = 0, body = null;
  try {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile, covered: p.covered }) });
    status = r.status; body = await r.json().catch(() => null);
  } catch (e) { body = { error: "network", message: String(e) }; }
  const secs = Math.round((Date.now() - t0) / 1000);
  writeFileSync(new URL(`./results/${p.id}.json`, import.meta.url), JSON.stringify({ id: p.id, sent: { profile, covered: p.covered }, status, secs, response: body }, null, 2));
  console.log(`${p.id}: HTTP ${status} in ${secs}s · mode=${body?.mode || body?.error} · model=${body?.model || "-"} · items=${body?.plan?.items?.length ?? "-"}`);
}
