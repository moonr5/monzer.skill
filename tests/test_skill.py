"""The skill as a whole: structure, routing, and everything it could do before the quality engine."""
import json, os, re, shutil, subprocess, sys, tempfile, unittest, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKILL = os.path.join(ROOT, "monzer-skill")


def read(*p):
    with open(os.path.join(SKILL, *p), encoding="utf-8") as h:
        return h.read()


def script(name, *args):
    return subprocess.run([sys.executable, os.path.join(SKILL, "scripts", name), *args], capture_output=True, text=True, timeout=110)


class Structure(unittest.TestCase):
    def test_metadata(self):
        head = re.match(r"---\nname: ([a-z0-9-]+)\ndescription: (.+)\n---\n", read("SKILL.md"))
        self.assertTrue(head)
        self.assertEqual(head[1], "monzer-skill")
        self.assertLessEqual(len(head[2]), 1024)
        self.assertNotRegex(head[2], r"[<>]")

    def test_main_file_stays_light(self):
        self.assertLess(len(read("SKILL.md").split()), 2700)

    def test_every_link_leads_somewhere(self):
        for d in (".", "references", "templates"):
            for f in os.listdir(os.path.join(SKILL, d)):
                if f.endswith(".md"):
                    for link in re.findall(r"\]\((?!https?:|#)([^)#\s]+)", read(d, f)):
                        self.assertTrue(os.path.exists(os.path.join(SKILL, d, link)), f"{d}/{f} -> {link}")

    def test_every_command_in_the_text_exists(self):
        text = read("SKILL.md") + "".join(read("references", f) for f in os.listdir(os.path.join(SKILL, "references")) if f.endswith(".md"))
        for name in set(re.findall(r"scripts/([\w.]+\.(?:py|mjs))", text)):
            self.assertTrue(os.path.exists(os.path.join(SKILL, "scripts", name)), name)
        known = subprocess.run([sys.executable, os.path.join(SKILL, "scripts", "quality.py"), "--help"], capture_output=True, text=True).stdout
        for word in set(re.findall(r"quality\.py (\w+)", text)):
            self.assertIn(f"quality.py {word}", known)

    def test_every_check_named_in_the_text_exists(self):
        sys.path.insert(0, os.path.join(SKILL, "scripts"))
        sys.dont_write_bytecode = True
        from engine import checks, rules
        text = read("references", "18-improve-an-app.md") + read("references", "19-stacks.md") + read("references", "20-repairs.md")
        for c in set(re.findall(r"`((?:VIS|UX|A11Y|FE|BE|DB|SEC|PERF|TEST|OPS|REL|MNT)-[A-Z]{2,})`", text)):
            self.assertIn(c, checks.CHECKS)
        for r in set(re.findall(r"\*\*`([a-z-]+)`", read("references", "20-repairs.md"))):
            self.assertIn(r, rules.RULES)

    def test_package_is_the_same_as_the_folder(self):
        with zipfile.ZipFile(os.path.join(ROOT, "monzer.skill")) as z:
            packed = {n: z.read(n) for n in z.namelist()}
        real = {}
        for d, dirs, fs in os.walk(SKILL):
            dirs[:] = [x for x in dirs if x != "__pycache__"]
            for f in fs:
                p = os.path.join(d, f)
                with open(p, "rb") as h:
                    real[os.path.relpath(p, ROOT).replace(os.sep, "/")] = h.read()
        self.assertEqual(set(packed), set(real))
        self.assertFalse([n for n in real if packed[n] != real[n]])


class Routing(unittest.TestCase):
    """The words people use must be in the description, and every kind of request must have a way in."""

    def test_requests_reach_the_skill(self):
        d = re.search(r"description: (.+)", read("SKILL.md"))[1].lower()
        for words in ("production-ready", "make it professional", "audit", "security", "performance", "lovable", "bolt", "replit", "v0", "cursor", "dashboard", "arabic", "polish"):
            self.assertIn(words, d)

    def test_every_mode_has_a_path(self):
        t = read("references", "18-improve-an-app.md").lower()
        for mode in ("full audit", "complete transformation", "front end only", "back end only", "security audit", "performance", "design refinement", "bug fixing", "production readiness", "monitoring"):
            self.assertIn(mode, t)
        for step in ("discover", "map", "audit", "score", "prioritise", "plan", "approve", "implement", "test", "inspect", "refine", "verify", "report"):
            self.assertRegex(t, rf"\*\*{step}")

    def test_a_messy_screen_has_a_path(self):
        self.assertIn("messy", re.search(r"description: (.+)", read("SKILL.md"))[1])
        for f in ("SKILL.md", os.path.join("references", "18-improve-an-app.md")):
            self.assertIn("21-declutter.md", read(f))
        t = read("references", "21-declutter.md")
        for n in range(4, 10):  # every fix in the table has its rule
            self.assertRegex(t, rf"\| DCL-0{n} \|")
            self.assertRegex(t, rf"(?m)^- \*\*DCL-0{n}\*\*")

    def test_new_work_still_uses_the_old_path(self):
        t = read("SKILL.md")
        for part in ("### 1. Understand", "### 3. Set the contract", "### 5. Complete the job, then cut", "### 6. Verify", "18-improve-an-app.md"):
            self.assertIn(part, t)


