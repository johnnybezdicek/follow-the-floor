"""Step 1 - download the disclosure data and supplementary sources.

Records the exact Hugging Face revision, download time, file list, sizes and
SHA-256 checksums in data/snapshot/manifest.json so every result can be traced
back to the bytes it came from. Failed downloads are retried; if a file still
cannot be fetched but a cached copy exists, the cached copy is used and the
manifest says so.
"""
from __future__ import annotations

import hashlib
import json
import time
from datetime import datetime, timezone

import requests

from . import config as C

HF_API = "https://huggingface.co/api/datasets/{ds}"
HF_FILE = "https://huggingface.co/datasets/{ds}/resolve/{rev}/{path}"
UA = {"User-Agent": "Mozilla/5.0 (FINC314 student research project)"}


def _get(url: str, retries: int = 4, timeout: int = 120, **kw) -> requests.Response:
    last = None
    for attempt in range(retries):
        try:
            r = requests.get(url, headers=UA, timeout=timeout, **kw)
            if r.status_code == 200:
                return r
            last = RuntimeError(f"HTTP {r.status_code} for {url}")
            if r.status_code in (403, 404):
                break
        except requests.RequestException as e:  # network hiccup
            last = e
        time.sleep(2 ** attempt)
    raise RuntimeError(f"download failed: {url}: {last}")


def _sha256(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def resolve_revision(revision: str) -> dict:
    """Return {'sha', 'lastModified'} for 'latest' or a pinned commit."""
    if revision == "latest":
        info = _get(HF_API.format(ds=C.HF_DATASET), timeout=30).json()
        return {"sha": info["sha"], "lastModified": info.get("lastModified")}
    info = _get(HF_API.format(ds=C.HF_DATASET) + f"/revision/{revision}", timeout=30).json()
    return {"sha": info.get("sha", revision), "lastModified": info.get("lastModified")}


def download_all(revision: str = C.HF_REVISION, years=None, force: bool = False) -> dict:
    years = years or C.DOWNLOAD_YEARS
    out_dir = C.RAW / "hf"
    out_dir.mkdir(parents=True, exist_ok=True)
    C.SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)

    try:
        rev = resolve_revision(revision)
    except Exception as e:  # offline: fall back to the previous manifest
        prev = C.SNAPSHOT_DIR / "manifest.json"
        if prev.exists():
            print(f"[download] cannot reach Hugging Face ({e}); using cached snapshot")
            return json.loads(prev.read_text())
        raise
    sha = rev["sha"]
    print(f"[download] {C.HF_DATASET} @ {sha} (last modified {rev['lastModified']})")

    files = []
    for path in ["README.md", "METHODOLOGY.md", "LICENSE_DATA.md", "snapshot.json"]:
        dest = out_dir / path
        status = _fetch(HF_FILE.format(ds=C.HF_DATASET, rev=sha, path=path), dest, force)
        files.append(_record(path, dest, status))
    for table in C.HF_TABLES:
        (out_dir / table).mkdir(exist_ok=True)
        for y in years:
            remote = f"data/{table}/{y}-00000-of-00001.parquet"
            dest = out_dir / table / f"{y}.parquet"
            status = _fetch(HF_FILE.format(ds=C.HF_DATASET, rev=sha, path=remote), dest, force)
            files.append(_record(remote, dest, status, table=table, year=y))

    leg_dir = C.RAW / "legislators"
    leg_dir.mkdir(parents=True, exist_ok=True)
    for name, url in C.LEGISLATORS_URLS.items():
        dest = leg_dir / f"{name}.json"
        status = _fetch(url, dest, force)
        files.append(_record(url, dest, status, table=name))

    manifest = {
        "dataset": C.HF_DATASET,
        "revision": sha,
        "revisionLastModified": rev["lastModified"],
        "downloadedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "years": years,
        "files": files,
    }
    pub = out_dir / "snapshot.json"
    if pub.exists():
        s = json.loads(pub.read_text())
        manifest["publisherSnapshot"] = {
            "generatedAt": s.get("generatedAt"),
            "auditPassed": s.get("audit", {}).get("passed"),
            "failedShareByYear": s.get("audit", {}).get("failedShareByYear"),
            "freshness": s.get("freshness", {}).get("byChamber"),
        }
    (C.SNAPSHOT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2, default=str))
    bad = [f for f in files if f["status"] == "missing"]
    print(f"[download] {len(files)} files, {len(bad)} missing")
    return manifest


def _fetch(url, dest, force) -> str:
    if dest.exists() and not force:
        return "cached"
    try:
        r = _get(url)
        dest.write_bytes(r.content)
        return "downloaded"
    except Exception as e:
        print(f"[download] WARNING {e}")
        return "cached-fallback" if dest.exists() else "missing"


def _record(remote, dest, status, **extra) -> dict:
    rec = {"source": remote, "local": str(dest.relative_to(C.ROOT)), "status": status, **extra}
    if dest.exists():
        rec["bytes"] = dest.stat().st_size
        rec["sha256"] = _sha256(dest)
    return rec
