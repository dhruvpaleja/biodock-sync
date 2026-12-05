# biodock-sync

Unofficial folder sync and Python client for the [Biodock public API](https://docs.biodock.ai/public-api/overview) (beta). Built by Dhruv Paleja from the public docs; not affiliated with Biodock.

New images in an imager folder go up, one analysis job runs on the batch, and the per-object and aggregate CSVs (and masks, if asked) come back into `biodock-results/<job id>/`.

```
pip install git+https://github.com/dhruvpaleja/biodock-sync
export BIODOCK_API_KEY=...            # app.biodock.ai/api-keys
biodock-sync pipelines                # find your pipeline id
biodock-sync run   ./imager --pipeline <id> --folder exp_1/day_2 --masks
biodock-sync watch ./imager --pipeline <id> --every 8h
```

What it handles, from the docs:
- File names and folders checked before upload (lower-case accepted extensions, allowed characters, 5 GB), with the exact rename to use.
- Stays under 100 requests a minute; waits out a 429 and retries with the file rewound.
- Content-hash tracking in `.biodock-sync.json`: no duplicate uploads, crash-safe resume, a submitted job is waited on instead of resubmitted.
- Download links (valid 24 h) fetched as soon as the job finishes. Workspaces via `--workspace` / `BIODOCK_WORKSPACE`. Lists walk every page.

## Tests
`python -m unittest -v tests.test_sync` runs 11 tests against `tests/mock_biodock.py`, a local stand-in that enforces the documented key header, upload rules, pagination, rate limit and job statuses. It does not run any analysis.

MIT licensed.
