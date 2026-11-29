"""Follow the Floor - end-to-end data pipeline.

    python run_pipeline.py                   # pinned snapshot, cached files reused
    python run_pipeline.py --revision latest # newest Hugging Face snapshot
    python run_pipeline.py --refresh         # re-download everything
    python run_pipeline.py --horizon 6m --cost 0.005 --study-start 2021-01-01

Outputs:
    data/snapshot/manifest.json      revision, download date, file checksums
    data/processed/*.csv|parquet     cleaned events, analysis tables, price coverage
    validation/*                     automated checks + source-document checks
    web/public/data/*.json           what the web app reads
"""
import argparse
import json
import shutil
import sys
from datetime import datetime, timezone

from pipeline import config as C


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--revision", default=C.HF_REVISION, help="HF commit sha, or 'latest'")
    ap.add_argument("--refresh", action="store_true", help="re-download data and prices")
    ap.add_argument("--study-start", default=C.STUDY_START)
    ap.add_argument("--study-end", default=C.STUDY_END)
    ap.add_argument("--horizon", default=C.PRIMARY_HORIZON, choices=list(C.HORIZONS))
    ap.add_argument("--cost", type=float, default=C.ROUND_TRIP_COST, help="round-trip cost, decimal")
    ap.add_argument("--pool-size", type=int, default=C.CARD_POOL_SIZE)
    ap.add_argument("--skip-source-check", action="store_true", help="skip fetching original PDFs")
    a = ap.parse_args()
    C.STUDY_START, C.STUDY_END, C.PRIMARY_HORIZON = a.study_start, a.study_end, a.horizon
    C.ROUND_TRIP_COST, C.CARD_POOL_SIZE = a.cost, a.pool_size

    from pipeline import analyze, clean, download, prices, validate

    manifest = download.download_all(a.revision, force=a.refresh)
    ev, clean_log = clean.build_events()
    study = ev[(ev.asset_class == "stock") & ev.action.isin(["purchase", "sale"])
               & (ev.transactionDate >= C.STUDY_START) & (ev.transactionDate <= C.STUDY_END)]
    cov = prices.fetch_prices(study.ticker_norm.dropna().unique(), refresh=a.refresh)
    res = analyze.run(ev, cov)
    vreport = validate.run(ev, res, cov, check_sources=not a.skip_source_check)

    manifest["pipelineRunAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    manifest["priceSource"] = {"provider": "Yahoo Finance chart API (adjusted close)",
                               "symbols_requested": int(len(cov)),
                               "symbols_ok": int((cov.status == "ok").sum()),
                               "latest_price_date": str(res["close"].index.max().date())}
    manifest["clean_log"] = clean_log
    (C.SNAPSHOT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2, default=str))

    C.WEB_DATA.mkdir(parents=True, exist_ok=True)
    dump = lambda name, obj: (C.WEB_DATA / name).write_text(json.dumps(obj, default=str, separators=(",", ":")))
    dump("cards.json", res["cards"])
    dump("stats.json", res["stats"])
    dump("validation.json", vreport)
    dump("manifest.json", {k: v for k, v in manifest.items() if k != "files"} |
         {"files": [{k: f.get(k) for k in ("source", "bytes", "sha256", "status")} for f in manifest["files"]]})
    # saved sample outputs for reproducibility if a source changes
    C.SAMPLE_DIR.mkdir(parents=True, exist_ok=True)
    for f in ["cards.json", "stats.json", "validation.json", "manifest.json"]:
        shutil.copy(C.WEB_DATA / f, C.SAMPLE_DIR / f"output_{f}")
    # sample INPUT: the raw political_trade_events rows behind every game card
    raw = clean.load_table("political_trade_events")
    ids = {c["id"] for c in res["cards"]}
    raw[raw.eventId.isin(ids)].to_csv(C.SAMPLE_DIR / "input_trade_events_behind_cards.csv", index=False)
    h = C.PRIMARY_HORIZON
    s = res["stats"]["horizons"][h]["copy"]
    print(f"\nDONE. {len(res['cards'])} cards. Copy-trade mean excess vs SPY ({h}): {s['mean']:+.2%} "
          f"(95% CI {s['ci95'][0]:+.2%} to {s['ci95'][1]:+.2%}), hit rate {s['hit_rate']:.1%}, n={s['n']:,}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
