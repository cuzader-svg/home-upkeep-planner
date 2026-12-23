# Tagging codebook v1

The tagger is Claude (Opus 5.5), reading each item in full. One line per item:
`key|valence|category|return_signal|journey_stage|themes|outside_app`

## valence (the experience the post describes)
- `N` bad experience (something went wrong)
- `P` good experience, no complaint
- `M` mixed (good service, but some friction)
- `U` no experience described (a question, a generic remark, off-topic)

## category (the service the post is about)
`clean` (home, bathroom, kitchen, sofa cleaning) · `appl` (AC and appliance repair or service) · `handy` (plumber, electrician, carpenter) · `salon_w` (women's salon, spa, waxing, facial) · `salon_m` (men's grooming, massage) · `pest` · `paint` (painting, wall, waterproofing) · `ro` (water purifier, Native RO / AMC) · `insta` (InstaHelp quick housekeeping, *excluded from the metric*) · `gen` (not specific / several)

## return_signal (what the author says about using Urban Company again)
- `R` returning: says they use it regularly or booked again
- `X` exit: says they won't use it again, or uninstalled
- `S` switched: says they now use a different provider (local person, other app, own maid)
- `-` no signal

## journey_stage (where the main issue or praise sits)
`pre` (app, discovery, price shown) · `book` (slot, allocation, cancellation, no-show) · `svc` (the job itself or the professional) · `post` (warranty, refund, support, follow-up after the job) · `rel` (the ongoing relationship: rebooking, subscriptions, the same professional, reminders)

## themes (1 to 3 per item)
| Code | Meaning |
|---|---|
| `pro_good` | Professional skilled or polite |
| `pro_bad` | Poor quality work or unskilled professional |
| `pro_conduct` | Rude, unsafe or unprofessional behaviour |
| `noshow` | Professional didn't arrive, came late, or the job was cancelled on the customer |
| `slot` | No slots or no professional available |
| `price` | Too expensive, or price higher than expected |
| `upsell` | Extra charges or upselling at the door |
| `support` | Support unreachable, bot loops, no resolution |
| `refund` | Refund delayed, denied or partial; cancellation fee |
| `warranty` | Warranty or redo claim friction |
| `damage` | Property damaged or item lost |
| `quality_good` | Result good, clean, as promised |
| `convenience` | Easy, quick, on-time, hassle-free |
| `trust` | Feels safe, verified, reliable |
| `app_ux` | App bugs, UI, login, payment flow |
| `same_pro` | Wants the same professional again, or the platform can't deliver that |
| `follow_up` | Expects or misses follow-up after the job (reminder, check-in, next-service timing) |
| `subscr` | UC Plus, AMC or membership mention |
| `instant` | Instant / InstaHelp / speed of fulfilment |
| `other` | Anything else |

## outside_app (help sought outside the app, if mentioned)
`local` (local provider or "my own guy") · `other_app` · `family` (family, neighbour, friend) · `whatsapp` · `diy` · `-`

## Bias handling built into the codebook
1. **Valence weighting.** Public posts over-represent bad experiences: the App Store sample alone is 40% one-star. Every theme count is reported **split by valence**. Opportunity scores use the "nothing went wrong" subset (P, M) separately from the N subset.
2. **Silent churn.** People who quietly stop booking don't post. `S` and `X` signals, plus the `follow_up`, `same_pro` and `local` tags, are the indirect evidence. Silent churn is stated as a blind spot and carried into the interview quotas (3 of 6 are non-returners).
3. **Self-check.** For App Store items, valence is compared with the star rating (N vs 1–2★, P vs 4–5★) as an automatic consistency check. The Fellow's blind golden set is the human check.
