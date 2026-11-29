# Follow the Floor: Executive Summary (DRAFT, edit in your own words)

*FINC 314 · Group members: ______ · Live app: ______ · Repo: ______*

## The user and the problem
Apps and social media accounts promote "copy Congress's trades" to everyday investors. Members of Congress must report
stock trades, but the public sees them only when the report is filed, a median of **28 days** after the trade
(12% arrive after the 45-day legal deadline). Our user is an **individual investor** deciding whether these
disclosures are worth acting on. Our question: *if you copy a congressional stock purchase as soon as it is publicly
disclosed, do you beat simply holding the S&P 500?*

## The product
**Follow the Floor** is a web game backed by a research tool. Players see a real purchase exactly as it looked on its
disclosure date: who filed, who owns the asset (spouse, child or joint, rarely the member), the amount *range*, both dates,
and how much the stock already moved. They choose **Copy** or **Skip**, then see a chart of the stock versus SPY, the
original filing, and how they compare with 4,000 coin-flipping players. **The Truth** page runs the same rule on every
usable disclosure from 2020–2025. Unlike a trade tracker, every number starts on the date the public could actually act.

## Data and scope
* **Disclosures:** Hugging Face `austin-starks/congressional-stock-trades`, pinned revision `bf234256`
  (snapshot of 29 Nov 2026), files 2019–2026. *Events* is the unit of analysis; *trades* adds filing dates and ticker
  status (joined 1:1); *filings* flags hand-corrected scans. Every file is checksummed in `manifest.json`.
* **Members:** congress-legislators, with party and seat on the trade date (Bioguide ID join, never by name).
* **Prices:** Yahoo Finance adjusted close (total return) plus instrument type; SPY as the benchmark.
* **Sample:** 113,433 events → **30,116 common-stock purchases** (trade dates 2020–2025, 183 members). Removed:
  options, bonds, funds, private assets and rows with no ticker (9,937), delisted tickers (2,455), ETFs (545), recycled tickers (211), plus non-purchases and other years.

## Method (key decisions)
Point-in-time: we use only the **first-disclosed version** of each trade, and amendments never inform earlier decisions.
Entry at the **close of the first trading day after disclosure**. Holding periods of 1, 3 and 6 months. Excess return vs SPY after a
**0.2% round-trip cost**, with equal weight per copy (amount ranges are not treated as exact). 95% confidence intervals use a
**block bootstrap by disclosure month**. Baselines: SPY, a random-stock dartboard on the same dates, members' own
trade-date timing, and disclosed sales.

## Findings
| | 1 month | 3 months | 6 months |
|---|---|---|---|
| Copy at disclosure, vs SPY | +0.10% | **−0.23%** | −0.68% |
| 95% CI | −0.50% to +0.71% | −0.86% to +0.36% | −1.65% to +0.30% |
| Beat SPY (hit rate) | 47% | 47% | 45% |
| Member's own timing | −0.24% | −0.03% | −0.63% |

1. **No reliable edge from copying.** Every interval includes zero. A daily portfolio of all copies grew 15.7%/yr vs
   13.9% for SPY (gross of costs), with higher volatility (21.9% vs 20.0%) and a deeper drawdown (−38% vs −34%). Its information ratio is 0.25 (t = 0.65): noise.
2. **The delay isn't the main reason.** Members' own trade-date timing also shows no edge on average.
3. **Data-mined tips don't survive.** We found 14 plausible rules on 2020–22 data and tested them on 2023–26: **11 reversed sign**.
   The one rule that held is a warning, not a strategy: *late* disclosures underperformed SPY by 2.2%.
4. **The data is concentrated.** One member files 42% of analysed purchases and the top five file 61%. Results without the top filer,
   or with each member weighted equally, are slightly positive but not reliably different from zero.

## Validation
9/9 automated integrity tests pass (no look-ahead; joins don't multiply rows; versions handled). **38 of 38** sampled
electronic filings matched our ticker, date and amount exactly. Scanned filings that OCR can't read, plus 20 random
cards, went on a manual checklist (22 filings, House and Senate) that the team verified by hand: **all 22 matched** on ticker, amount, date and owner. We found and removed **recycled tickers**
(e.g. "RBC" was Regal Beloit, now RBC Bearings). The conclusion holds across entry timing, costs (0–1%), de-duplication,
concentration, extreme-return and amendment checks.

## Creative features
Game cards built only from information available at decision time · coin-flip percentile · "member's timing" comparison
· hold-out "Pro tips that didn't survive" table · per-player stats and streaks (stored on the device) · CSV export with source links ·
filters (chamber, party, year, size, member) · data refresh in one command or one GitHub Action.

## Value, limitations, and the human judgment still needed
**Value:** a fun, honest answer to a question retail investors are being sold, with every number traceable to a filing.
**Limitations:** disclosure time approximated by the filing date; survivorship bias from delisted stocks; a few unreadable scans;
concentration; 2026 is partial. **Judgment:** results concern public, delayed data. A profitable trade is not evidence of
misconduct, and the "late filer" pattern is a lead for a journalist or analyst to investigate, not a conclusion.
*Data use: 5 U.S.C. 13107(c) bars commercial use; this project is educational. Not investment advice.*
