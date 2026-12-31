"""Turn findings and evidence into scores, a readiness verdict and a plan. Nothing here is guessed: what was not proven earns little."""
from .checks import CATEGORIES, CHECKS, SEVERITY, applies

WORST = {"critical": 0.0, "high": 0.2, "medium": 0.5, "low": 0.8}
SCANNED, DOUBT = 0.6, 0.4  # files were read and looked fine / something needs a person to look
MACHINE = {"FE-BUILD", "TEST-PASS", "TEST-E2E", "FE-RUNTIME", "A11Y-AUTO", "A11Y-REFLOW", "PERF-VITALS", "SEC-DEPS"}

# Repairs that change data, money, access or things outside the code: ask the owner first.
APPROVAL = {"secret-in-code": "a key must be replaced at the provider", "secret-file-tracked": "keys must be replaced; cleaning Git history rewrites it for everyone", "secret-public-env": "a key must be replaced", "secret-admin-in-browser": "a key must be replaced",
            "ai-key-in-browser": "a key must be replaced", "supabase-no-rls": "changes who can reach the data", "supabase-open-policy": "changes who can reach the data", "firebase-open-rules": "changes who can reach the data", "password-weak-hash": "changes stored passwords",
            "login-fake": "changes how people sign in", "token-in-storage": "signs people out", "jwt-unverified": "may sign people out", "fake-payment": "needs a payment account", "money-float": "converts stored amounts", "migration-destructive": "removes data", "write-all-rows": "changes data",
            "schema-autosync": "changes how the database is updated", "no-migrations": "touches the database", "table-no-key": "touches the database", "memory-store": "needs a database", "serverless-sqlite": "needs a hosted database", "browser-database": "moves people's data",
            "no-error-tracking": "may need an outside service", "infra-open": "changes live systems", "ui-libraries": "a wide change"}
PHASES = [("Stop harm", lambda f: f["severity"] == "critical"), ("Make it true and safe", lambda f: f["severity"] == "high" and CHECKS[f["check"]][0] in {"security", "backend", "database"}),
          ("Make it work everywhere", lambda f: f["severity"] == "high"), ("Make it dependable", lambda f: f["severity"] == "medium" and CHECKS[f["check"]][0] not in {"visual", "ux", "accessibility", "frontend", "performance"}),
          ("Make it good to use", lambda f: f["severity"] == "medium"), ("Tidy up", lambda f: True)]


def score(model, findings, evidence, policy=None, now=None):
    """evidence: {check: {status: pass|fail|not-run, rating, how, code}}. now: fingerprint of today's code."""
    policy = policy or {}
    na = policy.get("not_applicable") or {}
    live = [f for f in findings if f.get("state") != "false-positive"]
    rows, cats = {}, {}
    for cid, (cat, weight, scans, _, claim, prove) in CHECKS.items():
        if not applies(cid, model) or cid in na:
            continue
        fs = [f for f in live if f["check"] == cid]
        solid = [f for f in fs if f["confidence"] != "look"]
        ev = evidence.get(cid) or {}
        st = ev.get("status")
        stale = bool(st in {"pass", "fail"} and now and ev.get("code") and ev["code"] != now)
        worst = min(solid, key=lambda f: SEVERITY.index(f["severity"]), default=None)
        if st == "fail" and not stale:
            v, status = 0.0, "failed"
        elif worst:
            many = sum(1 for f in solid if f["severity"] == worst["severity"]) - 1
            v, status = max(0.0, WORST[worst["severity"]] - min(0.3, 0.03 * many)), "problems"
            if st == "pass" and not stale and worst["severity"] == "low":
                v = max(v, 0.9 * ev.get("rating", 100) / 100)
        elif st == "pass" and not stale:
            v, status = ev.get("rating", 100) / 100, "proven"
        elif st == "pass" and cid not in MACHINE:
            v, status = SCANNED * ev.get("rating", 100) / 100, "stale"
        elif scans:
            v, status = (DOUBT if fs else SCANNED), ("needs a look" if fs else "read only")
        else:
            v, status = 0.0, "stale" if stale else "unproven"
        rows[cid] = {"category": cat, "weight": weight, "value": round(v, 3), "status": status, "claim": claim, "prove": prove, "findings": len(fs), "evidence": ev.get("how", ""), "note": ev.get("note", "")}
    total = weight_sum = 0
    for key, name, weight in CATEGORIES:
        mine = {k: r for k, r in rows.items() if r["category"] == key}
        if not mine:
            cats[key] = {"name": name, "score": None, "proven": None, "cap": ""}
            continue
        w = sum(r["weight"] for r in mine.values())
        s = 100 * sum(r["weight"] * r["value"] for r in mine.values()) / w
        sev = {f["severity"] for f in live if CHECKS[f["check"]][0] == key and f["confidence"] != "look"}
        cap, why = (25, "an open critical problem") if "critical" in sev else (60, "an open serious problem") if "high" in sev else (100, "")
        hidden = why if s > cap else ""
        s = min(s, cap)
        cats[key] = {"name": name, "score": round(s), "proven": round(100 * sum(r["weight"] for r in mine.values() if r["status"] in {"proven", "failed", "problems"}) / w), "cap": hidden, "weight": weight}
        total, weight_sum = total + s * weight, weight_sum + weight
    overall = total / weight_sum if weight_sum else 0
    limits = []
    solid = [f for f in live if f["confidence"] != "look"]
    if any(f["severity"] == "critical" for f in solid):
        limits.append((40, "a critical problem is open"))
    if any(f["severity"] == "high" and CHECKS[f["check"]][0] == "security" for f in solid):
        limits.append((65, "a serious security problem is open"))
    if rows.get("UX-JOURNEY", {}).get("status") == "failed":
        limits.append((45, "a main journey does not work"))
    elif rows.get("UX-JOURNEY", {}).get("status") in {"unproven", "stale"}:
        limits.append((75, "the main journey has not been tried on this version"))
    cap = min(limits, default=(100, ""))
    return {"overall": round(min(overall, cap[0])), "before_limits": round(overall), "limit": cap[1] if overall > cap[0] else "", "categories": cats, "checks": rows}


