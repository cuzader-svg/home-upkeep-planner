// Shown only when no API key is configured. Clearly labelled as a sample in the UI.
import { addIntervalToBasis } from "./agent.js";
export const DEMO_PLAN = {
  sample_input: "2BHK in Pune, family with a 4-year-old, we own the flat, part-time maid. Got the bathrooms deep-cleaned through an app in late November. 2 ACs, last serviced in April. Water purifier filter changed about a year ago. Saw a few cockroaches in the kitchen last week.",
  plan: {
    summary: "Your purifier filter is overdue and the cockroaches are worth handling now. The ACs can wait until the pre-summer window in February–March.",
    items: [
      { key: "ro_filter", title: "Water purifier filter change", status: "overdue", window_start: "2026-12-10", window_end: "2026-12-31", why: "You said the filter was last changed about a year ago; most filters last 6–12 months.", options: ["DIY: check TDS with a cheap meter to confirm", "Your regular purifier technician", "A home-services app"], confidence: "high", basis: "You said the filter was changed about a year ago." },
      { key: "pest_general", title: "Cockroach treatment for the kitchen", status: "symptom", window_start: "2026-12-10", window_end: "2026-12-24", why: "You saw cockroaches last week; with a small child at home, a gel treatment is the gentler option.", options: ["DIY: gel baits for a light infestation", "Your local pest-control provider", "A home-services app"], confidence: "medium", basis: "You said you saw a few cockroaches in the kitchen last week." },
      { key: "ac_service", title: "AC service (both units)", status: "upcoming", window_start: "2027-02-15", window_end: "2027-03-15", why: "Last serviced in April; a pre-summer service avoids the March rush.", options: ["DIY: rinse filters every few weeks", "Your regular AC technician", "A home-services app"], confidence: "medium", basis: "You said the ACs were last serviced in April." }
    ],
    not_needed_yet: [
      { title: "Bathroom deep clean", reason: "Done in late November; the next one is due from late January." },
      { title: "Full home deep clean", reason: "Nothing you said suggests it's due before March." }
    ],
    questions_to_improve: ["Do you have a kitchen chimney? When was it last cleaned?", "Is there an overhead water tank you're responsible for?"]
  },
  trace: [
    { tool: "get_upkeep_guidance", input: { keys: ["ro_filter", "pest_general", "ac_service", "bathroom_clean", "full_home_clean"] }, output_summary: "5 items" },
    { tool: "get_seasonal_context", input: { city: "Pune", month: 12 }, output_summary: { climate_group: "moderate_plateau", seasons_in_window: ["summer", "winter"] } },
    { tool: "compute_due_dates", input: { entries: [{ key: "ro_filter", last_done: "2025-12" }, { key: "ac_service", last_done: "2026-04" }, { key: "bathroom_clean", last_done: "2026-11" }] }, output_summary: "ro_filter: overdue; ac_service: due_within_90_days; bathroom_clean: not_due…" },
    { tool: "submit_plan", input: { items: 3, not_needed: 2 }, output_summary: "plan accepted" }
  ]
};
// Same "Why this date?" builder as live plans.
addIntervalToBasis(DEMO_PLAN.plan, { lastDone: { ro_filter: "2025-12", ac_service: "2026-04" }, city: "Pune", todayIso: "2026-12-10" });
