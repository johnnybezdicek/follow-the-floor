"""Step 4 - the research question.

"If an everyday investor copies a congressional stock purchase as soon as it is
publicly disclosed, do they beat simply holding the S&P 500 (SPY)?"

Measures (all defined in docs/METHODS.md):
  excess_H   = stock return - SPY return - round-trip cost, entry at the close of
               the first trading day AFTER the disclosure date, exit H trading days later
  member_H   = same, but entered on the transaction date (what the filer got;
               not available to the public - used only to show the 'lag cost')
  moved_since_trade = stock return from trade date to disclosure date (known
               to the investor at decision time; shown on the game card)

Comparison groups / baselines:
  * SPY buy-and-hold (excess = 0 by construction)
  * Dartboard: same entry/exit dates, random stock from the traded universe
  * Member's own timing (transaction date)
  * Disclosed SALES (would avoiding them have helped?)
"""
from __future__ import annotations

import difflib
import json
import re

import numpy as np
import pandas as pd

from . import config as C
from .prices import load_panel

RNG = np.random.default_rng(C.RANDOM_SEED)


# ----------------------------------------------------------- name check -----
_STOP = {"INC", "CORP", "CORPORATION", "COMPANY", "HOLDINGS", "HOLDING", "GROUP", "CLASS", "COMMON", "STOCK",
         "SHARES", "LTD", "PLC", "THE", "CMN", "NEW", "COM", "ADR", "ADS", "SPONSORED", "UNSPONSORED", "ORDINARY",
         "INTERNATIONAL", "TECHNOLOGIES", "TECHNOLOGY", "AND", "LIMITED", "REG", "SHS", "AMERICAN", "DEPOSITARY"}


def _tokens(x) -> set:
    return {w for w in re.findall(r"[A-Z0-9]{2,}", str(x).upper()) if w not in _STOP}


def name_check(desc, yahoo_name, ticker) -> str:
    """Does the company named in the filing match the company Yahoo has under
    this ticker today? Guards against RECYCLED tickers (e.g. RBC was Regal
    Beloit, now RBC Bearings). Fuzzy, to tolerate typos like 'Cihigroup'."""
    if not isinstance(yahoo_name, str):
        return "no_yahoo_name"
    d, y = _tokens(desc), _tokens(yahoo_name)
    if not d or d <= {ticker.replace("-", ""), ticker} or not y:
        return "ticker_only"          # filing only printed the ticker - nothing to compare
    if d & y:
        return "match"
    for a in d:
        for b in y:
            if len(a) >= 3 and len(b) >= 3 and (a[:4] == b[:4] or difflib.SequenceMatcher(None, a, b).ratio() >= 0.75):
                return "match"
    return "mismatch"


# ------------------------------------------------------------ waterfall -----
def eligible(ev: pd.DataFrame, cov: pd.DataFrame, action: str) -> tuple[pd.DataFrame, list]:
    steps = []

    def step(name, df, reason=None):
        steps.append({"step": name, "remaining": int(len(df)), "reason": reason})
        return df

    df = step("All unique trade events (2019-2026 files, first-disclosed version)", ev)
    df = step(f"Action = {action}", df[df.action == action])
    df = step(f"Transaction date {C.STUDY_START[:4]}-{C.STUDY_END[:4]}",
              df[(df.transactionDate >= C.STUDY_START) & (df.transactionDate <= C.STUDY_END)])
    by_class = df.asset_class.value_counts().to_dict()
    df = step("Common stock only (options, bonds, funds, private assets, no-ticker removed)",
              df[df.asset_class == "stock"], reason=by_class)
    df = step("Usable dates (transaction date present and not after disclosure)", df[df.date_issue == ""],
              reason=df.date_issue.value_counts().to_dict())
    okmap = cov.set_index("ticker")
    status = df.ticker_norm.map(okmap.status)
    df = step("Ticker found on Yahoo Finance (delisted/acquired symbols lost)", df[status == "ok"],
              reason=status.fillna("missing").value_counts().to_dict())
    itype = df.ticker_norm.map(okmap.instrumentType)
    df = step("Yahoo instrument type is EQUITY (ETFs/mutual funds removed)", df[itype == "EQUITY"],
              reason=itype.value_counts().to_dict())
    df = df.copy()
    df["name_check"] = [name_check(a, okmap.longName.get(t), t) for a, t in zip(df.assetDescription, df.ticker_norm)]
    df[df.name_check == "mismatch"][["eventId", "displayName", "ticker_norm", "assetDescription"]].assign(
        yahoo_name=lambda x: x.ticker_norm.map(okmap.longName)).to_csv(
        C.VALIDATION_DIR / f"hard_case_name_mismatch_{action}s.csv", index=False)
    df = step("Filing's company name matches Yahoo's company for that ticker (recycled tickers removed)",
              df[df.name_check != "mismatch"], reason=df.name_check.value_counts().to_dict())
    return df.copy(), steps


