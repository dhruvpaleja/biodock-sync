"""A small, typed client for the Biodock public API (beta).

Endpoints and behaviour follow docs.biodock.ai/public-api. Everything here is
plain `requests`; there is nothing to configure beyond the API key.
"""
from __future__ import annotations

import os
import time
from collections import deque
from typing import Any, Callable, Iterator

import requests

from .validate import check_file, check_folder

BASE_URL = "https://app.biodock.ai/api/external"
FINISHED_OK = {"SUCCEEDED", "PARTIALLY_SUCCEEDED"}
FINISHED_BAD = {"FAILED", "CANCELLED", "DEEP_ARCHIVED"}


class BiodockError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(f"{status}: {message}")
        self.status, self.message = status, message


class Client:
    """
    >>> bd = Client(os.environ["BIODOCK_API_KEY"], workspace="my-lab")  # workspace is optional
    >>> bd.check()
    >>> job = bd.submit_job(pipeline_id, [bd.upload("cells_01.tif", "exp_1/day_2")["id"]])
    >>> done = bd.wait_job(job["id"])
    """

    def __init__(self, api_key: str, workspace: str | None = None, base_url: str = BASE_URL,
                 per_minute: int = 100, session: requests.Session | None = None,
                 sleep: Callable[[float], None] = time.sleep, clock: Callable[[], float] = time.monotonic):
        if not api_key:
            raise ValueError("Set an API key: create one at app.biodock.ai/api-keys")
        self.base = base_url.rstrip("/")
        self.s = session or requests.Session()
        self.s.headers["X-API-KEY"] = api_key
        if workspace:
            self.s.headers["X-Biodock-Workspace"] = workspace
        self.per_minute, self._sent = per_minute, deque()
        self._sleep, self._clock = sleep, clock

    # -- transport -----------------------------------------------------------
    def _throttle(self) -> None:
        """Stay under the shared 100 requests/minute budget instead of hitting 429s."""
        now = self._clock()
        while self._sent and now - self._sent[0] >= 60:
            self._sent.popleft()
        if len(self._sent) >= self.per_minute:
            self._sleep(60 - (now - self._sent[0]) + 0.05)
        self._sent.append(self._clock())

    def _req(self, method: str, path: str, *, retries: int = 5, **kw) -> Any:
        url = path if path.startswith("http") else f"{self.base}{path}"
        timeout = kw.pop("timeout", 120)
        for attempt in range(retries + 1):
            self._throttle()
            files = kw.get("files")
            if files and attempt:  # rewind the upload before retrying
                for f in files.values():
                    f.seek(0)
            r = self.s.request(method, url, timeout=timeout, **kw)
            if r.status_code == 429 and attempt < retries:
                # Another key or a shared gateway used the budget: wait out the minute.
                self._sleep(float(r.headers.get("Retry-After", 60)))
                continue
            if r.status_code >= 400:
                try:
                    msg = r.json().get("message", r.text)
                except ValueError:
                    msg = r.text
                raise BiodockError(r.status_code, msg)
            return r.json() if r.content else None
        raise BiodockError(429, "Rate limit: still refused after retries")

    def _pages(self, path: str, limit: int = 100, **params) -> Iterator[dict]:
        after = None
        while True:
            q = {"limit": limit, **params}
            if after:
                q["startingAfter"] = after
            page = self._req("GET", path, params=q)
            rows = page.get("results", [])
            yield from rows
            if len(rows) < limit:
                return
            after = rows[-1]["id"]

    # -- endpoints -------------------------------------------------------------
    def check(self) -> None:
        self._req("GET", "/check")

    def upload(self, path: str, folder: str | None = None, name: str | None = None) -> dict:
        problem = check_file(path) if name is None else check_file(name, os.path.getsize(path))
        if problem:
            raise ValueError(str(problem))
        bad_folder = check_folder(folder)
        if bad_folder:
            raise ValueError(bad_folder)
        data = {"fileName": name or os.path.basename(path)}
        if folder:
            data["destinationFolder"] = folder
        with open(path, "rb") as fh:
            return self._req("POST", "/filesystem-items/upload-file", data=data, files={"upload": fh})

    def items(self, folder_id: str | None = None) -> Iterator[dict]:
        return self._pages("/filesystem-items", **({"folderId": folder_id} if folder_id else {}))

    def pipelines(self) -> list[dict]:
        return list(self._pages("/pipelines"))

    def submit_job(self, pipeline_id: str, filesystem_ids: list[str], name: str | None = None) -> dict:
        body: dict[str, Any] = {"pipelineId": pipeline_id, "filesystemIds": filesystem_ids}
        if name:
            body["name"] = name
        return self._req("POST", "/analysis-jobs", json=body)

    def job(self, job_id: str) -> dict:
        return self._req("GET", f"/analysis-jobs/{job_id}")

    def jobs(self) -> Iterator[dict]:
        return self._pages("/analysis-jobs")

    def wait_job(self, job_id: str, every: float = 60, on_progress: Callable[[dict], None] | None = None) -> dict:
        while True:
            j = self.job(job_id)
            if on_progress:
                on_progress(j)
            if j["status"] in FINISHED_OK:
                return j
            if j["status"] in FINISHED_BAD:
                raise BiodockError(409, f"Analysis job {job_id} ended as {j['status']}")
            self._sleep(every)

    def masks(self, job_id: str, every: float = 30) -> str:
        """Generate masks (or reuse an earlier request) and return the zip link (valid 24 h)."""
        self._req("POST", f"/analysis-jobs/{job_id}/download-masks")
        while True:
            m = self._req("GET", f"/analysis-jobs/{job_id}/download-masks")
            if m["status"] == "SUCCEEDED":
                return m["masksZipUrl"]
            if m["status"] == "FAILED":
                raise BiodockError(409, f"Mask generation failed for job {job_id}")
            self._sleep(every)

    def download(self, url: str, dest: str) -> str:
        os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
        with requests.get(url, stream=True, timeout=300) as r:  # signed link: no API key
            r.raise_for_status()
            with open(dest, "wb") as fh:
                for chunk in r.iter_content(1 << 20):
                    fh.write(chunk)
        return dest
