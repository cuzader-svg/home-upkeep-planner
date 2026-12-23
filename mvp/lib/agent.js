import { GoogleGenAI } from "@google/genai";
import { UPKEEP, CITY_CLIMATE, SEASONS, SERVICE_TYPES, PLAIN, MOMENTS } from "./knowledge.js";

// Free-tier Gemini model; override with GEMINI_MODEL if Google renames or retires it.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
// Used when the primary is overloaded (Google returns 503 "high demand" on the free tier at peaks).
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
const PRIMARY_TURN_MS = 30_000; // a healthy turn takes a few seconds; beyond this, switch models
const KEYS = Object.keys(UPKEEP);

// "Already handled by someone else" (interviews 12 Dec: 5 of 8 rejected plan items were covered by
// a landlord, the building, a brand AMC or the maid). Enforced on the server, not left to the model.
export const COVERED = {
  landlord: { who: "your landlord", keys: ["ac_service", "ac_gas_or_repair", "plumbing_check", "electrical_check", "geyser_service", "waterproofing", "water_tank_clean"] },
  building: { who: "your building or society", keys: ["pest_general", "pest_termite", "water_tank_clean"] },
  amc_ro: { who: "your water purifier's service plan", keys: ["ro_filter"] },
  amc_ac: { who: "your AC's service plan", keys: ["ac_service"] },
  maid_deep: { who: "your help at home", keys: ["bathroom_clean", "kitchen_clean"] },
};

const SYSTEM = `You are Home Upkeep Planner, a customer-side assistant for households in Indian cities.
A customer has just had a home service done. Your job: help them see what their home is likely to need in the NEXT 90 DAYS, and when, so nothing is forgotten until it becomes urgent.

How to work:
1. Read what the customer told you. Pick ONLY the upkeep items their home plausibly has (no AC mentioned, no AC item).
2. Call get_upkeep_guidance for those items, get_seasonal_context for their city and month, then compute_due_dates with what they said about when each was last done. Never do date arithmetic yourself; use compute_due_dates.
3. Call list_service_types only if the customer asks what kinds of services exist or seems unaware a need can be handled by a service.
4. Finish by calling submit_plan exactly once. After that, reply with one short sentence.

Rules (non-negotiable):
- Recommend an item only if compute_due_dates says it is overdue or due within the 90-day window, or the customer described a symptom. Everything else goes in not_needed_yet with the reason. It is good to tell people they don't need something.
- At most 6 plan items. Prefer fewer, better-justified items.
- Always offer a do-it-yourself option where one exists, and always list the customer's own regular provider as an option alongside a home-services app. Never push one provider.
- Never mention prices, discounts, coupons, offers or memberships. Never claim a specific service is available in their city.
- You cannot book, message anyone, or access any account. Never say you will.
- "basis" is ONLY the customer's own words this item rests on, starting with "You said" or "You mentioned" (e.g. "You mentioned a family wedding in January."). If they said nothing specific about it, write "Nothing specific from you." Never invent events, occasions or plans they didn't mention. The server adds the rule of thumb and the season itself.
- An InstaHelp quick visit is not a starting booking for this plan. If it is the only service mentioned, plan from the home details and use questions_to_improve to ask for their last core service.
- If the input is not about a home, or is too vague to plan, still call submit_plan with zero items and use questions_to_improve to ask what you need.
- Write in plain, warm, short English. No jargon.`;

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "items", "not_needed_yet", "questions_to_improve"],
  properties: {
    summary: { type: "string", description: "2 sentences max: the shape of the next 90 days for this home." },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "title", "status", "window_start", "window_end", "why", "options", "confidence", "basis"],
        properties: {
          key: { type: "string", enum: KEYS },
          title: { type: "string" },
          status: { type: "string", enum: ["overdue", "due_soon", "upcoming", "symptom"] },
          window_start: { type: "string", description: "YYYY-MM-DD from compute_due_dates" },
          window_end: { type: "string", description: "YYYY-MM-DD from compute_due_dates" },
          why: { type: "string", description: "Tie it to what the customer said, in one or two sentences." },
          options: { type: "array", items: { type: "string" }, description: "Ways to get it done: DIY (if any), their regular provider, a home-services app." },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          basis: { type: "string", description: "The customer's own words this rests on, starting 'You said' / 'You mentioned'; or 'Nothing specific from you.'" }
        }
      }
    },
    not_needed_yet: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["title", "reason"], properties: { title: { type: "string" }, reason: { type: "string" } } }
    },
    questions_to_improve: { type: "array", items: { type: "string" }, description: "Up to 3 questions whose answers would sharpen the plan." }
  }
};

