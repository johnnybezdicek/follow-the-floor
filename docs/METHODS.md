# Methods and design decisions

Each decision below is something the team should be able to **defend in Q&A**. Values live in
`pipeline/config.py`; change them there or with command-line flags.

## 1. User, question, scope

| Item | Choice | Why |
|---|---|---|
| User | Everyday individual investor | The "copy Congress" pitch (apps, social posts) targets them. They can only act **after** disclosure. |
| Question | Does copying a disclosed congressional stock purchase, once it is public, beat holding SPY? | It is answerable with public data, it is decision-relevant, and it tests the main claim behind trade-tracker products. |
| Years | Transaction dates 2020-01-01 to 2025-12-31 (files 2019–2026 downloaded) | Six years covering COVID, the 2022 bear market, rate hikes and the AI rally, with enough forward prices for a 6-month hold. 2019 is downloaded only for look-back features. |
| Members | All members with disclosed stock purchases (183 in the analysed set) | No cherry-picking. Concentration is handled explicitly (see §6). |
| Assets | Common stock and ADRs only | Stock returns ≠ option returns. Bonds, funds and private assets can't be "copied" the same way. |
| Output | A game (decision practice) plus a research page (large-sample answer) | One round teaches the mechanics. The research page shows why one round is mostly luck. |

**Value beyond a tracker:** trackers usually show returns from the *trade* date, which the public never gets.
Here every number starts at the *disclosure* date. Each result is compared with SPY, a dartboard and a coin-flipper,
and every card links to its source filing.

## 2. Tables and their roles

* **political_trade_events** (unit of analysis): one row per economic trade. Repeated reports are already folded together, and amendments
  appear as new `version`s with `availableAt`/`supersededAt`.