# ------------------------------------------------------------- returns ------
def add_returns(df: pd.DataFrame, close: pd.DataFrame, opn: pd.DataFrame) -> pd.DataFrame:
    idx = close.index.values
    n = len(idx)
    col = {t: i for i, t in enumerate(close.columns)}
    P, O = close.values, opn.values
    spy = P[:, col[C.BENCHMARK]]
    spy_open = O[:, col[C.BENCHMARK]]
    c = df.ticker_norm.map(col).values.astype(int)

    tx_pos = np.searchsorted(idx, df.transactionDate.values, side="left")          # first day >= trade
    disc_pos = np.searchsorted(idx, df.disclosure_date.values, side="right") - 1    # last day <= disclosure
    entry_pos = np.searchsorted(idx, df.disclosure_date.values, side="right") + (C.ENTRY_LAG_TRADING_DAYS - 1)

    def px(pos, arr=P, cc=c):
        ok = (pos >= 0) & (pos < n)
        out = np.full(len(pos), np.nan)
        out[ok] = arr[pos[ok], cc[ok]]
        return out

    def spx(pos, arr=spy):
        ok = (pos >= 0) & (pos < n)
        out = np.full(len(pos), np.nan)
        out[ok] = arr[pos[ok]]
        return out

    df = df.copy()
    df["trade_px_date"] = pd.to_datetime(np.where(tx_pos < n, idx[np.minimum(tx_pos, n - 1)], np.datetime64("NaT")))
    df["entry_date"] = pd.to_datetime(np.where(entry_pos < n, idx[np.minimum(entry_pos, n - 1)], np.datetime64("NaT")))
    df["pos_tx"], df["pos_disc"], df["pos_entry"] = tx_pos, disc_pos, entry_pos
    p_tx, p_disc, p_entry = px(tx_pos), px(disc_pos), px(entry_pos)
    df["entry_price"] = p_entry
    df["moved_since_trade"] = p_disc / p_tx - 1
    df["spy_moved_since_trade"] = spx(disc_pos) / spx(tx_pos) - 1
    df["has_entry_price"] = ~np.isnan(p_entry) & ~np.isnan(p_tx)

    o_entry = px(entry_pos, O)
    for h, H in C.HORIZONS.items():
        ex = entry_pos + H
        r = px(ex) / p_entry - 1
        rs = spx(ex) / spx(entry_pos) - 1
        df[f"ret_{h}"], df[f"spy_{h}"] = r, rs
        df[f"excess_{h}"] = r - rs - C.ROUND_TRIP_COST
        # member timing (no cost, they were already trading)
        mr = px(tx_pos + H) / p_tx - 1
        df[f"member_excess_{h}"] = mr - (spx(tx_pos + H) / spx(tx_pos) - 1)
        # sensitivity: buy at next-day OPEN instead of close
        df[f"excess_open_{h}"] = (px(ex) / o_entry - 1) - (spx(ex) / spx(entry_pos, spy_open) - 1) - C.ROUND_TRIP_COST
        # sensitivity: act a week late (5 more trading days)
        e5 = entry_pos + 5
        df[f"excess_wait5_{h}"] = (px(e5 + H) / px(e5) - 1) - (spx(e5 + H) / spx(e5) - 1) - C.ROUND_TRIP_COST
        df[f"complete_{h}"] = ~np.isnan(df[f"excess_{h}"])
    df["extreme_return_flag"] = (df[[f"ret_{h}" for h in C.HORIZONS]].abs() > 2).any(axis=1)
    return df


