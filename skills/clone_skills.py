#!/usr/bin/env python3
"""Fetch every skill listed in sources.tsv from its author's GitHub repository.

  python3 skills/clone_skills.py                 fill in what this folder does not hold yet
  python3 skills/clone_skills.py --to FOLDER     put all 1,000 complete skills in another folder
  python3 skills/clone_skills.py --check         report only, no network

Needs git and Python 3.8+. Files come from the exact commits recorded in sources.tsv.
Existing files are never overwritten. Nothing downloaded is run.
"""
import argparse, collections, csv, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ENV = dict(os.environ, GIT_LFS_SKIP_SMUDGE="1", GIT_TERMINAL_PROMPT="0")


def git(repo, *args, stdin=None):
    p = subprocess.run(["git", "-C", repo, "-c", "core.hooksPath=" + os.devnull, "-c", "core.longpaths=true", "-c", "core.autocrlf=false", *args],
                       input=stdin, capture_output=True, env=ENV)
    if p.returncode:
        raise RuntimeError(p.stderr.decode("utf-8", "replace").strip()[-300:])
    return p.stdout


def count(folder):
    return sum(len(f) for _, _, f in os.walk(folder))


def fetch(repo, commit, rows, to):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) if sys.version_info >= (3, 10) else tempfile.TemporaryDirectory() as tmp:
        git(tmp, "init", "-q")
        git(tmp, "remote", "add", "origin", "https://github.com/" + repo)
        git(tmp, "config", "remote.origin.promisor", "true")
        git(tmp, "config", "remote.origin.partialclonefilter", "blob:none")
        wanted = "".join("/" + os.path.dirname(r["path"]) + "/\n" if "/" in r["path"] else "/*\n" for r in rows)
        git(tmp, "sparse-checkout", "set", "--no-cone", "--stdin", stdin=wanted.encode())
        git(tmp, "fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", commit)
        git(tmp, "checkout", "-q", "FETCH_HEAD")
        for r in rows:
            src = os.path.join(tmp, *os.path.dirname(r["path"]).split("/"))
            for base, dirs, files in os.walk(src):
                dirs[:] = [d for d in dirs if d != ".git"]
                for name in files:
                    f = os.path.join(base, name)
                    out = os.path.join(to, *r["folder"].split("/"), os.path.relpath(f, src))
                    if os.path.islink(f) or os.path.exists(out):
                        continue
                    os.makedirs(os.path.dirname(out), exist_ok=True)
                    shutil.copyfile(f, out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--to", default=HERE)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    with open(os.path.join(HERE, "sources.tsv"), encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))

    def missing():
        return [r for r in rows if count(os.path.join(a.to, *r["folder"].split("/"))) < int(r["files"])]

    if not a.check:
        jobs = collections.defaultdict(list)
        for r in missing():
            jobs[r["repository"], r["commit"]].append(r)
        for n, ((repo, commit), group) in enumerate(jobs.items(), 1):
            print(f"[{n}/{len(jobs)}] {repo}: {len(group)} skills", flush=True)
            for attempt in (1, 2, 3):
                try:
                    fetch(repo, commit, group, a.to)
                    break
                except (RuntimeError, OSError) as e:
                    print(f"  attempt {attempt} failed: {e}", file=sys.stderr)
    left = missing()
    print(f"{len(rows) - len(left)} of {len(rows)} skills complete in {a.to}")
    for r in left:
        print(f"  incomplete: {r['folder']}  https://github.com/{r['repository']}/tree/{r['commit']}/{os.path.dirname(r['path'])}")
    return 1 if left else 0


if __name__ == "__main__":
    sys.exit(main())