* **political_trades**: one row per printed filing row. Joined **1:1** on `(chamber, sourceDocId, sourceRowIndex)`
  to add `filingDate`, `notificationDate`, `resolutionStatus` (publisher's ticker resolution, incl. `not_public_equity`).
  The code asserts the join does not change the row count.
* **political_filings**: joined many-to-one on the document, for `extractionModel` (flags hand-transcribed scans).
* **congress-legislators** (current + historical): party/state/district from the **term covering the trade date**,
  matched on Bioguide ID (`memberId`). Never matched by name. 14 of 113,433 events fell just outside a term and use
  the nearest term (flagged `party_match = nearest_term`).
* **Yahoo Finance chart API**: adjusted close (splits and dividends, i.e. total return), plus `instrumentType`
  (EQUITY / ETF / MUTUALFUND). Committee assignments are **not** used: the free file only has *current* committees,
  and current membership doesn't establish past membership.

## 3. Cleaning rules

1. **Versions / amendments.** For each `eventId` we keep the **first-disclosed version** (earliest `availableAt`),
   because that is what an investor could have acted on. The latest version is stored in `*_latest` columns, with
   `amended` and `amendment_changed` flags. 98 events were amended, and 38 of those changed ticker, amount, date or action.
   Sensitivity: dropping changed amendments leaves the 3-month result essentially unchanged (see The Truth → Robustness).
2. **Separate trades are not duplicates.** The publisher already merged repeated reports. Rows that *look* identical
   (same member, ticker, day, owner, amount) come from distinct source rows and are kept. A validation test confirms they
   are not double-counted source rows.
3. **Filer ≠ owner.** `member` is the filer and `owner` is self / spouse / dependent_child / joint / not_indicated.
   `not_indicated` is never recoded to `self`. Only 0.3% of analysed purchases are owned by the member personally.
4. **Missing ≠ zero.** Missing tickers, amounts and dates remain missing. Rows that need them are excluded with a reason code.
5. **Amounts are ranges.** We never treat a range as an exact amount. The game stakes a fixed $1,000 per copy. One
   sensitivity test weights by the range midpoint and is labelled as an assumption. Open-ended ranges have no midpoint.
6. **Asset classification** (`clean.classify`, every row gets a reason):
   option code/label or option words → `option`; other explicit asset codes (bonds, GS, CS, OT …) → `other_security`;
   publisher `not_public_equity` → `non_public`; bond/preferred words → `other_security`; fund/ETF words → `fund`;
   no valid ticker → `no_ticker`; otherwise `stock`. Then Yahoo `instrumentType` must be `EQUITY`.
7. **Ticker normalisation:** uppercase, `.`/`/` → `-` (BRK.B → BRK-B); malformed strings → missing.
8. **Recycled-ticker check.** Tickers get reused (RBC was Regal Beloit and is now RBC Bearings; LB was L Brands and is now LandBridge;
   SI was Silvergate and is now Shoulder Innovations). We fuzzy-match the company named in the filing against Yahoo's current
   company for that ticker and drop clear mismatches (211 purchases, logged in `validation/hard_case_name_mismatch_purchases.csv`).
   The rule is conservative: a few renamed companies (GE, SLB) are also dropped. Never matched on similar names alone.

The full exclusion waterfall (113,433 events → 30,116 analysed purchases) is on The Truth page and in `stats.json`.

## 4. The simulated investor (disclosure-timing assumption)

* **Information boundary:** `firstAvailableAt` = 23:59:59 US/Eastern on the filing date (derived from filing
  dates; the true intraday publication time is unknown).
* **Entry:** close of the **first trading day after** the disclosure date (conservative). Variants: next-day open,
  and waiting five more trading days.
* **Exit:** 21 / 63 / 126 trading days later (≈1, 3, 6 months). Primary = 3 months.
* **Benchmark:** SPY adjusted close over the identical entry/exit days.
* **Cost:** 0.2% round trip charged to each copy (variants: 0% and 1%).
* **Score:** `excess = stock return − SPY return − cost`. Copies are equal-weighted.
* **Not** the members' actual portfolio performance. These are hypothetical copies.

## 5. Statistics, baselines, risk

* **Mean, median, hit rate** (share of copies beating SPY).
* **95% CI: block bootstrap by disclosure month** (1,000 resamples). Trades disclosed in the same month share market
  moves, so treating them as independent would overstate certainty.
* **Calendar-time portfolio:** each day, hold equal weights in every open copy position. This handles overlapping trades and
  gives annual return, volatility, max drawdown, beta, alpha, tracking error, information ratio and the t-stat of daily excess.
* **Baselines:**
  1. SPY (0 by construction).
  2. **Dartboard:** same entry and exit dates, a random stock from the 2,149-stock traded universe, 200 runs.
  3. **Member timing:** enter on the trade date. This is hypothetical and shows the *cost of the delay*.
  4. **Disclosed sales:** if sales carried bad news, stocks sold would lag SPY after disclosure.
  5. **Coin-flip players** (in-game): 4,000 random players on the same 10 cards give the player's percentile.

## 6. Robustness and hold-out

* Sensitivity: entry timing, costs, one observation per stock-day, without the top filer, equal weight per member,
  excluding moves over ±200%, excluding changed amendments, and midpoint weighting.
* **Concentration:** Ro Khanna files 42% of analysed purchases and the top five filers 61%. That is why we report
  "without top filer" and "equal weight per member", and why the card pool caps each member at 12 cards per year.
* **Hold-out:** 14 pre-specified subgroup rules (trade size, cluster buying, disclosure speed, momentum, owner,
  chamber, party) were measured on **2020–2022 disclosures** and judged only on **2023–2026 disclosures**.
  11 of 14 reversed sign. One rule held out-of-sample: *late disclosures (>45 days) underperform*. With 14 rules
  tested, one passing could be chance, so we present it as a lead, not a finding.

## 7. Game card pool

1,416 cards: a stratified random sample by disclosure year (seed 314) of analysed purchases with a complete 6-month
horizon, no ±200% data flag, and at most 12 cards per member per year. Each card stores only facts known at
the disclosure date for the decision, plus the forward path for the reveal.

## 8. Limitations

* Disclosure timing is approximated by the filing date.
* **Survivorship bias:** 2,455 purchases of delisted or acquired tickers have no Yahoo prices and drop out (full list in
  `validation/unmatched_tickers.csv`). This affects the Congress sample and the dartboard alike.
* Extraction errors in hard scans: the publisher hand-corrected some filings, and our OCR check could not confirm scans automatically.
  They are routed to manual review.
* 2026 is a partial year, and 6-month horizons for late-2025 trades are the most recent data.
* Results describe **public, delayed** data. They say nothing about whether any member traded on private information.