# --------------------------------------------------------- cluster clue -----
def add_cluster_clue(df: pd.DataFrame, all_buys: pd.DataFrame) -> pd.DataFrame:
    """# of OTHER members whose purchase of the same ticker was disclosed in the
    prior CLUSTER_LOOKBACK_DAYS (through the same day). Point-in-time: only uses
    disclosures with availableAt <= this one's."""
    look = np.timedelta64(C.CLUSTER_LOOKBACK_DAYS, "D")
    g = {t: (x.disclosure_date.values, x.memberId.values) for t, x in all_buys.groupby("ticker_norm")}
    out = np.zeros(len(df), dtype=int)
    for i, (t, d, m) in enumerate(zip(df.ticker_norm.values, df.disclosure_date.values, df.memberId.values)):
        dd, mm = g.get(t, (np.array([]), np.array([])))
        mask = (dd <= d) & (dd >= d - look) & (mm != m)
        out[i] = len(set(mm[mask]))
    df = df.copy()
    df["others_bought_30d"] = out
    return df


# ------------------------------------------------------------ statistics ----
def summarize(x: pd.Series, groups: pd.Series | None = None, reps: int = C.BOOTSTRAP_REPS) -> dict:
    """Mean/median/hit-rate with a cluster bootstrap CI (clusters = disclosure month,
    because trades disclosed in the same month share market conditions)."""
    x = pd.Series(x).astype(float)
    mask = x.notna()
    x = x[mask]
    if len(x) < 20:
        return {"n": int(len(x)), "mean": None, "median": None, "hit_rate": None, "ci95": None,
                "note": "fewer than 20 trades - too little evidence"}
    res = {"n": int(len(x)), "mean": float(x.mean()), "median": float(x.median()), "hit_rate": float((x > 0).mean())}
    if groups is not None:
        g = pd.Series(groups)[mask].values
        codes, uniq = pd.factorize(g)
        sums = np.bincount(codes, weights=x.values)
        cnts = np.bincount(codes)
        k = len(uniq)
        draws = RNG.integers(0, k, size=(reps, k))
        means = sums[draws].sum(1) / cnts[draws].sum(1)
        res["ci95"] = [float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))]
        res["clusters"] = int(k)
    return res


