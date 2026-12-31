#!/usr/bin/env python3
"""Scan front-end source for detail mistakes. Standard library only, read-only.

  python3 audit_ui.py PATH [--json] [--strict]

Findings are leads, not verdicts: open each location before changing it.
Absence of findings does not mean the interface is good; it cannot see pixels.
Exit code is 0, or 1 with --strict when a HIGH finding exists.
"""
import argparse, collections, json, os, re, sys

EXT = {".html", ".htm", ".css", ".scss", ".less", ".js", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".astro"}
STYLE = {".css", ".scss", ".less"}
SKIP = {"node_modules", ".git", "dist", "build", ".next", ".nuxt", "out", "coverage", "vendor", "__pycache__", ".venv", "venv"}
MAX_BYTES = 1_000_000

I = re.I
# (rule id, severity, regex, message). Line-level patterns.
LINE = [
    ("MOT-05", "MEDIUM", re.compile(r"transition(?:-property)?\s*:\s*all\b|\btransition-all\b"), "Name the transitioned properties instead of 'all'"),
    ("A11Y-12", "HIGH", re.compile(r"user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0)?(?![\d.])", I), "Zoom is blocked"),
    ("A11Y-01", "HIGH", re.compile(r"<(?:div|span|li|td|tr)\b[^>]*\s(?:onClick|onclick|@click|on:click)\s*="), "Click handler on a non-interactive element; use button or a"),
    ("A11Y-02", "MEDIUM", re.compile(r"tabindex\s*=\s*[\"'{]+\s*[1-9]", I), "Positive tabindex breaks the tab order"),
    ("LAY-22", "MEDIUM", re.compile(r"(?<![\w-])height\s*:\s*100vh|(?<![\w-])h-screen\b"), "100vh hides content behind mobile toolbars; use 100dvh"),
    ("LAY-23", "MEDIUM", re.compile(r"(?<![\w-])width\s*:\s*100vw|(?<![\w-])w-screen\b"), "100vw includes the scrollbar and scrolls sideways; use 100%"),
    ("CMP-10", "MEDIUM", re.compile(r">\s*(?:Submit|OK|Ok|Yes|No)\s*</(?:button|Button)>"), "Label the button with verb + object"),
    ("CMP-19", "MEDIUM", re.compile(r"Are you sure", I), "Name the action and object instead of 'Are you sure'"),
    ("CPY-03", "MEDIUM", re.compile(r"\bOops\b|Something went wrong", I), "Say what failed and what to do next"),
    ("CPY-08", "MEDIUM", re.compile(r">\s*(?:click here|here)\s*<", I), "Link text must name its destination"),
    ("CPY-09", "LOW", re.compile(r"===?\s*1\s*\?\s*[\"'`]{2}\s*:\s*[\"'`]s[\"'`]|\w\(s\)\s*[<\"'`]"), "Use the locale's plural rules"),
    ("SLOP-06", "LOW", re.compile(r"\b(?:supercharge|unlock the power|seamlessly|revolutioni[sz]e|elevate your)\b", I), "Generic marketing phrase"),
    ("SLOP-01", "LOW", re.compile(r"from-(?:purple|violet|indigo)-\d+.*to-(?:blue|pink|purple|indigo|fuchsia)-\d+"), "Default purple gradient; is it this brand's choice?"),
    ("SLOP-07", "MEDIUM", re.compile(r"lorem ipsum|\bJohn Doe\b|\bJane Doe\b", I), "Placeholder content"),
    ("SLOP-11", "HIGH", re.compile(r"href\s*=\s*[\"']#[\"']|(?:onClick|onclick)\s*=\s*(?:\{\s*\(\)\s*=>\s*\{\s*\}\s*\}|[\"']\s*[\"'])"), "Control does nothing"),
    ("ICO-07", "MEDIUM", re.compile("[\U0001F300-\U0001FAFF\u2705\u274C\u2728\u26A1]"), "Emoji used in the interface; use the icon set"),
    ("ICO-08", "LOW", re.compile(r"<(?:path|circle|rect|line|polyline|polygon)\b[^>]*\b(?:fill|stroke)=[\"']#[0-9a-f]{3,8}[\"']", I), "Hard-coded colour in SVG; use currentColor for interface icons"),
    ("LAY-26", "LOW", re.compile(r"(?<![\w-])(?:margin|padding)-(?:left|right)\s*:|text-align\s*:\s*(?:left|right)\b"), "Physical direction breaks RTL; use inline-start/end"),
    ("TYP-04", "LOW", re.compile(r"line-height\s*:\s*[\d.]+px"), "Use a unitless line height"),
    ("QA-12", "LOW", re.compile(r"\bconsole\.log\(|\bdebugger\b|\bTODO\b|\bFIXME\b"), "Leftover development code"),
    ("LOG-12", "HIGH", re.compile(r"parseFloat\([^)]*(?:price|amount|total|balance|salary)", I), "Money parsed as floating point"),
    ("SEC-07", "HIGH", re.compile(r"localStorage\.setItem\(\s*[\"'`][^\"'`]*(?:token|jwt|session|password)", I), "Credential in localStorage is readable by any script"),
    ("SEC-05", "HIGH", re.compile(r"dangerouslySetInnerHTML|\.innerHTML\s*=(?!=)|\bv-html\s*=|\{@html"), "Raw HTML injection point; confirm it is sanitised"),
]
# Clicking a backdrop only repeats what Escape does, and menus catch clicks on the way up.
A11Y_01_OK = re.compile(r"role\s*=\s*[\"'](?:menu|presentation|none)|aria-hidden|backdrop|overlay|(?:fixed|absolute) inset-0"
                        r"|(?:onClick|onclick)\s*=\s*\{\s*\(?\w+\)?\s*=>\s*\w+\.stopPropagation\(\)\s*\}")
