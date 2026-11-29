"""Step 3 - daily prices from Yahoo Finance (free, no key).

Uses Yahoo's chart endpoint directly (the same one the yfinance package wraps)
because it also returns `instrumentType`, which lets us drop ETFs/funds that the
description screen missed. Prices are split- and dividend-adjusted
(`adjclose`), so returns are total returns.

Symbols Yahoo cannot find (usually delisted or acquired companies) are recorded
in data/processed/price_coverage.csv and excluded - a survivorship-bias
limitation we report rather than hide.
"""
from __future__ import annotations

import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import pandas as pd
import requests

from . import config as C

UA = {"User-Agent": "Mozilla/5.0 (FINC314 student research project)"}
CACHE = C.RAW / "prices"


def fetch_one(ticker: str, refresh: bool = False) -> dict:
    path, meta_path = CACHE / f"{ticker}.csv", CACHE / f"{ticker}.meta.json"
    if path.exists() and meta_path.exists() and not refresh:
        return json.loads(meta_path.read_text())
    if meta_path.exists() and not refresh:
        return json.loads(meta_path.read_text())  # cached "not found"
    p1 = int(pd.Timestamp(C.PRICE_START).timestamp())
    p2 = int(time.time())
    meta = {"ticker": ticker, "status": "error"}
    for attempt in range(4):
        try:
            r = requests.get(C.YAHOO_CHART_URL.format(ticker=ticker), headers=UA, timeout=30,
                             params={"period1": p1, "period2": p2, "interval": "1d",
                                     "events": "div,split", "includeAdjustedClose": "true"})
        except requests.RequestException as e:
            meta["error"] = str(e)
            time.sleep(2 ** attempt)
            continue
        if r.status_code == 404:
            meta = {"ticker": ticker, "status": "not_found"}
            break
        if r.status_code == 429:
            time.sleep(5 * (attempt + 1))
            continue
        if not r.ok:
            meta["error"] = f"HTTP {r.status_code}"
            time.sleep(2 ** attempt)
            continue
        res = (r.json().get("chart", {}).get("result") or [None])[0]
        if not res or not res.get("timestamp"):
            meta = {"ticker": ticker, "status": "no_data"}
            break
        q = res["indicators"]["quote"][0]
        df = pd.DataFrame({
            "date": pd.to_datetime(res["timestamp"], unit="s").normalize(),
            "open": q.get("open"), "close": q.get("close"), "volume": q.get("volume"),
            "adjclose": res["indicators"]["adjclose"][0]["adjclose"],
        }).dropna(subset=["adjclose"]).drop_duplicates("date", keep="last")
        df.to_csv(path, index=False)
        m = res["meta"]
        meta = {"ticker": ticker, "status": "ok", "instrumentType": m.get("instrumentType"),
                "longName": m.get("longName") or m.get("shortName"), "exchange": m.get("fullExchangeName"),
                "currency": m.get("currency"), "first": str(df.date.min().date()), "last": str(df.date.max().date()),
                "rows": len(df), "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        break
    if meta["status"] != "error":  # don't cache transient errors
        meta_path.write_text(json.dumps(meta))
    return meta


def fetch_prices(tickers, refresh: bool = False, workers: int = 8) -> pd.DataFrame:
    CACHE.mkdir(parents=True, exist_ok=True)
    tickers = sorted(set(tickers) | {C.BENCHMARK})
    print(f"[prices] {len(tickers)} symbols (cached ones are skipped)")
    with ThreadPoolExecutor(workers) as ex:
        metas = list(ex.map(lambda t: fetch_one(t, refresh), tickers))
    cov = pd.DataFrame(metas)
    cov.to_csv(C.PROCESSED / "price_coverage.csv", index=False)
    print(f"[prices] status: {cov.status.value_counts().to_dict()}")
    if (cov.ticker == C.BENCHMARK).any() and cov.set_index("ticker").loc[C.BENCHMARK, "status"] != "ok":
        raise RuntimeError("benchmark prices unavailable - cannot continue")
    return cov


def load_panel(tickers) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Wide adjclose and open-adjusted panels indexed by trading date (SPY calendar)."""
    closes, opens = {}, {}
    for t in tickers:
        p = CACHE / f"{t}.csv"
        if not p.exists():
            continue
        df = pd.read_csv(p, parse_dates=["date"]).set_index("date")
        closes[t] = df.adjclose
        # adjusted open = open * (adjclose / close), so open and close share a basis
        opens[t] = df.open * (df.adjclose / df.close)
    spy_idx = closes[C.BENCHMARK].index
    close = pd.DataFrame(closes).reindex(spy_idx)
    opn = pd.DataFrame(opens).reindex(spy_idx)
    return close, opn