def calendar_portfolio(df: pd.DataFrame, close: pd.DataFrame, h: str) -> dict:
    """Daily equal-weight portfolio of every open copy position vs SPY.
    Handles overlapping holdings properly and gives risk measures."""
    H = C.HORIZONS[h]
    d = df[df[f"complete_{h}"]]
    cols = {t: i for i, t in enumerate(close.columns)}
    R = close.pct_change(fill_method=None).to_numpy(copy=True)
    R[0] = np.nan
    W = np.zeros_like(R)
    ci = d.ticker_norm.map(cols).values
    for e, cc in zip(d.pos_entry.values, ci):
        W[e + 1:e + H + 1, cc] += 1.0  # earn returns from the day after entry
    valid = ~np.isnan(R)
    W = np.where(valid, W, 0)
    tot = W.sum(1)
    port = np.where(tot > 0, (np.nan_to_num(R) * W).sum(1) / np.where(tot > 0, tot, 1), np.nan)
    spy = R[:, cols[C.BENCHMARK]]
    live = tot > 0
    p, s = pd.Series(port[live], index=close.index[live]), pd.Series(spy[live], index=close.index[live])
    ex = p - s
    eq_p, eq_s = (1 + p).cumprod(), (1 + s).cumprod()
    dd = lambda eq: float((eq / eq.cummax() - 1).min())
    beta = float(np.cov(p, s)[0, 1] / np.var(s))
    yrs = len(p) / 252
    out = {
        "start": str(p.index[0].date()), "end": str(p.index[-1].date()), "days": int(len(p)),
        "avg_positions": float(tot[live].mean()),
        "copy_cagr": float(eq_p.iloc[-1] ** (1 / yrs) - 1), "spy_cagr": float(eq_s.iloc[-1] ** (1 / yrs) - 1),
        "copy_vol": float(p.std() * np.sqrt(252)), "spy_vol": float(s.std() * np.sqrt(252)),
        "copy_max_drawdown": dd(eq_p), "spy_max_drawdown": dd(eq_s),
        "beta_vs_spy": beta,
        "alpha_annual": float((p.mean() - beta * s.mean()) * 252),
        "tracking_error": float(ex.std() * np.sqrt(252)),
        "information_ratio": float(ex.mean() / ex.std() * np.sqrt(252)),
        # t-stat of mean daily excess return (IR * sqrt(years)); |t| < 2 = not distinguishable from 0
        "excess_t_stat": float(ex.mean() / ex.std() * np.sqrt(len(ex))),
        "note": "Gross of trading costs; equal weight across open positions.",
    }
    wk = pd.DataFrame({"copy": eq_p, "spy": eq_s}).resample("W-FRI").last()
    out["equity_curve"] = [{"d": str(i.date()), "copy": round(float(r["copy"]), 4), "spy": round(float(r["spy"]), 4)}
                           for i, r in wk.iterrows()]
    return out


def dartboard(df: pd.DataFrame, close: pd.DataFrame, equity_cols: list, h: str) -> dict:
    """Same entry/exit dates, random stock instead of the congressional pick."""
    H = C.HORIZONS[h]
    d = df[df[f"complete_{h}"]]
    P = close.values
    spy = P[:, list(close.columns).index(C.BENCHMARK)]
    pool = np.array([list(close.columns).index(t) for t in equity_cols])
    e = d.pos_entry.values
    spy_r = spy[e + H] / spy[e] - 1
    means = []
    for _ in range(C.DARTBOARD_REPS):
        r = np.full(len(e), np.nan)
        todo = np.arange(len(e))
        for _try in range(30):
            if not len(todo):
                break
            cc = pool[RNG.integers(0, len(pool), size=len(todo))]
            rr = P[e[todo] + H, cc] / P[e[todo], cc] - 1
            ok = ~np.isnan(rr)
            r[todo[ok]] = rr[ok]
            todo = todo[~ok]
        means.append(np.nanmean(r - spy_r - C.ROUND_TRIP_COST))
    means = np.array(means)
    actual = float(d[f"excess_{h}"].mean())
    return {"reps": C.DARTBOARD_REPS, "mean_of_means": float(means.mean()),
            "p5": float(np.percentile(means, 5)), "p95": float(np.percentile(means, 95)),
            "actual_mean": actual, "share_of_dartboards_beaten": float((means < actual).mean()),
            "universe_size": int(len(pool))}


# ------------------------------------------------------------- subgroups ----
SUBGROUPS = {
    "Big trade (lower bound >= $50k)": lambda d: d.amountLow >= 50001,
    "Small trade ($1k-$15k)": lambda d: d.amountHigh <= 15000,
    "Another member bought it in prior 30 days": lambda d: d.others_bought_30d >= 1,
    "Disclosed fast (<= 30 days)": lambda d: d.lag_days <= 30,
    "Disclosed late (> 45 days)": lambda d: d.late,
    "Stock already up > 10% since trade": lambda d: d.moved_since_trade > 0.10,
    "Stock already down > 10% since trade": lambda d: d.moved_since_trade < -0.10,
    "Owner: self": lambda d: d.owner == "self",
    "Owner: spouse": lambda d: d.owner == "spouse",
    "Owner: not indicated": lambda d: d.owner == "not_indicated",
    "House": lambda d: d.chamber == "house",
    "Senate": lambda d: d.chamber == "senate",
    "Democrat": lambda d: d.party == "D",
    "Republican": lambda d: d.party == "R",
}


