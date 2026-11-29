# Data dictionary

## A. Game card (`web/public/data/cards.json`, one object per card)

| Field | Type | Source | Definition |
|---|---|---|---|
| `id` | string | `political_trade_events.eventId` | Stable event identifier (`chamber:docId:row`). |
| `member` | string | `events.displayName` | Member of Congress who **filed** the report. |
| `party`, `state`, `district` | string/int | congress-legislators term covering the trade date (Bioguide ID join) | Party (D/R/I/L) and seat when the trade happened. `district` is null for senators. |
| `chamber` | house/senate | `events.chamber` | |
| `owner` | string | `events.owner` | Asset owner: `self`, `spouse`, `dependent_child`, `joint`, `not_indicated`. Not imputed. |
| `ticker` | string | `events.ticker`, normalised | Yahoo-style symbol. |
| `company` | string | Yahoo `longName` (fallback: `assetDescription`) | Display name. |
| `assetDescription` | string | `events.assetDescription` | Asset text exactly as filed. |
| `amountLow`, `amountHigh` | int/null | `events.amountLow/High` | Disclosed range bounds. `amountHigh` null = open-ended. |
| `tradeDate` | date | `events.transactionDate` (first version) | Transaction date per the filing. |
| `disclosureDate` | date | `events.firstAvailableAt` → US/Eastern date | Day the filing became public (information boundary). |
| `entryDate` | date | computed | First NYSE trading day after `disclosureDate`; a copier buys at this close. |
| `lagDays` | int | `disclosureDate − tradeDate` | Calendar days of delay. |
| `late` | bool | `lagDays > 45` | Past the STOCK Act reporting deadline. |
| `movedSinceTrade` | decimal | Yahoo adj. close | Stock return trade date → disclosure date (known when deciding). |
| `spyMovedSinceTrade` | decimal | Yahoo adj. close | SPY over the same window. |
| `othersBought30d` | int | computed point-in-time | Distinct *other* members whose purchase of the same ticker was disclosed in the prior 30 days (through the same day). |
| `amended`, `amendmentChanged` | bool | `events.version` | Later amended / amendment changed ticker, amount, date or action. The card shows the first version. |
| `manualExtraction` | bool | `filings.extractionModel` contains "manual" | Publisher hand-transcribed or corrected this scan. |
| `sourceUrl` | url | `events.sourceUrl` | Original House Clerk PDF / Senate eFD report. |
| `returns[h].stock` | decimal | Yahoo adj. close | Return entry → entry + h (h = 1m/3m/6m = 21/63/126 trading days). |
| `returns[h].spy` | decimal | Yahoo adj. close | SPY over the same days. |
| `returns[h].excess` | decimal | computed | `stock − spy − 0.002` (round-trip cost). The game score. |
| `returns[h].member` | decimal | computed | Excess vs SPY over the same horizon starting at the trade date (hypothetical; no cost). |
| `path.t / stock / spy` | arrays | computed | Trading-day offsets from entry (negative = before the public knew) and prices indexed to 1.0 at entry. |

## B. Analysis exports (`data/processed/analysis_purchases.csv.gz`, `analysis_sales.csv.gz`)

One row per analysed event (passed every waterfall step). Columns are as in A, plus:

| Column | Definition |
|---|---|
| `version`, `n_versions` | Version kept (first disclosed) and how many versions exist. |
| `memberId` | Bioguide ID. |
| `asset_class`, `class_reason` | Rule-based classification and the rule that fired. |
| `amount_mid_assumed` | (low+high)/2. **An assumption**, used only in one sensitivity test; null if open-ended. |
| `notificationDate`, `filingDate` | From `political_trades`. |
| `entry_price` | Adjusted close at entry. |
| `ret_h`, `spy_h`, `excess_h`, `member_excess_h`, `complete_h` | Per horizon: stock return, SPY return, excess after cost, member-timing excess, whether the full horizon is observed. |
| `extreme_return_flag` | Any horizon return beyond ±200% (data-error review list). |
| `name_check` | `match`, `ticker_only` or `no_yahoo_name` (all kept). Rows marked `mismatch` were excluded as recycled tickers. |
| `sourceDocId`, `sourceRowIndex` | Exact source row, for tracing back to the filing. |
| `extractionModel` | Publisher extraction model (manual corrections visible). |

## C. Cleaned events (`data/processed/events_pit.parquet`)

All 113,433 unique events (every action and asset class), point-in-time first version, with `*_latest` columns for
amendments, `asset_class`, `ticker_norm`, `party`/`state`/`party_match`, `disclosure_date`, `lag_days`, `late`, `date_issue`.
Nothing is dropped here. Exclusions happen in the analysis waterfall, so every exclusion can be counted.

## D. Snapshot record (`data/snapshot/manifest.json`)

`dataset`, `revision` (Hugging Face commit), `revisionLastModified`, `downloadedAt`, `years`, and per file:
`source`, `local`, `status` (downloaded/cached/cached-fallback/missing), `bytes`, `sha256`. Also: `publisherSnapshot`
(their audit result and freshness), `priceSource` (symbols requested and found, latest price date), and `clean_log` (row counts).