def readiness(model, findings, scored, policy=None):
    """Whether it may go live. Kept apart from the score on purpose: a high score cannot buy a pass."""
    rows, live = scored["checks"], [f for f in findings if f.get("state") != "false-positive" and f["confidence"] != "look"]
    crit = [f for f in live if f["severity"] == "critical"]
    high = [f for f in live if f["severity"] == "high" and CHECKS[f["check"]][0] in {"security", "backend", "database", "infrastructure"}]
    open_high = [f for f in high if f.get("state") != "accepted"]
    gates = [("No critical problem is open", "fail" if crit else "pass", f"{len(crit)} open" if crit else ""),
             ("No serious problem in security, data or delivery", "fail" if open_high else "accepted" if high else "pass", f"{len(open_high) or len(high)} {'open' if open_high else 'accepted by the owner'}" if high else "")]
    need = [("UX-JOURNEY", "The main journeys work in a real browser"), ("FE-BUILD", "The production build succeeds"), ("FE-RUNTIME", "Pages open without errors"), ("TEST-PASS", "The automated tests pass"),
            ("SEC-ACCESS", "One person cannot reach another person's records (tried, not assumed)"), ("SEC-DEPS", "No known serious hole in packages"), ("A11Y-AUTO", "No serious automated accessibility failure"),
            ("DB-BACKUP", "Backups exist and a restore was tried"), ("OPS-ROLLBACK", "A bad release can be undone"), ("REL-MONITOR", "Someone is told when it breaks")]
    need += [(c, CHECKS[c][4]) for c in (policy or {}).get("require", []) if c in CHECKS and c not in dict(need)]
    for cid, text in need:
        r = rows.get(cid)
        if r:
            state = {"proven": "pass", "failed": "fail"}.get(r["status"], "unproven")
            if r["status"] == "problems":
                state = "fail" if any(f["check"] == cid and f["severity"] in {"critical", "high"} for f in live) else "pass" if r["evidence"] else "unproven"
            gates.append((text, state, r["evidence"] if state in {"pass", "fail"} else {"stale": "the code changed since it was tried"}.get(r["status"], "how to prove it: " + r["prove"])))
    low = (policy or {}).get("min_score")
    if low is not None:
        gates.append((f"Score is at least {low}", "pass" if scored["overall"] >= low else "fail", str(scored["overall"])))
    states = {g[1] for g in gates}
    verdict = "NOT READY" if "fail" in states else "NOT PROVEN" if "unproven" in states else "READY WITH ACCEPTED RISKS" if "accepted" in states else "READY"
    return {"verdict": verdict, "gates": [list(g) for g in gates]}


def plan(findings):
    """Groups of the same repair, in the order they should be done."""
    left, out = [f for f in findings if f.get("state") not in {"false-positive", "accepted"}], []
    for name, test in PHASES:
        now, left = [f for f in left if test(f)], [f for f in left if not test(f)]
        groups = {}
        for f in now:
            groups.setdefault((SEVERITY.index(f["severity"]), f["rule"]), []).append(f)
        if groups:
            out.append({"phase": name, "tasks": [{"rule": r, "title": g[0]["title"], "severity": g[0]["severity"], "count": len(g), "fix": g[0]["fix"], "approval": APPROVAL.get(r, ""), "sure": g[0]["confidence"], "where": [f"{x['file']}{':' + str(x['line']) if x['line'] else ''}" for x in g[:6]], "ids": [x["id"] for x in g]}
                                                 for (_, r), g in sorted(groups.items(), key=lambda kv: (kv[0][0], -len(kv[1])))]})
    return out


def compare(old, new):
    # What only needs a look is not a problem yet, so it is neither "fixed" nor "new".
    a, b = ({f["id"]: f for f in x["findings"] if f.get("state") != "false-positive" and f["confidence"] != "look"} for x in (old, new))
    hidden = {f["id"] for f in new["findings"] if f.get("state") == "false-positive"}
    cats = {k: [old["score"]["categories"].get(k, {}).get("score"), v["score"]] for k, v in new["score"]["categories"].items()}
    lost = [k for k, r in new["score"]["checks"].items() if r["status"] == "failed" and old["score"]["checks"].get(k, {}).get("status") != "failed"]
    return {"score": [old["score"]["overall"], new["score"]["overall"]], "verdict": [old["readiness"]["verdict"], new["readiness"]["verdict"]], "categories": cats, "fixed": [a[i] for i in a if i not in b and i not in hidden], "dismissed": [a[i] for i in a if i in hidden],
            "new": [b[i] for i in b if i not in a], "remaining": [b[i] for i in b if i in a], "failing": lost}
