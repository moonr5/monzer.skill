"""Tests for the quality engine. Run: python3 -m unittest discover -s tests   (from the repository root)"""
import pathlib, json, os, re, shutil, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS = os.path.join(ROOT, "monzer-skill", "scripts")
FIX = os.path.join(ROOT, "tests", "fixtures")
sys.path.insert(0, SCRIPTS)
sys.dont_write_bytecode = True
from engine import checks, detect, rules, scan, score

Q = os.path.join(SCRIPTS, "quality.py")


def look(name):
    assert os.path.isdir(os.path.join(FIX, name)), name
    app = detect.App(name if os.path.isabs(name) else os.path.join(FIX, name))
    model = detect.inspect(app)
    return app, model, scan.Scan(app, model).run()


def make(files):
    """A throw-away project. Returns (folder, model, findings)."""
    d = tempfile.mkdtemp(prefix="mz-")
    for p, t in files.items():
        os.makedirs(os.path.dirname(os.path.join(d, p)), exist_ok=True)
        pathlib.Path(d, p).write_text(t)
    app, m, f = look(d)
    return d, m, f


def cli(*args, **kw):
    return subprocess.run([sys.executable, Q, *args], capture_output=True, text=True, timeout=60, **kw)


class Detect(unittest.TestCase):
    def expect(self, name, kind, **stack):
        _, m, _ = look(name)
        self.assertEqual(m["kind"], kind)
        for k, v in stack.items():
            self.assertIn(v, m["stack"].get(k, []), f"{name}: {k}")
        return m

    def test_kinds_and_stacks(self):
        self.expect("lovable-shop", "full-stack application", framework="React", database="Supabase", design="Tailwind CSS")
        self.expect("next-insecure", "full-stack application", framework="Next.js", ai="OpenAI", integration="Stripe")
        self.expect("flask-notes", "backend service", backend="Flask", database="SQLite")
        self.expect("static-landing", "frontend-only application")
        self.expect("go-api", "backend service", backend="Gin")
        self.expect("django-app", "backend service", backend="Django", database="PostgreSQL")
        self.expect("mobile-app", "mobile application", mobile="Expo")
        self.expect("clinic-before", "full-stack application", backend="Express", database="SQLite")

    def test_routes(self):
        def pairs(n):
            return {(r[0], r[1]) for r in look(n)[1]["routes"]}
        self.assertEqual(pairs("next-insecure"), {("POST", "/api/assistant"), ("POST", "/api/import"), ("DELETE", "/api/tickets/*"), ("GET", "/api/tickets/search"), ("POST", "/api/webhooks/stripe")})
        self.assertIn(("POST", "/orders"), pairs("go-api"))
        self.assertIn(("ANY", "/orders/*"), pairs("django-app"))
        self.assertIn(("DELETE", "/api/bookings/*"), pairs("clinic-before"))

    def test_express_prefix_is_followed(self):
        _, m, _ = make({"package.json": '{"dependencies":{"express":"4.21.0"}}', "index.js": "import orders from './routes/orders.js';\napp.use('/api/orders', orders);\n", "routes/orders.js": "router.get('/:id', (req, res) => res.json({}));\n"})
        self.assertEqual([(r[0], r[1]) for r in m["routes"]], [("GET", "/api/orders/*")])

    def test_laravel_rails_spring_nest_fastapi_routes(self):
        _, m, _ = make({"routes/api.php": "<?php Route::post('/orders', [C::class, 'store']);", "config/routes.rb": "get '/invoices', to: 'x#y'\n", "src/A.java": '@RequestMapping("/v1")\npublic class A {\n @GetMapping("/items/{id}")\n Object x() {}\n}',
                        "src/cats.controller.ts": "@Controller('cats')\nexport class C { @Get(':id')\n one() {} }", "main.py": "router = APIRouter(prefix='/users')\n@router.get('/{id}')\ndef one(id): ...\n"})
        self.assertEqual({r[1] for r in m["routes"]}, {"/api/orders", "/invoices", "/v1/items/*", "/cats/*", "/users/*"})

    def test_env_names_and_no_values(self):
        d, m, _ = make({"a.js": "const k = process.env.MAIL_KEY; const p = process.env.PORT;", ".env": "MAIL_KEY=abc\n"})
        self.assertEqual(list(m["env"]), ["MAIL_KEY"])
        self.assertNotIn("abc", detect.markdown(m))

    def test_empty_folder(self):
        _, m, f = make({})
        self.assertEqual(m["kind"], "no application code found")
        self.assertEqual(f, [])


