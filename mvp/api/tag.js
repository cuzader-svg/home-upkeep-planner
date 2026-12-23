import { GoogleGenAI } from "@google/genai";

// Live demo of the discovery engine's tagging step: one public post in, the 7-field codebook out.
// Same codebook as 01_engine/CODEBOOK.md; the 669 published items were tagged by Claude, this demo runs on Gemini.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
const ORIGINS = ["https://cuzader-svg.github.io", "http://localhost:3005", "http://localhost:8080"];

const hits = new Map();
const LIMIT = 12, WINDOW_MS = 10 * 60 * 1000;
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= LIMIT) { hits.set(ip, arr); return true; }
  arr.push(now); hits.set(ip, arr); return false;
}
const PII = [/\b[6-9]\d{9}\b/, /\S+@\S+\.\S+/, /\b\d{6}\b/];

const V = ["N", "P", "M", "U"];
const CAT = ["clean", "appl", "handy", "salon_w", "salon_m", "pest", "paint", "ro", "insta", "gen"];
const RET = ["R", "X", "S", "-"];
const STAGE = ["pre", "book", "svc", "post", "rel"];
const THEMES = ["pro_good", "pro_bad", "pro_conduct", "noshow", "slot", "price", "upsell", "support", "refund", "warranty", "damage", "quality_good", "convenience", "trust", "app_ux", "same_pro", "follow_up", "subscr", "instant", "other"];
const OUT = ["local", "other_app", "family", "whatsapp", "diy", "-"];

const SYSTEM = `You tag one public customer post about a home-services app, using a fixed codebook. Read the whole post. Tag only what the post says; never guess beyond it.

valence (the experience described): N bad experience (something went wrong) · P good, no complaint · M mixed (good service but some friction) · U no experience described (question, generic remark, off-topic)
category (the service): clean (home, bathroom, kitchen, sofa cleaning) · appl (AC and appliance repair or service) · handy (plumber, electrician, carpenter) · salon_w (women's salon, spa, waxing, facial) · salon_m (men's grooming, massage) · pest · paint (painting, waterproofing) · ro (water purifier) · insta (InstaHelp quick housekeeping visits) · gen (not specific or several)
return_signal (about using the app again): R says they use it regularly or booked again · X says they won't use it again or uninstalled · S says they now use a different provider · - no signal
journey_stage (where the main issue or praise sits): pre (app, discovery, price shown) · book (slot, allocation, cancellation, no-show) · svc (the job itself or the professional) · post (warranty, refund, support, follow-up after the job) · rel (ongoing relationship: rebooking, same professional, reminders)
themes (1 to 3): pro_good skilled/polite professional · pro_bad poor work · pro_conduct rude or unsafe behaviour · noshow didn't arrive, late, cancelled on the customer · slot no slots or professional · price too expensive · upsell extra charges at the door · support unreachable support · refund refund problems or cancellation fee · warranty redo or warranty claim friction · damage property damaged or lost · quality_good good result · convenience easy, on time · trust feels safe, reliable · app_ux app bugs, login, payment · same_pro wants the same professional again · follow_up expects or misses follow-up or next-service timing · subscr membership or AMC mention · instant speed of fulfilment · other
outside_app (help sought outside the app, if mentioned): local · other_app · family · whatsapp · diy · -
why: one short plain sentence explaining the tags, quoting a few words of the post. Never include names, phone numbers or addresses.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    valence: { type: "STRING", enum: V },
    category: { type: "STRING", enum: CAT },
    return_signal: { type: "STRING", enum: RET },
    journey_stage: { type: "STRING", enum: STAGE },
    themes: { type: "ARRAY", items: { type: "STRING", enum: THEMES }, minItems: 1, maxItems: 3 },
    outside_app: { type: "STRING", enum: OUT },
    why: { type: "STRING" },
  },
  required: ["valence", "category", "return_signal", "journey_stage", "themes", "outside_app", "why"],
  propertyOrdering: ["valence", "category", "return_signal", "journey_stage", "themes", "outside_app", "why"],
};

// Same opportunity rules as the engine page (O1–O6).
const has = (t, xs) => t.themes.some((x) => xs.includes(x));
const OPPS = [
  ["O1", "Booking reliability", (t) => has(t, ["noshow", "slot"])],
  ["O2", "After-the-job resolution", (t) => has(t, ["support", "refund", "warranty", "damage"])],
  ["O3", "Scope and price clarity", (t) => has(t, ["price", "upsell"])],
  ["O4", "Professional quality and conduct", (t) => has(t, ["pro_bad", "pro_conduct"])],
  ["O5", "Continuity and the next need", (t) => has(t, ["same_pro", "follow_up"])],
  ["O6", "Leakage to local providers and other apps", (t) => t.return_signal === "S" || t.outside_app !== "-"],
];

function clean(t) {
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const themes = [...new Set((Array.isArray(t.themes) ? t.themes : []).filter((x) => THEMES.includes(x)))].slice(0, 3);
  return {
    valence: pick(t.valence, V, "U"), category: pick(t.category, CAT, "gen"), return_signal: pick(t.return_signal, RET, "-"),
    journey_stage: pick(t.journey_stage, STAGE, "svc"), themes: themes.length ? themes : ["other"], outside_app: pick(t.outside_app, OUT, "-"),
    why: String(t.why || "").replace(/\s+/g, " ").slice(0, 300),
  };
}

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (ORIGINS.includes(origin)) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (limited(ip)) return res.status(429).json({ error: "rate_limited", message: "That's a lot of posts in a few minutes. Please try again in 10 minutes." });

  let body; try { body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}; } catch { body = {}; }
  const text = String(body.post || "").trim();
  if (text.length < 15) return res.status(400).json({ error: "too_short", message: "Paste a post of at least one sentence." });
  if (text.length > 1500) return res.status(400).json({ error: "too_long", message: "Please keep it under 1,500 characters." });
  if (PII.some((r) => r.test(text))) return res.status(400).json({ error: "pii", message: "Please remove phone numbers, emails or PIN codes first; the engine strips them before tagging." });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "no_key", message: "The live tagger isn't configured here." });

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const config = { systemInstruction: SYSTEM, responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 };
  const contents = [{ role: "user", parts: [{ text: `Post:\n"""${text}"""` }] }];
  let used = MODEL, raw;
  for (const [model, ms] of [[MODEL, 12_000], [FALLBACK_MODEL, 40_000]]) {
    try {
      const r = await ai.models.generateContent({ model, contents, config: { ...config, abortSignal: AbortSignal.timeout(ms) } });
      raw = r.text; used = model; break;
    } catch (e) {
      console.error("tag_error", { model, status: e?.status, name: e?.name });
      if (model === FALLBACK_MODEL) return res.status(503).json({ error: "busy", message: "The AI service is busy right now. Please try again in a minute." });
    }
  }
  let tags; try { tags = clean(JSON.parse(raw)); } catch { return res.status(502).json({ error: "bad_output", message: "The tagger's answer couldn't be read. Please try again." }); }
  const opportunities = OPPS.filter(([, , f]) => f(tags)).map(([id, name]) => ({ id, name }));
  return res.status(200).json({ tags, opportunities, excluded: tags.category === "insta", model: used, fallback: used !== MODEL });
}