class Ready(unittest.TestCase):
    """The set-up the instructions describe must work when someone follows it."""

    def test_policy_example_and_pipeline_files(self):
        d = os.path.join(tempfile.mkdtemp(prefix="mz-"), "app")
        shutil.copytree(os.path.join(ROOT, "tests", "fixtures", "clinic-after"), d)
        t = os.path.join(d, "tools", "quality")
        os.makedirs(t)
        for f in ("quality.py", "audit_ui.py"):
            shutil.copy(os.path.join(SKILL, "scripts", f), t)
        shutil.copytree(os.path.join(SKILL, "scripts", "engine"), os.path.join(t, "engine"), ignore=shutil.ignore_patterns("__pycache__"))
        os.makedirs(os.path.join(d, ".quality"))
        policy = re.search(r"```json\n(.+?)```", read("references", "18-improve-an-app.md"), re.S)[1]
        with open(os.path.join(d, ".quality", "policy.json"), "w") as h:
            h.write(policy)
        q = lambda *a: subprocess.run([sys.executable, os.path.join(t, "quality.py"), *a], capture_output=True, text=True, cwd=d, timeout=60)
        first = q("audit", ".", "--save")
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertNotIn("tools/quality", first.stdout, "the tool must not report itself")
        gate = ["gate", ".", "--baseline", ".quality/audit.json"]
        self.assertEqual(q(*gate).returncode, 0)
        with open(os.path.join(d, "lib", "bad.js"), "w") as h:
            h.write('import { db } from "./db.js";\nexport const find = (req) => db.query(`SELECT * FROM users WHERE name = \'${req.query.name}\'`);\n')
        worse = q(*gate)
        self.assertEqual(worse.returncode, 1, worse.stdout)
        self.assertIn("lib/bad.js", worse.stdout)


class StillWorks(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node is not installed")
    def test_kit(self):
        r = subprocess.run(["node", "--test", *[os.path.join(SKILL, "kit", f) for f in os.listdir(os.path.join(SKILL, "kit")) if ".test." in f]], capture_output=True, text=True, timeout=110, cwd=SKILL)
        self.assertEqual(r.returncode, 0, r.stdout[-800:])
        self.assertNotIn("# pass 0", r.stdout)

    def test_rule_files(self):
        r = script("rule.py", "check")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("LOG-47", script("rule.py", "LOG-47").stdout)

    def test_ledger(self):
        f = os.path.join(tempfile.mkdtemp(prefix="mz-"), "a.tsv")
        self.assertEqual(script("ledger.py", "new", "01", "--out", f).returncode, 0)
        self.assertNotEqual(script("ledger.py", "check", f).returncode, 0, "unanswered rules must not pass")

    def test_interface_scanner(self):
        d = os.path.join(ROOT, "tests", "fixtures", "clinic-before", "public")
        self.assertEqual(script("audit_ui.py", d, "--strict").returncode, 1)
        self.assertIn("A11Y-12", {f["rule"] for f in json.loads(script("audit_ui.py", d, "--json").stdout)["findings"]})

    def test_collections(self):
        self.assertIn("0", script("library.py", "search", "postgres").stdout)
        self.assertRegex(script("rules.py", "search", "bucket", "public").stdout, r"R\d{5}")


class Collections(unittest.TestCase):
    def test_library(self):
        self.assertEqual(script("library.py", "check").returncode, 0)

    def test_rules(self):
        self.assertEqual(script("rules.py", "check").returncode, 0)


if __name__ == "__main__":
    unittest.main()