TAG = re.compile(r"<(img|input|button|Button|html|a)\b((?:[^>\"'{]|\"[^\"]*\"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*)>", re.S)
HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")
SPACE = re.compile(r"(?<![\w-])(?:margin|padding|gap|row-gap|column-gap)(?:-[a-z-]+)?\s*:\s*([^;{}]+)")
FONT = re.compile(r"(?<![\w-])font-size\s*:\s*([\d.]+)(px|rem)\b")
SCALE = {0, 1, 2, 3, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 112, 128, 160}
ICONLIBS = {"lucide": "lucide", "react-icons": "react-icons", "@heroicons": "heroicons", "@fortawesome": "font-awesome",
            "@mui/icons-material": "material", "@tabler/icons": "tabler", "phosphor": "phosphor", "@radix-ui/react-icons": "radix"}


def files(path):
    if os.path.isfile(path):
        yield path
        return
    for root, dirs, names in os.walk(path):
        dirs[:] = sorted(d for d in dirs if d not in SKIP)
        for n in sorted(names):
            if os.path.splitext(n)[1] in EXT and ".min." not in n:
                yield os.path.join(root, n)


def blank(m):
    """Remove a comment but keep line numbers."""
    return re.sub(r"[^\n]", " ", m.group(0))


def scan(path):
    found, fonts, libs, n = [], collections.Counter(), {}, 0
    outline, focus, motion, reduced, numeric = [], False, [], False, False
    table = None

    def add(rule, sev, f, line, msg, text=""):
        found.append({"rule": rule, "severity": sev, "file": f, "line": line, "message": msg, "code": text.strip()[:110]})

    for f in files(path):
        try:
            if os.path.getsize(f) > MAX_BYTES:
                print(f"skipped (too large): {f}", file=sys.stderr)
                continue
            with open(f, encoding="utf-8", errors="replace") as h:
                raw = h.read()
        except OSError as e:
            print(f"skipped: {f}: {e}", file=sys.stderr)
            continue
        n += 1
        ext = os.path.splitext(f)[1]
        src = re.sub(r"/\*.*?\*/|<!--.*?-->", blank, raw, flags=re.S)
        if ext != ".css":  # "//" after a space or line start; leaves https:// alone
            src = re.sub(r"(?m)(?:(?<=^)|(?<=\s))//[^\n]*", blank, src)
        is_test = bool(re.search(r"\.(?:test|spec|stories)\.", f))
        lines, raw_lines = src.split("\n"), raw.split("\n")
        line_at = lambda pos: src.count("\n", 0, pos) + 1
        focus = focus or "focus-visible" in src
        reduced = reduced or bool(re.search(r"prefers-reduced-motion|motion-safe:|motion-reduce:|useReducedMotion|MotionConfig", src))
        numeric = numeric or "tabular-nums" in src
        if re.search(r"<table\b", src) and not table:
            table = (f, line_at(re.search(r"<table\b", src).start()))

        for i, l in enumerate(lines, 1):
            if not is_test:
                for rule, sev, rx, msg in LINE:
                    # Leftover notes live in comments, so that rule alone reads them.
                    if rule == "A11Y-01" and A11Y_01_OK.search(l):
                        continue
                    text = raw_lines[i - 1] if rule == "QA-12" else l
                    if rx.search(text):
                        add(rule, sev, f, i, msg, text)
            if re.search(r"outline\s*:\s*(?:none|0)\b|\boutline-none\b", l):
                outline.append((f, i, l))
            if "@import" not in l and re.search(r"@keyframes|\banimation\s*:|\banimate-(?!none)|<motion\.", l):
                motion.append((f, i, l))
            for m in SPACE.finditer(l):
                for v in re.findall(r"(?<![\w.-])(\d+(?:\.\d+)?)px", m.group(1)):
                    if float(v) not in SCALE:
                        add("LAY-02", "LOW", f, i, f"{v}px is off the spacing scale", l)
            for m in FONT.finditer(l):
                px = float(m.group(1)) * (16 if m.group(2) == "rem" else 1)
                fonts[round(px, 2)] += 1
                if px < 11:
                    add("TYP-06", "MEDIUM", f, i, f"{px:g}px text is too small", l)
            if HEX.search(l) and not re.search(r"--[\w-]+\s*:|\$[\w-]+\s*:|href\s*=|<(?:path|circle|rect|line|stop|poly)|theme-color", l) \
                    and re.search(r"color|background|border|fill|stroke|shadow|\[#", l):
                add("COL-17", "LOW", f, i, "Raw colour; use a role token", l)
            m = re.search(r"(?:from|import|require\()\s*[\"']([^\"']+)[\"']", l)
            if m:
                for key, name in ICONLIBS.items():
                    if key in m.group(1):
                        libs.setdefault(name, (f, i))

        if ext in STYLE or is_test:
            continue
        for m in TAG.finditer(src):
            tag, attrs, ln = m.group(1), m.group(2), line_at(m.start())
            spread = "{..." in attrs or "v-bind=" in attrs
            has = lambda a: re.search(r"(?<![\w-])(?::|v-bind:)?" + a + r"(?![\w-])", attrs, I)
            if tag == "img" and not spread:
                if not has("alt"):
                    add("A11Y-13", "HIGH", f, ln, "Image without alt", m.group(0))
                if not (has("width") and has("height")) and "aspect" not in attrs and not has("style") and not has("class(?:Name)?"):
                    add("ICO-37", "MEDIUM", f, ln, "Image without dimensions shifts the layout", m.group(0))
            elif tag == "input" and not spread:
                kind = re.search(r"type\s*=\s*[\"'](\w+)", attrs)
                kind = kind.group(1) if kind else "text"
                if kind in {"hidden", "submit", "button", "reset", "image"} \
                        or (kind == "file" and re.search(r"(?<![\w-])hidden(?![\w-])", attrs)):  # opened by a button
                    continue
                before = src[:m.start()]
                wrapped = before.rfind("<label") > before.rfind("</label")
                # <Field label="..."><input/></Field>: the wrapper names its control.
                wrapped = wrapped or bool(re.search(r"<[A-Z]\w*\b[^<>]*\blabel=(?:\"[^\"]+\"|\{[^{}]+\})[^<>]*>\s*$", before[-400:]))
                ident = re.search(r"(?<![\w-])id\s*=\s*[\"']([^\"']+)", attrs)
                tied = ident and re.search(r"(?:for|htmlFor)\s*=\s*[\"']" + re.escape(ident.group(1)) + r"[\"']", src)
                dynamic = re.search(r"(?<![\w-]):?id\s*=\s*\{", attrs)
                if not (wrapped or tied or dynamic or has("aria-label") or has("aria-labelledby")):
                    add("FRM-02", "HIGH", f, ln, "Input has no label", m.group(0))
                if kind in {"email", "tel", "password"} and not has("autocomplete"):
                    add("FRM-24", "LOW", f, ln, f"{kind} field without autocomplete", m.group(0))
            elif tag in ("button", "Button") and not spread and not m.group(0).endswith("/>"):
                close = src.find("</" + tag, m.end())
                body = src[m.end():close] if close > 0 else ""
                if body and not (has("aria-label") or has("aria-labelledby") or has("title")):
                    text = re.sub(r"<svg\b.*?</svg>|<[^>]*>", "", body, flags=re.S).strip()
                    if not text and re.search(r"<(?:svg|i\b|img|[A-Z]\w*)", body) \
                            and not re.search(r"sr-only|alt=|v-text|\{\s*\.\.\.|\bdata-(?:i18n|t)\b", body):
                        add("ICO-17", "HIGH", f, ln, "Icon-only button without an accessible name", src[m.start():m.end()])
            elif tag == "html" and not has("lang"):
                add("I18N-03", "MEDIUM", f, ln, "html has no lang", m.group(0))

    if not focus:
        for f, i, l in outline:
            add("A11Y-03", "HIGH", f, i, "Focus outline removed and no :focus-visible style exists", l)
    if motion and not reduced:
        f, i, l = motion[0]
        add("MOT-08", "HIGH", f, i, f"{len(motion)} animation(s), no reduced-motion handling anywhere", l)
    if len(libs) > 1:
        f, i = list(libs.values())[1]
        add("ICO-06", "MEDIUM", f, i, "Several icon libraries: " + ", ".join(sorted(libs)))
    if len(fonts) > 8:
        add("TYP-01", "MEDIUM", path, 0, f"{len(fonts)} font sizes: " + ", ".join(f"{k:g}" for k in sorted(fonts)))
    if table and not numeric:
        add("TYP-08", "LOW", table[0], table[1], "Tables but no tabular-nums anywhere")
    return found, n


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("path")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--strict", action="store_true")
    a = ap.parse_args()
    if not os.path.exists(a.path):
        ap.error(f"no such path: {a.path}")
    found, n = scan(a.path)
    order = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
    found.sort(key=lambda x: (order[x["severity"]], x["rule"], x["file"], x["line"]))
    if a.json:
        print(json.dumps({"files": n, "findings": found}, indent=1, ensure_ascii=False))
    else:
        groups = collections.OrderedDict()
        for x in found:
            groups.setdefault((x["severity"], x["rule"]), []).append(x)
        for (sev, rule), xs in groups.items():
            print(f"\n{sev:6} {rule}  {xs[0]['message']}  ({len(xs)})")
            for x in xs[:8]:
                print(f"   {x['file']}:{x['line']}  {x['code']}")
            if len(xs) > 8:
                print(f"   ... {len(xs) - 8} more (use --json for all)")
        c = collections.Counter(x["severity"] for x in found)
        print(f"\n{n} files. HIGH {c['HIGH']}, MEDIUM {c['MEDIUM']}, LOW {c['LOW']}.")
        if n == 0:
            print("Nothing was scanned: no supported file types at this path.")
    sys.exit(1 if a.strict and any(x["severity"] == "HIGH" for x in found) else 0)


if __name__ == "__main__":
    main()
