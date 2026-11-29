# 10-minute pitch + 3-minute Q&A: outline

Frame it as a **product launch**, not a code walkthrough. Four speakers, roughly 2.5 minutes each. Everyone should be able to answer any Q&A question.

| # | Time | Slide | Speaker | Say this (in your words) |
|---|---|---|---|---|
| 1 | 0:00 | **Hook**: a "Copy Congress" app ad or headline | A | "Apps promise you can profit by copying Congress. We built a game to test that, using real disclosures." |
| 2 | 0:45 | **The catch**: a timeline from trade → 28-day median delay → public | A | Our user is an everyday investor who only sees trades after they're filed. That's the question. |
| 3 | 1:30 | **LIVE DEMO**: play 2–3 cards (ask the class to shout "copy" or "skip") | B | Walk through a card's facts: owner ≠ member, range not exact, "stock since trade". Reveal the chart, the filing link and the coin-flip percentile. |
| 4 | 4:00 | **The Truth**: the headline tile and strategy bars | C | 30,116 purchases: −0.23% vs SPY over 3 months, CI includes 0. Members' own timing shows no edge either. Random stocks did better. |
| 5 | 5:15 | **Tips that didn't survive** table | C | We found 14 tips on 2020–22 data; 11 flipped in 2023–26. That's why you need a hold-out. The late-filer pattern is a lead, not proof. |
| 6 | 6:15 | **Data you can trust**: waterfall + validation | D | Pinned snapshot with checksums. 9/9 integrity tests. 38/38 filings matched the original PDFs. Recycled tickers caught (RBC: Regal Beloit → RBC Bearings). Amendments use the first public version. |
| 7 | 7:30 | **Hard choices we made**: concentration, survivorship, amount ranges | D | One member files 42% of trades. We show results without them. Delisted stocks are missing, and this hurts both sides. |
| 8 | 8:30 | **Why it's better than a tracker** | B | Trackers show returns from the trade date, which you can't get. We start from the day you could act, compare with baselines, and link every number to its filing. |
| 9 | 9:15 | **Ask / close** | A | "Before you copy Congress, play a round." Show the QR code to the live URL for the investor vote. |

## Demo script (have a backup)
1. Open the live site on the projector. Set filters to **Senate, 3 months** (or leave random).
2. Card 1: read the facts aloud, let the class vote, reveal. Point at the shaded "before the public knew" area of the chart.
3. Jump to the end of a pre-played round and show the coin-flip percentile and CSV export.
4. **Backup:** screenshots in the slides, plus `data/sample/output_*.json` if the Wi-Fi fails (`npm run dev` works offline).

## Likely Q&A, with answers
* **"Why the next-day close?"** Filing time during the day is unknown. Next-day close is conservative. Next-day open gives the same answer (Robustness table).
* **"Isn't 0.2% cost too high or too low?"** At 0% the result is about 0. At 1% it is significantly negative. The conclusion doesn't depend on it.
* **"Why not weight by trade size?"** Amounts are ranges, so a midpoint would be an assumption. We tested it: about 0.
* **"Doesn't one member dominate?"** Yes, 42%. Without them: +0.24%, CI includes 0. Each member weighted equally: +0.74%, no clear edge.
* **"How do you know the data is right?"** Integrity tests, 38/38 PDF matches, a manual checklist (show your filled CSV), and hard-case files.
* **"Does this prove Congress doesn't insider trade?"** No. We measure what the *public* can do with *delayed* data. A trade isn't evidence either way.
* **"Why did random stocks beat SPY?"** Survivorship (only stocks still listed are in the pool) and equal weighting. That's why it's a comparison, not the headline.
* **"How did you use AI?"** See each member's reflection. Mention a bug you caught (OCR rotation, recycled tickers, the float amount bug).
* **"What's the next research step?"** Investigate late filers and the Senate subgroup with a pre-registered test on future disclosures.
