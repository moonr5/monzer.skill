"""The browser check, against a small page with planted faults. Skipped where Playwright is not installed."""
import base64, hashlib, json, os, shutil, subprocess, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOL = os.path.join(ROOT, "monzer-skill", "scripts", "browser_check.mjs")
GOOD = b"<!doctype html><html lang=en><title>Good</title><h1>Good</h1><button onclick=\"document.querySelector('p').textContent='done'\">Works</button><p></p><a href=/bad>next</a><a href=/logout>Log out</a>"
BAD = b"""<!doctype html><html lang=en><title>Bad</title><h1>Bad</h1><style>*{outline:none}</style><div style="width:900px;height:20px;background:#ccc"></div>
<button style="border:0;background:#eee">Dead</button><button id=s onclick="fetch('/api/save',{method:'POST'})">Save</button><img src="/none.png" alt=""><script>console.error('planted')</script>"""
LIVE = b"""<!doctype html><html lang=en><title>Live</title><h1>Live</h1><p></p><button onclick="ws.send('delete order')">Send</button>
<script>const ws = new WebSocket('ws://' + location.host + '/socket'); ws.onmessage = e => { document.querySelector('p').textContent = e.data; ws.send('got ' + e.data); };
new WebSocket('ws://127.0.0.1:9/nobody');</script>"""
posts, opened, messages = [], [], []


class Page(BaseHTTPRequestHandler):
    def do_GET(self):
        opened.append(self.path)
        if self.path == "/socket":
            return self.socket()
        body = {"/": GOOD, "/bad": BAD, "/live": LIVE}.get(self.path)
        self.send_response(200 if body else 404)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(body or b"none")

    def socket(self):
        """Just enough of a WebSocket server: greets the page and keeps what it is sent."""
        key = base64.b64encode(hashlib.sha1((self.headers["Sec-WebSocket-Key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        self.wfile.write(f"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {key}\r\n\r\n".encode() + b"\x81\x05hello")
        self.close_connection = True
        try:
            while len(head := self.rfile.read(2)) == 2:
                mask, n = self.rfile.read(4), head[1] & 127
                text = bytes(c ^ mask[i % 4] for i, c in enumerate(self.rfile.read(n)))
                if head[0] & 15 == 1:
                    messages.append(text.decode())
        except OSError:
            pass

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
        cls.live = os.path.join(os.path.dirname(out), "live.json")
        cls.open_live = lambda *extra: subprocess.run(["node", TOOL, f"http://127.0.0.1:{cls.web.server_port}/live", "--widths", "390", "--out", cls.live, *extra], capture_output=True, text=True, timeout=60)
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

    def test_websocket_messages_are_stopped(self):
        messages.clear()
        done = type(self).open_live()
        self.assertEqual(done.returncode, 0, done.stderr)
        with open(self.live) as h:
            r = json.load(h)
        self.assertEqual(messages, [])
        self.assertIn("WebSocket message /socket", r["stoppedRequests"])  # the answer to "hello", so receiving still works
        self.assertEqual(r["pages"][0]["dead"], [])
        # The same page with writes allowed: proves that this test can see a message that gets through.
        type(self).open_live("--allow-writes")
        self.assertIn("delete order", messages)

    def test_other_computers_need_permission(self):
        for extra in ([], ["--allow-remote", "--allow-writes"]):
            self.assertEqual(subprocess.run(["node", TOOL, "https://shop.invalid", *extra], capture_output=True, timeout=30).returncode, 2)


if __name__ == "__main__":
    unittest.main()
