#!/usr/bin/env python3
"""Audit, score and re-check an application. Standard library only.

  quality.py map PATH                     what the application is made of, as Markdown (reads only)
  quality.py audit PATH [--save]          problems, scores, release conditions and plan (reads only without --save)
  quality.py run PATH [--yes]             list the project's own build, test, lint and package checks; run them with --yes
  quality.py record PATH CHECK STATUS --how TEXT [--rating 0-100]     add evidence: pass, fail or not-run
  quality.py record PATH --browser FILE   add the results of browser_check.mjs
  quality.py decide PATH ID false-positive|accepted --reason TEXT --by NAME
  quality.py compare OLD.json NEW.json    what was fixed, what is new, what got worse
  quality.py gate PATH [--baseline FILE]  for a pipeline: exit 1 on a new serious problem or a failed release condition
  quality.py history PATH                 the score over time
  quality.py checks                       every check and how to prove it

Useful options: --only security,backend   --changed main   --json   --out FILE   --state DIR (default PATH/.quality)
Nothing is written into the project except its .quality folder, and only by --save, record, run --yes and decide.
"""
import argparse, datetime, fnmatch, hashlib, json, os, re, shutil, subprocess, sys, urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from engine import checks, detect, report, scan, score

NAMES = {k for k, _, _ in checks.CATEGORIES}


def die(msg):
    print(f"quality.py: {msg}", file=sys.stderr)
    sys.exit(2)


def load(path, default):
    try:
        with open(path, encoding="utf-8") as h:
            return json.load(h)
    except FileNotFoundError:
        return default
    except ValueError as e:
        die(f"{path} is not valid JSON: {e}")


def save(path, data):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as h:
        h.write(data if isinstance(data, str) else json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    os.replace(tmp, path)


def fingerprint(app):
    """Changes when code or configuration changes, not when notes do."""
    h = hashlib.sha256()
    for p in sorted(app.text):
        if not p.endswith((".md", ".example")) and not os.path.basename(p).startswith(".env"):
            h.update(p.encode() + b"\0" + app.text[p].encode("utf-8", "replace") + b"\0")
    return h.hexdigest()[:12]


def state_dir(a):
    return os.path.abspath(a.state or os.path.join(a.path, ".quality"))


def custom(s, policy, notes):
    """The owner's own rules: {"id","pattern","files","severity","check","title","fix"}."""
    for r in policy.get("custom", []):
        if r.get("check") not in checks.CHECKS or r.get("severity") not in checks.SEVERITY:
            die(f"policy.json: custom rule {r.get('id')} needs a known check and severity")
        try:
            rx = re.compile(r["pattern"])
        except (re.error, KeyError) as e:
            die(f"policy.json: custom rule {r.get('id')}: {e}")
        for p, t in s.src.items():
            if fnmatch.fnmatch(p, r.get("files", "*")):
                for m in rx.finditer(t):
                    s._put(r["id"], r["check"], r["severity"], "sure", r.get("title", r["id"]), r.get("why", ""), r.get("fix", "Follow the project's rule"), "project policy", p, s.at(p, m.start()))
        notes.append(f"Own rule applied: {r['id']}")


def audit(path, sd, only=None, changed=None):
    if not os.path.isdir(path):
        die(f"no such folder: {path}")
    policy = load(os.path.join(sd, "policy.json"), {})
    app, notes = detect.App(path), []
    for pat in policy.get("exclude", []):
        gone = [p for p in app.paths if p.startswith(pat.rstrip("*"))]
        app.paths = [p for p in app.paths if p not in gone]
        for p in gone:
            app.text.pop(p, None)
        notes.append(f"Left out by policy: {pat} ({len(gone)} files)")
    model = detect.inspect(app)
    s = scan.Scan(app, model)
    s.run()
    custom(s, policy, notes)
    found = s.found
    for rid, sev in (policy.get("severity") or {}).items():
        hit = [f for f in found if f["rule"] == rid]
        if any(f["severity"] == "critical" for f in hit) and sev != "critical":
            notes.append(f"Ignored: policy tried to lower the critical rule {rid}")
            continue
        for f in hit:
            f["severity"] = sev
        notes.append(f"Severity of {rid} set to {sev} by policy")
    said = {d["id"]: d for d in policy.get("decisions", [])}
    for f in found:
        d = said.get(f["id"])
        if d and d.get("reason"):
            f.update(state=d["state"], reason=f"{d['reason']} ({d.get('by', 'unnamed')}, {d.get('when', '')})")
    notes += [f"{k} does not apply: {v}" for k, v in (policy.get("not_applicable") or {}).items()]
    if only:
        bad = set(only) - NAMES
        if bad:
            die(f"unknown area {', '.join(sorted(bad))}; choose from {', '.join(sorted(NAMES))}")
        found = [f for f in found if checks.CHECKS[f["check"]][0] in only]
    if changed:
        out = detect.git(app.root, "diff", "--name-only", "--relative", changed, "--")
        if out is None:
            die(f"cannot compare with {changed}: not a Git repository, or no such version")
        new = set(out.split("\n")) | set((detect.git(app.root, "ls-files", "--others", "--exclude-standard") or "").split("\n"))
        found = [f for f in found if f["file"] in new]
        notes.append(f"Only files changed since {changed} are listed")
    code = fingerprint(app)
    evidence = load(os.path.join(sd, "evidence.json"), {})
    sc = score.score(model, found, evidence, policy, code)
    if only:
        for k in sc["categories"]:
            if k not in only:
                sc["categories"][k].update(score=None, proven=None, cap="")
    head = (detect.git(app.root, "rev-parse", "--short", "HEAD") or "").strip()
    scope = sorted(only) if only else ([f"files changed since {changed}"] if changed else [])
    if scope:
        live = [c for c in sc["categories"].values() if c["score"] is not None]
        sc["overall"] = sc["before_limits"] = round(sum(c["score"] * c["weight"] for c in live) / max(1, sum(c["weight"] for c in live)))
        sc["limit"] = ""
    return {"tool": 1, "name": os.path.basename(app.root) or app.root, "when": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), "code": code, "commit": head, "scope": scope, "model": model, "findings": found,
            "score": sc, "readiness": score.readiness(model, found, sc, policy), "plan": score.plan(found), "policy_notes": notes}


