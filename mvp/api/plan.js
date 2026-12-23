import { runPlanner, COVERED } from "../lib/agent.js";
import { DEMO_PLAN } from "../lib/demo.js";

// Best-effort per-instance rate limit (serverless instances don't share memory).
const hits = new Map();
const LIMIT = 8, WINDOW_MS = 10 * 60 * 1000;

function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= LIMIT) { hits.set(ip, arr); return true; } // blocked tries don't extend the lockout
  arr.push(now); hits.set(ip, arr);
  return false;
}

const PII = [/\b[6-9]\d{9}\b/, /\S+@\S+\.\S+/, /\b\d{6}\b/]; // phone, email, PIN code

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (limited(ip)) return res.status(429).json({ error: "rate_limited", message: "That's a lot of plans in a few minutes. Please try again in 10 minutes." });

  let body;
  try { body = typeof req.body === "string" ? safeJson(req.body) : req.body || {}; } // Vercel's req.body getter throws on malformed JSON
  catch { return res.status(400).json({ error: "bad_request", message: "That request couldn't be read. Please refresh the page and try again." }); }
  const text = String(body.profile || "").trim();
  if (text.length < 20) return res.status(400).json({ error: "too_short", message: "Tell me a bit more about your home and your last service (at least a sentence)." });
  if (text.length > 2000) return res.status(400).json({ error: "too_long", message: "Please keep it under 2,000 characters." });
  if (PII.some((r) => r.test(text))) return res.status(400).json({ error: "pii", message: "It looks like you included a phone number, email or PIN code. Please remove personal details; I don't need them." });

  // Customers are in India: "today" and "yesterday" must mean the India date, not UTC (which lags by up to 5.5 hours).
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()); // YYYY-MM-DD
  if (!process.env.GEMINI_API_KEY) return res.status(200).json({ mode: "demo", ...DEMO_PLAN });

  try {
    const covered = Array.isArray(body.covered) ? [...new Set(body.covered.filter((c) => typeof c === "string" && COVERED[c]))] : [];
    const out = await runPlanner(text, today, covered);
    if (out.error === "refused") return res.status(200).json({ error: "refused", message: "I can't help with that request. Try describing your home and recent services." });
    if (out.error) return res.status(502).json({ error: out.error, message: "The planner didn't finish a plan this time. Please try again.", trace: out.trace });
    return res.status(200).json({ mode: "live", today, ...out });
  } catch (e) {
    const timedOut = e?.name === "TimeoutError" || e?.name === "AbortError";
    console.error(timedOut ? "planner_timeout" : "planner_error", e?.status, e?.name, String(e?.message || "").slice(0, 600));
    // Both models busy, over quota or too slow: show the labelled worked example rather than an error page.
    if (timedOut || e?.status === 429 || e?.status === 503 || e?.status === 500) return res.status(200).json({ mode: "sample", reason: timedOut ? "slow" : "busy", ...DEMO_PLAN });
    return res.status(502).json({ error: "upstream", message: "Something went wrong reaching the AI service. Please try again." });
  }
}

function safeJson(s) { try { return JSON.parse(s); } catch { return {}; } }
