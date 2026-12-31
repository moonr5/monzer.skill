"""Plain-language reports. The first page is for the owner, the rest is for whoever does the work."""
from .checks import CATEGORIES, CHECKS

LABEL = {"critical": "Critical", "high": "Serious", "medium": "Moderate", "low": "Minor"}
SURE = {"sure": "", "likely": "likely", "look": "needs a look"}
VERDICT = {"READY": "Every release condition was proven on this version of the code.", "READY WITH ACCEPTED RISKS": "The conditions are met, apart from risks the owner has accepted.",
           "NOT PROVEN": "No blocking problem was found, but some conditions have not been tried yet. That is not the same as ready.", "NOT READY": "At least one release condition fails."}


def cell(s):
    return str(s).replace("|", "\\|").replace("\n", " ")


def where(f):
    return f"{f['file']}:{f['line']}" if f["line"] else f["file"]


def full(a, before=None):
    s, r, fs = a["score"], a["readiness"], a["findings"]
    live = [f for f in fs if f.get("state") not in {"false-positive"}]
    n = {k: sum(1 for f in live if f["severity"] == k and f["confidence"] != "look") for k in LABEL}
    L = [f"# Quality report: {a['name']}", "", f"{a['when']} · {a['model']['kind']}, {a['model']['shape']} · code version `{a['code']}`" + (f" · commit `{a['commit']}`" if a.get("commit") else ""), "",
         f"## Release: {r['verdict']}", "", VERDICT[r["verdict"]], "", f"**Score {s['overall']}/100.**" + (f" It would be {s['before_limits']}, but it is held down because {s['limit']}." if s["limit"] else ""), "",
         "Open: " + ", ".join(f"{v} {LABEL[k].lower()}" for k, v in n.items()) + f", {sum(1 for f in live if f['confidence'] == 'look')} to look at.", ""]
    if a.get("scope"):
        L += [f"> Only these areas were audited: {', '.join(a['scope'])}. The overall score and the release verdict describe a partial audit.", ""]
    if before:
        L += delta(before) + [""]
    L += ["## Release conditions", "", "| Condition | Result | Detail |", "|---|---|---|"] + [f"| {cell(g[0])} | {g[1]} | {cell(g[2])} |" for g in r["gates"]] + [""]
    L += ["## Scores", "", "Points come only from evidence. *Proven* is how much of the category was tried or shown to have a problem; the rest was only read, or not checked.", "", "| Category | Score | Proven | Held down by |", "|---|---|---|---|"]
    L += [f"| {c['name']} | {'does not apply' if c['score'] is None else c['score']} | {'' if c['proven'] is None else str(c['proven']) + '%'} | {c['cap']} |" for c in s["categories"].values()] + [""]
    L += ["## What to do, in order", ""]
    for i, p in enumerate(a["plan"], 1):
        L += [f"### {i}. {p['phase']}", ""]
        for t in p["tasks"]:
            L.append(f"- **{t['title']}** ({LABEL[t['severity']].lower()}{', ' + SURE[t['sure']] if SURE[t['sure']] else ''}, {t['count']} place{'s' if t['count'] > 1 else ''}). {t['fix']}." + (f" *Ask the owner first: {t['approval']}.*" if t["approval"] else ""))
        L.append("")
    L += ["## Every problem", ""]
    for sev in LABEL:
        mine = [f for f in live if f["severity"] == sev]
        if not mine:
            continue
        L += [f"### {LABEL[sev]} ({len(mine)})", ""]
        groups = {}
        for f in mine:
            groups.setdefault(f["rule"], []).append(f)
        for rule, g in groups.items():
            f = g[0]
            L += [f"**{f['title']}** · `{rule}`{' · ' + SURE[f['confidence']] if SURE[f['confidence']] else ''} · {f['ref']}", ""] + ([f"{f['why']}. Repair: {f['fix']}.", ""] if f["why"] else [])
            L += [f"- `{where(x)}`{' (' + x['note'] + ')' if x['note'] else ''}{' `' + x['code'].replace('`', chr(39))[:110] + '`' if x['code'] else ''} [{x['id']}]{' accepted: ' + x['reason'] if x.get('state') == 'accepted' else ''}" for x in g[:12]]
            L += ([f"- and {len(g) - 12} more"] if len(g) > 12 else []) + [""]
    L += ["## Evidence for each check", "", "| Check | Status | What must be true | Evidence, or how to get it |", "|---|---|---|---|"]
    L += [f"| {k} | {c['status']} | {cell(c['claim'])} | {cell(c['evidence'] + (' · ' + c['note'] if c['note'] else '') if c['evidence'] else c['prove'])} |" for k, c in s["checks"].items()] + [""]
    dis = [f for f in fs if f.get("state") == "false-positive"]
    if dis or a.get("policy_notes"):
        L += ["## Decisions that changed this result", ""] + [f"- Set aside as not a problem: {f['title']} at `{where(f)}` [{f['id']}]. Reason: {f['reason']}" for f in dis] + [f"- {x}" for x in a.get("policy_notes", [])] + [""]
    L += ["## Limits of this report", "", "- The scanner reads text. It finds known patterns, misses others, and can be wrong; every finding needs a person or Claude to open the place it names.",
          "- It does not see settings kept in hosting dashboards, live data, or anything outside this folder.", "- It is not a penetration test, a legal review or a certificate."]
    if a["model"]["too_large"]:
        L.append(f"- Not read because of size: {', '.join(a['model']['too_large'][:5])}")
    return "\n".join(L) + "\n"


def delta(c):
    f = lambda x: "none" if x is None else str(x)
    L = ["## Before and after", "", f"Score {c['score'][0]} → **{c['score'][1]}**. Release: {c['verdict'][0]} → **{c['verdict'][1]}**.", "", f"Fixed {len(c['fixed'])}, remaining {len(c['remaining'])}, new {len(c['new'])}, set aside without a repair {len(c['dismissed'])}.", "", "| Category | Before | After |", "|---|---|---|"]
    names = {k: n for k, n, _ in CATEGORIES}
    L += [f"| {names[k]} | {f(v[0])} | {f(v[1])} |" for k, v in c["categories"].items() if v != [None, None]]
    if c["new"]:
        L += ["", "New problems:"] + [f"- {LABEL[x['severity']]}: {x['title']} at `{where(x)}`" for x in c["new"][:15]]
    if c["failing"]:
        L += ["", "Checks that now fail: " + ", ".join(f"{k} ({CHECKS[k][4]})" for k in c["failing"])]
    return L
