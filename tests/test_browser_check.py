"""The browser check, against a small page with planted faults. Skipped where Playwright is not installed."""
import json, os, shutil, subprocess, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOL = os.path.join(ROOT, "monzer-skill", "scripts", "browser_check.mjs")
GOOD = b"<!doctype html><html lang=en><title>Good</title><h1>Good</h1><button onclick=\"document.querySelector('p').textContent='done'\">Works</button><p></p><a href=/bad>next</a><a href=/logout>Log out</a>"
BAD = b"""<!doctype html><html lang=en><title>Bad</title><h1>Bad</h1><style>*{outline:none}</style><div style="width:900px;height:20px;background:#ccc"></div>
<button style="border:0;background:#eee">Dead</button><button id=s onclick="fetch('/api/save',{method:'POST'})">Save</button><img src="/none.png" alt=""><script>console.error('planted')</script>"""
posts, opened = [], []


class Page(BaseHTTPRequestHandler):
    def do_GET(self):
        opened.append(self.path)
        body = {"/": GOOD, "/bad": BAD}.get(self.path)
        self.send_response(200 if body else 404)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(body or b"none")

    def do_POST(self):
        posts.append(self.path)
        self.send_response(200)
        self.end_headers()

    def log_message(self, *a):
        pass


def has_playwright():
    return shutil.which("node") and subprocess.run(["node", "-e", "require('playwright')"], capture_output=True, cwd=ROOT).returncode == 0


@unittest.skipUnless(has_playwright(), "Playwright is not installed")
class BrowserCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.web = ThreadingHTTPServer(("127.0.0.1", 0), Page)
        threading.Thread(target=cls.web.serve_forever, daemon=True).start()
        out = os.path.join(tempfile.mkdtemp(prefix="mz-"), "r.json")
        cls.done = subprocess.run(["node", TOOL, f"http://127.0.0.1:{cls.web.server_port}/", "--out", out], capture_output=True, text=True, timeout=110)
        cls.r = None
        if os.path.exists(out):
            with open(out) as h:
                cls.r = json.load(h)

    @classmethod
    def tearDownClass(cls):
        cls.web.shutdown()
        cls.web.server_close()

    def page(self, path):
        self.assertIsNotNone(self.r, self.done.stderr)
        return next(p for p in self.r["pages"] if p["path"] == path)

    def test_a_sound_page_is_quiet(self):
        p = self.page("/")
        self.assertEqual((p["errors"], p["failed"], p["overflow"], p["dead"], p["images"]), ([], [], None, [], []))

    def test_planted_faults_are_found(self):
        p = self.page("/bad")
        self.assertEqual(p["dead"], ["Dead"])
        self.assertIn("planted", p["errors"])
        self.assertTrue(any("none.png" in f for f in p["failed"]) and p["images"])
        self.assertEqual([o["width"] for o in p["overflow"]], [320, 390, 768])
        self.assertIn("Dead", p["focusHidden"])

    def test_nothing_was_changed_on_the_server(self):
        self.assertEqual(posts, [])
        self.assertIn("POST /api/save", self.r["stoppedRequests"])
        self.assertNotIn("/logout", opened)

    def test_other_computers_need_permission(self):
        for extra in ([], ["--allow-remote", "--allow-writes"]):
            self.assertEqual(subprocess.run(["node", TOOL, "https://shop.invalid", *extra], capture_output=True, timeout=30).returncode, 2)


if __name__ == "__main__":
    unittest.main()