def subgroup_table(d: pd.DataFrame, h: str) -> list:
    col = f"excess_{h}"
    disc = d[d.disclosure_date <= C.DISCOVERY_END]
    hold = d[d.disclosure_date > C.DISCOVERY_END]
    rows = []
    for name, f in SUBGROUPS.items():
        a, b = disc[f(disc).fillna(False)], hold[f(hold).fillna(False)]
        sa, sb = summarize(a[col], a.month), summarize(b[col], b.month)
        verdict = "not enough data"
        if sa["mean"] is not None and sb["mean"] is not None and sb.get("ci95"):
            same_sign = np.sign(sa["mean"]) == np.sign(sb["mean"])
            excl0 = sb["ci95"][0] > 0 or sb["ci95"][1] < 0
            verdict = ("holds out-of-sample" if same_sign and excl0 else
                       "same direction, but hold-out CI includes 0" if same_sign else "reverses out-of-sample")
        rows.append({"group": name, "discovery": sa, "holdout": sb, "verdict": verdict})
    return rows


# ------------------------------------------------------------------ cards ----
def build_cards(d: pd.DataFrame, close: pd.DataFrame, meta: pd.DataFrame) -> list:
    full = d[d.complete_6m & d.has_entry_price & ~d.extreme_return_flag].copy()
    full["year"] = full.disclosure_date.dt.year
    # stratify by disclosure year so every year is represented; fixed seed
    per_year = max(1, C.CARD_POOL_SIZE // full.year.nunique())
    # Cap each member's share so prolific filers (one member files ~40% of all
    # trades) don't turn the game into one person's portfolio.
    full = (full.sample(frac=1, random_state=C.RANDOM_SEED)
            .groupby(["year", "memberId"]).head(C.CARD_MAX_PER_MEMBER_YEAR))
    pool = pd.concat([g.sample(min(len(g), per_year), random_state=C.RANDOM_SEED)
                      for _, g in full.groupby("year")])
    P = close.values
    spy = P[:, list(close.columns).index(C.BENCHMARK)]
    colix = {t: i for i, t in enumerate(close.columns)}
    H = C.HORIZONS["6m"]
    names = meta.set_index("ticker").longName
    cards = []
    for r in pool.itertuples():
        c, e, tx = colix[r.ticker_norm], r.pos_entry, r.pos_tx
        pre = np.unique(np.linspace(tx, e, num=min(12, e - tx + 1)).astype(int)) if e > tx else np.array([e])
        post = np.arange(e, e + H + 1, 3)
        if post[-1] != e + H:
            post = np.append(post, e + H)
        pts = np.concatenate([pre[pre < e], post])
        pe, se = P[e, c], spy[e]

        def rr(x):
            return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), 4)

        cards.append({
            "id": r.eventId,
            "member": r.displayName, "party": r.party, "state": r.state,
            "district": None if pd.isna(r.district) else int(r.district),
            "chamber": r.chamber, "owner": r.owner,
            "ticker": r.ticker_norm, "company": names.get(r.ticker_norm) or r.assetDescription,
            "assetDescription": r.assetDescription,
            "amountLow": None if pd.isna(r.amountLow) else int(r.amountLow),
            "amountHigh": None if pd.isna(r.amountHigh) else int(r.amountHigh),
            "tradeDate": str(r.transactionDate.date()), "disclosureDate": str(r.disclosure_date.date()),
            "entryDate": str(r.entry_date.date()), "lagDays": int(r.lag_days), "late": bool(r.late),
            "movedSinceTrade": rr(r.moved_since_trade), "spyMovedSinceTrade": rr(r.spy_moved_since_trade),
            "othersBought30d": int(r.others_bought_30d),
            "amended": bool(r.amended), "amendmentChanged": bool(r.amendment_changed),
            "manualExtraction": isinstance(r.extractionModel, str) and "manual" in r.extractionModel,
            "sourceUrl": r.sourceUrl,
            "returns": {h: {"stock": rr(getattr(r, f"ret_{h}")), "spy": rr(getattr(r, f"spy_{h}")),
                            "excess": rr(getattr(r, f"excess_{h}")),
                            "member": rr(getattr(r, f"member_excess_{h}"))} for h in C.HORIZONS},
            "path": {"t": [int(p - e) for p in pts],
                     "stock": [round(float(P[p, c] / pe), 4) for p in pts],
                     "spy": [round(float(spy[p] / se), 4) for p in pts]},
        })
    return cards


