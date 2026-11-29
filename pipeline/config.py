"""Central configuration for the Follow the Floor pipeline.

Every analytical choice lives here so it can be changed (and defended) without
editing the logic. Values can also be overridden from the command line; see
run_pipeline.py --help.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = DATA / "raw"
PROCESSED = DATA / "processed"
SNAPSHOT_DIR = DATA / "snapshot"
SAMPLE_DIR = DATA / "sample"
VALIDATION_DIR = ROOT / "validation"
WEB_DATA = ROOT / "web" / "public" / "data"

# ---- Source: the course's recommended dataset ---------------------------------
HF_DATASET = "austin-starks/congressional-stock-trades"
# Pinned revision (git commit on Hugging Face) so results are reproducible.
# Use --revision latest to pull the newest snapshot instead.
HF_REVISION = "bf234256cfcd1c5e304c01c23471416239fc4488"
HF_TABLES = ["political_trade_events", "political_trades", "political_filings"]
# Download one year earlier than the study window so look-back features
# (e.g. "other members bought in the prior 30 days") have history.
DOWNLOAD_YEARS = list(range(2019, 2027))

# ---- Supplementary sources ----------------------------------------------------
LEGISLATORS_URLS = {
    "legislators-current": "https://unitedstates.github.io/congress-legislators/legislators-current.json",
    "legislators-historical": "https://unitedstates.github.io/congress-legislators/legislators-historical.json",
}
YAHOO_CHART_URL = "https://query2.finance.yahoo.com/v8/finance/chart/{ticker}"
BENCHMARK = "SPY"  # S&P 500 ETF, total-return via adjusted close
PRICE_START = "2019-10-01"

# ---- Study design -------------------------------------------------------------
# Trades whose TRANSACTION date falls in this window are eligible.
STUDY_START = "2020-01-01"
STUDY_END = "2025-12-31"
# Holding periods in trading days (~1, 3, 6 months).
HORIZONS = {"1m": 21, "3m": 63, "6m": 126}
PRIMARY_HORIZON = "3m"
# Simulated investor: learns of the trade when it is filed (dataset availableAt,
# end of filing day US/Eastern) and buys at the CLOSE of the next trading day.
ENTRY_LAG_TRADING_DAYS = 1
# Round-trip trading cost charged to a copy trade, in decimal (0.002 = 20 bps).
ROUND_TRIP_COST = 0.002
# Look-back for the "other members bought this recently" clue.
CLUSTER_LOOKBACK_DAYS = 30
# STOCK Act: transactions must be reported within 45 days.
LATE_THRESHOLD_DAYS = 45

# Discovery vs. hold-out split (by disclosure date) for subgroup "tips".
DISCOVERY_END = "2022-12-31"   # tips are found on disclosures up to here
# ... and confirmed on disclosures after it (2023 onward).

# ---- Game card pool -----------------------------------------------------------
CARD_POOL_SIZE = 1500
CARD_MAX_PER_MEMBER_YEAR = 12
RANDOM_SEED = 314
BOOTSTRAP_REPS = 1000
DARTBOARD_REPS = 200