class Findings(unittest.TestCase):
    def has(self, name, *want):
        got = {(f["rule"], os.path.basename(f["file"])) for f in look(name)[2]}
        for w in want:
            self.assertIn(w, got)

    def test_lovable_style_app(self):
        self.has("lovable-shop", ("supabase-no-rls", "0001_init.sql"), ("supabase-open-policy", "0001_init.sql"), ("secret-admin-in-browser", "supabase.ts"), ("secret-public-env", "supabase.ts"), ("fake-payment", "Checkout.tsx"), ("mock-imported", "Index.tsx"),
                 ("case-mismatch", "App.tsx"), ("import-missing", "Index.tsx"), ("page-missing", "Index.tsx"), ("effect-leak", "Index.tsx"), ("money-float", "0001_init.sql"), ("template-left", "index.html"), ("ui-libraries", "(project)"), ("types-off", "tsconfig.json"), ("no-tests", "(project)"))

    def test_next_app(self):
        self.has("next-insecure", *[(r, "route.ts") for r in ("sql-injection", "client-per-request", "private-read-open", "route-no-auth", "error-leak", "webhook-unsigned", "ai-open-endpoint", "ai-prompt-mixed", "ai-output-run", "ssrf")], ("method-mismatch", "page.tsx"), ("route-missing", "page.tsx"), ("types-off", "next.config.mjs"), ("template-left", "layout.tsx"))

    def test_python_app(self):
        self.has("flask-notes", *[(r, "app.py") for r in ("sql-injection", "command-injection", "password-weak-hash", "password-default", "debug-on", "no-timeout", "error-leak", "route-no-auth")], ("loose-version", "requirements.txt"))

    def test_static_page(self):
        self.has("static-landing", ("style-scatter", "(project)"), ("A11Y-13", "index.html"), ("FRM-02", "index.html"), ("page-missing", "index.html"))

    def test_clinic(self):
        self.has("clinic-before", ("sql-injection", "server.js"), ("private-read-open", "server.js"), ("memory-store", "server.js"), ("fake-endpoint", "server.js"), ("money-from-client", "server.js"), ("table-no-key", "server.js"), ("login-fake", "admin.html"), ("admin-client-only", "admin.html"), ("fake-submit", "app.js"), ("local-address", "app.js"), ("page-missing", "index.html"))

    def test_the_repaired_clinic_is_quiet(self):
        """The control: a sound app must not be buried in false alarms."""
        _, m, found = look("clinic-after")
        self.assertGreater(len(m["routes"]), 8, "the control project is missing")
        bad = [(f["rule"], f["file"], f["line"]) for f in found if f["confidence"] != "look" and f["severity"] in {"critical", "high", "medium"}]
        self.assertEqual(bad, [])

    def test_guarded_django_views_are_quiet(self):
        self.assertFalse([f for f in look("django-app")[2] if checks.CHECKS[f["check"]][0] == "security" and f["confidence"] != "look"])

    def test_safe_patterns_are_not_reported(self):
        _, _, f = make({"package.json": '{"dependencies":{"express":"4.21.0"}}', "package-lock.json": "{}", "server.js": """
import rateLimit from "express-rate-limit";
const LIMIT = 50;
app.get("/api/orders", requireUser, async (req, res) => {
  const rows = await db.query(`SELECT * FROM orders WHERE user_id = $1 LIMIT ${LIMIT}`, [req.user.id]);
  res.json(rows);
});
app.post("/api/orders", requireUser, async (req, res) => {
  const parsed = Order.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ error: "Check the fields" });
  const marks = ids.map(() => "?").join(",");
  await db.query(`DELETE FROM drafts WHERE id IN (${marks})`, ids);
  res.json(await save(parsed.data));
});
const hash = crypto.createHash("sha256").update(fileBody).digest("hex");
const token = crypto.randomBytes(32).toString("hex");
res.cookie("session", token, { httpOnly: true, secure: true, sameSite: "lax" });
"""})
        self.assertEqual([x["rule"] for x in f if x["check"].startswith(("SEC", "BE")) and x["confidence"] != "look"], [])

    def addresses(self, code, name="server.js"):
        """Lines where the visitor chooses the address, for an app with this code."""
        _, _, f = make({"package.json": '{"dependencies":{"express":"5.0.0"}}', name: "const app = express();\n" + code})
        return [(x["rule"], x["line"]) for x in f if x["rule"] in {"ssrf", "open-redirect"}]

    def test_address_chosen_by_the_visitor(self):
        for code, rule in (("await fetch(req.query.url)", "ssrf"), ("await axios.get(req.body.target.url, { timeout: 5 })", "ssrf"), ("await fetch(req.query['url'])", "ssrf"), ("await fetch(`${req.query.url}`)", "ssrf"), ("await fetch(searchParams.get('url')!)", "ssrf"),
                           ("const { url } = req.query; await fetch(url)", "ssrf"), ("const b = req.body; await fetch(b.url)", "ssrf"),
                           ("res.redirect(req.query.next)", "open-redirect"), ("res.redirect(302, req.query.next)", "open-redirect"), ("res.redirect(req.query.next || '/')", "open-redirect"), ("const next = req.query.next; res.redirect(next)", "open-redirect")):
            self.assertEqual(self.addresses(f"app.get('/x', async (req, res) => {{ {code}; }});\n"), [(rule, 2)], code)
        self.assertEqual(self.addresses("@app.get('/x')\ndef x():\n    return redirect(request.args.get('next') or '/')\n", "app.py"), [("open-redirect", 4)])

    def test_fixed_or_checked_addresses_are_quiet(self):
        for code in ("await fetch('https://api.example.com/items', { body: req.body.name })", "await fetch(API_URL, { method: 'POST' })", "res.redirect('/orders/' + req.params.id)", "res.redirect(safeNext(req.query.next))", "if (ALLOWED.has(req.query.url)) await fetch(req.query.url)"):
            self.assertEqual(self.addresses(f"app.get('/x', async (req, res) => {{ {code}; }});\n"), [], code)

    def test_secret_is_found_but_never_printed(self):
        key = "sk_" + "live_" + "4eC39HqLyjWDarjtT1zdp7dc"
        d, _, f = make({"pay.js": f'const stripe = new Stripe("{key}");\n'})
        self.assertEqual([x["rule"] for x in f if x["severity"] == "critical"], ["secret-in-code"])
        out = cli("audit", d, "--json").stdout + cli("audit", d).stdout + cli("map", d).stdout
        self.assertNotIn(key, out)
        self.assertNotIn(key[8:], out)

    def test_placeholder_secrets_are_ignored(self):
        _, _, f = make({"a.js": 'const password = "your-password-here1"; const u = "postgres://user:password@localhost:5432/db"; const token = process.env.TOKEN;', ".env.example": "STRIPE_SECRET_KEY=sk_test_xxx\n"})
        self.assertFalse([x for x in f if x["check"] == "SEC-SECRETS" and x["severity"] == "critical"])

    def test_long_lines_do_not_hang(self):
        make({"big.js": "x" * 200_000 + "`${a}`", "words.py": "a = '" + "ab " * 60_000 + "'\n"})

    def test_every_rule_is_well_formed(self):
        for r, (check, sev, conf, title, why, fix, ref) in rules.RULES.items():
            self.assertIn(check, checks.CHECKS, r)
            self.assertIn(sev, checks.SEVERITY, r)
            self.assertIn(conf, {"sure", "likely", "look"}, r)
            self.assertTrue(title and why and fix and ref, r)
        used = set(re.findall(r'(?:add|grep)\(\s*(?:"cors-credentials" if cred else )?"([a-z-]+)"', open(os.path.join(SCRIPTS, "engine", "scan.py")).read()))
        self.assertFalse(used - set(rules.RULES))
        ui = set(re.findall(r'"([A-Z0-9]+-\d+)"', open(os.path.join(SCRIPTS, "audit_ui.py")).read()))
        self.assertFalse(ui - set(rules.UI) - {"SEC-05", "SEC-07"}, "a rule of audit_ui.py has no place in the engine")


