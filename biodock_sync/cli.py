"""biodock-sync: send new images from an imager folder to Biodock and bring the results back.

    biodock-sync pipelines
    biodock-sync run  ./imager --pipeline <id> [--folder exp_1/day_2] [--masks] [--out results]
    biodock-sync watch ./imager --pipeline <id> --every 8h        # e.g. three times a day

Each run: find files not sent before (tracked by content hash in .biodock-sync.json),
check names against the API rules, upload, submit ONE analysis job for the batch,
wait, and download the per-object and aggregate CSVs (and masks with --masks).
A crashed run resumes: files already uploaded are not uploaded again, and a job
that was submitted is waited on instead of resubmitted.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from datetime import datetime

from .client import BiodockError, Client
from .validate import check_file, check_folder

STATE = ".biodock-sync.json"


def log(msg: str) -> None:
    print(f"{datetime.now():%H:%M:%S}  {msg}", flush=True)


def sha1(path: str) -> str:
    h = hashlib.sha1()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def load_state(root: str) -> dict:
    p = os.path.join(root, STATE)
    if os.path.exists(p):
        with open(p, encoding="utf8") as f:
            return json.load(f)
    return {"uploaded": {}, "pending_job": None, "jobs": []}


def save_state(root: str, st: dict) -> None:
    p = os.path.join(root, STATE)
    with open(p + ".tmp", "w", encoding="utf8") as f:
        json.dump(st, f, indent=1)
    os.replace(p + ".tmp", p)


def run_once(bd: Client, root: str, pipeline: str, folder: str | None, out: str, masks: bool, poll: float) -> int:
    st = load_state(root)
    if not st.get("pending_job"):
        new, skipped = [], 0
        for dirpath, _, names in os.walk(root):
            for n in sorted(names):
                p = os.path.join(dirpath, n)
                if n == STATE or n.endswith(".tmp") or os.path.abspath(p).startswith(os.path.abspath(out)):
                    continue
                problem = check_file(p)
                if problem:
                    log(f"skip   {problem}")
                    skipped += 1
                    continue
                digest = sha1(p)
                if digest not in st["uploaded"]:
                    new.append((p, digest))
        if not new:
            log(f"nothing new ({len(st['uploaded'])} sent before, {skipped} skipped)")
            return 0
        ids = []
        for i, (p, digest) in enumerate(new, 1):
            item = bd.upload(p, folder)
            st["uploaded"][digest] = {"id": item["id"], "name": os.path.relpath(p, root)}
            save_state(root, st)  # resume-safe: a crash never re-uploads this file
            ids.append(item["id"])
            log(f"upload {i}/{len(new)}  {os.path.relpath(p, root)}  ->  {item['id']}")
        name = f"biodock-sync {datetime.now():%Y-%m-%d %H:%M} ({len(ids)} files)"
        job = bd.submit_job(pipeline, ids, name)
        st["pending_job"] = job["id"]
        save_state(root, st)
        log(f"job    {job['id']} submitted: {name}")
    job_id = st["pending_job"]
    last = {"s": None}

    def progress(j: dict) -> None:
        key = (j["status"], j.get("percentageCompleted"))
        if key != last["s"]:
            last["s"] = key
            log(f"job    {job_id} {j['status'].lower()} {j.get('percentageCompleted', 0)}%")

    done = bd.wait_job(job_id, every=poll, on_progress=progress)
    dest = os.path.join(out, job_id)
    for key, fname in (("objectsDataCSVUrl", "objects.csv"), ("aggregateDataCSVUrl", "aggregate.csv")):
        if done.get(key):
            bd.download(done[key], os.path.join(dest, fname))
            log(f"saved  {os.path.join(dest, fname)}")
    if masks:
        bd.download(bd.masks(job_id, every=poll), os.path.join(dest, "masks.zip"))
        log(f"saved  {os.path.join(dest, 'masks.zip')}")
    st["jobs"].append({"id": job_id, "status": done["status"], "at": datetime.now().isoformat(timespec="seconds")})
    st["pending_job"] = None
    save_state(root, st)
    return 1


def parse_every(s: str) -> float:
    unit = {"s": 1, "m": 60, "h": 3600}[s[-1]] if s[-1] in "smh" else 1
    return float(s.rstrip("smh")) * unit


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="biodock-sync", description=__doc__.split("\n\n")[0])
    ap.add_argument("--key", default=os.environ.get("BIODOCK_API_KEY"), help="defaults to $BIODOCK_API_KEY")
    ap.add_argument("--workspace", default=os.environ.get("BIODOCK_WORKSPACE"), help="part of the workspace URL after /w/")
    ap.add_argument("--base-url", default=os.environ.get("BIODOCK_BASE_URL", "https://app.biodock.ai/api/external"), help=argparse.SUPPRESS)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("pipelines", help="list the models you can run, with their IDs")
    for name in ("run", "watch"):
        p = sub.add_parser(name)
        p.add_argument("root")
        p.add_argument("--pipeline", required=True)
        p.add_argument("--folder", help="Biodock folder to upload into, e.g. exp_1/day_2")
        p.add_argument("--out", default="biodock-results")
        p.add_argument("--masks", action="store_true")
        p.add_argument("--poll", default="60s")
        if name == "watch":
            p.add_argument("--every", default="8h")
    a = ap.parse_args(argv)
    try:
        bd = Client(a.key, workspace=a.workspace, base_url=a.base_url)
        bd.check()
        if a.cmd == "pipelines":
            for p in bd.pipelines():
                print(f"{p['id']}  {p['projectName']}  v{p['version']}  {p.get('description') or ''}")
            return 0
        bad = check_folder(a.folder)
        if bad:
            raise ValueError(bad)
        poll = parse_every(a.poll)
        while True:
            run_once(bd, a.root, a.pipeline, a.folder, a.out, a.masks, poll)
            if a.cmd == "run":
                return 0
            nxt = parse_every(a.every)
            log(f"next check in {a.every}")
            time.sleep(nxt)
    except (BiodockError, ValueError) as e:
        log(f"error  {e}")
        return 2


if __name__ == "__main__":
    sys.exit(main())
