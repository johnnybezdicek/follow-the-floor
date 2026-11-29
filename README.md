# 🏛️ Follow the Floor

**▶ Live: https://follow-the-floor.vercel.app**

**Can you beat the market by copying Congress?** Follow the Floor is a game built on real congressional
stock disclosures. You see a real purchase *exactly as the public saw it on the day it was filed*, then
decide to **Copy** it or **Skip** it, and find out what happened next compared with simply holding the S&P 500.
Behind the game is a research pipeline that runs the same rule on every disclosed stock purchase from 2020–2025.

> FINC 314 Group Coding Project · Target user: **the everyday individual investor** who has seen
> "just copy Congress" posts. Educational and non-commercial (see *Data use* below).

**Headline finding (3-month hold, after a 0.2% cost):** copying disclosed purchases returned **−0.23% vs SPY**
on average (95% CI −0.86% to +0.36%, n = 30,116). That is indistinguishable from zero. Tips that looked good in 2020–22
mostly reversed in 2023–26. → see `docs/EXECUTIVE_SUMMARY_DRAFT.md`.

---

## What's in the box

| Path | What it is |
|---|---|
| `run_pipeline.py` | One command: download → clean → prices → analysis → validation → web JSON |
| `pipeline/config.py` | **Every analytical choice** (dates, horizons, costs, thresholds, seed) in one place |
| `pipeline/download.py` | Hugging Face snapshot (pinned revision) + congress-legislators; writes checksummed manifest |
| `pipeline/clean.py` | Point-in-time versions, joins, owner handling, asset classification, party-at-trade-date |
| `pipeline/prices.py` | Yahoo Finance adjusted prices + instrument type; logs missing symbols |
| `pipeline/analyze.py` | Returns, baselines, sensitivity, hold-out subgroups, calendar portfolio, game cards |
| `pipeline/validate.py` | Integrity tests, original-PDF checks (with OCR), hard cases, manual checklist |
| `web/` | Next.js game (static export → Vercel) |
| `data/snapshot/manifest.json` | Revision, download date, file list, sizes, SHA-256 |
| `data/processed/` | Cleaned events (`events_pit.parquet`), analysis exports (`analysis_*.csv.gz`), price coverage |
| `data/sample/` | **Saved sample input** (raw events behind every card) and **saved outputs** (cards/stats/validation) |
| `validation/` | Validation report, source-check results, hard-case lists, manual review checklist |
| `docs/` | Methods, data dictionary, validation, executive summary draft, pitch outline, rubric map, reflection notes |

## Quick start

```bash
# 1) data pipeline (Python 3.11+)
pip install -r requirements.txt
python run_pipeline.py                       # pinned snapshot; ~3 min first run (prices), ~30 s after
# optional: poppler-utils + tesseract-ocr enable the PDF/OCR source check

# change inputs without editing code
python run_pipeline.py --revision latest     # newest Hugging Face snapshot
python run_pipeline.py --horizon 6m --cost 0.005 --study-start 2021-01-01
python run_pipeline.py --help

# 2) web app
cd web
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (npm start to serve it)
```

The web app only reads `web/public/data/*.json`, which is committed, so it runs without re-running the pipeline.

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel, **Add New → Project**, import the repo, and set **Root Directory = `web`**. The framework is detected as Next.js automatically; leave the build and output settings at their defaults.
3. Deploy. No environment variables or server functions are needed (the site is fully static).

To refresh the data later, use **Actions → Refresh data → Run workflow** (manual on purpose). The workflow commits new JSON and Vercel redeploys.

## Failure handling

* Downloads retry with backoff. If Hugging Face is down, the last cached snapshot is used and the manifest says so.
* Missing price symbols are logged (`data/processed/price_coverage.csv`, `validation/unmatched_tickers.csv`), never invented.
* If the SPY benchmark can't be fetched, the pipeline stops rather than produce bad numbers.
* The web app shows clear messages for failed data loads and for filters that match no cards. Scores live in the browser's localStorage, and the game still works when storage is blocked.

## Data use

Disclosures come from the U.S. House Clerk and Senate eFD via
[austin-starks/congressional-stock-trades](https://huggingface.co/datasets/austin-starks/congressional-stock-trades).
Under **5 U.S.C. 13107(c)** these reports may not be used for commercial purposes (other than news media), credit
ratings, or soliciting money. This project is educational and non-commercial; keep it that way.
Not investment advice. A disclosed trade or timing pattern does not establish illegal trading.
