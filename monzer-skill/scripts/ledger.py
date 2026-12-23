#!/usr/bin/env python3
"""Coverage ledger: every rule gets an answer, so none is silently skipped.

  ledger.py list                                  modules and rule counts
  ledger.py new 01 04 06 --out audit.tsv          start a ledger (or: all)
  ledger.py check audit.tsv                       exit 1 until every rule is answered

Columns: rule, status, evidence, text (tab separated).
Status: pass | fixed | na | unverified | todo. All but todo need evidence:
a file:line, a check and its result, or the reason it does not apply.
"""
import argparse, collections, csv, os, re, sys

REF = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "references")
RULE = re.compile(r"^- \*\*([A-Z0-9]+-\d+)(?: [^*]*)?\*\*\s*(.*)$")
DONE = {"pass", "fixed", "na", "unverified"}


def modules():
    out = collections.OrderedDict()
    for f in sorted(os.listdir(REF)):
        if re.match(r"\d\d-.*\.md$", f):
            with open(os.path.join(REF, f), encoding="utf-8") as h:
                rules = [m.groups() for m in map(RULE.match, h.read().splitlines()) if m]
            out[f[:2]] = (f, rules)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    n = sub.add_parser("new")
    n.add_argument("modules", nargs="+")
    n.add_argument("--out", required=True)
    c = sub.add_parser("check")
    c.add_argument("file")
    a = ap.parse_args()
    mods = modules()
    if a.cmd == "list":
        for k, (f, r) in mods.items():
            print(f"{k}  {len(r):3}  {f}")
        print(f"total {sum(len(r) for _, r in mods.values())}")
    elif a.cmd == "new":
        want = list(mods) if a.modules == ["all"] else a.modules
        bad = [m for m in want if m not in mods]
        if bad:
            ap.error(f"unknown module {bad}; choose from {' '.join(mods)} or all")
        if os.path.exists(a.out):
            ap.error(f"{a.out} exists; continue it or choose another name")
        with open(a.out, "w", encoding="utf-8", newline="") as h:
            w = csv.writer(h, delimiter="\t", quoting=csv.QUOTE_NONE, escapechar="\\", lineterminator="\n")
            w.writerow(["rule", "status", "evidence", "text"])
            for m in want:
                for rid, text in mods[m][1]:
                    w.writerow([rid, "todo", "", text])
        print(f"{a.out}: {sum(len(mods[m][1]) for m in want)} rules")
    else:
        with open(a.file, encoding="utf-8", newline="") as h:
            rows = list(csv.DictReader(h, delimiter="\t", quoting=csv.QUOTE_NONE, escapechar="\\"))
        if not rows:
            sys.exit("empty ledger")
        count, bad = collections.Counter(), []
        for r in rows:
            s = (r["status"] or "").strip().lower()
            count[s] += 1
            if s not in DONE:
                bad.append(f"{r['rule']}: not answered ({s or 'blank'})")
            elif not (r["evidence"] or "").strip():
                bad.append(f"{r['rule']}: '{s}' without evidence")
        print(", ".join(f"{k or 'blank'} {v}" for k, v in sorted(count.items())))
        for b in bad[:40]:
            print("  " + b)
        if len(bad) > 40:
            print(f"  ... {len(bad) - 40} more")
        if bad:
            sys.exit(f"INCOMPLETE: {len(bad)} of {len(rows)}")
        print("COMPLETE" + (f", but report the {count['unverified']} unverified" if count["unverified"] else ""))


if __name__ == "__main__":
    main()