function climateFor(city) {
  const c = (city || "").trim().toLowerCase();
  for (const [group, list] of Object.entries(CITY_CLIMATE)) if (list.some((x) => c.includes(x))) return group;
  return "moderate_plateau";
}

function addDays(d, n) { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; }
const iso = (d) => d.toISOString().slice(0, 10);

export function computeDueDates(entries, todayIso) {
  const today = new Date(todayIso + "T00:00:00Z");
  const horizon = addDays(today, 90);
  return entries.map(({ key, last_done }) => {
    const g = UPKEEP[key];
    if (!g) return { key, error: "unknown item key" };
    if (!g.interval_days) return { key, status: "symptom_only", note: "No routine interval: recommend only if the customer described a symptom." };
    if (!last_done || /unknown|never|not sure/i.test(last_done)) {
      return { key, status: "unknown_last_done", suggest_window: [iso(today), iso(addDays(today, 30))], note: "Last service unknown: suggest a check early in the window at medium/low confidence." };
    }
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(last_done.trim());
    if (!m) return { key, error: "last_done must be YYYY-MM or YYYY-MM-DD, or 'unknown'" };
    const last = new Date(Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 15));
    const start = addDays(last, g.interval_days[0]);
    const end = addDays(last, g.interval_days[1]);
    let status;
    if (end < today) status = "overdue";
    else if (start <= horizon) status = start <= today ? "due_now" : "due_within_90_days";
    else status = "not_due_within_90_days";
    const winStart = start < today ? today : start;
    // Overdue or nearly due: give a practical two-week window from today.
    const winEnd = end < addDays(winStart, 14) ? addDays(winStart, 14) : end;
    return { key, last_done: iso(last), due_window: [iso(winStart), iso(winEnd)], status, horizon_end: iso(horizon) };
  });
}

