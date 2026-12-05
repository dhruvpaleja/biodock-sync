import io
import json
import os
import shutil
import tempfile
import unittest
from contextlib import redirect_stdout

from biodock_sync.cli import STATE, main
from biodock_sync.client import BiodockError, Client
from biodock_sync.validate import check_file, check_folder, suggest_name
from tests.mock_biodock import KEY, State, serve


class FakeClock:
    def __init__(self):
        self.t, self.slept = 0.0, []

    def sleep(self, s):
        self.slept.append(s)
        self.t += s

    def now(self):
        return self.t


class Base(unittest.TestCase):
    def setUp(self):
        self.srv, self.url, self.st = serve(State(n_pipelines=230))
        self.tmp = tempfile.mkdtemp()
        self.clock = FakeClock()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def client(self, **kw):
        return Client(KEY, base_url=self.url, sleep=self.clock.sleep, clock=self.clock.now, **kw)

    def touch(self, rel, data=b"x" * 64):
        p = os.path.join(self.tmp, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "wb") as f:
            f.write(data)
        return p


class TestValidate(unittest.TestCase):
    def test_rules_from_docs(self):
        self.assertIsNone(check_file("cells_01.tif", 10))
        self.assertIn("lower case", str(check_file("cells_01.TIF", 10)))
        self.assertIn("characters", str(check_file("day#2 (1).png", 10)))
        self.assertIn("isn't a format", str(check_file("scan.czi", 10)))
        self.assertIn("5 GB", str(check_file("big.svs", 6 * 1024 ** 3)))
        self.assertEqual(suggest_name("day#2 (1).PNG"), "day_2 _1_.png")

    def test_folder(self):
        self.assertIsNone(check_folder(None))
        self.assertIsNone(check_folder("exp_1/day_2"))
        self.assertIn("empty", check_folder(""))
        self.assertIn("slash", check_folder("/exp_1/"))


class TestClient(Base):
    def test_bad_key_is_a_clear_error(self):
        bd = Client("nope", base_url=self.url)
        with self.assertRaises(BiodockError) as e:
            bd.check()
        self.assertEqual(e.exception.status, 401)

    def test_pagination_walks_every_page(self):
        self.assertEqual(len(self.client().pipelines()), 230)

    def test_429_waits_and_retries(self):
        self.srv.shutdown()
        self.srv, self.url, self.st = serve(State(rate_limit_once=True))
        bd = self.client()
        bd.check()
        bd.check()  # this one gets a 429 first
        self.assertIn(60.0, self.clock.slept)

    def test_client_side_budget_stays_under_100_a_minute(self):
        bd = self.client()
        for _ in range(101):
            bd.check()
        self.assertEqual(len(self.clock.slept), 1)
        self.assertGreater(self.clock.slept[0], 59)

    def test_upload_rejects_bad_name_before_any_request(self):
        p = self.touch("Cells 01.TIF")
        before = self.st.requests
        with self.assertRaises(ValueError) as e:
            self.client().upload(p)
        self.assertIn("cells", str(e.exception).lower())
        self.assertEqual(self.st.requests, before)

    def test_upload_submit_wait_masks(self):
        bd = self.client()
        f = bd.upload(self.touch("cells_01.tif"), "exp_1/day_2")
        job = bd.submit_job("pl0000", [f["id"]])
        done = bd.wait_job(job["id"], every=1)
        self.assertEqual(done["status"], "SUCCEEDED")
        self.assertIn("/signed/", bd.masks(job["id"], every=1))

    def test_api_errors_carry_the_message(self):
        with self.assertRaises(BiodockError) as e:
            self.client().submit_job("nope", ["x"])
        self.assertIn("pipelineId is invalid", e.exception.message)


class TestCli(Base):
    def run_cli(self, *args):
        buf = io.StringIO()
        with redirect_stdout(buf):
            code = main(["--key", KEY, "--base-url", self.url, *args])
        return code, buf.getvalue()

    def test_run_uploads_new_files_once_and_downloads_results(self):
        img = os.path.join(self.tmp, "imager")
        self.touch("imager/plate1/A01.tif", b"a" * 99)
        self.touch("imager/plate1/A02.tif", b"b" * 99)
        self.touch("imager/plate1/A02 copy#1.tif", b"c" * 99)  # bad name: skipped with a fix
        out = os.path.join(self.tmp, "out")
        code, log = self.run_cli("run", img, "--pipeline", "pl0000", "--folder", "exp_1", "--out", out, "--poll", "0s", "--masks")
        self.assertEqual(code, 0, log)
        self.assertEqual(self.st.uploads, 2)
        self.assertIn("Rename to 'A02 copy_1.tif'", log)
        job = json.load(open(os.path.join(img, STATE)))["jobs"][0]["id"]
        for f in ("objects.csv", "aggregate.csv", "masks.zip"):
            self.assertTrue(os.path.exists(os.path.join(out, job, f)), f)
        # second run: nothing new, nothing re-uploaded
        code, log = self.run_cli("run", img, "--pipeline", "pl0000", "--out", out, "--poll", "0s")
        self.assertIn("nothing new", log)
        self.assertEqual(self.st.uploads, 2)
        # a new image arrives: only it is sent
        self.touch("imager/plate1/A03.tif", b"d" * 99)
        self.run_cli("run", img, "--pipeline", "pl0000", "--out", out, "--poll", "0s")
        self.assertEqual(self.st.uploads, 3)

    def test_resume_waits_on_pending_job_instead_of_resubmitting(self):
        img = os.path.join(self.tmp, "imager")
        self.touch("imager/A01.png")
        bd = self.client()
        f = bd.upload(os.path.join(img, "A01.png"))
        job = bd.submit_job("pl0000", [f["id"]])
        with open(os.path.join(img, STATE), "w") as fh:
            json.dump({"uploaded": {"x": f}, "pending_job": job["id"], "jobs": []}, fh)
        n_jobs = len(self.st.jobs)
        code, log = self.run_cli("run", img, "--pipeline", "pl0000", "--out", os.path.join(self.tmp, "o"), "--poll", "0s")
        self.assertEqual(code, 0, log)
        self.assertEqual(len(self.st.jobs), n_jobs)
        self.assertIn(job["id"], log)


if __name__ == "__main__":
    unittest.main()