def summary(a):
    s, r = a["score"], a["readiness"]
    live = [f for f in a["findings"] if f.get("state") != "false-positive"]
    print(f"{a['name']}: {a['model']['kind']}, {a['model']['shape']}\n" + (f"Partial audit: {', '.join(a['scope'])}\n" if a["scope"] else "") + f"Release: {r['verdict']}   Score: {s['overall']}/100" + (f" (held down: {s['limit']})" if s["limit"] else ""))
    print("  " + "  ".join(f"{c['name']} {c['score']}" for c in s["categories"].values() if c["score"] is not None))
    for p in a["plan"]:
        print(f"\n{p['phase']}")
        for t in p["tasks"][:14]:
            print(f"  {t['severity']:8} {t['rule']}: {t['title']} ({t['count']}{'' if t['sure'] == 'sure' else ', ' + t['sure']}){'  ASK FIRST' if t['approval'] else ''}\n           {', '.join(t['where'][:3])}")
        if len(p["tasks"]) > 14:
            print(f"  ... {len(p['tasks']) - 14} more kinds (use --out report.md)")
    todo = [k for k, c in s["checks"].items() if c["status"] in {"unproven", "stale"}]
    print(f"\n{len(live)} findings. Read each place before changing it. Not proven yet: {', '.join(todo) or 'nothing'}")


def record(sd, app, cid, status, how, rating=None, note=""):
    if cid not in checks.CHECKS:
        die(f"unknown check {cid}; run: quality.py checks")
    if status not in {"pass", "fail", "not-run"}:
        die("status must be pass, fail or not-run")
    if len((how or "").strip()) < 12:
        die("--how must say what was done and what was seen, for example: \"npm test: 41 passed\"")
    if rating is not None and not 0 <= rating <= 100:
        die("--rating must be 0 to 100")
    path = os.path.join(sd, "evidence.json")
    ev = load(path, {})
    ev[cid] = {"status": status, "how": scan.mask(how.strip()), "note": note, "when": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "code": fingerprint(app), **({"rating": rating} if rating is not None else {})}
    save(path, ev)
    print(f"{cid}: {status}. {scan.mask(how.strip())}")


