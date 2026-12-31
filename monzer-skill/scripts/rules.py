#!/usr/bin/env python3
"""Search the collected rules taken from open-source checkers. Standard library only, read-only, no network.

  python3 rules.py search WORDS... [--topic NAME] [--limit N]
  python3 rules.py show R00001 [R00002...]
  python3 rules.py topics
  python3 rules.py check

These are other people's rules, collected by program and not reviewed one by one.
Apply one only when it fits the project's language, version and own conventions.
"""
import argparse, collections, csv, math, os, re, sys, urllib.parse

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "rules")


def read(name):
    with open(os.path.join(HERE, name), encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE))


def words(s):
    s = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", s).lower()
    return [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in re.findall(r"[^\W_]+", s)]


def search(rows, query, topic, limit):
    terms = list(dict.fromkeys(words(query)))
    docs = [(r, set(words(r["title"] + " " + r["rule"])), set(words(r["topic"])), set(words(r["detail"]))) for r in rows if not topic or topic in r["topic"]]
    n = {t: sum(t in a or t in b or t in c for _, a, b, c in docs) for t in terms}
    found = []
    for r, a, b, c in docs:
        hit = [t for t in terms if t in a or t in b or t in c]
        if hit:
            score = sum(math.log(1 + len(docs) / (1 + n[t])) * (3 if t in a else 2 if t in b else 1) for t in hit)
            found.append((-score * (len(hit) / len(terms)) ** 2, r["no"], r))
    return [r for _, _, r in sorted(found, key=lambda x: x[:2])[:limit]]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("search"); p.add_argument("words", nargs="+"); p.add_argument("--topic"); p.add_argument("--limit", type=int, default=10)
    p = sub.add_parser("show"); p.add_argument("ids", nargs="+")
    sub.add_parser("topics"); sub.add_parser("check")
    a = ap.parse_args()
    rows = read("collected.tsv")
    if a.cmd == "search":
        found = search(rows, " ".join(a.words), a.topic, a.limit)
        for r in found:
            print(f"{r['no']}  [{r['topic']}] {r['title']}\n        {r['rule']} · {r['repository']}")
        if not found:
            print("No match. Try fewer words, or: rules.py topics")
        return 0 if found else 1
    if a.cmd == "topics":
        for t, n in collections.Counter(r["topic"] for r in rows).most_common():
            print(f"{n:6}  {t}")
        print(f"{len(rows):6}  total")
        return 0
    src = {s["repository"]: s for s in read("sources.tsv")}
    if a.cmd == "show":
        by, bad = {r["no"]: r for r in rows}, 0
        for i in a.ids:
            r = by.get(i.upper())
            if not r:
                print(f"No rule {i}.", file=sys.stderr); bad = 1; continue
            s = src[r["repository"]]
            print(f"{r['no']}  {r['rule']}  [{r['topic']}]\n{r['title']}\n{r['detail']}\nSource: https://github.com/{r['repository']}/blob/{s['commit']}/{urllib.parse.quote(r['path'])}  ({s['licence']})\n")
        return bad
    count = collections.Counter(r["repository"] for r in rows)
    bad = [r["no"] for r in rows if None in r.values() or not r["title"] or r["repository"] not in src]
    wrong = [k for k, s in src.items() if int(s["rules"]) != count[k]]
    print(f"{len(rows)} rules from {len(src)} repositories. Bad rows: {len(bad)}. Wrong counts: {len(wrong)}")
    return 1 if bad or wrong or len({r["no"] for r in rows}) != len(rows) else 0


if __name__ == "__main__":
    try:
        code = main()
        sys.stdout.flush()
    except BrokenPipeError:
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
        code = 0
    sys.exit(code)
