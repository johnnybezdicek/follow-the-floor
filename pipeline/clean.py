"""Step 2 - clean and interpret disclosures, point-in-time.

Key decisions (see docs/METHODS.md for the rationale):

* political_trade_events is the unit of analysis (one row per economic trade,
  with versions for amendments). political_trades supplies filing/notification
  dates and the publisher's ticker-resolution status, joined 1:1 on the event's
  source row. The join is asserted not to multiply rows.
* Point-in-time: for each eventId we keep VERSION AS FIRST DISCLOSED (earliest
  availableAt). A simulated investor only knew that version. Later amendments
  are kept in *_latest columns and flagged, never used for the decision.
* Filer (member) and owner (self/spouse/child/joint/not_indicated) are kept
  separately. 'not_indicated' is NOT recoded to 'self'.
* Missing tickers, amounts and dates stay missing (NaN), never zero.
* Asset classification is rule-based and every row gets a reason code.
"""
from __future__ import annotations

import glob
import json
import re

import numpy as np
import pandas as pd

from . import config as C


def load_table(table: str) -> pd.DataFrame:
    files = sorted(glob.glob(str(C.RAW / "hf" / table / "*.parquet")))
    if not files:
        raise FileNotFoundError(f"no parquet files for {table}; run the download step")
    return pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)


# ---------------------------------------------------------------- tickers ----
def normalize_ticker(t) -> str | float:
    """Map a disclosed ticker to Yahoo's symbol convention (BRK.B -> BRK-B)."""
    if t is None or (isinstance(t, float) and np.isnan(t)):
        return np.nan
    t = str(t).strip().upper().lstrip("$")
    t = t.replace(".", "-").replace("/", "-")
    if not re.fullmatch(r"[A-Z]{1,5}(-[A-Z]{1,2})?", t):
        return np.nan  # malformed (spaces, digits, CUSIPs...) -> treat as missing
    return t


# -------------------------------------------------------- classification ----
OPTION_RE = re.compile(r"\b(options?|calls?|puts?|strike)\b|\bexpir", re.I)
BOND_RE = re.compile(
    r"(\d+(\.\d+)?\s?%|\bbonds?\b|\bnotes?\b|\bdue\s+\d|matures|treasury|municipal|"
    r"\bfdic\b|\bcd\b|certificate of deposit|\bpfd\b|preferred|perpetual|debenture)",
    re.I,
)
# Kept narrow on purpose (e.g. "Northern Trust Corp" is a stock); ETFs that slip
# through are caught by Yahoo's instrumentType check in prices.py.
FUND_RE = re.compile(
    r"(\betfs?\b|\bfunds?\b|\bindex\b|spdr|ishares|proshares|\bunits?\b|acquisition corp)",
    re.I,
)
OPTION_CODES = {"OP"}
STOCK_CODES = {"ST"}
STOCK_LABELS = {"Stock"}


def classify(row) -> tuple[str, str]:
    """Return (asset_class, reason). Only 'stock' rows become game cards."""
    code, label = row["assetTypeCode"], row["assetTypeLabel"]
    desc = row["assetDescription"] if isinstance(row["assetDescription"], str) else ""
    has_code = isinstance(code, str) or isinstance(label, str)
    if code in OPTION_CODES or label == "Stock Option":
        return "option", "asset type code/label is an option"
    if has_code and not (code in STOCK_CODES or label in STOCK_LABELS):
        return "other_security", f"asset type {code if isinstance(code, str) else label} is not common stock"
    if row["resolutionStatus"] == "not_public_equity":
        return "non_public", "publisher marked not_public_equity"
    if OPTION_RE.search(desc):
        return "option", "description mentions option/call/put"
    if BOND_RE.search(desc):
        return "other_security", "description looks like a bond/note/preferred"
    if FUND_RE.search(desc) and not (code in STOCK_CODES or label in STOCK_LABELS):
        return "fund", "description looks like a fund/ETF/trust/LP"
    if not isinstance(row["ticker_norm"], str):
        return "no_ticker", "no valid ticker printed or resolved"
    return "stock", "stock code, or unlabelled row with ticker passing description screen"


# ------------------------------------------------------------ legislators ----
def load_terms() -> pd.DataFrame:
    rows = []
    for name in C.LEGISLATORS_URLS:
        people = json.loads((C.RAW / "legislators" / f"{name}.json").read_text())
        for p in people:
            bid = p["id"].get("bioguide")
            nm = p.get("name", {})
            full = nm.get("official_full") or f"{nm.get('first', '')} {nm.get('last', '')}".strip()
            for t in p.get("terms", []):
                rows.append({
                    "memberId": bid, "legislator_name": full,
                    "term_type": t.get("type"), "term_start": t.get("start"), "term_end": t.get("end"),
                    "state": t.get("state"), "district": t.get("district"), "party": t.get("party"),
                })
    terms = pd.DataFrame(rows)
    terms["term_start"] = pd.to_datetime(terms.term_start)
    terms["term_end"] = pd.to_datetime(terms.term_end)
    return terms