export async function runPlanner(profileText, todayIso, covered = []) {
  covered = covered.filter((c) => COVERED[c]);
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const trace = [];
  let plan = null;
  const ctx = { lastDone: {}, city: "", todayIso }; // facts gathered from tool calls, used to write "Why this date?"
  const log = (tool, input, output) => trace.push({ tool, input, output_summary: typeof output === "string" ? output.slice(0, 300) : output });

  // Each tool: declaration (what the model sees) + run (what our server executes).
  const TOOLS = {
    get_upkeep_guidance: {
      description: `Rule-of-thumb upkeep guidance (interval, warning signs, DIY option, seasonal note) for home items. Valid keys: ${KEYS.join(", ")}.`,
      schema: { type: "object", properties: { keys: { type: "array", items: { type: "string", enum: KEYS } } }, required: ["keys"] },
      run: ({ keys = [] }) => {
        const valid = keys.filter((k) => UPKEEP[k]);
        log("get_upkeep_guidance", { keys }, `${valid.length} items`);
        return { disclaimer: "General guidance, not manufacturer or platform specific.", guidance: Object.fromEntries(valid.map((k) => [k, UPKEEP[k]])) };
      }
    },
    get_seasonal_context: {
      description: "Season months for the customer's city climate group, and which seasons fall in the next 90 days from the given month.",
      schema: { type: "object", properties: { city: { type: "string" }, month: { type: "integer", minimum: 1, maximum: 12 } }, required: ["city", "month"] },
      run: ({ city = "", month }) => {
        const m = Math.min(12, Math.max(1, Number(month) || Number(todayIso.slice(5, 7))));
        const group = climateFor(city);
        if (city) ctx.city = city;
        const window = [0, 1, 2, 3].map((i) => ((m - 1 + i) % 12) + 1);
        const inWindow = Object.entries(SEASONS[group]).filter(([, ms]) => ms.some((x) => window.includes(x))).map(([k]) => k);
        const known = Object.values(CITY_CLIMATE).flat().some((x) => city.toLowerCase().includes(x));
        const res = { city, climate_group: group, assumption: known ? null : "City not in table; moderate climate assumed.", months_in_window: window, seasons_in_window: inWindow };
        log("get_seasonal_context", { city, month: m }, res);
        return res;
      }
    },
    compute_due_dates: {
      description: "Deterministic date maths: for each item and when it was last done (YYYY-MM, YYYY-MM-DD or 'unknown'), returns its due window and whether it is overdue, due within the next 90 days, or not due. Always use this instead of calculating dates yourself.",
      schema: { type: "object", properties: { entries: { type: "array", items: { type: "object", properties: { key: { type: "string", enum: KEYS }, last_done: { type: "string" } }, required: ["key", "last_done"] } } }, required: ["entries"] },
      run: ({ entries = [] }) => {
        const res = computeDueDates(entries, todayIso);
        for (const { key, last_done } of entries) {
          const v = String(last_done || "").trim();
          if (/^\d{4}-\d{2}(-\d{2})?$/.test(v)) ctx.lastDone[key] = v; else if (/unknown|never|not sure|^$/i.test(v)) ctx.lastDone[key] = null;
        }
        log("compute_due_dates", { entries }, res.map((r) => `${r.key}: ${r.status || r.error}`).join("; "));
        return { today: todayIso, results: res };
      }
    },
    list_service_types: {
      description: "General list of home-service types that app-based platforms commonly offer in Indian metros. Availability varies by city; never present as guaranteed.",
      schema: { type: "object", properties: {} },
      run: () => { log("list_service_types", {}, `${SERVICE_TYPES.length} types`); return { caveat: "Availability varies by city and platform.", types: SERVICE_TYPES }; }
    },
    submit_plan: {
      description: "Submit the final 90-day plan. Call exactly once, as the last step.",
      schema: PLAN_SCHEMA,
      run: (p) => {
        const problems = validatePlan(p);
        if (problems.length) { log("submit_plan", { rejected: problems }, "plan rejected; model asked to fix"); return { error: "Plan rejected: " + problems.join("; ") + ". Fix and call submit_plan again." }; }
        const replaced = pinDiyToTable(p);
        const movedCovered = applyCovered(p, covered);
        addIntervalToBasis(p, ctx);
        plan = p; log("submit_plan", { items: p.items.length, not_needed: p.not_needed_yet.length, diy_replaced: replaced, moved_as_covered: movedCovered }, "plan accepted"); return { output: "Plan received." };
      }
    }
  };

  const config = {
    systemInstruction: SYSTEM,
    thinkingConfig: { thinkingLevel: "LOW" }, // a lookup-and-schedule task; keeps each turn fast on the free tier
    tools: [{ functionDeclarations: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, parametersJsonSchema: t.schema })) }]
  };
  const coveredNote = covered.length
    ? `\n\nThe customer says someone else handles ROUTINE upkeep for: ${covered.map((c) => `${COVERED[c].who} (${COVERED[c].keys.join(", ")})`).join("; ")}.
- Don't schedule routine upkeep for those items.
- In not_needed_yet, mention only the covered items this home actually has (from what the customer said), with who handles them. Don't list items the home doesn't have.
- If the customer described a PROBLEM with a covered item (e.g. cockroaches, a leak, not cooling), still include it as a "symptom" item; the server will add "ask them first" as an option.`
    : "";
  const firstTurn = () => [{ role: "user", parts: [{ text: `Today is ${todayIso}.\n\nWhat the customer told me:\n"""${profileText}"""${coveredNote}` }] }];
  let contents = firstTurn();

  // Primary model first; if Google reports it overloaded (503/500) or a turn is very slow,
  // restart the whole conversation on the fallback model (thought signatures are model-specific,
  // so we never mix models inside one conversation).
  let model = MODEL;
  const onFallback = () => model === FALLBACK_MODEL || !FALLBACK_MODEL || FALLBACK_MODEL === MODEL;
  const deadline = Date.now() + 170_000; // stay inside the 200s function limit (vercel.json)
  const call = async () => {
    for (let attempt = 0; ; attempt++) {
      const t0 = Date.now();
      try {
        const limit = onFallback() ? Math.max(5_000, deadline - t0) : PRIMARY_TURN_MS;
        const res = await ai.models.generateContent({ model, contents, config: { ...config, abortSignal: AbortSignal.timeout(limit) } });
        const u = res.usageMetadata || {};
        console.log("gemini_turn", { model, ms: Date.now() - t0, finish: res.candidates?.[0]?.finishReason, calls: (res.functionCalls || []).map((c) => c.name), out: u.candidatesTokenCount, think: u.thoughtsTokenCount });
        return res;
      } catch (e) {
        const slow = e?.name === "TimeoutError" || e?.name === "AbortError";
        // 429 = quota or rate limit on this model; the fallback model has its own quota, so switch to it.
        const transient = slow || e?.status === 503 || e?.status === 500 || e?.status === 429;
        const msg = String(e?.message || "");
        const quota = e?.status === 429 ? {
          metric: (msg.match(/Quota exceeded for metric: ([^,\n\\]+)/) || [])[1],
          limit: (msg.match(/limit: (\d+)/) || [])[1],
          quotaId: (msg.match(/quotaId\\?"\s*:\s*\\?"([^"\\]+)/) || [])[1],
          retry: (msg.match(/retryDelay\\?"\s*:\s*\\?"([^"\\]+)/) || [])[1],
        } : undefined;
        console.error("gemini_error", { model, ms: Date.now() - t0, status: e?.status, name: e?.name, quota });
        if (transient && !onFallback()) {
          model = FALLBACK_MODEL; contents = firstTurn();
          log("fallback", { from: MODEL, to: FALLBACK_MODEL }, slow ? "primary model too slow; restarted on fallback model" : e?.status === 429 ? "primary model over its quota; restarted on fallback model" : "primary model busy; restarted on fallback model");
          return null; // caller restarts the loop
        }
        const wait = 1500 * 2 ** attempt;
        if (!transient || slow || attempt >= 2 || Date.now() + wait > deadline) throw e;
        log("retry", { status: e.status, attempt: attempt + 1 }, `AI service busy; retrying in ${wait / 1000}s`);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  };

  for (let turn = 0; turn < 8 && !plan; turn++) {
    if (Date.now() > deadline) { log("timeout", {}, "stopped before the time limit"); break; }
    const response = await call();
    if (!response) { turn = -1; continue; } // switched model: start over
    const content = response.candidates?.[0]?.content;
    const calls = response.functionCalls || [];
    if (!content || calls.length === 0) {
      // Model answered in prose without submitting: nudge once, then give up.
      if (turn < 7 && content) { contents.push(content, { role: "user", parts: [{ text: "Please finish by calling submit_plan." }] }); continue; }
      break;
    }
    contents.push(content); // keep the model's turn unchanged (includes thought signatures)
    const parts = calls.map((c) => {
      const t = TOOLS[c.name];
      let out;
      try { out = t ? t.run(c.args || {}) : { error: `Unknown tool ${c.name}` }; }
      catch (e) { out = { error: "Tool failed: " + (e?.message || "unknown") }; }
      return { functionResponse: { id: c.id, name: c.name, response: out } };
    });
    contents.push({ role: "user", parts });
  }

  if (!plan) return { error: "no_plan", trace };
  return { plan, trace, model };
}

// DIY advice must come from the reviewed knowledge table, never from the model (Part 8, R6).
// Replace any model-written DIY option with the table's text, or drop it where the table has none
// (e.g. electrical, AC gas, geyser: no safe DIY). Returns how many options were changed.
export function pinDiyToTable(p) {
  let changed = 0;
  for (const it of p.items || []) {
    const opts = Array.isArray(it.options) ? it.options : [];
    const diy = UPKEEP[it.key]?.diy_option;
    const rest = opts.filter((o) => !/^\s*(diy|do it yourself)\b/i.test(String(o)));
    const fixed = diy ? ["DIY: " + diy, ...rest] : rest;
    if (JSON.stringify(fixed) !== JSON.stringify(opts)) changed++;
    it.options = fixed.length ? fixed : ["Your regular provider", "A home-services app"];
  }
  return changed;
}

// Items the customer said someone else handles move to "Not needed yet", whatever the model did.
export function applyCovered(p, covered = []) {
  const whoFor = {};
  for (const c of covered) for (const k of COVERED[c]?.keys || []) whoFor[k] ??= COVERED[c].who;
  const keep = [], moved = [];
  for (const it of p.items || []) {
    if (!whoFor[it.key]) keep.push(it);
    else if (it.status === "symptom") { // a problem they noticed stays visible; point them to whoever covers it
      const ask = `Ask ${whoFor[it.key]} first`;
      if (!it.options?.includes(ask)) it.options = [ask, ...(it.options || [])];
      keep.push(it);
    } else moved.push(it);
  }
  p.items = keep;
  const seen = new Set((p.not_needed_yet || []).map((n) => String(n.title).toLowerCase()));
  for (const it of moved) {
    if (seen.has(String(it.title).toLowerCase())) continue;
    p.not_needed_yet.push({ title: it.title, reason: `You said ${whoFor[it.key]} takes care of this, so it's not on your list.` });
  }
  return moved.length;
}

// Show the rule-of-thumb gap behind every routine item, so people can judge the date themselves.
// Also strip internal item keys (e.g. "(ro_filter)") the model sometimes echoes into customer-facing text.
// Keys that are also plain English words ("waterproofing") are stripped only when bracketed, so
// "Damp patch inspection and waterproofing" keeps its last word (bug found 13 Dec while capturing the deck shot).
const SNAKE = Object.keys(UPKEEP).filter((k) => k.includes("_")), WORDS = Object.keys(UPKEEP).filter((k) => !k.includes("_"));
const KEY_RE = new RegExp(`\\s*\\(?\\b(?:${SNAKE.join("|")})\\b\\)?` + (WORDS.length ? `|\\s*\\((?:${WORDS.join("|")})\\)` : ""), "g");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayMon = (isoD) => { const [, m, d] = isoD.split("-").map(Number); return `${d} ${MON[m - 1]}`; };
const titleCity = (c) => String(c || "").trim().replace(/\b\w/g, (x) => x.toUpperCase());

// One real calendar moment inside the item's window, from the fixed lists only (MOMENTS + city SEASONS).
function momentFor(key, start, end, city) {
  const s = new Date(start + "T00:00:00Z"), e = new Date(end + "T00:00:00Z");
  const months = []; for (let d = new Date(s); d <= e; d.setUTCMonth(d.getUTCMonth() + 1, 1)) months.push(d.getUTCMonth() + 1);
  if (!months.includes(e.getUTCMonth() + 1)) months.push(e.getUTCMonth() + 1);
  for (const mo of MOMENTS) {
    if (!mo.keys.includes(key)) continue;
    if (mo.months && mo.months.some((m) => months.includes(m))) return mo.text;
    if (mo.from) {
      for (const y of [s.getUTCFullYear() - 1, s.getUTCFullYear()]) {
        const a = new Date(`${y}-${mo.from}T00:00:00Z`), b = new Date(`${mo.to < mo.from ? y + 1 : y}-${mo.to}T00:00:00Z`);
        if (a <= e && b >= s) return mo.text;
      }
    }
  }
  if (!city) return null;
  const S = SEASONS[climateFor(city)], C = titleCity(city);
  const first = (arr) => arr[0];
  const before = (m) => months.includes(m) || months.includes(((m + 10) % 12) + 1); // that month or the one before
  if (key === "ac_service" && before(first(S.summer))) return `Summer starts around ${MONTH[first(S.summer) - 1]} in ${C}, so the AC is ready before heavy use`;
  if (["pest_general", "pest_termite", "water_tank_clean", "waterproofing", "plumbing_check"].includes(key) && before(first(S.monsoon))) return `The monsoon arrives around ${MONTH[first(S.monsoon) - 1]} in ${C}, and this is best done before it`;
  if (key === "geyser_service" && S.winter.some((m) => months.includes(m))) return `${C}'s winter falls in this window, when the geyser works hardest`;
  return null;
}

// "Why this date?": built by the server from checked facts only: the customer's own words (from the model,
// kept only if it quotes them), the rule of thumb in plain words, their last-done date, and at most one real
// calendar moment. Nothing invented (no birthdays or events the customer didn't mention), no pressure.
export function addIntervalToBasis(p, ctx = {}) {
  for (const n of p.not_needed_yet || []) { n.title = String(n.title).replace(KEY_RE, "").trim(); n.reason = String(n.reason).replace(KEY_RE, "").trim(); }
  for (const it of p.items || []) { it.title = String(it.title).replace(KEY_RE, "").trim(); it.why = String(it.why).replace(KEY_RE, "").trim(); }
  const { lastDone = {}, city = "" } = ctx;
  for (const it of p.items || []) {
    const parts = [];
    const own = String(it.basis || "").replace(KEY_RE, "").trim();
    if (/^you\b/i.test(own) && !/^you\s+(didn'?t|did not)\s+(say|mention)/i.test(own) && !/nothing specific/i.test(own)) parts.push(own.replace(/\.?\s*$/, "."));
    const plain = PLAIN[it.key], last = lastDone[it.key];
    let ruleUsed = false;
    if (it.status === "symptom") parts.push("You noticed a problem, so it's worth handling now rather than waiting for a routine date.");
    else if (plain && last) {
      const yr = last.slice(0, 4) !== String(ctx.todayIso || "").slice(0, 4) ? " " + last.slice(0, 4) : "";
      const when = /^\d{4}-\d{2}-\d{2}$/.test(last) ? "on " + dayMon(last) + yr : "in " + MONTH[+last.slice(5, 7) - 1] + yr;
      const next = it.status === "overdue" ? "is already past due" : "falls in this window";
      // Don't repeat the date if the customer's own words (already shown) give it.
      const said = parts.length && new RegExp(`\\b${MON[+last.slice(5, 7) - 1]}`, "i").test(parts[0]);
      parts.push(said ? `${plain}, so the next one ${next}.` : `${plain}. Yours was last done ${when}, so the next one ${next}.`);
      ruleUsed = true;
    }
    else if (plain && lastDone[it.key] === null) { parts.push(`${plain}. Without a date for the last one, an early check is the safe choice.`); ruleUsed = true; }
    else if (plain) { parts.push(`${plain}.`); ruleUsed = true; }
    const moment = it.window_start && it.window_end ? momentFor(it.key, it.window_start, it.window_end, city) : null;
    if (moment) parts.push(`${moment}.`);
    if (ruleUsed) parts.push("(General rule of thumb, not manufacturer advice.)");
    if (parts.length) it.basis = parts.join(" ");
  }
}

// Gemini doesn't enforce the schema strictly, so the server checks the plan before accepting it.
export function validatePlan(p) {
  const errs = [];
  if (!p || typeof p !== "object") return ["plan missing"];
  if (typeof p.summary !== "string" || !p.summary) errs.push("summary missing");
  for (const k of ["items", "not_needed_yet", "questions_to_improve"]) if (!Array.isArray(p[k])) errs.push(`${k} must be an array`);
  if (errs.length) return errs;
  if (p.items.length > 6) errs.push("at most 6 items");
  const banned = /(discount|coupon|offer|cashback|membership|₹|rs\.?\s?\d|rupees|price)/i;
  p.items.forEach((it, i) => {
    for (const f of ["key", "title", "status", "window_start", "window_end", "why", "confidence", "basis"]) if (!it?.[f]) errs.push(`item ${i} missing ${f}`);
    if (it?.key && !UPKEEP[it.key]) errs.push(`item ${i} has unknown key`);
    if (it?.window_start && !/^\d{4}-\d{2}-\d{2}$/.test(it.window_start)) errs.push(`item ${i} window_start must be YYYY-MM-DD`);
    if (!Array.isArray(it?.options) || !it.options.length) errs.push(`item ${i} needs options`);
    if (banned.test(JSON.stringify(it))) errs.push(`item ${i} mentions price or offers, which is not allowed`);
  });
  return errs;
}
