"""A local stand-in for the Biodock public API, built from docs.biodock.ai/public-api.

Used by the tests and by `python -m tests.mock_biodock` for the demo recording.
It enforces the documented key header, upload rules, pagination, the 429 rate
limit and the job status sequence; it does not run any analysis.
"""
from __future__ import annotations

from email.parser import BytesParser
from email.policy import default as email_policy
import json
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

KEY = "test-key"
ALLOWED = re.compile(r"^[A-Za-z0-9 _.\-]+\.(png|jpg|jpeg|tif|tiff|svs|ndpi|vms|vmu|scn|svslide|bif)$")


class State:
    def __init__(self, n_pipelines: int = 3, rate_limit_once: bool = False):
        self.files, self.jobs, self.masks, self.uploads = {}, {}, {}, 0
        self.pipelines = [{"id": f"pl{i:04d}", "description": "Nuclei v%d" % (i + 1), "createdAt": "2026-11-0%dT00:00:00Z" % (i % 9 + 1),
                           "version": i + 1, "projectName": "Nuclei segmentation"} for i in range(n_pipelines)]
        self.rate_limit_once, self.requests = rate_limit_once, 0
        self.n = 0

    def nid(self) -> str:
        self.n += 1
        return f"{self.n:024x}"


def make_handler(st: State, base: str):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def send(self, code, body=None, raw=None, ctype="application/json"):
            data = raw if raw is not None else json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def page(self, rows, q):
            limit = min(max(int(q.get("limit", ["10"])[0]), 1), 100)
            after = q.get("startingAfter", [None])[0]
            if after:
                ids = [r["id"] for r in rows]
                rows = rows[ids.index(after) + 1:] if after in ids else []
            return {"results": rows[:limit], "count": len(rows)}

        def auth(self) -> bool:
            st.requests += 1
            if st.rate_limit_once and st.requests == 2:
                st.rate_limit_once = False
                self.send(429, raw=b"Please slow down, you are making too many requests.", ctype="text/plain")
                return False
            if self.headers.get("X-API-KEY") != KEY:
                self.send(401, {"message": "Unauthorized"})
                return False
            return True

        def do_GET(self):
            u = urlparse(self.path)
            q = parse_qs(u.query)
            if u.path.startswith("/signed/"):  # download links: no key needed
                self.send(200, raw=b"object_id,area_um2\n1,41.2\n2,38.9\n", ctype="text/csv")
                return
            if not self.auth():
                return
            p = u.path.replace("/api/external", "")
            if p == "/check":
                return self.send(200, {})
            if p == "/pipelines":
                return self.send(200, self.page(st.pipelines, q))
            if p == "/filesystem-items":
                return self.send(200, self.page(list(reversed(st.files.values())), q))
            if p == "/analysis-jobs":
                return self.send(200, self.page(list(reversed(st.jobs.values())), q))
            m = re.match(r"^/analysis-jobs/([0-9a-f]{24})(/download-masks)?$", p)
            if not m:
                return self.send(400 if p.startswith("/analysis-jobs/") else 404, {"message": "Invalid analysis job id"})
            j = st.jobs.get(m.group(1))
            if not j:
                return self.send(404, {"message": "Analysis job not found"})
            if m.group(2):
                mk = st.masks.get(j["id"])
                if not mk:
                    return self.send(404, {"message": "Download masks job not found"})
                mk["status"] = "SUCCEEDED"
                mk["masksZipUrl"] = f"{base}/signed/{j['id']}/masks.zip"
                return self.send(200, mk)
            seq = [("PENDING", 0), ("BATCH_PROCESSING", 40), ("FINALIZING", 90), ("SUCCEEDED", 100)]
            j["_t"] = min(j["_t"] + 1, len(seq) - 1)
            j["status"], j["percentageCompleted"] = seq[j["_t"]]
            out = {k: v for k, v in j.items() if not k.startswith("_")}
            if j["status"] == "SUCCEEDED":
                out["objectsDataCSVUrl"] = f"{base}/signed/{j['id']}/objects.csv"
                out["aggregateDataCSVUrl"] = f"{base}/signed/{j['id']}/aggregate.csv"
            return self.send(200, out)

        def do_POST(self):
            if not self.auth():
                return
            p = urlparse(self.path).path.replace("/api/external", "")
            if p == "/filesystem-items/upload-file":
                n = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(n)
                msg = BytesParser(policy=email_policy).parsebytes(b"Content-Type: " + self.headers["Content-Type"].encode() + bytes([13, 10, 13, 10]) + raw)
                form = {}
                for part in msg.iter_parts():
                    form[part.get_param("name", header="content-disposition")] = part.get_payload(decode=True)
                if "upload" not in form:
                    return self.send(400, {"message": "You must upload a file."})
                name = (form.get("fileName") or b"").decode()
                if not ALLOWED.match(name):
                    return self.send(400, {"message": "The file you uploaded was invalid"})
                if "destinationFolder" in form and not form["destinationFolder"]:
                    return self.send(400, {"message": "destinationFolder cannot be empty"})
                folder = (form.get("destinationFolder") or b"").decode() or None
                st.uploads += 1
                fid = st.nid()
                st.files[fid] = {"id": fid, "name": name, "__t": "File", "folder": folder}
                return self.send(200, {"id": fid, "name": name, "__t": "File"})
            n = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(n) or b"{}")
            if p == "/analysis-jobs":
                if body.get("pipelineId") not in {x["id"] for x in st.pipelines}:
                    return self.send(400, {"message": "Cannot create analysis because pipelineId is invalid"})
                if not body.get("filesystemIds") or any(i not in st.files for i in body["filesystemIds"]):
                    return self.send(400, {"message": "Cannot create analysis because one or more filesystemIds are invalid"})
                jid = st.nid()
                st.jobs[jid] = {"id": jid, "name": body.get("name", "job"), "status": "PENDING", "percentageCompleted": 0, "_t": -1}
                return self.send(200, {"id": jid, "percentageCompleted": 0, "status": "PENDING"})
            m = re.match(r"^/analysis-jobs/([0-9a-f]{24})/download-masks$", p)
            if m and m.group(1) in st.jobs:
                if st.jobs[m.group(1)]["status"] not in ("SUCCEEDED", "PARTIALLY_SUCCEEDED"):
                    return self.send(400, {"message": "Cannot download masks for analysis job that has not succeeded"})
                st.masks.setdefault(m.group(1), {"status": "SUBMITTED"})
                return self.send(200, st.masks[m.group(1)])
            return self.send(404, {"message": "Not found"})
    return H


def serve(state: State | None = None, port: int = 0):
    st = state or State()
    srv = ThreadingHTTPServer(("127.0.0.1", port), None)
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    srv.RequestHandlerClass = make_handler(st, base)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, base + "/api/external", st


if __name__ == "__main__":
    srv, url, _ = serve(port=8790)
    print("mock Biodock API on", url)
    threading.Event().wait()