class Score(unittest.TestCase):
    def setUp(self):
        self.app, self.model, self.found = look("clinic-before")

    def full_marks(self, model):
        return {c: {"status": "pass", "how": "tried it by hand", "code": "v1"} for c in checks.CHECKS}

    def test_weights(self):
        self.assertEqual(sum(w for _, _, w in checks.CATEGORIES), 100)
        self.assertEqual({c[0] for c in checks.CHECKS.values()}, {k for k, _, _ in checks.CATEGORIES})

    def test_nothing_proven_is_not_a_good_score(self):
        s = score.score(self.model, [], {}, now="v1")
        self.assertLess(s["overall"], 50)
        self.assertEqual(score.readiness(self.model, [], s)["verdict"], "NOT PROVEN")

    def test_everything_proven(self):
        s = score.score(self.model, [], self.full_marks(self.model), now="v1")
        self.assertEqual(s["overall"], 100)
        self.assertEqual(score.readiness(self.model, [], s)["verdict"], "READY")

    def test_one_critical_problem_cannot_be_outweighed(self):
        f = [x for x in self.found if x["rule"] == "sql-injection"]
        s = score.score(self.model, f, self.full_marks(self.model), now="v1")
        self.assertLessEqual(s["overall"], 40)
        self.assertLessEqual(s["categories"]["security"]["score"], 25)
        self.assertGreater(s["before_limits"], 80)
        self.assertEqual(score.readiness(self.model, f, s)["verdict"], "NOT READY")

    def test_accepting_a_critical_problem_does_not_open_the_gate(self):
        f = [dict(x, state="accepted", reason="later") for x in self.found if x["rule"] == "sql-injection"]
        s = score.score(self.model, f, self.full_marks(self.model), now="v1")
        self.assertEqual(score.readiness(self.model, f, s)["verdict"], "NOT READY")

    def test_accepted_serious_problem(self):
        f = [dict(x, state="accepted", reason="known") for x in self.found if x["rule"] == "table-no-key" or x["rule"] == "money-float"]
        s = score.score(self.model, f, self.full_marks(self.model), now="v1")
        self.assertEqual(score.readiness(self.model, f, s)["verdict"], "READY WITH ACCEPTED RISKS")

    def test_broken_journey_holds_the_score_down(self):
        ev = self.full_marks(self.model) | {"UX-JOURNEY": {"status": "fail", "how": "booking never arrives", "code": "v1"}}
        s = score.score(self.model, [], ev, now="v1")
        self.assertLessEqual(s["overall"], 45)
        self.assertEqual(score.readiness(self.model, [], s)["verdict"], "NOT READY")

    def test_evidence_expires_when_the_code_changes(self):
        s = score.score(self.model, [], self.full_marks(self.model), now="v2")
        self.assertEqual(s["checks"]["TEST-PASS"]["value"], 0)
        self.assertEqual(score.readiness(self.model, [], s)["verdict"], "NOT PROVEN")

    def test_a_pass_cannot_hide_an_open_problem(self):
        f = [x for x in self.found if x["rule"] == "private-read-open"]
        s = score.score(self.model, f, self.full_marks(self.model), now="v1")
        self.assertEqual(s["checks"]["SEC-ACCESS"]["status"], "problems")

    def test_checks_that_do_not_apply(self):
        _, m, _ = look("static-landing")
        s = score.score(m, [], {})
        self.assertIsNone(s["categories"]["backend"]["score"])
        self.assertIsNone(s["categories"]["database"]["score"])

    def test_plan_puts_harm_first_and_flags_approval(self):
        p = score.plan(self.found)
        self.assertEqual(p[0]["phase"], "Stop harm")
        tasks = {t["rule"]: t for x in p for t in x["tasks"]}
        self.assertTrue(tasks["memory-store"]["approval"] and tasks["money-float"]["approval"])
        self.assertEqual(sum(len(t["ids"]) for x in p for t in x["tasks"]), len(self.found))


