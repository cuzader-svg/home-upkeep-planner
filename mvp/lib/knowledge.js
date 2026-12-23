// Public, non-Urban-Company knowledge the agent's tools read from.
// ASSUMPTION: intervals are general rule-of-thumb guidance for Indian homes, not
// manufacturer- or Urban Company-specific. The UI and every tool result say so.

export const UPKEEP = {
  ac_service: { label: "AC service (filter / wet clean)", interval_days: [90, 180], trigger_signs: ["weaker cooling", "bad smell", "water dripping indoors"], diy_option: "Rinse the indoor filter every 2 to 4 weeks in heavy use.", seasonal: "Before summer (Feb–Apr), and after heavy use.", category: "Appliance service" },
  ac_gas_or_repair: { label: "AC repair / gas check", interval_days: null, trigger_signs: ["not cooling after service", "ice on pipes", "outdoor unit noise"], diy_option: null, seasonal: "Only when symptoms appear: don't pre-book.", category: "Appliance repair" },
  ro_filter: { label: "Water purifier service / filter change", interval_days: [180, 365], trigger_signs: ["taste change", "slow flow", "TDS reading rising"], diy_option: "Check TDS with a cheap meter monthly.", seasonal: null, category: "Water purifier" },
  chimney_clean: { label: "Kitchen chimney cleaning", interval_days: [90, 180], trigger_signs: ["weak suction", "oil dripping"], diy_option: "Wash baffle filters monthly with hot soapy water.", seasonal: "Before Diwali if you cook heavily for festivals.", category: "Cleaning" },
  bathroom_clean: { label: "Bathroom deep clean", interval_days: [120, 180], /* was 30-90; tester P5: "every 3 months? Who does that?" */ trigger_signs: ["hard-water stains", "grout darkening"], diy_option: "Weekly basic clean keeps deep-clean intervals longer.", seasonal: null, category: "Cleaning" },
  kitchen_clean: { label: "Kitchen deep clean", interval_days: [90, 180], trigger_signs: ["grease on tiles and cabinets"], diy_option: null, seasonal: "Pre-festival.", category: "Cleaning" },
  full_home_clean: { label: "Full home deep clean", interval_days: [180, 365], trigger_signs: ["moving in or out", "after renovation", "festivals"], diy_option: null, seasonal: "Pre-Diwali is the most common timing.", category: "Cleaning" },
  sofa_carpet_clean: { label: "Sofa / carpet cleaning", interval_days: [180, 365], trigger_signs: ["stains", "pets", "allergies"], diy_option: "Vacuum weekly.", seasonal: "After monsoon (damp smell).", category: "Cleaning" },
  pest_general: { label: "General pest control (cockroach / ants)", interval_days: [90, 180], trigger_signs: ["sightings at night", "droppings"], diy_option: "Gel baits for light infestations.", seasonal: "Pre- and post-monsoon.", category: "Pest control" },
  pest_termite: { label: "Termite treatment", interval_days: null, trigger_signs: ["mud tubes", "hollow-sounding wood"], diy_option: null, seasonal: "Inspect before monsoon.", category: "Pest control" },
  water_tank_clean: { label: "Overhead / sump tank cleaning", interval_days: [180, 180], trigger_signs: ["sediment", "smell"], diy_option: null, seasonal: "Before and after monsoon.", category: "Cleaning" },
  washing_machine: { label: "Washing machine descale / drum clean", interval_days: [90, 180], trigger_signs: ["odour", "residue on clothes"], diy_option: "Run an empty hot cycle with descaler monthly.", seasonal: null, category: "Appliance service" },
  geyser_service: { label: "Geyser descale / check", interval_days: [365, 365], trigger_signs: ["slow heating", "rusty water", "tripping"], diy_option: null, seasonal: "Before winter (Oct–Nov).", category: "Appliance service" },
  plumbing_check: { label: "Plumbing check (leaks / taps)", interval_days: null, trigger_signs: ["drips", "damp patches", "low pressure"], diy_option: "Replace tap washers yourself.", seasonal: "Before monsoon (damp walls).", category: "Plumbing" },
  electrical_check: { label: "Electrical safety check", interval_days: [365, 730], trigger_signs: ["frequent tripping", "warm switches", "flicker"], diy_option: null, seasonal: "Before festive lighting.", category: "Electrical" },
  waterproofing: { label: "Terrace / wall waterproofing check", interval_days: null, trigger_signs: ["damp patches", "peeling paint"], diy_option: null, seasonal: "Before monsoon (Apr–May).", category: "Painting & waterproofing" },
  smart_lock: { label: "Smart lock battery and function check", interval_days: [180, 365], trigger_signs: ["low-battery warning", "keypad or fingerprint not responding", "door not latching"], diy_option: "Replace the batteries when the low-battery warning shows, and keep the backup key where you can reach it.", seasonal: null, category: "Smart home" },
  haircut_grooming: { label: "Haircut / grooming", interval_days: [28, 56], trigger_signs: [], diy_option: null, seasonal: null, category: "Salon at home" },
  salon_women: { label: "Waxing / facial / threading", interval_days: [21, 42], trigger_signs: [], diy_option: null, seasonal: "Before weddings and festivals.", category: "Salon at home" }
};

