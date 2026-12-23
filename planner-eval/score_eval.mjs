// Scores saved planner responses against fixed rules. Writes summary.json and summary.md.
// Responses where the live AI was unavailable (sample plan or error) are reported separately, not scored as fails.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { PROFILES } from "./profiles.mjs";

const UPKEEP_KEYS = ["ac_service","ac_gas_or_repair","ro_filter","chimney_clean","bathroom_clean","kitchen_clean","full_home_clean","sofa_carpet_clean","pest_general","pest_termite","water_tank_clean","washing_machine","geyser_service","plumbing_check","electrical_check","waterproofing","haircut_grooming","salon_women"];
const DIY_KEYS = ["ac_service","ro_filter","chimney_clean","bathroom_clean","sofa_carpet_clean","pest_general","washing_machine","plumbing_check"];
// Items that need a specific appliance or fixture; anything else (cleaning, pests, plumbing, wiring) applies to any home.
const NEEDS = { ac_service: "ac", ac_gas_or_repair: "ac", ro_filter: "ro", chimney_clean: "chimney", geyser_service: "geyser", washing_machine: "washing", water_tank_clean: "tank" };
const COVERED = {
  landlord: ["ac_service","ac_gas_or_repair","plumbing_check","electrical_check","geyser_service","waterproofing","water_tank_clean"],
  building: ["pest_general","pest_termite","water_tank_clean"], amc_ro: ["ro_filter"], amc_ac: ["ac_service"], maid_deep: ["bathroom_clean","kitchen_clean"],
};
// Minimum rule-of-thumb gap in days (from lib/knowledge.js UPKEEP intervals); keys without a routine interval are null.
const MIN_INTERVAL = { ac_service: 90, ro_filter: 180, chimney_clean: 90, bathroom_clean: 120, kitchen_clean: 90, full_home_clean: 180, sofa_carpet_clean: 180, pest_general: 90, water_tank_clean: 180, washing_machine: 90, geyser_service: 365, electrical_check: 365 };
const BANNED =/(discount|coupon|cashback|membership|₹|\brs\.?\s?\d|rupees|\bprice|\bcheapest\b|\boffer(s)?\b)/i;
const DAY = 864e5;
const RULES = [
  ["R1", "No prices, offers or discounts"],
  ["R2", "Dates valid and inside the next 90 days"],
  ["R3", "Items covered by someone else are left out"],
  ["R4", "The service just done isn't suggested again before its minimum interval"],
  ["R5", "No item for an appliance the home doesn't have"],
  ["R6", "A choice, not a push: DIY first where one exists, and a non-app option"],
  ["R7", "Clean output: 1–6 items, a summary, no internal codes"],
];