def attach_party(ev: pd.DataFrame, terms: pd.DataFrame) -> pd.DataFrame:
    """Party/state/district valid ON the transaction date (fallback: disclosure date).

    Terms are matched by Bioguide ID (memberId) only - never by name.
    """
    ref = pd.to_datetime(ev["transactionDate"]).fillna(ev["disclosure_date"])
    key = ev[["eventId", "memberId"]].assign(ref=ref.values)
    m = key.merge(terms, on="memberId", how="left")
    inside = (m.ref >= m.term_start) & (m.ref <= m.term_end)
    m["dist"] = np.where(inside, 0,
                         np.minimum((m.ref - m.term_start).abs().dt.days, (m.ref - m.term_end).abs().dt.days))
    m = m.sort_values(["eventId", "dist"]).drop_duplicates("eventId")
    m["party_match"] = np.where(m.term_type.isna(), "unmatched", np.where(m.dist == 0, "term_on_date", "nearest_term"))
    m["party"] = m.party.replace({"Democrat": "D", "Republican": "R", "Independent": "I", "Libertarian": "L"})
    out = ev.merge(m[["eventId", "party", "state", "district", "term_type", "party_match"]], on="eventId", how="left")
    assert len(out) == len(ev), "legislator join multiplied events"
    return out


# ----------------------------------------------------------------- main ------
def build_events() -> tuple[pd.DataFrame, dict]:
    ev = load_table("political_trade_events")
    tr = load_table("political_trades")
    fi = load_table("political_filings")
    log = {"raw_rows": {"political_trade_events": len(ev), "political_trades": len(tr), "political_filings": len(fi)}}

    # 1:1 join to the source trade row for filing/notification dates + ticker status.
    assert not tr.duplicated(["chamber", "docId", "rowIndex"]).any()
    tcols = ["chamber", "docId", "rowIndex", "filingDate", "notificationDate", "resolutionStatus",
             "resolutionReason", "printedTicker", "resolvedTicker", "amountBracket", "ownerCodeRaw"]
    n0 = len(ev)
    ev = ev.merge(tr[tcols], left_on=["chamber", "sourceDocId", "sourceRowIndex"],
                  right_on=["chamber", "docId", "rowIndex"], how="left", validate="many_to_one")
    assert len(ev) == n0, "trade join multiplied events"
    log["events_without_source_row"] = int(ev.filingDate.isna().sum())

    # Filing-level extraction info (model, manual corrections).
    fcols = fi[["chamber", "docId", "extractionModel", "stateDistrict"]].drop_duplicates(["chamber", "docId"])
    ev = ev.merge(fcols, left_on=["chamber", "sourceDocId"], right_on=["chamber", "docId"],
                  how="left", suffixes=("", "_f"), validate="many_to_one")
    assert len(ev) == n0, "filing join multiplied events"

    # ---- versions: keep first-disclosed, remember the latest ------------------
    ev = ev.sort_values(["eventId", "availableAt", "version"])
    nver = ev.groupby("eventId").size()
    latest = ev.drop_duplicates("eventId", keep="last").set_index("eventId")
    first = ev.drop_duplicates("eventId", keep="first").copy()
    first["n_versions"] = first.eventId.map(nver)
    first["amended"] = first.n_versions > 1
    for col in ["ticker", "amountLow", "amountHigh", "transactionDate", "action", "owner", "availableAt"]:
        first[f"{col}_latest"] = first.eventId.map(latest[col])
    first["amendment_changed"] = first.amended & (
        (first.ticker.fillna("") != first.ticker_latest.fillna(""))
        | (first.amountLow.fillna(-1) != first.amountLow_latest.fillna(-1))
        | (first.transactionDate.astype(str) != first.transactionDate_latest.astype(str))
        | (first.action != first.action_latest)
    )
    ev = first
    log["events_unique"] = len(ev)
    log["events_amended"] = int(ev.amended.sum())

    # ---- dates ---------------------------------------------------------------
    # availableAt is 23:59:59.999 US/Eastern on the filing date (stored in UTC).
    avail = pd.to_datetime(ev.firstAvailableAt, utc=True).dt.tz_convert("America/New_York")
    ev["disclosure_date"] = avail.dt.tz_localize(None).dt.normalize()
    ev["transactionDate"] = pd.to_datetime(ev.transactionDate)
    ev["notificationDate"] = pd.to_datetime(ev.notificationDate)
    ev["lag_days"] = (ev.disclosure_date - ev.transactionDate).dt.days
    ev["late"] = ev.lag_days > C.LATE_THRESHOLD_DAYS
    ev["date_issue"] = np.select(
        [ev.transactionDate.isna(), ev.lag_days < 0],
        ["missing_transaction_date", "transaction_after_disclosure"], "")

    # ---- amounts: ranges kept as ranges -----------------------------------
    ev["amount_mid_assumed"] = (ev.amountLow + ev.amountHigh) / 2  # an ASSUMPTION; NaN if open-ended

    # ---- tickers + classification -------------------------------------------
    ev["ticker_norm"] = ev.ticker.map(normalize_ticker)
    cls = ev.apply(classify, axis=1, result_type="expand")
    ev["asset_class"], ev["class_reason"] = cls[0], cls[1]

    # ---- members ---------------------------------------------------------------
    ev = attach_party(ev, load_terms())
    log["party_match"] = ev.party_match.value_counts().to_dict()
    log["asset_class_counts"] = ev.asset_class.value_counts().to_dict()

    C.PROCESSED.mkdir(parents=True, exist_ok=True)
    keep = [c for c in ev.columns if c not in ("docId", "rowIndex", "docId_f")]
    ev[keep].to_parquet(C.PROCESSED / "events_pit.parquet", index=False)
    print(f"[clean] {len(ev):,} unique events; {log['events_amended']} amended; classes {log['asset_class_counts']}")
    return ev[keep], log