class Commands(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp(prefix="mz-")
        self.p = os.path.join(self.d, "app")
        shutil.copytree(os.path.join(FIX, "clinic-before"), self.p)

    def tearDown(self):
        shutil.rmtree(self.d)

    def files(self):
        return sorted(os.path.join(a, f) for a, _, fs in os.walk(self.p) for f in fs)

    def test_audit_and_map_write_nothing(self):
        before = {f: open(f, "rb").read() for f in self.files()}
        for c in (["map", self.p], ["audit", self.p], ["audit", self.p, "--json"], ["run", self.p], ["gate", self.p]):
            cli(*c)
        self.assertEqual({f: open(f, "rb").read() for f in self.files()}, before)

    def test_run_needs_yes_and_never_touches_deploy_or_migrate(self):
        j = {"scripts": {"build": "vite build && vercel deploy", "test": f"{sys.executable} -c \"open('ran','w')\""}}
        json.dump(j, open(os.path.join(self.p, "package.json"), "w"))
        r = cli("run", self.p)
        self.assertIn("will not run  build", r.stdout)
        self.assertFalse(os.path.exists(os.path.join(self.p, "ran")))

    def test_run_refuses_a_live_database(self):
        json.dump({"scripts": {"test": "echo 1 passed"}}, open(os.path.join(self.p, "package.json"), "w"))
        open(os.path.join(self.p, ".env"), "w").write("DATABASE_URL=postgres://u:pw@db.shop-prod.net/main\n")
        r = cli("run", self.p, "--yes")
        self.assertEqual(r.returncode, 2)
        self.assertIn("another machine", r.stderr)
        self.assertNotIn("u:pw", r.stderr + r.stdout)

    def ev(self):
        return json.load(open(os.path.join(self.p, ".quality", "evidence.json")))

    @unittest.skipUnless(shutil.which("npm"), "npm is not installed")
    def test_run_records_what_happened(self):
        for script, want in (("echo 3 passed", "pass"), ("echo 1 failing && exit 1", "fail"), ("echo no tests found", "not-run")):
            json.dump({"scripts": {"test": script}}, open(os.path.join(self.p, "package.json"), "w"))
            cli("run", self.p, "--yes")
            self.assertEqual(self.ev()["TEST-PASS"]["status"], want, script)

    @unittest.skipUnless(shutil.which("npm"), "npm is not installed")
    def test_project_code_does_not_receive_our_credentials(self):
        json.dump({"scripts": {"test": "echo seen=$MY_CLOUD_TOKEN 1 passed"}}, open(os.path.join(self.p, "package.json"), "w"))
        r = cli("run", self.p, "--yes", env=dict(os.environ, MY_CLOUD_TOKEN="do-not-share"))
        self.assertNotIn("seen=do-not-share", r.stdout)
        self.assertIn("seen= 1 passed", r.stdout)

    def test_evidence_must_say_something(self):
        self.assertEqual(cli("record", self.p, "UX-JOURNEY", "pass", "--how", "ok").returncode, 2)
        self.assertEqual(cli("record", self.p, "NOPE", "pass", "--how", "did the whole journey").returncode, 2)
        self.assertEqual(cli("record", self.p, "UX-JOURNEY", "pass", "--how", "Booked a visit in Chromium and saw it in the list").returncode, 0)

    def test_save_repair_compare_gate_history(self):
        sd = os.path.join(self.p, ".quality")
        self.assertEqual(cli("audit", self.p, "--save").returncode, 0)
        self.assertEqual(cli("gate", self.p).returncode, 0, "nothing new since the baseline")
        s = open(os.path.join(self.p, "server.js")).read()
        open(os.path.join(self.p, "server.js"), "w").write(s.replace("db.prepare(`SELECT * FROM patients WHERE name LIKE '%${q}%'`).all()", 'db.prepare("SELECT * FROM patients WHERE name LIKE ?").all(q)'))
        cli("audit", self.p, "--save")
        r = cli("compare", os.path.join(sd, "audit.previous.json"), os.path.join(sd, "audit.json"), "--json")
        d = json.loads(r.stdout)
        self.assertEqual([f["rule"] for f in d["fixed"]], ["sql-injection"])
        self.assertEqual((d["new"], r.returncode), ([], 0))
        open(os.path.join(self.p, "run.py"), "w").write("import os\nos.system('ls ' + name)\n")
        g = cli("gate", self.p)
        self.assertEqual(g.returncode, 1)
        self.assertIn("run.py:2", g.stdout)
        self.assertEqual(len(cli("history", self.p).stdout.strip().split("\n")), 2)

    def test_decisions_are_shown_not_hidden(self):
        a = json.loads(cli("audit", self.p, "--json").stdout)
        f = next(x for x in a["findings"] if x["rule"] == "cors-any")
        cli("decide", self.p, f["id"], "false-positive", "--reason", "Public price list only", "--by", "Owner")
        out = os.path.join(self.d, "r.md")
        cli("audit", self.p, "--out", out)
        self.assertIn("Public price list only (Owner", open(out).read())

    def test_policy(self):
        os.makedirs(os.path.join(self.p, ".quality"))
        json.dump({"min_score": 90, "severity": {"sql-injection": "low", "no-ci": "low"}, "not_applicable": {"DB-BACKUP": "demo data only"},
                   "custom": [{"id": "own-brand", "pattern": "SmileCare", "files": "public/*", "severity": "medium", "check": "UX-COPY", "title": "Old brand name"}]}, open(os.path.join(self.p, ".quality", "policy.json"), "w"))
        a = json.loads(cli("audit", self.p, "--json").stdout)
        sev = {f["rule"]: f["severity"] for f in a["findings"]}
        self.assertEqual((sev["sql-injection"], sev["no-ci"], sev["own-brand"]), ("critical", "low", "medium"))
        self.assertNotIn("DB-BACKUP", a["score"]["checks"])
        self.assertIn(["Score is at least 90", "fail"], [g[:2] for g in a["readiness"]["gates"]])
        self.assertTrue(any("tried to lower" in n for n in a["policy_notes"]))

    def test_partial_audits(self):
        a = json.loads(cli("audit", self.p, "--only", "security,database", "--json").stdout)
        self.assertEqual({checks.CHECKS[f["check"]][0] for f in a["findings"]}, {"security", "database"})
        self.assertIsNone(a["score"]["categories"]["visual"]["score"])
        self.assertEqual(cli("audit", self.p, "--only", "secruity").returncode, 2)
        self.assertEqual(cli("audit", self.p, "--only", "security", "--save").returncode, 2)

    def test_changed_files_only(self):
        g = lambda *a: subprocess.run(["git", "-C", self.p, "-c", "user.name=t", "-c", "user.email=t@example.invalid", *a], check=True, capture_output=True)
        g("init", "-q"), g("add", "-A"), g("commit", "-qm", "a")
        open(os.path.join(self.p, "new.py"), "w").write("import os\nos.system('ls ' + name)\n")
        a = json.loads(cli("audit", self.p, "--changed", "HEAD", "--json").stdout)
        self.assertEqual({f["file"] for f in a["findings"]}, {"new.py"})

    def test_browser_results(self):
        page = {"path": "/", "status": 200, "errors": [], "failed": [], "overflow": None, "axe": [], "lcp": 900, "cls": 0.01}
        f = os.path.join(self.d, "b.json")
        for change, prod, want in (({}, True, "pass"), ({"overflow": [{"width": 320}], "errors": ["x"], "axe": [{"id": "label", "impact": "critical"}], "lcp": 5000}, True, "fail"), ({}, False, "pass")):
            json.dump({"url": "http://localhost", "widths": [320], "axe": "4.10", "production": prod, "pages": [page | change]}, open(f, "w"))
            self.assertEqual(cli("record", self.p, "--browser", f).returncode, 0)
            self.assertEqual({k: v["status"] for k, v in self.ev().items()}, {"FE-RUNTIME": want, "A11Y-REFLOW": want, "A11Y-AUTO": want, "PERF-VITALS": want if prod else "not-run"})
        json.dump({"pages": []}, open(f, "w"))
        self.assertEqual(cli("record", self.p, "--browser", f).returncode, 2)


if __name__ == "__main__":
    unittest.main()
