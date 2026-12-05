"""Upload rules from docs.biodock.ai/public-api/limitations and /resources/files.

Checking them locally means a bad file name fails before it costs a request
(and a slot in the 100-requests-a-minute budget), with a message that says
how to fix it.
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass

ACCEPTED_EXTENSIONS = {
    "png", "jpg", "jpeg", "tif", "tiff", "svs", "ndpi", "vms", "vmu", "scn", "svslide", "bif",
}
MAX_BYTES = 5 * 1024 ** 3  # 5 GB, one file per request
_NAME_OK = re.compile(r"^[A-Za-z0-9 _.\-]+$")
_FOLDER_OK = re.compile(r"^[A-Za-z0-9 _.\-]+(/[A-Za-z0-9 _.\-]+)*$")


@dataclass
class Problem:
    path: str
    reason: str
    fix: str

    def __str__(self) -> str:
        return f"{os.path.basename(self.path)}: {self.reason}. {self.fix}"


def suggest_name(name: str) -> str:
    """A name the API will accept: allowed characters only, lower-case extension."""
    stem, dot, ext = name.rpartition(".")
    if not dot:
        stem, ext = name, ""
    stem = re.sub(r"[^A-Za-z0-9 _.\-]+", "_", stem).strip(" .") or "file"
    return f"{stem}.{ext.lower()}" if ext else stem


def check_file(path: str, size: int | None = None) -> Problem | None:
    name = os.path.basename(path)
    ext = name.rsplit(".", 1)[-1] if "." in name else ""
    if ext.lower() not in ACCEPTED_EXTENSIONS:
        return Problem(path, f"'.{ext}' isn't a format the API accepts" if ext else "no file extension",
                       "Upload it through the app instead, then analyse it by folder.")
    if ext != ext.lower():
        return Problem(path, f"the extension must be lower case ('.{ext}')", f"Rename to '{suggest_name(name)}'.")
    if not _NAME_OK.match(name):
        return Problem(path, "the name has characters other than letters, numbers, spaces, _ - and .",
                       f"Rename to '{suggest_name(name)}'.")
    size = os.path.getsize(path) if size is None else size
    if size > MAX_BYTES:
        return Problem(path, f"{size / 1024 ** 3:.1f} GB is over the 5 GB API limit", "Upload it through the app.")
    return None


def check_folder(folder: str) -> str | None:
    """destinationFolder: may be omitted, never empty; segments use the same characters as names."""
    if folder is None:
        return None
    if folder == "":
        return "An empty destination folder is rejected by the API; leave it out to upload to the top level."
    if not _FOLDER_OK.match(folder):
        return (f"Folder '{folder}' has characters the API rejects. Use letters, numbers, spaces, _ - . "
                "with / between folders, and no leading or trailing slash.")
    return None
