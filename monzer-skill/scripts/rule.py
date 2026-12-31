#!/usr/bin/env python3
"""Open rules one at a time, with the detail behind them.

  rule.py LOG-47 SEC-02     the rule, and its detail if it has any
  rule.py list              rules that have detail
  rule.py check             every detail belongs to a real, marked rule
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(folder):
    for f in sorted(os.listdir(os.path.join(ROOT, folder))):
        if f.endswith(".md"):
            with open(os.path.join(ROOT, folder, f), encoding="utf-8") as h:
                yield f, h.read()


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    rules = {m[1]: m[0] for _, t in load("references") for m in re.finditer(r"(?m)^- \*\*([A-Z0-9]+-\d+)\b.*$", t)}
    detail, twice = {}, []
    for f, t in load("detail"):
        for part in re.split(r"(?m)^### ", t)[1:]:
            rid, _, body = part.partition("\n")
            twice += [rid] if rid in detail else []
            detail[rid.strip()] = (f, body.strip())
    cmd = sys.argv[1]
    if cmd == "list":
        for f in sorted({v[0] for v in detail.values()}):
            print(f"{f}: " + " ".join(k for k, v in detail.items() if v[0] == f))
    elif cmd == "check":
        marked = {k for k, line in rules.items() if line.endswith("[detail]")}
        bad = sorted(marked ^ set(detail)) + twice
        print(f"{len(rules)} rules, {len(detail)} with detail. Problems: {' '.join(bad) or 0}")
        sys.exit(bool(bad))
    else:
        missing = 0
        for rid in (a.upper() for a in sys.argv[1:]):
            if rid not in rules:
                print(f"{rid}: no such rule", file=sys.stderr)
                missing = 1
                continue
            print(rules[rid] + "\n")
            if rid in detail:
                print(detail[rid][1] + "\n")
        sys.exit(missing)


if __name__ == "__main__":
    main()
