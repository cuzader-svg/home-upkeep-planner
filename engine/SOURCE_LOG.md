# Source log (Part 1 + AI Evidence Log input)

Every number in the deck must trace to a row here or to a source ID (AS-…, CC-…, IR-…).

## Access decisions (checked 9 Dec 2026)

| Source | Method | robots / terms check | Status | Volume | Substitute |
|---|---|---|---|---|---|
| App Store (India) | Apple's public customer-reviews feed (`itunes.apple.com/in/rss/customerreviews`, app id 1032480595) | Official public feed | **Collected** | 500 reviews (feed cap), 22 Oct – 6 Dec 2026. Ratings: 1★ 199, 2★ 25, 3★ 21, 4★ 29, 5★ 226 | – |
| Play Store | Review data is served from `/_/` endpoints | `play.google.com/robots.txt`: `Disallow: /_` | **Blocked: not collected** | 0 | App Store feed + complaint forum |
| Trustpilot | – | `/reviews/` disallowed in robots.txt; terms restrict automated collection | **Blocked: not collected** | 0 | consumercomplaints.in |
| consumercomplaints.in | Public listing pages `/urban-company-b115885/page/N`, 1.5 s between requests | robots.txt allows these paths | **Collected** | 169 complaint excerpts (all listing pages). Address fields stripped at collection | – |
| MouthShut | – | robots.txt: `ai-train=no, use=reference`; server returns **403** to scripted requests | **Blocked: not collected** | 0 | – |
| Reddit | – | robots.txt: `Disallow: /` for all agents; Data API needs OAuth app | **Blocked unless Fellow creates a Reddit script app** | 0 | Pending decision |
| X / Instagram | – | No free read API | **Blocked** | 0 | – |
| YouTube comments | YouTube Data API v3 | Official API | **Pending API key** | 0 | – |
| Shareholder letters / transcripts | NSE public filings (PDF) | Public disclosures | **Collected** | 3 letters + 1 earnings-call transcript (see below) | – |

## Investor-relations documents (IR)

| ID | Document | URL |
|---|---|---|
| IR-1 | Shareholders' Letter, Q2 FY26 (1 Nov 2025) | https://nsearchives.nseindia.com/corporate/URBANCO_01112025144033_shareholdersletterfinal.pdf |
| IR-2 | Shareholders' Letter, Q3 FY26 (23 Jan 2026) | https://nsearchives.nseindia.com/corporate/URBANCO_23012026153501_UC_Shareholders_Letter_23012026.pdf |
| IR-3 | Shareholders' Letter, Q2 FY27 (16 Oct 2026) | https://nsearchives.nseindia.com/corporate/URBANCO_16102026160706_Urban_Company_Shareholders_Letter_Q2_FY27.pdf |
| IR-4 | Earnings-call transcript, 16 Oct 2026 | https://nsearchives.nseindia.com/corporate/URBANCO_17102026193006_Urban_Company_Transcript_16102026.pdf |

## Verified facts

- **"~84% of NTV from repeat customers" — VERIFIED, with a definition caveat.** IR-2 (Q3 FY26 letter): "The share of repeat users in total NTV has grown from 72% in FY22 to ~84% in 9M FY26". Table: *Share of retained users in NTV*, India Consumer Services (ex InstaHelp): FY22 72.1%, FY23 76.5%, FY24 79.9%, FY25 82.0%, 9M FY26 84.2%. IR-1 gives H1 FY26 = 84.9%.
  - Caveat for the deck: this is the share of **NTV (value)** from retained users, not the share of **customers** who return. It doesn't tell us the 90-day repeat rate. The brief's metric is a customer-count rate, and no public source reports it.
- IR-3 (Q2 FY27): "The next lever is repeat behaviour"; Instant (30–60 min) fulfilment rolling out; "too early to quantify Instant's impact on frequency and repeat".

## Privacy handling

- Complaint excerpts: the site's "Address" field is stripped at collection. Any names or phone numbers left in the free text are redacted before items are shown on the public engine page.
- App Store: reviewer nicknames are not stored.