NEVER = re.compile(r"\b(?:deploy|publish|release|migrat\w*|push|drop|reset|seed|destroy|rm\s+-|prisma\s+db|supabase\s+db|terraform|kubectl|vercel|netlify|wrangler|firebase|eas)\b", re.I)


def commands(app):
    """(check, label, argv). Only commands the project already defines, plus read-only package checks."""
    out, skipped = [], []
    j = app.json("package.json")
    if j:
        pm = "pnpm" if "pnpm-lock.yaml" in app.paths else "yarn" if "yarn.lock" in app.paths else "bun" if any(p.startswith("bun.lock") for p in app.paths) else "npm"
        sc = j.get("scripts") or {}
        for cid, keys in (("FE-BUILD", ("build",)), ("TEST-PASS", ("test:unit", "test:ci", "test")), ("MNT-TYPES", ("typecheck", "type-check", "check", "lint")), ("TEST-E2E", ("test:e2e", "e2e"))):
            k = next((k for k in keys if k in sc), None)
            if k and NEVER.search(str(sc[k]) + " " + str(sc.get("pre" + k, "")) + " " + str(sc.get("post" + k, ""))):
                skipped.append((k, f"its command may change something outside the code: {sc[k]}"))
            elif k and "no test specified" not in str(sc[k]):
                out.append((cid, f"{pm} run {k}", [pm, "run", k]))
        if pm == "npm" and "package-lock.json" in app.paths:
            out.append(("SEC-DEPS", "npm audit", ["npm", "audit", "--json", "--omit=dev"]))
        elif pm == "pnpm":
            out.append(("SEC-DEPS", "pnpm audit", ["pnpm", "audit", "--json", "--prod"]))
    has = lambda rx: any(re.search(rx, p) for p in app.paths)
    if has(r"(^|/)test_\w+\.py$|_test\.py$"):
        out.append(("TEST-PASS", "pytest", [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider"]))
    if has(r"(^|/)requirements\.txt$|pyproject\.toml$") and shutil.which("pip-audit"):
        out.append(("SEC-DEPS", "pip-audit", ["pip-audit", "-r", "requirements.txt"]))
    if "go.mod" in app.paths:
        out += [("TEST-PASS", "go test", ["go", "test", "./..."]), ("MNT-TYPES", "go vet", ["go", "vet", "./..."])]
    if "Cargo.toml" in app.paths:
        out.append(("TEST-PASS", "cargo test", ["cargo", "test"]))
    if "artisan" in app.paths:
        out.append(("TEST-PASS", "artisan test", ["php", "artisan", "test"]))
    elif has(r"^spec/.*_spec\.rb$"):
        out.append(("TEST-PASS", "rspec", ["bundle", "exec", "rspec"]))
    if "pom.xml" in app.paths:
        out.append(("TEST-PASS", "maven test", ["mvn", "-q", "test"]))
    return out, skipped


def live_database(app):
    """Settings files that point at a database which is not on this machine."""
    for p, t in app.text.items():
        if os.path.basename(p).startswith(".env") and "example" not in p:
            for m in re.finditer(r"(?m)^\s*(?:export\s+)?([A-Z0-9_]*(?:DATABASE|DB|POSTGRES|MYSQL|MONGO|REDIS|SUPABASE)[A-Z0-9_]*(?:URL|URI|HOST|DSN))\s*=\s*['\"]?([^\s'\"]+)", t):
                host = urllib.parse.urlsplit(m[2] if "://" in m[2] else "x://" + m[2]).hostname or ""
                if host and host not in {"localhost", "127.0.0.1", "::1", "db", "postgres", "mysql", "mongo", "redis"} and not re.search(r"example|your[-_]", host):
                    return f"{m[1]} in {p}"
    return None


def run(a, app, sd):
    todo, skipped = commands(app)
    for k, why in skipped:
        print(f"will not run  {k}: {why}")
    if not todo:
        print("No build, test or package check is defined in this project. That itself is worth reporting.")
        return 0
    if not a.yes:
        print("These commands belong to the project and run its code on this machine:")
        for cid, name, _ in todo:
            print(f"  {name:22} proves {cid}")
        print("Read them first, then repeat with --yes.")
        return 0
    live = live_database(app)
    if live and not a.data_safe:
        die(f"{live} points at a database on another machine. Tests and builds could change real data. Point it at a test database, or confirm with --data-safe.")
    # Keep this machine's own credentials away from the project's code.
    keep = re.compile(r"^(PATH|HOME|USER|LANG|LC_\w+|TMPDIR|TERM|SHELL|SystemRoot|APPDATA|LOCALAPPDATA|USERPROFILE|NODE_PATH|NODE_EXTRA_CA_CERTS|SSL_CERT_FILE|REQUESTS_CA_BUNDLE|PLAYWRIGHT_\w+|(?:https?|no|all)_proxy|npm_config_\w+|GOPATH|GOROOT|GOCACHE|CARGO_HOME|JAVA_HOME|VIRTUAL_ENV)$", re.I)
    env = {k: v for k, v in os.environ.items() if keep.match(k)} | {"CI": "1"}
    worst = 0
    for cid, name, argv in todo:
        if not shutil.which(argv[0]):
            record(sd, app, cid, "not-run", f"{name}: {argv[0]} is not installed here")
            continue
        print(f"\n$ {' '.join(argv)}", flush=True)
        try:
            r = subprocess.run(argv, cwd=app.root, env=env, capture_output=True, text=True, errors="replace", timeout=a.timeout, stdin=subprocess.DEVNULL)
        except subprocess.TimeoutExpired:
            record(sd, app, cid, "not-run", f"{name}: stopped after {a.timeout} seconds without finishing")
            continue
        text = re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", r.stdout + "\n" + r.stderr).strip()
        tail = [l.strip() for l in text.split("\n") if l.strip()][-14:]
        if cid == "SEC-DEPS" and "--json" in argv:
            try:
                j = json.loads(r.stdout)
                v = j["metadata"]["vulnerabilities"]
            except (ValueError, KeyError, TypeError):
                record(sd, app, cid, "not-run", f"{name}: no answer from the package registry")
                continue
            bad = v.get("high", 0) + v.get("critical", 0)
            record(sd, app, cid, "fail" if bad else "pass", f"{name}: critical {v.get('critical', 0)}, high {v.get('high', 0)}, moderate {v.get('moderate', 0)}, low {v.get('low', 0)}")
            worst |= bool(bad)
            continue
        print(scan.mask("\n".join("  " + l for l in tail)))
        if cid.startswith("TEST") and re.search(r"no tests? (?:files? )?(?:found|ran|were found)|\b0 (?:tests|passing)\b|\[no test files\]\s*$|collected 0 items", text, re.I) and not re.search(r"[1-9]\d* (?:passed|passing|tests)", text):
            record(sd, app, cid, "not-run", f"{name}: finished, but no test was executed")
            continue
        # A listed package that is absent says something about this machine, not about the project.
        listed = set().union(*[set(d) for d in detect.manifests(app).values()] or [set()])
        absent = {m for m in re.findall(r"Cannot find (?:module|package) '((?:@[\w.-]+/)?[\w.-]+)", text) if m in listed}
        if r.returncode and (absent or re.search(r"No module named pytest|(?:sh|bash): \S*:? ?(?:\d+: )?[\w-]+: (?:command )?not found", text)):
            record(sd, app, cid, "not-run", f"{name}: packages are not installed here" + (f" ({', '.join(sorted(absent))})" if absent else ""))
            continue
        count = re.findall(r"(?:Tests?:?\s+[^\n]*\d+ passed[^\n]*|\d+ passed[^\n]*|# pass \d+|# fail [1-9]\d*|\d+ passing|\d+ failing)", text)
        record(sd, app, cid, "pass" if r.returncode == 0 else "fail", f"{name}: exit code {r.returncode}" + (f"; {'; '.join(c.strip() for c in count[-2:])}" if count else ""))
        worst |= bool(r.returncode)
    return worst


def browser(sd, app, path):
    b = load(path, None)
    if not b or "pages" not in b:
        die(f"{path} is not a browser_check result")
    pages = b["pages"]
    if not pages:
        die("the browser opened no page, so nothing can be recorded")
    n, bad = len(pages), lambda key: [p["path"] for p in pages if p.get(key)]
    err = [p["path"] for p in pages if p["errors"] or p["failed"] or p["status"] >= 400]
    say = lambda xs: ", ".join(xs[:5])
    record(sd, app, "FE-RUNTIME", "fail" if err else "pass", f"Browser opened {n} pages at {b['url']}: " + (f"errors on {say(err)}" if err else "no console error or failed request"))
    wide = bad("overflow")
    record(sd, app, "A11Y-REFLOW", "fail" if wide else "pass", f"Browser at widths {', '.join(map(str, b['widths']))}: " + (f"scrolls sideways on {say(wide)}" if wide else "no sideways scrolling"))
    if b.get("axe"):
        ser = {v["id"] for p in pages for v in p["axe"] if v["impact"] in {"serious", "critical"}}
        record(sd, app, "A11Y-AUTO", "fail" if ser else "pass", f"axe {b['axe']} on {n} pages: " + (f"serious failures: {', '.join(sorted(ser)[:8])}" if ser else "no serious failure"), note="automatic checks see only part of accessibility")
    else:
        record(sd, app, "A11Y-AUTO", "not-run", "axe-core was not available to the browser check")
    if b.get("production"):
        lcp, cls = max(p["lcp"] or 0 for p in pages), max(p["cls"] or 0 for p in pages)
        record(sd, app, "PERF-VITALS", "pass" if lcp <= 2500 and cls <= 0.1 else "fail", f"Lab measurement on this machine, slowest page: LCP {lcp} ms, CLS {cls}", note="real visitors on phones will be slower")
    else:
        record(sd, app, "PERF-VITALS", "not-run", "measured on a development server, which says nothing about real speed")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    def cmd(name, *extra):
        p = sub.add_parser(name)
        p.add_argument("path")
        p.add_argument("--state")
        for x in extra:
            p.add_argument(x[0], **x[1])
        return p
    js, out, only, ch = ("--json", {"action": "store_true"}), ("--out", {}), ("--only", {}), ("--changed", {})
    cmd("map", js, out)
    cmd("audit", js, out, only, ch, ("--save", {"action": "store_true"}), ("--before", {}))
    cmd("run", ("--yes", {"action": "store_true"}), ("--data-safe", {"action": "store_true"}), ("--timeout", {"type": int, "default": 600}))
    cmd("record", ("check", {"nargs": "?"}), ("status", {"nargs": "?"}), ("--how", {"default": ""}), ("--rating", {"type": int}), ("--browser", {}))
    cmd("decide", ("id", {}), ("state_", {"metavar": "false-positive|accepted", "choices": ["false-positive", "accepted"]}), ("--reason", {"required": True}), ("--by", {"required": True}))
    cmd("gate", ("--baseline", {}), ch)
    cmd("history")
    c = sub.add_parser("compare")
    c.add_argument("old"), c.add_argument("new"), c.add_argument("--json", action="store_true")
    sub.add_parser("checks")
    a = ap.parse_args()
    if a.cmd == "checks":
        for k, c in checks.CHECKS.items():
            print(f"{k:17} {c[0]:15} {c[4]}\n{'':17} proof: {c[5]}")
        return 0
    if a.cmd == "compare":
        o, n = load(a.old, None), load(a.new, None)
        if not o or not n:
            die("both files must be results of: audit --save, or audit --json --out FILE")
        d = score.compare(o, n)
        print(json.dumps(d, indent=1, ensure_ascii=False) if a.json else "\n".join(report.delta(d)))
        return 1 if any(f["severity"] in {"critical", "high"} for f in d["new"]) or d["failing"] else 0
    if not os.path.isdir(a.path):
        die(f"no such folder: {a.path}")
    sd = state_dir(a)
    put = lambda text: (save(a.out, text), print(f"wrote {a.out}")) if a.out else print(text)
    if a.cmd == "map":
        m = detect.inspect(detect.App(a.path))
        put(json.dumps(m, indent=1, ensure_ascii=False) if a.json else detect.markdown(m))
    elif a.cmd == "audit":
        r = audit(a.path, sd, set(a.only.split(",")) if a.only else None, a.changed)
        old = load(a.before, None) if a.before else None
        if a.before and not old:
            die(f"cannot read {a.before}")
        if a.save:
            if a.only or a.changed:
                die("--save keeps full audits only, so that results over time can be compared")
            last = os.path.join(sd, "audit.json")
            if os.path.exists(last):
                shutil.copy(last, os.path.join(sd, "audit.previous.json"))
            save(last, r)
            with open(os.path.join(sd, "history.jsonl"), "a", encoding="utf-8") as h:
                h.write(json.dumps({"when": r["when"], "code": r["code"], "commit": r["commit"], "score": r["score"]["overall"], "verdict": r["readiness"]["verdict"], "categories": {k: c["score"] for k, c in r["score"]["categories"].items()},
                                    "open": {s: sum(f["severity"] == s and f.get("state") != "false-positive" for f in r["findings"]) for s in checks.SEVERITY}}) + "\n")
        if a.json:
            put(json.dumps(r, indent=1, ensure_ascii=False))
        elif a.out:
            put(report.full(r, score.compare(old, r) if old else None))
        else:
            summary(r)
    elif a.cmd == "run":
        return run(a, detect.App(a.path), sd)
    elif a.cmd == "record":
        app = detect.App(a.path)
        if a.browser:
            browser(sd, app, a.browser)
        else:
            record(sd, app, a.check, a.status, a.how, a.rating)
    elif a.cmd == "decide":
        r = audit(a.path, sd)
        f = next((f for f in r["findings"] if f["id"] == a.id), None)
        if not f:
            die(f"no finding with id {a.id} in the present code")
        if f["severity"] == "critical" and a.state_ == "accepted":
            print("Note: an accepted critical problem still counts, and still blocks release.")
        path = os.path.join(sd, "policy.json")
        pol = load(path, {})
        pol["decisions"] = [d for d in pol.get("decisions", []) if d["id"] != a.id] + [{"id": a.id, "state": a.state_, "reason": a.reason, "by": a.by, "when": datetime.date.today().isoformat(), "what": f"{f['rule']} {f['file']}"}]
        save(path, pol)
        print(f"{a.id} {f['title']} at {report.where(f)}: {a.state_}")
    elif a.cmd == "gate":
        r = audit(a.path, sd, None, a.changed)
        base = load(a.baseline or os.path.join(sd, "audit.json"), None)
        bad = [f for f in r["findings"] if f["severity"] in {"critical", "high"} and f["confidence"] != "look" and not f.get("state")]
        if base:
            old = {f["id"] for f in base["findings"]}
            bad = [f for f in bad if f["id"] not in old]
        failed = [g for g in r["readiness"]["gates"] if g[1] == "fail"] if not base else []
        for f in bad:
            print(f"{f['severity']:8} {report.where(f)}  {f['title']}  [{f['id']}]")
        for g in failed:
            print(f"failed   {g[0]}  {g[2]}")
        print(f"{'New serious problems' if base else 'Serious problems'}: {len(bad)}. Score {r['score']['overall']}. Release: {r['readiness']['verdict']}.")
        return 1 if bad or failed else 0
    elif a.cmd == "history":
        try:
            rows = [json.loads(l) for l in open(os.path.join(sd, "history.jsonl"), encoding="utf-8")]
        except FileNotFoundError:
            die("no history yet; run: quality.py audit PATH --save")
        for h in rows:
            print(f"{h['when']}  {h['commit'] or h['code']:12}  score {h['score']:3}  {h['verdict']:26} critical {h['open']['critical']}  high {h['open']['high']}  medium {h['open']['medium']}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except BrokenPipeError:
        os._exit(0)
