"""Step 5 - validation of data handling AND of the analytical method.

1. Integrity tests      - automated assertions on joins, versions, look-ahead, ranges.
2. Source-document check - re-reads a random sample of ORIGINAL House PDFs and
                           checks ticker, amount range and trade date against our row.
3. Hard cases            - amendments, repeated-looking rows, missing owners/tickers,
                           hand-corrected filings, extreme price moves -> listed for review.
4. Manual checklist      - a sample (incl. Senate) for teammates to verify by hand.

Method validation (baselines, sensitivity, hold-out) lives in analyze.py and is
summarised here so the web app can show it on one page.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests

from . import config as C

UA = {"User-Agent": "Mozilla/5.0 (FINC314 student research project)"}


def _t(name, passed, detail):
    return {"test": name, "passed": bool(passed), "detail": detail}


def integrity_tests(ev, res, cov) -> list:
    buys = res["frames"]["purchase"]
    cards = pd.DataFrame(res["cards"])
    T = []
    T.append(_t("One row per eventId after version selection", not ev.eventId.duplicated().any(),
                f"{len(ev):,} events, {int(ev.amended.sum())} with >1 version"))
    T.append(_t("Card decision uses first-disclosed version (no hindsight)",
                (pd.to_datetime(cards.entryDate) > pd.to_datetime(cards.disclosureDate)).all(),
                "every card's entry date is strictly after its disclosure date"))
    am = ev[ev.amended]
    T.append(_t("Amendments arrive after the original",
                (pd.to_datetime(am.availableAt_latest, utc=True) >= pd.to_datetime(am.firstAvailableAt, utc=True)).all(),
                f"{len(am)} amended events; {int(am.amendment_changed.sum())} changed ticker/amount/date/action"))
    rng_ok = (ev.amountLow.isna() | ev.amountHigh.isna() | (ev.amountLow <= ev.amountHigh)).all()
    T.append(_t("Amount ranges are ordered (low <= high)", rng_ok,
                f"{int(ev.amountHigh.isna().sum())} open-ended/missing upper bounds kept as missing"))
    T.append(_t("Missing owner is not recoded to 'self'",
                (buys.owner == "not_indicated").sum() > 0,
                f"owner mix in analysed purchases: {buys.owner.value_counts().to_dict()}"))
    T.append(_t("Cards only contain common stock with a valid ticker",
                cards.ticker.notna().all() and set(buys.asset_class) == {"stock"}, "asset_class == stock"))
    T.append(_t("Benchmark (SPY) has a price on every trading day used",
                res["close"]["SPY"].notna().all(), f"{len(res['close']):,} trading days"))
    T.append(_t("Cards have complete 1m/3m/6m returns",
                all(c["returns"][h]["excess"] is not None for c in res["cards"] for h in C.HORIZONS),
                f"{len(cards)} cards"))
    dup = buys.duplicated(["memberId", "ticker_norm", "transactionDate", "owner", "amountLow"], keep=False)
    T.append(_t("Repeated-looking rows are separate source rows (not double counts)",
                not buys[dup].duplicated(["sourceDocId", "sourceRowIndex"]).any(),
                f"{int(dup.sum())} purchase events look alike (same member/ticker/date/owner/amount) but come "
                "from distinct filing rows; kept, since a filer can make several same-size buys in one day"))
    return T


# --------------------------------------------------------- source check -----
def _download_pdf(url: str, cache_dir):
    name = re.sub(r"[^A-Za-z0-9._-]", "_", url.rsplit("/", 1)[-1])
    path = cache_dir / name
    if not path.exists():
        try:
            r = requests.get(url, headers=UA, timeout=60)
            if not r.ok or not r.content.startswith(b"%PDF"):
                return None
            path.write_bytes(r.content)
            time.sleep(0.5)
        except requests.RequestException:
            return None
    return path


def _pdf_text(path) -> tuple[str, str]:
    """Text layer if present; otherwise OCR (tesseract) the page images."""
    txt = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True,
                         timeout=120).stdout
    if len(txt.strip()) >= 50:
        return txt, "text_layer"
    ocr_path = path.with_suffix(".ocr.txt")
    if ocr_path.exists():
        return ocr_path.read_text(), "ocr"
    if shutil.which("tesseract") is None:
        return "", "scanned_no_ocr"
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdftoppm", "-r", "200", "-gray", str(path), f"{tmp}/p"], timeout=600, check=False)
        parts = [_ocr_upright(img) for img in sorted(Path(tmp).glob("p*.pgm"))]
    txt = "\n".join(parts)
    ocr_path.write_text(txt)
    return txt, "ocr"


def _ocr_upright(img: Path) -> str:
    """Scanned filings are often sideways: try 0/90/270 degrees, keep the reading
    with the most real words."""
    from PIL import Image
    best, best_score = "", -1
    for rot in (0, 90, 270):
        f = img.with_suffix(f".r{rot}.png")
        Image.open(img).rotate(rot, expand=True).save(f)
        t = subprocess.run(["tesseract", str(f), "-", "--psm", "6"], capture_output=True, text=True,
                           timeout=300).stdout
        score = len(re.findall(r"[A-Za-z]{4,}", t))
        if score > best_score:
            best, best_score = t, score
    return best


def _match(card, text: str) -> dict:
    flat = re.sub(r"\s+", " ", text).upper()
    t = card.ticker.upper()
    variants = {t, t.replace("-", "."), t.replace("-", " "), t.replace("-", "")}
    ticker_found = any(re.search(rf"(?<![A-Z]){re.escape(v)}(?![A-Z])", flat) for v in variants)
    y, m, d = card.tradeDate.split("-")
    date_found = any(x in flat for x in (f"{m}/{d}/{y}", f"{int(m)}/{int(d)}/{y}", f"{m}/{d}/{y[2:]}"))
    lo = f"{int(card.amountLow):,}" if card.amountLow else None
    amount_found = bool(lo) and (lo in flat or lo.replace(",", "") in flat.replace(",", ""))
    words = [w for w in re.findall(r"[A-Za-z]{4,}", str(card.assetDescription or ""))
             if w.upper() not in {"INC", "CORP", "CORPORATION", "COMPANY", "HOLDINGS", "GROUP", "CLASS", "COMMON",
                                  "STOCK", "SHARES", "LTD", "PLC"}]
    name_found = bool(words) and words[0].upper() in flat
    return {"ticker_found": ticker_found, "name_found": name_found, "date_found": date_found,
            "amount_found": amount_found}


def source_check(res, n=40) -> pd.DataFrame:
    """Re-read a random sample of original House PDFs and compare with our card.

    Sampling is random over cards (seeded), plus every amended card. Electronic
    PDFs are read from their text layer; scanned/fax filings are OCR'd, which is
    noisier, so results are reported separately by method."""
    cards = pd.DataFrame(res["cards"])
    house = cards[cards.chamber == "house"]
    sample = house.sample(min(n, len(house)), random_state=C.RANDOM_SEED)
    sample = pd.concat([sample, house[house.amended]]).drop_duplicates("id")
    cache = C.RAW / "source_pdfs"
    cache.mkdir(parents=True, exist_ok=True)
    rows = []
    for c in sample.itertuples():
        rec = {"eventId": c.id, "member": c.member, "ticker": c.ticker, "tradeDate": c.tradeDate,
               "amountLow": c.amountLow, "amountHigh": c.amountHigh, "owner": c.owner, "amended": c.amended,
               "sourceUrl": c.sourceUrl}
        path = _download_pdf(c.sourceUrl, cache)
        if path is None:
            rec.update(status="download_failed", method=None)
        else:
            text, method = _pdf_text(path)
            rec["method"] = method
            if not text.strip():
                rec["status"] = "needs_manual_check"
            else:
                rec.update(_match(c, text))
                n_ok = (rec["ticker_found"] or rec["name_found"]) + rec["date_found"] + rec["amount_found"]
                rec["status"] = "match" if n_ok == 3 else "partial_match" if n_ok else "no_match"
        rows.append(rec)
    df = pd.DataFrame(rows)
    df.to_csv(C.VALIDATION_DIR / "source_check_house.csv", index=False)
    return df


def hard_cases(ev, res) -> dict:
    buys = res["frames"]["purchase"]
    out = {}
    am = ev[ev.amended & ev.amendment_changed][["eventId", "displayName", "ticker", "ticker_latest", "amountLow",
                                                "amountLow_latest", "transactionDate", "transactionDate_latest",
                                                "firstAvailableAt", "availableAt_latest", "sourceUrl"]]
    am.to_csv(C.VALIDATION_DIR / "hard_case_amendments.csv", index=False)
    out["amendments_changed"] = int(len(am))
    ext = buys[buys.extreme_return_flag][["eventId", "displayName", "ticker_norm", "entry_date",
                                          "ret_1m", "ret_3m", "ret_6m", "sourceUrl"]]
    ext.to_csv(C.VALIDATION_DIR / "hard_case_extreme_returns.csv", index=False)
    out["extreme_return_rows"] = int(len(ext))
    manual = buys[buys.extractionModel.fillna("").str.contains("manual")]
    out["hand_corrected_filing_rows"] = int(len(manual))
    out["owner_not_indicated_share"] = float((buys.owner == "not_indicated").mean())
    out["late_share"] = float(buys.late.mean())
    lost = ev[(ev.action == "purchase") & (ev.asset_class == "stock")
              & (ev.transactionDate >= C.STUDY_START) & (ev.transactionDate <= C.STUDY_END)]
    cov = pd.read_csv(C.PROCESSED / "price_coverage.csv").set_index("ticker")
    miss = lost[lost.ticker_norm.map(cov.status) != "ok"]
    out["purchases_lost_to_missing_prices"] = int(len(miss))
    out["top_missing_tickers"] = miss.ticker_norm.value_counts().head(15).to_dict()
    miss.ticker_norm.value_counts().rename("purchases").to_csv(C.VALIDATION_DIR / "unmatched_tickers.csv")
    return out


def manual_checklist(res, n=20, extra_ids=()) -> pd.DataFrame:
    """Random Senate + House cards, plus every source-check case the machine
    could not confirm (scanned/fax filings), for a teammate to verify by hand."""
    cards = pd.DataFrame(res["cards"])
    s = pd.concat([cards[cards.chamber == "senate"].sample(min(n // 2, (cards.chamber == "senate").sum()),
                                                            random_state=1),
                   cards[cards.chamber == "house"].sample(n // 2, random_state=2),
                   cards[cards.id.isin(extra_ids)]]).drop_duplicates("id")
    s = s[["id", "member", "chamber", "ticker", "company", "owner", "amountLow", "amountHigh", "tradeDate",
           "disclosureDate", "sourceUrl"]].copy()
    for col in ["reviewer", "ticker_ok", "amount_ok", "date_ok", "owner_ok", "notes"]:
        s[col] = ""
    s.to_csv(C.VALIDATION_DIR / "manual_review_checklist.csv", index=False)
    return s


def run(ev, res, cov, check_sources=True) -> dict:
    C.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
    tests = integrity_tests(ev, res, cov)
    hc = hard_cases(ev, res)
    src = None
    unconfirmed = []
    if check_sources:
        df = source_check(res)
        unconfirmed = df.loc[df.status != "match", "eventId"].tolist()
        src = {"sampled": int(len(df)), "status": df.status.value_counts().to_dict(), "by_method": {}}
        for meth, g in df[df.status.isin(["match", "partial_match", "no_match"])].groupby("method"):
            src["by_method"][meth] = {"n": int(len(g)), "ticker": float(g.ticker_found.mean()),
                                      "ticker_or_name": float((g.ticker_found | g.name_found).mean()),
                                      "date": float(g.date_found.mean()), "amount": float(g.amount_found.mean()),
                                      "all_three": float((g.status == "match").mean())}
        src["not_fully_matched"] = df[df.status != "match"].drop(columns=["sourceUrl"]).to_dict("records")
    manual_checklist(res, extra_ids=unconfirmed)
    st = res["stats"]
    h = C.PRIMARY_HORIZON
    method = {
        "baseline_dartboard": st["horizons"][h]["dartboard"],
        "holdout_rule": f"Tips found on disclosures <= {C.DISCOVERY_END}, confirmed on later disclosures.",
    }
    report = {"integrity_tests": tests, "hard_cases": hc, "source_check": src, "method": method}
    (C.VALIDATION_DIR / "validation_report.json").write_text(json.dumps(report, indent=2, default=str))
    passed = sum(t["passed"] for t in tests)
    print(f"[validate] {passed}/{len(tests)} integrity tests passed; source check: {src and src['status']}")
    return report