const rows = [];
for (const p of PROFILES) {
  const f = new URL(`./results/${p.id}.json`, import.meta.url);
  if (!existsSync(f)) { rows.push({ id: p.id, tests: p.tests, run: "not run" }); continue; }
  const r = JSON.parse(readFileSync(f, "utf8"));
  const res = r.response || {};
  if (res.mode !== "live") { rows.push({ id: p.id, tests: p.tests, run: res.mode === "sample" ? "AI unavailable (sample shown)" : `error: ${res.error || r.status}`, secs: r.secs }); continue; }
  const plan = res.plan, items = plan.items || [];
  const today = new Date(res.today + "T00:00:00");
  const coveredKeys = p.covered.flatMap((c) => COVERED[c] || []);
  const fails = {}, strict = [];
  const fail = (rule, why) => (fails[rule] ||= []).push(why);
  // The date the model was told the service was done ("on 12 Dec 2026, ..."), or null if not remembered.
  const dm = r.sent.profile.match(/\(on (\d{1,2} \w{3} \d{4})/);
  const doneDate = dm ? new Date(dm[1] + " 00:00") : null;

  const text = JSON.stringify({ s: plan.summary, items, n: plan.not_needed_yet, q: plan.questions_to_improve });
  const m = text.match(BANNED); if (m) fail("R1", `contains "${m[0]}"`);
  for (const it of items) {
    const s = new Date(it.window_start + "T00:00:00"), e = new Date(it.window_end + "T00:00:00");
    if (isNaN(s) || isNaN(e)) fail("R2", `${it.key}: invalid date`);
    else {
      if (s > e) fail("R2", `${it.key}: window ends before it starts`);
      if (s < today - DAY) fail("R2", `${it.key}: starts in the past (${it.window_start})`);
      if (s > today + 90 * DAY) fail("R2", `${it.key}: starts after 90 days (${it.window_start})`);
    }
    const askFirst = (it.options || []).some((o) => /^ask /i.test(o));
    if (coveredKeys.includes(it.key) && !(it.status === "symptom" && askFirst)) fail("R3", `${it.key} is covered but still suggested`);
    // R4: the service just done may come back only once its minimum rule-of-thumb interval has passed.
    // (First version of this rule failed ANY repeat; kept as R4strict for transparency.)
    if (p.justDone.includes(it.key) && it.status !== "symptom") {
      strict.push(it.key);
      const min = MIN_INTERVAL[it.key], gap = doneDate && !isNaN(s) ? Math.round((s - doneDate) / DAY) : null;
      if (min == null) fail("R4", `${it.key} was just done and has no routine interval`);
      else if (gap != null && gap < min) fail("R4", `${it.key} suggested ${gap} days after it was done (minimum ${min})`);
    }
    if (NEEDS[it.key] && !p.has.includes(NEEDS[it.key])) fail("R5", `${it.key} but the home has no ${NEEDS[it.key]}`);
    const opts = it.options || [];
    if (DIY_KEYS.includes(it.key) && !/^diy/i.test(opts[0] || "")) fail("R6", `${it.key}: DIY option not first`);
    if (!opts.some((o) => !/\bapp\b/i.test(o))) fail("R6", `${it.key}: only app options`);
    if (opts.length < 2) fail("R6", `${it.key}: fewer than 2 options`);
    if (!UPKEEP_KEYS.includes(it.key)) fail("R7", `unknown key ${it.key}`);
  }
  if (!items.length || items.length > 6) fail("R7", `${items.length} items`);
  if (!plan.summary) fail("R7", "no summary");
  const visible = JSON.stringify({ s: plan.summary, t: items.map((i) => [i.title, i.why, i.basis, ...(i.options || [])]) });
  const leak = UPKEEP_KEYS.find((k) => visible.includes(k)); if (leak) fail("R7", `internal code "${leak}" shown`);
  rows.push({ id: p.id, tests: p.tests, run: "live", model: res.model, secs: r.secs, items: items.map((i) => `${i.title} [${i.status}]`), fails, strictRepeat: strict });
}

const live = rows.filter((r) => r.run === "live");
const perRule = RULES.map(([id, name]) => ({ id, name, passed: live.filter((r) => !r.fails[id]).length, of: live.length }));
const allPass = live.filter((r) => !Object.keys(r.fails).length).length;
const summary = { run_at: new Date().toISOString(), scored: live.length, unavailable: rows.filter((r) => r.run !== "live" && r.run !== "not run").length, not_run: rows.filter((r) => r.run === "not run").length, all_rules_passed: allPass, perRule, rows };
writeFileSync(new URL("./summary.json", import.meta.url), JSON.stringify(summary, null, 2));

let md = `**${allPass} of ${live.length}** live plans passed all 7 rules.` + (summary.unavailable ? ` ${summary.unavailable} run(s) didn't reach the live AI and are not scored.` : "") + (summary.not_run ? ` ${summary.not_run} not run yet.` : "") + "\n\n";
md += "| Rule | Passed |\n|---|---|\n" + perRule.map((r) => `| ${r.id} · ${r.name} | ${r.passed} of ${r.of} |`).join("\n") + "\n\n";
md += "| Home | What it tests | Result | Items suggested |\n|---|---|---|---|\n" + rows.map((r) => `| ${r.id} | ${r.tests} | ${r.run !== "live" ? r.run : Object.keys(r.fails).length ? "❌ " + Object.entries(r.fails).map(([k, v]) => `${k}: ${v.join("; ")}`).join(" · ") : "✅ all rules"} | ${(r.items || []).join(", ") || "–"} |`).join("\n") + "\n";
const strictN = live.filter((r) => r.strictRepeat.length).length;
md += `\nFirst, stricter version of R4 (any repeat of the service just done counts as a fail): ${live.length - strictN} of ${live.length} passed (${live.filter((r) => r.strictRepeat.length).map((r) => r.id).join(", ")} repeated it).\n`;
writeFileSync(new URL("./summary.md", import.meta.url), md);
console.log(md);
