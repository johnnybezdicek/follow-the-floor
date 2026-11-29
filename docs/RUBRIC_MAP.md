# Rubric map: where each requirement is met

| Rubric item (points) | Requirement in brief | Where it lives |
|---|---|---|
| **Data collection, processing & functionality (15)** | Automatic HF download; snapshot/revision/date/files/coverage | `pipeline/download.py`, `data/snapshot/manifest.json` (revision, download time, SHA-256 per file), Method page "Data sources" |
| | Choose tables, explain roles | `docs/METHODS.md` §2 |
| | Combine other data; matching, date alignment, unmatched records, no join multiplication | Legislators by Bioguide ID on the trade date (`clean.attach_party`); Yahoo prices on the SPY calendar; assertions on every join; `unmatched_tickers.csv`, `hard_case_name_mismatch_*.csv`, `party_match` |
| | Amendments without deleting real trades; filer ≠ owner; missing ≠ zero; stocks vs options; exclusions reported; ranges honest; results traceable | `clean.py` (first-version rule, `*_latest`), owner preserved, classification with reason codes, waterfall on The Truth page, `sourceDocId/sourceRowIndex/sourceUrl` on every row and card |
| **Financial reasoning & output design (20)** | Measures, comparison groups, thresholds, windows, with rationale | `docs/METHODS.md` §4–6; `config.py` |
| | Interpretable summaries and visuals; show why an item gets attention; facts vs inferences; weak evidence | Card facts vs reveal; chips explain flags (late, others bought); CIs everywhere; "<20 trades = too little evidence" rule; hold-out verdicts; never framed as misconduct |
| | Investment performance rules (timing, entry/exit, weighting, ranges, benchmark, costs, risk) | Truth page + `METHODS.md` §4–5: next-day close, 21/63/126 days, equal weight, $1,000 not the range, SPY, 0.2% cost, volatility, drawdown, beta, information ratio, t-stat |
| **Testing & data quality (15)** | Validation method justified; checks against original filings; difficult cases | `docs/VALIDATION.md`; `source_check_house.csv` (38/38 electronic); hard-case CSVs; manual checklist |
| | Evaluate the analytical method: sensitivity, baseline, contrasting cases, independent hold-out | Robustness table, dartboard, member timing, sales, calendar portfolio, 2020–22 vs 2023–26 hold-out |
| **Creativity (10)** | Meaningful extra functions | Gamified decision at disclosure time, coin-flip percentile, member-timing reveal, "Pro tips that didn't survive", streaks and badges, filters, CSV export |
| **Workflow, usability & product design (10)** | Works reliably; setup instructions; change inputs without code; exports; source links; empty, failed and missing states; saved samples; realistic scenario | `README.md`; CLI flags; in-app filters; CSV export; PDF links; empty-filter and failed-load messages; offline fallback to cached snapshot; `data/sample/` (input + outputs); demo script in `PITCH_OUTLINE.md` |
| **Executive summary (10)** | 1–2 pages | `docs/EXECUTIVE_SUMMARY_DRAFT.md` (**rewrite in your own words, then add your manual-check results**) |
| **Presentation (10)** | 10-minute pitch, demo, Q&A | `docs/PITCH_OUTLINE.md` |
| **GenAI reflections (5)** | Individual, ½–1 page each | `docs/GENAI_REFLECTION_NOTES.md` has shared facts to draw on. **Each person writes their own.** |
| **Investor vote (5)** | Classmates rate it | Live Vercel URL + QR code on the final slide; it's a game, so let people play |

## Team to-do before submission
- [x] Each teammate completes about 5 rows of `validation/manual_review_checklist.csv` (open the PDF and check the ticker, amount, date and owner).
- [ ] Rewrite the executive summary in your own words (manual-check results are already added).
- [ ] Each person writes their GenAI reflection.
- [x] Deploy to Vercel (https://follow-the-floor.vercel.app). Put the URL and a QR code on the slides.
- [ ] Everyone plays at least 3 rounds and reads the Truth and Method pages, so anyone can answer any Q&A question.