# ------------------------------------------------------------------- run ----
def run(ev: pd.DataFrame, cov: pd.DataFrame) -> dict:
    C.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
    tickers = cov.loc[cov.status == "ok", "ticker"].tolist()
    close, opn = load_panel(tickers)
    equity_cols = cov.loc[(cov.status == "ok") & (cov.instrumentType == "EQUITY"), "ticker"].tolist()
    all_buys = ev[(ev.action == "purchase") & ev.ticker_norm.notna()]

    out, frames = {}, {}
    for action in ["purchase", "sale"]:
        d, steps = eligible(ev, cov, action)
        d = add_returns(d, close, opn)
        steps.append({"step": "Price on trade date and entry date available", "remaining": int(d.has_entry_price.sum()),
                      "reason": None})
        d = d[d.has_entry_price]
        for h in C.HORIZONS:
            steps.append({"step": f"Full {h} holding period observed (ends before latest price)",
                          "remaining": int(d[f"complete_{h}"].sum()), "reason": None})
        d = add_cluster_clue(d, all_buys) if action == "purchase" else d.assign(others_bought_30d=0)
        d["month"] = d.disclosure_date.dt.to_period("M").astype(str)
        frames[action] = d
        out[action] = {"waterfall": steps}

    buys, sells = frames["purchase"], frames["sale"]
    top_id = buys.memberId.value_counts().index[0]
    S = {}
    for h in C.HORIZONS:
        b = buys[buys[f"complete_{h}"]]
        S[h] = {
            "copy": summarize(b[f"excess_{h}"], b.month),
            "raw_stock_return": summarize(b[f"ret_{h}"], b.month),
            "spy_return": summarize(b[f"spy_{h}"], b.month),
            "member_timing": summarize(b[f"member_excess_{h}"], b.month),
            "entry_next_open": summarize(b[f"excess_open_{h}"], b.month),
            "entry_wait_5_days": summarize(b[f"excess_wait5_{h}"], b.month),
            "cost_0bps": summarize(b[f"excess_{h}"] + C.ROUND_TRIP_COST, b.month),
            "cost_100bps": summarize(b[f"excess_{h}"] + C.ROUND_TRIP_COST - 0.01, b.month),
            "dedupe_ticker_day": summarize(
                b.groupby(["ticker_norm", "disclosure_date"])[f"excess_{h}"].mean(),
                b.groupby(["ticker_norm", "disclosure_date"]).month.first()),
            "equal_weight_per_member": summarize(b.groupby("memberId")[f"excess_{h}"].mean()),
            "amount_weighted_mean_assumed_midpoint": float(np.average(
                b[f"excess_{h}"][b.amount_mid_assumed.notna()], weights=b.amount_mid_assumed.dropna())),
            "exclude_top_filer": summarize(
                b.loc[b.memberId != top_id, f"excess_{h}"], b.loc[b.memberId != top_id, "month"]),
            "exclude_extreme_returns": summarize(
                b.loc[~b.extreme_return_flag, f"excess_{h}"], b.loc[~b.extreme_return_flag, "month"]),
            "exclude_changed_amendments": summarize(
                b.loc[~b.amendment_changed, f"excess_{h}"], b.loc[~b.amendment_changed, "month"]),
            "sales_after_disclosure": summarize(
                sells.loc[sells[f"complete_{h}"], f"excess_{h}"] + C.ROUND_TRIP_COST,
                sells.loc[sells[f"complete_{h}"], "month"]),
            "dartboard": dartboard(buys, close, equity_cols, h),
        }
        yr = b.groupby(b.disclosure_date.dt.year)
        S[h]["by_year"] = {int(y): summarize(g[f"excess_{h}"], g.month) for y, g in yr}
    ph = C.PRIMARY_HORIZON
    pb = buys[buys[f"complete_{ph}"]]
    top = pb.groupby("displayName").size().sort_values(ascending=False)
    stats = {
        "question": "If you copy a congressional stock purchase once it is publicly disclosed, do you beat SPY?",
        "config": {k: getattr(C, k) for k in ["STUDY_START", "STUDY_END", "HORIZONS", "PRIMARY_HORIZON",
                                               "ENTRY_LAG_TRADING_DAYS", "ROUND_TRIP_COST", "CLUSTER_LOOKBACK_DAYS",
                                               "LATE_THRESHOLD_DAYS", "DISCOVERY_END", "BENCHMARK", "RANDOM_SEED"]},
        "waterfall": out,
        "horizons": S,
        "portfolio": calendar_portfolio(buys, close, ph),
        "subgroups": subgroup_table(pb, ph),
        "lag": {"median_days": float(pb.lag_days.median()), "share_late": float(pb.late.mean()),
                "median_moved_since_trade": float(pb.moved_since_trade.median()),
                "lag_cost_mean": float((pb[f"member_excess_{ph}"] - (pb[f"excess_{ph}"] + C.ROUND_TRIP_COST)).mean())},
        "concentration": {"top_filer": buys.loc[buys.memberId == top_id, "displayName"].iloc[0],
                          "top_filer_share": float((pb.memberId == top_id).mean()),"members": int(pb.memberId.nunique()), "tickers": int(pb.ticker_norm.nunique()),
                          "top5_members": [{"member": k, "trades": int(v)} for k, v in top.head(5).items()],
                          "top5_share": float(top.head(5).sum() / top.sum())},
        "owner_mix": pb.owner.value_counts().to_dict(),
    }
    cards = build_cards(buys, close, cov)
    stats["card_pool"] = {"n": len(cards), "years": sorted({c["disclosureDate"][:4] for c in cards}),
                          "rule": f"stratified random sample by disclosure year, seed {C.RANDOM_SEED}; "
                                  "requires full 6m horizon and no |return| > 200% data flag"}
    # exports
    keep = ["eventId", "version", "n_versions", "amended", "amendment_changed", "chamber", "memberId", "displayName",
            "party", "state", "district", "owner", "action", "ticker", "ticker_norm", "assetDescription",
            "asset_class", "class_reason", "amountLow", "amountHigh", "amount_mid_assumed", "transactionDate",
            "notificationDate", "filingDate", "disclosure_date", "entry_date", "lag_days", "late", "moved_since_trade",
            "others_bought_30d", "entry_price", *[f"{p}_{h}" for h in C.HORIZONS for p in
                                                  ("ret", "spy", "excess", "member_excess", "complete")],
            "extreme_return_flag", "name_check", "sourceUrl", "sourceDocId", "sourceRowIndex", "extractionModel"]
    for action, d in frames.items():
        d[[k for k in keep if k in d.columns]].to_csv(C.PROCESSED / f"analysis_{action}s.csv.gz", index=False)
    return {"stats": stats, "cards": cards, "frames": frames, "close": close}