// "Why this date?" in plain words: the rule of thumb behind each interval above, as a person would say it.
// Each line matches interval_days (rule of thumb, not manufacturer advice).
export const PLAIN = {
  ac_service: "Most ACs need a filter and wet clean every 3–6 months of use",
  ro_filter: "Most water purifier filters last 6–12 months",
  chimney_clean: "Most kitchen chimneys need a proper clean every 3–6 months",
  bathroom_clean: "Most homes do a bathroom deep clean every 4–6 months",
  kitchen_clean: "Most homes do a kitchen deep clean every 3–6 months",
  full_home_clean: "Most homes get a full deep clean once or twice a year",
  sofa_carpet_clean: "Sofas and carpets usually need a deep clean every 6–12 months",
  pest_general: "Cockroach and ant treatments usually last 3–6 months",
  water_tank_clean: "Water tanks should be cleaned about every 6 months",
  washing_machine: "Washing machines need a descale or drum clean every 3–6 months",
  geyser_service: "Geysers need a descale and safety check about once a year",
  electrical_check: "A home's wiring is worth a safety check every 1–2 years",
  smart_lock: "Most smart-lock batteries last 6–12 months",
  haircut_grooming: "Most people get a haircut every 4–8 weeks",
  salon_women: "Most people book waxing, threading or a facial every 3–6 weeks"
};

// Real calendar moments, from a fixed list (never invented by the AI). Fixed dates, or broad seasons only;
// city seasons come from SEASONS below. Shown softly ("if you have plans"), never as pressure.
const CLEAN = ["full_home_clean", "kitchen_clean", "bathroom_clean", "sofa_carpet_clean", "chimney_clean"];
const SALON = ["haircut_grooming", "salon_women"];
export const MOMENTS = [
  { from: "12-20", to: "01-01", keys: [...SALON, ...CLEAN], text: "Christmas and New Year fall in this window, if you have plans or guests coming" },
  { months: [10, 11], keys: [...SALON, ...CLEAN, "electrical_check"], text: "The festive season (October–November) falls in this window, when most homes have guests" },
  { months: [11, 12, 1, 2], keys: SALON, text: "It's wedding season (November–February), if you have one to attend" }
];

// Coarse climate grouping, used only for seasonal timing. ASSUMPTION: approximate.
export const CITY_CLIMATE = {
  hot_humid_coastal: ["mumbai", "chennai", "kolkata", "kochi", "goa", "visakhapatnam", "mangalore", "navi mumbai", "thane"],
  hot_dry_north: ["delhi", "new delhi", "gurugram", "gurgaon", "noida", "jaipur", "lucknow", "chandigarh", "agra", "kanpur", "ghaziabad", "faridabad"],
  moderate_plateau: ["bengaluru", "bangalore", "pune", "hyderabad", "mysuru", "nagpur"],
  hot_semi_arid_west: ["ahmedabad", "surat", "vadodara", "indore", "bhopal"]
};

export const SEASONS = {
  // month index 1-12 -> notes per climate group
  hot_humid_coastal: { monsoon: [6, 7, 8, 9], summer: [3, 4, 5], winter: [12, 1] },
  hot_dry_north: { monsoon: [7, 8, 9], summer: [4, 5, 6], winter: [11, 12, 1, 2] },
  moderate_plateau: { monsoon: [6, 7, 8, 9, 10], summer: [3, 4, 5], winter: [12, 1] },
  hot_semi_arid_west: { monsoon: [7, 8, 9], summer: [3, 4, 5, 6], winter: [12, 1] }
};

// Generic home-service categories offered by app-based home-service platforms in Indian metros.
// ASSUMPTION: availability varies by city and platform; never stated as a guarantee.
export const SERVICE_TYPES = [
  "Cleaning (bathroom, kitchen, full home, sofa / carpet)",
  "Appliance service & repair (AC, washing machine, fridge, geyser, chimney, water purifier)",
  "Plumbing", "Electrical", "Carpentry",
  "Pest control", "Painting & waterproofing",
  "Salon, spa & grooming at home (women and men)",
  "Smart lock installation & service"
];
