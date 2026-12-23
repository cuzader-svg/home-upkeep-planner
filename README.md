# Home Upkeep Planner

**By Shugum Roy**

[![Home Upkeep Planner: a phone showing a 90-day home upkeep plan, beside tiles for AC repair, cleaning, plumbing and pest control](images/thumbnail.png)](https://home-upkeep-planner.vercel.app)

**An AI product case study: why customers don't come back after a home service that went fine, and a 2-minute plan that addresses it.**

| | |
|---|---|
| **Live MVP** | https://home-upkeep-planner.vercel.app |
| **AI discovery engine** (tag a post live) | https://cuzader-svg.github.io/repeat-booking-discovery/ |
| **Case study deck** (10 slides) | [deck/NL_UrbanCompany.pdf](deck/NL_UrbanCompany.pdf) |
| **AI Evidence Log** | https://cuzader-svg.github.io/repeat-booking-discovery/evidence/ |
| **Project documents** | https://cuzader-svg.github.io/repeat-booking-discovery/docs/ |

> Graduation project for the NextLeap PM Fellowship, December 2026 (passed). Independent student work, not affiliated with or endorsed by Urban Company.

## The brief

Raise the share of Urban Company customers who complete another booking within 90 days of a core-category booking, without discounts, memberships, price changes or changes on the professional side.

## What I found

- **Public feedback has a blind spot.** 669 public posts, tagged by AI against a fixed codebook, were mostly about bookings that went wrong. People who quietly don't return barely show up.
- **Interviews filled the gap.** Across 6 interviews and 24 home needs that came up after a booking, Urban Company didn't come to mind for 16.
- **The problem is recall, not service.** Customers file the company under the one job they booked. The next, different need goes to whoever is closest.

![Problem definition slide](images/problem.png)

## What I built

You describe your home in about 2 minutes. The planner returns what it is likely to need in the next 90 days, **what it doesn't need yet**, and when, with calendar reminders. It doesn't book, message, or show prices.

<img src="images/plan.png" alt="A 90-day plan with four dated items and a reminders button" width="300">

How it works:

1. A Gemini agent calls tools for the season, upkeep guidance and service types.
2. **Due dates are calculated in code**, not guessed by the model.
3. The server checks each plan and rejects prices, offers, invalid dates and more than 6 items.
4. Each item says why it has that date, and shows DIY and the customer's own provider as options next to an app.

## What testing showed

| Measure (6 testers) | Result |
|---|---|
| Found a need they hadn't planned | 5 of 6 |
| Felt pushy (1 to 5, lower is better) | 1.6 |
| Trusted the dates (1 to 5) | 3.4 |
| Plan items rejected as not needed | **32%**, against a target of 15% or less |

The rejection rate missed its target. 5 of the 8 rejected items were already handled by someone else, such as a landlord, so I added an "already handled" option and lengthened one interval. **That fix has not been re-tested yet.**

A separate automated check ran 12 sample homes against 7 rules. 11 passed the first time. The miss was a time zone bug, now fixed. One rule was also loosened after the first run; [the summary](planner-eval/summary.md) shows the stricter result too.

## Limits

- 6 interviews and tests, mostly personal contacts, all in one city. Directional, not representative.
- The AI's theme tags were not confirmed by the blind human check (1 of 20 matched). Its good/bad experience tags held up better (9 of 11 random items).
- Service intervals are rules of thumb.
- No effect on repeat bookings has been measured. That needs a pilot with a holdout group.

## What's in this repo

| Folder | Contents |
|---|---|
| `mvp/` | The planner: pages, API and agent |
| `planner-eval/` | 12 sample homes, 7 scoring rules, saved results |
| `engine/` | Tagging codebook, source log, AI tags and computed counts |
| `deck/` | The case study deck |

The engine's web page has [its own repo](https://github.com/cuzader-svg/repeat-booking-discovery). Raw reviews and interview notes are left out for privacy, so `engine/analyse.js` is here to read rather than run.

## Run the MVP locally

```bash
cd mvp
npm install
node dev-server.js
```

Open http://localhost:3005. Without a `GEMINI_API_KEY` environment variable it shows a labelled sample plan.

## How AI was used

Claude wrote the code, tagged the public posts and drafted documents. Gemini runs inside the live planner. I ran the interviews and user tests and made the product decisions. The [Evidence Log](https://cuzader-svg.github.io/repeat-booking-discovery/evidence/) records what the AI got wrong and how it was checked.
