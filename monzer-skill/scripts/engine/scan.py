"""Read-only scanners. They read text; they never run, import or change the project."""
import collections, hashlib, math, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import audit_ui
from . import detect
from .rules import RULES, UI

JS = (".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts")
UIX = (".jsx", ".tsx", ".vue", ".svelte", ".astro")
SERVER = JS + (".py", ".rb", ".php", ".go", ".java", ".kt", ".cs")
I = re.I

SECRET = [("Stripe live key", r"\b[rs]k_live_[0-9a-zA-Z]{16,}"), ("AWS access key", r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"), ("GitHub token", r"\bgh[pousr]_[0-9A-Za-z]{36,}|\bgithub_pat_[0-9A-Za-z_]{40,}"),
          ("OpenAI key", r"\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}"), ("Anthropic key", r"\bsk-ant-[A-Za-z0-9_-]{24,}"), ("Slack token", r"\bxox[abprs]-[0-9A-Za-z-]{20,}"), ("Private key", r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY"),
          ("SendGrid key", r"\bSG\.[\w-]{16,}\.[\w-]{16,}"), ("Webhook secret", r"\bwhsec_[0-9A-Za-z]{24,}"), ("Database address with password", r"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://[^\s:/@'\"]+:[^\s@'\"${}<>]{4,}@[^\s'\"]+"),
          ("Password or key", r"(?i)(?:password|passwd|secret|api_?key|apikey|auth_?token|access_?token|private_?key)['\"]?\s*[:=]\s*['\"]([^'\"\s]{8,})['\"]")]
FAKE = re.compile(r"your[-_ ]|<|example|placeholder|xxx|\*\*\*|changeme|dummy|process\.env|import\.meta|os\.environ|\$\{|localhost|127\.0\.0\.1|@db[:/]|@postgres[:/]|@database[:/]|test[-_]?(?:key|secret|password)|^[a-z]+(?:[-_. ][a-z]+)*$|^[A-Z_]+$", I)
AUTH = re.compile(r"auth|logged_?in|is_?admin|session|current_?user|getUser|(?-i:require(?!d\b|ment)[A-Z_]\w+|ensure[A-Z]\w+)|signed_?in|staff_member|protect|verify(?:Token|Jwt|Session|Signature)|jwt|permission|guard|login_required|Depends\(|before_action|middleware\(|can[A-Z]\w+\(|clerk|bearer|x-api-key|CRON_SECRET|constructEvent|signature|hmac", I)
INPUT = r"(?:req(?:uest)?\.(?:body|query|params|args|form|json|GET|POST|values)|params\.|searchParams|ctx\.(?:query|params|request)|\$_(?:GET|POST|REQUEST)|event\.(?:body|queryStringParameters))"


def entropy(s):
    return -sum(n / len(s) * math.log2(n / len(s)) for n in collections.Counter(s).values()) if s else 0


def mask(s):
    """Never print a secret, not even in a report about it."""
    for _, rx in SECRET:
        s = re.sub(rx, lambda m: (m[0].replace(m[1], m[1][:2] + "…hidden") if m.re.groups and m[1] else m[0][:7] + "…hidden"), s)
    return s


def blank(t, path):
    """Drop comments, keep line numbers."""
    keep = lambda m: re.sub(r"[^\n]", " ", m[0])
    if path.endswith((".py", ".rb", ".sh", ".yml", ".yaml", ".toml", ".tf")):
        return re.sub(r"(?m)(?:^|(?<=\s))#(?!\{)[^\n]*", keep, t)
    if path.endswith(".sql"):
        return re.sub(r"--[^\n]*|/\*.*?\*/", keep, t, flags=re.S)
    return re.sub(r"(?m)(?:^|(?<=[\s;{}),]))//[^\n]*", keep, re.sub(r"/\*.*?\*/|<!--.*?-->", keep, t, flags=re.S))


def block(t, i, open_="{", close="}"):
    """The balanced block that starts at or after i."""
    s = t.find(open_, i)
    if s < 0:
        return ""
    d = 0
    for j in range(s, min(len(t), s + 20000)):
        d += t[j] == open_
        d -= t[j] == close
        if d == 0:
            return t[s:j + 1]
    return t[s:s + 20000]


class Scan:
    def __init__(self, app, model):
        self.app, self.m, self.found, self.seen = app, model, [], set()
        self.src = {p: blank(t, p) for p, t in app.text.items()}
        self.all = {p: t for p, t in self.src.items() if not detect.TEST.search(p) and not detect.DEV.search(p) and os.path.splitext(p)[1] in detect.LANG}
        self.everything = "\n".join(self.all.values())
        self.deps = set().union(*[set(d) for d in detect.manifests(app).values()] or [set()])

    def add(self, rule, path, line=0, note="", severity=None, confidence=None):
        check, sev, conf, title, why, fix, ref = RULES[rule]
        self._put(rule, check, severity or sev, confidence or conf, title, why, fix, ref, path, line, note)

    def _put(self, rule, check, sev, conf, title, why, fix, ref, path, line, note=""):
        if (rule, path, line, note if not line else "") in self.seen:
            return
        self.seen.add((rule, path, line, note if not line else ""))
        rows = self.app.text.get(path, "").split("\n")
        code = mask(rows[line - 1].strip())[:160] if 0 < line <= len(rows) else ""
        key = hashlib.sha256("|".join([rule, path, re.sub(r"\s+", " ", code) or note]).encode()).hexdigest()[:10]
        self.found.append({"id": key, "rule": rule, "check": check, "severity": sev, "confidence": conf, "file": path, "line": line, "title": title, "note": mask(note), "why": why, "fix": fix, "ref": ref, "code": code})

    def at(self, path, pos):
        return self.src[path].count("\n", 0, pos) + 1

    def grep(self, rule, rx, exts=None, where=None, unless=None, flags=0, severity=None, note=""):
        """One finding per match. `unless` is tested on the lines around it."""
        rx = re.compile(rx, flags)
        for p, t in (where or self.all).items():
            if exts and not p.endswith(exts):
                continue
            for m in rx.finditer(t):
                if unless and re.search(unless, t[t.rfind("\n", 0, max(0, m.start() - 1)) + 1:t.find("\n", m.end()) if t.find("\n", m.end()) > 0 else len(t)], I):
                    continue
                self.add(rule, p, self.at(p, m.start()), note, severity)

    # Where does this file run?
    def client(self, p):
        t = self.src[p]
        if self.server(p):
            return False
        nextish = bool(set(self.m["stack"].get("framework", [])) & {"Next.js"})
        if nextish and re.search(r"(^|/)app/", p) and p.endswith(JS):
            return bool(re.search(r"^\s*['\"]use client", t))
        return p.endswith(UIX + (".html",)) or bool(re.search(r"^\s*['\"]use client", t)) or (p.endswith(JS) and bool(re.search(r"(^|/)src/", p)) and bool(set(self.deps) & {"vite", "react-scripts"}) and not self.m["stack"].get("backend"))

    def server(self, p):
        return bool(re.search(r"(^|/)(api|server|functions|backend|workers?|jobs|lambda)/|(^|/)(server|route|middleware|\+server|\+page\.server)\.\w+$|\.server\.\w+$", p)) or p.endswith((".py", ".rb", ".php", ".go", ".java", ".kt", ".cs")) \
            or bool(re.search(r"^\s*['\"]use server|import ['\"]server-only", self.src.get(p, ""))) or any(r[2] == p for r in self.m["routes"])

    def handlers(self):
        """(method, path, file, line, body text, whole file)"""
        for v, path, f, ln in self.m["routes"]:
            t = self.src.get(f, "")
            pos = sum(len(x) + 1 for x in t.split("\n")[:ln - 1])
            if f.endswith(".py"):
                nxt = re.search(r"\n@\w+|\n(?:def|class|async def) ", t[pos + len(t[pos:].split("\n")[0]) + 1:].split("\n", 1)[-1]) if "\n" in t[pos:] else None
                head = len(t[pos:]) - len(t[pos + len(t[pos:].split("\n")[0]) + 1:].split("\n", 1)[-1]) if nxt else 0
                body = t[pos:pos + head + nxt.start()] if nxt else t[pos:pos + 4000]
            elif v == "ANY" and ln == 1:
                body = t
            else:
                line = t[pos:]
                args = block(line, 0, "(", ")")
                end = line.find(args) + len(args) if args else 0
                if re.search(r"\.(get|post|put|patch|delete|all)\(|@\w+\(", line.split("\n")[0], I) and not line.startswith("@"):  # app.post(path, guard, (req, res) => {...})
                    body = args or line[:600]
                elif "=>" in args and "{" in args:  # export const POST = withAuth(async (req) => {...})
                    body = line[:end]
                else:
                    body = line[:end] + block(line, end) if args else line[:600]
            # a handler passed by name: follow it in the same file
            for n in re.findall(r",\s*(\w+)\s*\)?\s*$", body[:200].strip())[:1]:
                d = re.search(r"(?:function\s+" + n + r"\b|\b" + n + r"\s*=)", t)
                body += block(t, d.start()) if d else ""
            yield v, path, f, ln, body, t

    def run(self):
        for part in (self.secrets, self.injection, self.access, self.sessions, self.config, self.ai, self.backend, self.database, self.frontend, self.interface, self.tests, self.infra, self.reliability, self.maintain):
            part()
        ran = {(f["file"], f["line"]) for f in self.found if f["rule"] == "ai-output-run"}
        self.found = [f for f in self.found if f["rule"] != "code-eval" or (f["file"], f["line"]) not in ran]
        order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
        self.found.sort(key=lambda f: (order[f["severity"]], f["confidence"] == "look", f["rule"], f["file"], f["line"]))
        return self.found

    # ------------------------------------------------------------------ security
    def secrets(self):
        for p, raw in self.app.text.items():
            name = p.rsplit("/", 1)[-1]
            is_env = name.startswith(".env") or name.endswith(".env")
            if re.search(r"example|sample|template|\.dist$", name, I):
                continue
            if is_env:
                hot = [m[1] for m in re.finditer(r"(?m)^\s*(?:export\s+)?([A-Z][A-Z0-9_]*(?:SECRET|KEY|TOKEN|PASSWORD|DATABASE_URL|DSN)[A-Z0-9_]*)\s*=\s*['\"]?([^\s'\"#]{8,})", raw) if not FAKE.search(m[2]) and not re.match(r"(?:NEXT_PUBLIC|VITE|REACT_APP|EXPO_PUBLIC|NUXT_PUBLIC|PUBLIC)_", m[1])]
                if self.app.tracked is not None and p in self.app.tracked and hot:
                    self.add("secret-file-tracked", p, 0, "Names: " + ", ".join(hot[:6]))
                self.public_env(p, raw)
                continue
            if name.endswith((".md", ".lock")) or detect.TEST.search(p):
                continue
            for kind, rx in SECRET:
                for m in re.finditer(rx, raw):
                    v = m[1] if m.re.groups and m[1] else m[0]
                    if FAKE.search(v) or (kind == "Password or key" and (entropy(v) < 3 or not re.search(r"\d", v) or re.search(r"[(){}/ ]", v))):
                        continue
                    if kind == "Password or key" and re.search(r"publishable|anon|public|pk_", raw[max(0, m.start() - 30):m.end()], I):
                        continue
                    generic = kind == "Password or key"
                    self.add("secret-in-code", p, raw.count("\n", 0, m.start()) + 1, kind, severity="low" if generic and detect.DEV.search(p) else "high" if generic else None)
            if p.endswith(tuple(detect.LANG)):
                self.public_env(p, raw)
        self.grep("password-default", r"(?:process\.env\.|os\.environ\.get\(\s*['\"]|os\.getenv\(\s*['\"]|env\(\s*['\"])\w*(?:SECRET|PASSWORD|PRIVATE|JWT)\w*(?:['\"]\s*,\s*|\s*(?:\|\||\?\?)\s*)['\"][^'\"]+['\"]", SERVER)
        ig = self.app.text.get(".gitignore")
        uses_env = bool(self.m["env"])
        if self.app.tracked is not None and uses_env and not re.search(r"(?m)^\s*(?:\*\*)?/?\*?\.env", ig or "") and not detect.git(self.app.root, "check-ignore", ".env"):
            self.add("gitignore-env", ".gitignore" if ig is not None else "(project)")
        for p, t in self.all.items():
            if self.client(p):
                for m in re.finditer(r"service_role|SERVICE_ROLE|firebase-admin|supabaseAdmin\s*=", t):
                    self.add("secret-admin-in-browser", p, self.at(p, m.start()))
                for m in re.finditer(r"dangerouslyAllowBrowser\s*:\s*true|https://api\.(?:openai|anthropic)\.com|generativelanguage\.googleapis\.com", t):
                    self.add("ai-key-in-browser", p, self.at(p, m.start()))

    def public_env(self, p, raw):
        for m in re.finditer(r"\b((?:NEXT_PUBLIC|VITE|REACT_APP|EXPO_PUBLIC|NUXT_PUBLIC|PUBLIC)_[A-Z0-9_]*(?:SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|DATABASE_URL|(?:OPENAI|ANTHROPIC|GEMINI|SENDGRID|RESEND|TWILIO)[A-Z0-9_]*(?:KEY|TOKEN))[A-Z0-9_]*)", raw):
            self.add("secret-public-env", p, raw.count("\n", 0, m.start()) + 1, m[1])

    def injection(self):
        verb = r"(?:SELECT\s.+?\sFROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b"
        tagged = r"(?:sql|Prisma\.sql|\$queryRaw|\$executeRaw|gql|html)\s*(?:<[^>]*>)?\s*`"
        for p, t in self.all.items():
            if not p.endswith(SERVER + (".vue", ".svelte")):
                continue
            for m in re.finditer(r"`([^`]*)`", t):
                if "${" in m[1] and re.search(verb, m[1], I | re.S) and not re.search(tagged + "$", t[max(0, m.start() - 80):m.start() + 1]):
                    holes = re.findall(r"\$\{([^}]*)\}", m[1])
                    # placeholders built from numbers, or upper-case constants, are not outside text
                    if all(re.match(r"\s*(?:[A-Z][A-Z0-9_]*|\w*(?:placeholders|columns|cols|fields|table)\w*|.*\.map\(.*|\w+\.length.*)\s*$", h) or (re.match(r"\s*\w+\s*$", h) and re.search(r"\b" + h.strip() + r"\s*=[^\n]*['\"`](?:\?|\$\$)", t)) for h in holes):
                        continue
                    self.add("sql-injection", p, self.at(p, m.start(1)))
            py = p.endswith(".py")
            for m in re.finditer(r"(?:\bf(?:'''|\"\"\"|['\"])[^\n]*?" + verb + r"[^\n]*\{(?!(?-i:[A-Z_]+)\})[^\n]*)|(?:(?:\"[^\"\n]*\b" + verb + r"[^\"\n]*\"|'[^'\n]*\b" + verb + r"[^'\n]*')\s*(?:\+|%\s*[\(\w]|\.format\(|\.\s*\$)\s*[\w$(])", t, I):
                if py or not m[0].startswith("f"):
                    self.add("sql-injection", p, self.at(p, m.start()))
            if p.endswith(".php"):
                for m in re.finditer(r"\"[^\"\n]*\b" + verb + r"[^\"\n]*\$(?!wpdb|table|this->table)\w+[^\"\n]*\"", t, I):
                    self.add("sql-injection", p, self.at(p, m.start()))
                for m in re.finditer(r"\b(?:echo|print)\b[^;\n]*\$_(?:GET|POST|REQUEST)", t):
                    if not re.search(r"htmlspecialchars|htmlentities|esc_|intval", m[0]):
                        self.add("html-injection", p, self.at(p, m.start()))
                for m in re.finditer(r"\b(?:shell_exec|exec|system|passthru|popen)\(\s*[\"'][^\"'\n]*[\"']\s*\.\s*\$(?!escaped)", t):
                    if "escapeshellarg" not in t:
                        self.add("command-injection", p, self.at(p, m.start()))
                for m in re.finditer(r"\b(?:include|require)(?:_once)?\s*\(?\s*[^;\n]*\$_(?:GET|POST|REQUEST)", t):
                    self.add("path-traversal", p, self.at(p, m.start()))
            for m in re.finditer(r"\$where\s*:\s*(?:`[^`]*\$\{|[^,\n]*\+)", t):
                self.add("sql-injection", p, self.at(p, m.start()), "database query run as code")
            for m in re.finditer(r"subprocess\.\w+\(\s*[a-z_]\w*\s*,[^\n]*shell\s*=\s*True", t):
                self.add("command-injection", p, self.at(p, m.start()), severity="high")
            for m in re.finditer(r"\$(?:queryRawUnsafe|executeRawUnsafe)\(\s*(?:`[^`]*\$\{|[^`'\"][^,)]*\+)", t):
                self.add("sql-injection", p, self.at(p, m.start()))
            for m in re.finditer(r"\b(?:exec|execSync)\(\s*(?:`[^`]*\$\{|['\"][^'\"]*['\"]\s*\+)|\bos\.system\(\s*(?:f['\"][^'\"]*\{|[^)'\"]*\+|['\"][^'\"]*['\"]\s*[%+])|subprocess\.\w+\(\s*(?:f['\"][^\n]*\{|[^\[\n]*\+)[^\n]*shell\s*=\s*True|\b(?:shell_exec|system|passthru)\([^)]*\$_", t):
                self.add("command-injection", p, self.at(p, m.start()))
        self.grep("code-eval", r"(?<![\w.$])eval\(\s*(?!['\")])|new Function\(\s*(?!\))|(?<![\w.])exec\(\s*(?:req|request|data|input|user|body)", SERVER, unless=r"def eval|\.eval\(")
        self.grep("unsafe-deserialize", r"\bpickle\.loads?\(|\byaml\.load\((?![^)\n]*Safe)|\bunserialize\(\s*\$|\bMarshal\.load\(|new ObjectInputStream\(", SERVER)
        for p, t in self.all.items():
            clean = re.search(r"DOMPurify|sanitize|bleach|xss\(", t, I)
            for m in re.finditer(r"dangerouslySetInnerHTML\s*=\s*\{\{\s*__html\s*:\s*([^}]*)\}|\.innerHTML\s*\+?=(?!=)\s*([^;\n]+)|\bv-html\s*=\s*[\"']([^\"']+)|\{@html\s+([^}]+)\}|\|\s*safe\s*\}\}()|mark_safe\(([^)]*)\)|<%-\s*(?!include)([^%]*)%>", t):
                v = next((g for g in m.groups() if g), "").strip().rstrip(",;").strip()
                if clean or re.match(r"^(?:[^?]*\?\s*(['\"`])[^$]*?\1\s*:\s*)?(['\"`])(?:(?!\2)[^$])*\2$", v) or re.search(r"JSON\.stringify|^[A-Z][A-Z0-9_]+$|jsonLd|css|style|theme", v):
                    continue
                self.add("html-injection", p, self.at(p, m.start()))
            if not self.server(p) and not p.endswith(SERVER):
                continue
            tainted = set(re.findall(r"(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?" + INPUT, t)) | set(re.findall(r"(?m)^\s*(\w+)\s*=\s*" + INPUT, t))
            tainted |= {n for g in re.findall(r"(?:const|let|var)\s*\{([^}]*)\}\s*=\s*(?:await\s+)?(?:req(?:uest)?\.(?:body|query|params|json\(\))|params\b)", t) for n in re.findall(r"\b(\w+)\s*(?=,|$|=)", g)}
            names = "|".join(map(re.escape, sorted(tainted))) or r"(?!)"
            bad = rf"(?:{INPUT}|\b(?:{names})\b)"
            # The value itself, or a part of it: req.query.url, body["url"], searchParams.get("url")
            part = rf"(?:{INPUT}\w*|\b(?:{names})\b)(?:\??\.\w+(?:\([^()\n]*\))?|(?:\?\.)?\[[^\]\n]+\])*!?"
            for rule, rx in (("ssrf", rf"\b(?:fetch|axios(?:\.\w+)?|got|needle(?:\.\w+)?|request(?:\.get)?|superagent\.\w+|requests\.\w+|urllib\.request\.urlopen|httpx\.\w+)\(\s*(?:`\$\{{)?\s*{part}\s*(?:\}}`)?\s*(?:[,)]|\|\||\?\?|or\b)"),
                             ("path-traversal", rf"\b(?:readFile(?:Sync)?|createReadStream|sendFile|writeFile(?:Sync)?|unlink(?:Sync)?|open|send_file|FileResponse)\([^)\n]*{bad}"),
                             ("open-redirect", rf"\b(?:redirect|res\.redirect|RedirectResponse|HttpResponseRedirect)\(\s*(?:\d{{3}}\s*,\s*)?{part}\s*(?:[,)]|\|\||\?\?|or\b)")):
                for m in re.finditer(rx, t):
                    if self.server(p) and not re.search(r"allow|startsWith\(|start_?with|basename|safe_join|secure_filename|ALLOWED", t[max(0, m.start() - 500):m.end()], I):
                        self.add(rule, p, self.at(p, m.start()))
        for p, t in self.all.items():
            m = re.search(r"multer\(|request\.files|UploadFile|formData\(\)[\s\S]{0,300}?\.get\(['\"](?:file|image|avatar)|\$_FILES|\.storage\s*\.from\([^)]*\)\s*\.upload\(", t)
            if m and not re.search(r"limits|fileSize|\.size\s*[><]|MAX_|max_size|content_length", t, I):
                self.add("upload-unchecked", p, self.at(p, m.start()))

    def access(self):
        # Middleware that guards everything counts as a check; which paths it covers has to be read.
        guard = next((p for p, t in self.all.items() if re.search(r"(^|/)(middleware|proxy|hooks\.server)\.\w+$", p) and AUTH.search(t)), None)
        app_guard = {p for p, t in self.all.items() if re.search(r"\.use\(\s*(?:['\"][^'\"]*['\"]\s*,\s*)?\w*(?:auth|protect|session|clerk|jwt)\w*", t, I) and not re.search(r"\.use\(\s*session\(", t)}
        mounted = {n for p, t in self.all.items() for n in re.findall(r"\.use\(\s*['\"][^'\"]+['\"]\s*,\s*\w*(?:auth|protect|require)\w*(?:\([^)]*\))?\s*,\s*(\w+)", t, I)}
        for v, path, f, ln, body, t in self.handlers():
            public = re.search(r"login|logout|signin|sign-in|signup|sign-up|register|auth|health|ping|status|sign_up|contact|newsletter|subscribe|webhook|callback|forgot|reset|csrf|waitlist|track|public", path, I)
            writes = v in {"POST", "PUT", "PATCH", "DELETE"} or (v == "ANY" and re.search(r"\.(insert|update|delete|create|save|upsert|remove)\w*\(|INSERT INTO|UPDATE \w+ SET|DELETE FROM", body))
            hook = re.search(r"webhook", path + f, I)
            public = public or (v == "POST" and re.search(r"users?$", path) and re.search(r"create_?User|sign_?up|register|hash", body, I))
            whole = AUTH.search(re.sub(r"(?m)^\s*(?:import|from)\b[^\n]*|require\([^)]*\)", "", body))
            if f.endswith((".php", ".rb", ".java", ".kt", ".go")):
                whole = whole or AUTH.search(t)
            file_guard = f in app_guard or (guard is not None) or bool(re.search(r"router\.use\(\s*\w*(?:auth|protect|require)", t, I)) or any(re.search(r"/" + re.escape(n) + r"\.", "/" + f, I) for n in mounted) or bool(re.search(r"dependencies\s*=\s*\[\s*Depends|@UseGuards", t))
            if writes and not public and not whole and not file_guard:
                open_form = v == "POST" and re.search(r"\w*limit\w*\(", body, I)  # limited on purpose, so probably public on purpose
                self.add("route-no-auth", f, ln, f"{v} {path}" + ("; rate limited, so perhaps meant to be public" if open_form else ""), confidence="look" if open_form else None)
            reads = v in {"GET", "ANY"} and re.search(r"patient|tickets?\b|documents?\b|notes?\b|users?\b|customer|orders?\b|invoice|booking|appointment|employee|payroll|salar|messages?\b|payment|clients?\b|leads?\b|members?\b|contacts\b|admin|medical|address(?:es)?\b", path, I)
            if reads and not writes and not public and not whole and not file_guard and re.search(r"json|send|render|return|Response", body):
                self.add("private-read-open", f, ln, f"{v} {path}")
            if hook and v in {"POST", "ANY"} and not re.search(r"constructEvent|signature|hmac|verify|svix|timingSafeEqual|compare_digest", t, I):
                self.add("webhook-unsigned", f, ln, path)
            elif hook and v in {"POST", "ANY"} and not re.search(r"event\.id|event_id|idempot|processed|onConflict|ON CONFLICT|unique", t, I):
                self.add("webhook-repeat", f, ln, path)
            if "*" in path and re.search(r"findUnique|findById|findOne|get_object_or_404|\.eq\(\s*['\"]id['\"]|WHERE id\s*=|\.get\(\s*\w*id", body, I) and not re.search(r"user_?id|owner|tenant|org(?:anization)?_?id|account_?id|created_by|\bcan[A-Z]|authori[sz]e|policy|request\.user", body, I):
                self.add("owner-check", f, ln, f"{v} {path}")
            if re.search(r"(?:create|insert|update|insertOne|updateOne|findByIdAndUpdate|save)\w*\(\s*(?:[^()]*,\s*)?(?:\{\s*(?:data\s*:\s*)?(?:\.\.\.)?)?\s*(?:\$set\s*:\s*)?(?:req\.body|await req(?:uest)?\.json\(\)|request\.(?:json|form|all\(\)))", body):
                self.add("mass-assignment", f, ln, f"{v} {path}")
            m = re.search(r"\b(?:unit_amount|amount)\s*:\s*[^,\n]*?(?:req\.body\.|body\.|data\.)?\b(?:price|amount|total)\b", body)
            if m and re.search(r"stripe|paymentIntents|charges|checkout", body, I) and re.search(r"(?:req\.body\.(?:price|amount|total)|\{[^}]*\b(?:price|amount|total)\b[^}]*\}\s*=\s*(?:req\.body|await req(?:uest)?\.json))", body) and not re.search(r"findUnique|findById|findOne|\.from\(|SELECT|products?\[|PRICES|PLANS", body):
                self.add("money-from-client", f, ln, f"{v} {path}")
            elif writes and re.search(r"book|order|checkout|cart|purchase|subscri", path, I) and re.search(r"req\.body\.(?:price|total|amount)\b|\{[^}]*\b(?:price|total|amount)\b[^}]*\}\s*=\s*(?:req\.body|await req(?:uest)?\.json)", body) and not re.search(r"findUnique|findById|findOne|\.from\(|SELECT|products?\[|PRICES", body):
                self.add("money-from-client", f, ln, f"{v} {path}", severity="high")
        # Supabase
        sql = {p: t for p, t in self.src.items() if p.endswith(".sql")}
        if "Supabase" in self.m["stack"].get("database", []) and sql:
            text = "\n".join(sql.values())
            on = {x.lower() for x in re.findall(r"alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:\"?public\"?\.)?\"?(\w+)\"?\s+enable\s+row\s+level\s+security", text, I)}
            off = {x.lower() for x in re.findall(r"alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:\"?public\"?\.)?\"?(\w+)\"?\s+disable\s+row\s+level\s+security", text, I)}
            looped = re.search(r"execute\s+(?:format\()?'[^']*enable row level security", text, I)
            for p, t in sql.items():
                for m in re.finditer(r"create\s+table\s+(?:if\s+not\s+exists\s+)?(?:\"?(\w+)\"?\.)?\"?(\w+)\"?\s*\(", t, I):
                    if (m[1] or "public").lower() == "public" and (m[2].lower() not in on or m[2].lower() in off) and not looped and not re.search(r"drop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?\"?" + m[2] + r"\b", text, I):
                        self.add("supabase-no-rls", p, self.at(p, m.start()), m[2])
                for m in re.finditer(r"create\s+policy\b[^;]*?(?:using|with\s+check)\s*\(\s*true\s*\)[^;]*;", t, I):
                    if not re.search(r"for\s+select|to\s+service_role", m[0], I):
                        self.add("supabase-open-policy", p, self.at(p, m.start()))
        for p, t in self.src.items():
            if re.search(r"(firestore|storage|database)\.rules(\.json)?$", p):
                for m in re.finditer(r"allow\s+[\w,\s]+(?::\s*if\s+true\s*;|;)|\"\.(?:read|write)\"\s*:\s*(?:true|\"true\")", t):
                    only_read = re.match(r"allow\s+(read|get|list)[\s,;:]", m[0]) and "write" not in m[0] or '".read"' in m[0]
                    self.add("firebase-open-rules", p, self.at(p, m.start()), severity="medium" if only_read else None, note="reading only" if only_read else "")
        for p, t in self.all.items():
            if self.client(p):
                m = re.search(r"\b(?:is_?admin|role\s*===?\s*['\"]admin['\"])", t, I)
                if m and re.search(r"localStorage\.getItem\([^)]*(?:admin|role)", t, I):
                    self.add("admin-client-only", p, self.at(p, m.start()))

    def sessions(self):
        self.grep("jwt-unverified", r"\bjwt\.decode\((?=[^)]*verify[^)]*False)|algorithms?['\"]?\s*[:=]\s*\[?\s*['\"]none['\"]|JSON\.parse\(\s*atob\([^)]*split\(\s*['\"]\.['\"]", SERVER)
        for p, t in self.all.items():
            if self.server(p) and p.endswith(JS):
                for m in re.finditer(r"\b(?:jwt|jsonwebtoken)\.decode\(|\bjwtDecode\(|\bdecodeJwt\(", t):
                    if not re.search(r"\.verify\(|jwtVerify\(", t):
                        self.add("jwt-unverified", p, self.at(p, m.start()))
            for m in re.finditer(r"(?:md5|sha1|sha256|sha512)['\"]?\s*\)?[^;\n]{0,40}(?:password|passwd|pwd)\b|(?:password|passwd|pwd)\b[^;\n]{0,30}\b(?:md5|sha1|sha256)\(", t, I):
                if p.endswith(SERVER + (".sql",)) and not re.search(r"pbkdf2|scrypt|hmac|pwned|reset|token", m[0], I):
                    self.add("password-weak-hash", p, self.at(p, m.start()))
            if self.server(p):
                for m in re.finditer(r"(?:user|row|account|found|u)\w*(?:\.|\[['\"])password['\"]?\]?\s*(?:===?|!==?)\s*(?:req\.body\.|body\.|data\.)?\w*password\b|\bpassword\s*(?:===?|!==?)\s*(?:user|row|account|found)\w*\.password|(?:SELECT|WHERE)[^;\n]*\bpassword\s*=\s*(?:\?|\$\d|%s|:password)", t, I):
                    self.add("password-weak-hash", p, self.at(p, m.start()), "compared as plain text")
            for m in re.finditer(r"\b(?:token|code|otp|secret|session\w*|reset\w*|password|api_?key)\s*[:=]\s*[^;\n]{0,30}(?:Math\.random\(|random\.(?:randint|choice|random)\()", t, I):
                if p.endswith(SERVER):
                    self.add("weak-random", p, self.at(p, m.start()))
            if self.client(p) or p.endswith(JS):
                for m in re.finditer(r"(?:password|pass|pwd)\s*===?\s*['\"][^'\"]{3,}['\"]", t, I):
                    self.add("login-fake", p, self.at(p, m.start()), severity=None if self.client(p) else "high")
        self.grep("token-in-storage", r"localStorage\.setItem\(\s*['\"`][^'\"`]*(?:token|jwt|session|password)", flags=I)
        for p, t in self.all.items():
            for m in re.finditer(r"(?:cookies(?:\(\))?\.set|res\.cookie|set_cookie|setCookie|cookieStore\.set)\(\s*['\"`]?\w*(?:session|token|auth|sid|jwt)\w*", t, I):
                call = block(t, m.start(), "(", ")")
                if not re.search(r"http_?only['\"]?\s*[:=]\s*True", call, I) and not re.search(r",\s*(?:\w*(?:options|opts|config)\w*|\.\.\.\w+)\s*\)", call, I):
                    self.add("cookie-flags", p, self.at(p, m.start()), "HttpOnly is not set")

    def config(self):
        for p, t in self.all.items():
            wild = re.search(r"Access-Control-Allow-Origin['\"]?\s*[,:]\s*['\"]\*|allow_origins\s*=\s*\[\s*['\"]\*|\bcors\(\s*\)|origin\s*:\s*(?:true\b|['\"]\*['\"])|CORS\(\s*app\s*\)|CORS_ALLOW_ALL_ORIGINS\s*=\s*True", t)
            if wild and (self.server(p) or p.endswith(JS)):
                cred = re.search(r"credentials\s*:\s*true|allow_credentials\s*=\s*True|Allow-Credentials['\"]?\s*[,:]\s*['\"]true|CORS_ALLOW_CREDENTIALS\s*=\s*True|supports_credentials\s*=\s*True", t)
                # Supabase edge functions need an open preflight; the token, not a cookie, carries the identity.
                self.add("cors-credentials" if cred else "cors-any", p, self.at(p, wild.start()), severity="low" if not cred and "functions/" in p else None)
        self.grep("tls-off", r"rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED['\"]?\]?\s*=\s*['\"]?0|verify\s*=\s*False\b(?!\s*#)|InsecureSkipVerify\s*:\s*true|CURLOPT_SSL_VERIFYPEER\s*,\s*(?:false|0)", SERVER)
        self.grep("debug-on", r"(?m)^\s*DEBUG\s*=\s*True\b|\.run\([^)\n]*debug\s*=\s*True|APP_DEBUG\s*=\s*true|display_errors['\"]\s*,\s*['\"]?1", (".py", ".php"))
        self.grep("csrf-off", r"@csrf_exempt|WTF_CSRF_ENABLED\s*=\s*False|csrf\(\)\.disable\(\)|csrf\s*->\s*csrf\.disable|skip_before_action\s+:verify_authenticity_token", unless="webhook")
        if self.m["routes"] and not re.search(r"helmet|Content-Security-Policy|X-Frame-Options|SecurityMiddleware|secure_headers|Strict-Transport", "\n".join(self.src.values())):
            self.add("headers-missing", "(project)")
        limited = self.m["stack"].get("protection") and "rate limit" in self.m["stack"]["protection"] or re.search(r"rate_?-?limit|throttle|too many requests|429", self.everything, I)
        login = [r for r in self.m["routes"] if re.search(r"login|signin|sign-in|register|signup|forgot|otp|verify", r[1], I)]
        if not limited and (login or self.m["stack"].get("ai") and self.m["routes"]):
            r = (login or self.m["routes"])[0]
            self.add("login-unlimited", r[2], r[3], f"{r[0]} {r[1]}")
        for p, t in self.src.items():
            if p.startswith(".github/workflows/") and "pull_request_target" in t and re.search(r"head\.(?:sha|ref)", t):
                self.add("ci-untrusted", p, self.at(p, t.index("pull_request_target")))
            if p.endswith(".tf"):
                for m in re.finditer(r"ingress\s*\{[^}]*\}", t):
                    if "0.0.0.0/0" in m[0] and not re.search(r"from_port\s*=\s*(?:80|443)\b", m[0]):
                        self.add("infra-open", p, self.at(p, m.start()))
                for m in re.finditer(r"acl\s*=\s*\"public-read(?:-write)?\"|publicly_accessible\s*=\s*true", t):
                    self.add("infra-open", p, self.at(p, m.start()))
            if re.search(r"compose[^/]*\.ya?ml$", p):
                for m in re.finditer(r"['\"]?(?:0\.0\.0\.0:)?(?:5432|3306|27017|6379):(?:5432|3306|27017|6379)", t):
                    if "127.0.0.1" not in t[max(0, m.start() - 12):m.start()] and re.search(r"prod", p, I):
                        self.add("infra-open", p, self.at(p, m.start()), "database port")

    def ai(self):
        if not self.m["stack"].get("ai") and not re.search(r"api\.(?:openai|anthropic)\.com", self.everything):
            return
        call = r"chat\.completions|messages\.(?:create|stream)|generateText|streamText|generateContent|responses\.create|api\.(?:openai|anthropic)\.com|ChatCompletion"
        guard = any(re.search(r"(^|/)(middleware|proxy)\.\w+$", p) and AUTH.search(t) for p, t in self.all.items())
        for v, path, f, ln, body, t in self.handlers():
            if re.search(call, t) and not AUTH.search(re.sub(r"(?m)^\s*import[^\n]*", "", body)) and not guard and v in {"POST", "ANY", "GET"} and re.search(call, body):
                self.add("ai-open-endpoint", f, ln, f"{v} {path}")
        for p, t in self.all.items():
            if not re.search(call, t):
                continue
            for m in re.finditer(r"(?:system\s*:\s*|role['\"]?\s*:\s*['\"]system['\"]\s*,\s*['\"]?content['\"]?\s*:\s*|system\s*=\s*)f?(['\"`]{1,3})((?:(?!\1)[\s\S])*?)(\$\{|\{)([^}]*)\}", t):
                if re.search(r"input|message|prompt|query|question|body|req|user(?!Id|_id)|text|content", m[4], I):
                    self.add("ai-prompt-mixed", p, self.at(p, m.start()))
            for m in re.finditer(r"(?<![\w.])(?:eval|exec|new Function|execSync)\([^)\n]*(?:completion|response|content|answer|output|result|reply)", t, I):
                self.add("ai-output-run", p, self.at(p, m.start()))

    # ------------------------------------------------------------------ back end
    def backend(self):
        stored = r"prisma|supabase|\bdb\b|\bsql\b|query|pool|\.find|\.select\(|\.collection\(|fetch\(|axios|repository|service|Model|session\.|cursor|objects\.|redis|client|store|get[A-Z]\w+\(|load|read|env\.|kv\.|from\("
        for v, path, f, ln, body, t in self.handlers():
            if re.search(r"health|ping|status|version|config|robots|sitemap|manifest", path, I):
                continue
            m = re.search(r"(?:json|send|return|jsonify|Response)\s*\(?\s*(?:\[\s*\{|\{\s*\w+\s*:\s*\[\s*\{)[\s\S]{40,}", body)
            fake = re.search(r"\b(?:mock|fake|dummy|sample|placeholder|hard-?coded)\w*", body, I)
            if (m and not re.search(stored, body, I)) or (fake and not re.search(r"prisma|supabase|query\(|\.find\w*\(|INSERT|SELECT", body)):
                self.add("fake-endpoint", f, ln, f"{v} {path}")
            elif re.search(r"Math\.random\(\)", body) and re.search(r"json\(", body) and not re.search(stored, body, I):
                self.add("fake-endpoint", f, ln, f"{v} {path}")
            for n in re.findall(r"\b(\w+)\.push\(", body):
                d = re.search(r"(?m)^(?:export\s+)?(?:const|let|var)\s+" + re.escape(n) + r"\s*(?::[^=\n]+)?=\s*\[", t)
                if d:
                    self.add("memory-store", f, self.at(f, d.start()), n)
            if f.endswith(".py"):
                for n in re.findall(r"\b(\w+)\.append\(|\b(\w+)\[[^\]]+\]\s*=(?!=)", body):
                    n = n[0] or n[1]
                    d = re.search(r"(?m)^" + re.escape(n) + r"\s*(?::[^=\n]+)?=\s*(?:\[|\{|dict\(|list\()", t)
                    if d:
                        self.add("memory-store", f, self.at(f, d.start()), n)
            if v in {"POST", "PUT", "PATCH"} and f.endswith(JS) and re.search(r"req\.body|req(?:uest)?\.json\(\)|readBody\(", body) \
                    and not re.search(r"\.(?:safe)?[pP]arse(?:Async)?\(|validate|schema|typeof |joi|yup|Number\.is|if\s*\(\s*!\s*\w+|zValidator|constructEvent|isValid|assert", body, 0) and not re.search(r"zValidator|validate\(|ValidationPipe", t):
                self.add("input-unchecked", f, ln, f"{v} {path}")
            for m in re.finditer(r"(?:json|send)\(\s*\{[^}]*\b(?:error|message|details?)\s*:\s*(?:\(?\s*(?:e|err|error)\b(?: as \w+\))?(?:\.(?:message|stack))?|String\((?:e|err|error)\))", body):
                self.add("error-leak", f, ln, f"{v} {path}")
            for m in re.finditer(r"(?:jsonify|JSONResponse|detail)\s*[=(][^\n]*\bstr\((?:e|err|ex|exc|error)\)|traceback\.format_exc", body):
                self.add("error-leak", f, ln, f"{v} {path}")
            if v == "GET" and "*" not in path and re.search(r"\.findMany\(\s*\)|\.find\(\s*(?:\{\s*\})?\s*\)(?!\s*\.(?:limit|skip))|SELECT \* FROM \w+\s*['\"`;)]|\.objects\.all\(\)|\.query\.all\(\)", body) and not re.search(r"limit|paginat|take\s*:|\[:\d", body, I):
                self.add("query-unbounded", f, ln, f"{v} {path}")
        for p, t in self.all.items():
            for m in re.finditer(r"setTimeout\(\s*(?:async\s*)?\(\)\s*=>\s*\{([\s\S]{0,400}?)\}\s*,\s*\d{3,}|await new Promise\(\s*\(?\w*\)?\s*=>\s*setTimeout\([^)]*\)\s*\)", t):
                start = max([x.start() for x in re.finditer(r"(?:const|let|function)\s+\w+\s*(?:=\s*(?:async\s*)?\(|\()", t[:m.start()])] or [0])
                near = t[max(start, m.start() - 600):m.end() + 300].split("\nasync function")[0].split("\nfunction")[0]
                here = (m[1] or "") + t[m.end():m.end() + 300]
                fn = re.findall(r"(?:const|function)\s+(\w+)", t[max(0, m.start() - 600):m.start()])
                sending = re.search(r"submit|send|save|checkout|pay|book|order|contact|login|signup|signin|register|generate|upload", " ".join(fn[-2:]), I)
                if sending and re.search(r"success|toast|set(?:Submitted|Sent|Done|Loading|IsSubmitting|IsLoading|User)|navigate|push\(|return", here, I) and not re.search(r"fetch\(|axios|supabase|\bapi\b|mutate|trpc|invoke\(|retry|attempt|backoff", near, I):
                    self.add("fake-payment" if re.search(r"pay|checkout|card", " ".join(fn[-2:]) + here, I) else "fake-submit", p, self.at(p, m.start()))
            for m in re.finditer(r"(?:const|function)\s+(?:handle|on)Submit\w*[^{]*\{", t):
                body = block(t, m.end() - 1)
                work = re.sub(r"[\w.]*preventDefault\(\);?|set\w+\([^)]*\);?|console\.\w+\([^;]*\);?|alert\([^;]*\);?|toast[\w.]*\((?:\{[^}]*\}|[^;)]*)\);?|[{}\s;]", "", body)
                if not work and re.search(r"console\.|alert\(|toast", body):
                    self.add("fake-submit", p, self.at(p, m.start()))
            if p.endswith(JS + UIX) and not self.server(p):
                for m in re.finditer(r"import\s+[^'\"\n]*\bfrom\s+['\"]([^'\"]*(?:mock|dummy|sample|fake)[-_]?[^'\"]*)['\"]", t, I):
                    self.add("mock-imported", p, self.at(p, m.start()), m[1])
                for m in re.finditer(r"(?:const|let)\s+((?:mock|dummy|sample|fake)\w*)\s*(?::[^=\n]+)?=\s*[\[{]", t, I):
                    self.add("mock-imported", p, self.at(p, m.start()), m[1])
                for m in re.finditer(r"localStorage\.setItem\(\s*['\"`](\w*(?:orders|customers|invoices|products|users|bookings|tasks|patients|payments|appointments|clients|employees|leads|transactions)\w*)", t, I):
                    self.add("browser-database", p, self.at(p, m.start()), m[1])
                for m in re.finditer(r"(?:value|total|revenue|amount|count|views|sales|users|price|score|stat\w*)\w*['\"]?\s*[:=]\s*(?:Math\.(?:floor|round)\()?\s*Math\.random\(\)", t, I):
                    self.add("random-data", p, self.at(p, m.start()))
            raw = self.app.text[p]
            for m in re.finditer(r"(?://|#|/\*|\{/\*)\s*(?:(?:TODO|FIXME|HACK|XXX)\b[^\n]{0,60}\b(?:implement|replace|connect|real|for now|finish|add)|[^\n]{0,60}\b(?:replace (?:this )?with (?:a |the |your )?(?:real|actual)|connect to (?:a |the |your )?(?:real|actual)|in a real (?:app|application|world)|simulate (?:an? |the )?(?:api|network|request|server|delay|payment|sending|success)|mock (?:data|api|response)|not implemented|placeholder (?:for|until)))\b[^\n]{0,60}|raise NotImplementedError|throw new Error\(\s*['\"](?:Not implemented|TODO)", raw, I):
                if not re.search(r"polyfill|browser", m[0], I):
                    self.add("unfinished-code", p, raw.count("\n", 0, m.start()) + 1)
            for m in re.finditer(r"catch\s*(?:\([^)]*\))?\s*\{\s*\}|\.catch\(\s*\(\w*\)\s*=>\s*(?:\{\s*\}|null|undefined)\s*\)|except(?:\s+\w+(?:\s+as\s+\w+)?)?\s*:\s*\n?\s*pass\b", t):
                if re.search(r"//|/\*|#", raw[m.start():m.end()]):  # the author wrote down why
                    continue
                self.add("error-swallowed", p, self.at(p, m.start()), severity=None if self.server(p) and not m[0].startswith(".catch") else "low")
        # What the front end asks for, against what exists.
        own = [r for r in self.m["routes"]]
        if self.m["calls"] and (own or self.m["kind"] == "frontend-only application"):
            proxied = re.search(r"rewrites|proxy\s*:|\"rewrites\"|\[\[?redirects|proxy_pass", "\n".join(t for p, t in self.src.items() if re.search(r"\.config\.\w+$|vercel\.json|netlify\.toml|nginx", p)))
            rx = lambda q: re.compile("^" + re.escape(q).replace(r"\*", "[^/]+") + "/?$")
            for v, path, f, ln in self.m["calls"]:
                hit = [r for r in own if rx(r[1]).match(path) or rx(path).match(r[1])]
                if not hit:
                    if not proxied and not any("[..." in r[2] and path.startswith(r[1].rstrip("*")) for r in own):
                        self.add("route-missing", f, ln, f"{v} {path}")
                elif not any(r[0] in (v, "ANY") for r in hit):
                    self.add("method-mismatch", f, ln, f"asks {v} {path}; the server offers " + ", ".join(sorted({r[0] for r in hit})))

    # ------------------------------------------------------------------ database
    def database(self):
        money = r"(?:price|amount|total|balance|salary|cost|fee|subtotal|tax|discount)\w*"
        for p, t in self.src.items():
            if detect.TEST.search(p):
                continue
            if p.endswith(".prisma"):
                for m in re.finditer(r"(?m)^\s*(" + money + r")\s+Float\b", t, I):
                    self.add("money-float", p, self.at(p, m.start()), m[1])
                for m in re.finditer(r"(?m)^model\s+(\w+)", t):
                    b = block(t, m.start())
                    if not re.search(r"@id\b|@@id|@unique", b):
                        self.add("table-no-key", p, self.at(p, m.start()), m[1])
                    for r in [] if "MySQL" in self.m["stack"].get("database", []) else re.finditer(r"@relation\([^)]*fields\s*:\s*\[\s*(\w+)", b):
                        if not re.search(r"@@(?:index|unique|id)\(\s*(?:fields\s*:\s*)?\[\s*" + r[1] + r"\b|(?m:^\s*" + r[1] + r"\s+\S+[^\n]*@(?:unique|id))", b):
                            self.add("fk-no-index", p, self.at(p, m.start() + r.start()), f"{m[1]}.{r[1]}")
            if p.endswith(".sql") or (p.endswith(SERVER) and re.search(r"create\s+table", t, I)):  # tables made inside the program too
                for m in re.finditer(r"create\s+table\s+(?:if\s+not\s+exists\s+)?(?:\"?\w+\"?\.)?\"?(\w+)\"?\s*\(", t, I):
                    b = block(t, m.end() - 1, "(", ")")
                    if re.search(r"(?:drop\s+table\s+(?:if\s+exists\s+)?|alter\s+table\s+)(?:\"?\w+\"?\.)?\"?" + m[1] + r"\"?\s*(?:;|rename\s+to|cascade)", self_sql(self), I):
                        continue  # a later migration replaces it
                    if not m[1].startswith("_") and not re.search(r"primary\s+key", b, I) and not re.search(r"alter\s+table\s+(?:only\s+)?[\w.\"]*" + m[1] + r"\"?\s+add\s+(?:constraint\s+\S+\s+)?primary\s+key", self_sql(self), I):
                        self.add("table-no-key", p, self.at(p, m.start()), m[1])
                    for c in re.finditer(r"(?:^|[,(])\s*\"?(" + money + r")\"?\s+(?:float\d?|real|double(?:\s+precision)?)\b", b, I):
                        self.add("money-float", p, self.at(p, m.end() - 1 + c.start(1)), c[1])
                    if "MySQL" in self.m["stack"].get("database", []):  # it adds these indexes itself
                        continue
                    for c in re.finditer(r"(?m)^\s*(?:(?:constraint\s+\S+\s+)?foreign\s+key\s*\(\s*)?\"?(\w+)\"?\s*[\w)][^,\n]*\breferences\b", b, I):
                        if not re.search(r"primary key|unique", c[0], I) and not re.search(r"(?:index[^;]*on\s+[^;(]*\b" + m[1] + r"\"?\s*(?:using\s+\w+\s*)?\(\s*\"?|(?:primary\s+key|unique)\s*\(\s*\"?)" + c[1] + r"\b", self_sql(self), I):
                            self.add("fk-no-index", p, self.at(p, m.end() - 1 + c.start(1)), f"{m[1]}.{c[1]}")
            if p.endswith(".sql"):
                for m in re.finditer(r"\b(?:drop\s+(?:table|column)|truncate)\b[^;]*", t, I):
                    if not re.search(r"down\.sql$|rollback", p, I):
                        self.add("migration-destructive", p, self.at(p, m.start()))
                for m in re.finditer(r"\b(?:delete\s+from\s+[\w.\"]+|update\s+[\w.\"]+\s+set\s+[^;]*?)\s*;", t, I):
                    if not re.search(r"\bwhere\b", m[0], I) and not re.search(r"seed", p, I) and "$$" not in t[max(0, m.start() - 2000):m.start()]:
                        self.add("write-all-rows", p, self.at(p, m.start()))
        for p, t in self.all.items():
            for m in re.finditer(r"\b(?:Column|mapped_column)\(\s*(?:['\"]\w+['\"]\s*,\s*)?(?:db\.)?Float|FloatField\(", t):
                l = t[t.rfind("\n", 0, m.start()) + 1:m.start()]
                if re.search(money, l, I):
                    self.add("money-float", p, self.at(p, m.start()))
            q = r"(?:prisma\.\w+\.\w+|supabase[\s\S]{0,20}?\.from|\w*(?:db|pool|client|conn)\w*\.(?:query|execute|select|insert|update)|\w+\.find(?:One|ById|Unique|First)|session\.(?:query|execute)|cursor\.execute|\.objects\.(?:get|filter))\("
            for m in re.finditer(r"\bfor\s*\([^)]*\bof\b[^)]*\)\s*\{|\.(?:map|forEach)\(\s*async\b[^{]*\{", t):
                b = block(t, m.end() - 1)
                if re.search(r"await\s+" + q, b[:3000]):
                    self.add("query-in-loop", p, self.at(p, m.start()))
            if p.endswith(".py"):
                for m in re.finditer(r"(?m)^([ \t]*)for\s[^\n]*:\n((?:\1[ \t]+[^\n]*\n|\s*\n){1,30})", t):
                    if re.search(q, m[2]):
                        self.add("query-in-loop", p, self.at(p, m.start()))
            for m in re.finditer(r"synchronize\s*:\s*true|\.sync\(\s*\{\s*(?:force|alter)\s*:\s*true", t):
                self.add("schema-autosync", p, self.at(p, m.start()))
        for v, path, f, ln, body, t in self.handlers():
            m = re.search(r"new (?:PrismaClient|Pool|Client|MongoClient|Sequelize)\(", body)
            if m and "globalThis" not in t and not (v == "ANY" and ln == 1 and re.search(r"(?m)^(?:const|let|export)[^\n]*new (?:PrismaClient|Pool|MongoClient|Sequelize|Client)\(", t)):
                self.add("client-per-request", f, ln, m[0][4:-1])
        orm = self.m["stack"].get("orm", [])
        if orm and not any(re.search(r"migrat|alembic|drizzle/|db/schema\.rb", p, I) for p in self.app.paths):
            self.add("no-migrations", "(project)", 0, ", ".join(orm))
        sup = "Supabase" in self.m["stack"].get("database", [])
        if sup and not any(p.endswith(".sql") for p in self.app.paths):
            self.add("no-migrations", "(project)", 0, "Supabase tables and access rules are not in the code, so they could not be checked")

    # ------------------------------------------------------------------ front end
    def frontend(self):
        resolve, lower = detect.resolver(self.app), {p.lower(): p for p in self.app.paths}
        man = detect.manifests(self.app)
        node = {os.path.dirname(p): set(d) for p, d in man.items() if p.endswith("package.json")}
        names = {self.app.json(p).get("name") for p in man if p.endswith("package.json")}
        built = {"fs", "path", "http", "https", "crypto", "os", "url", "util", "stream", "events", "child_process", "buffer", "zlib", "assert", "net", "tls", "dns", "querystring", "readline", "worker_threads", "cluster", "perf_hooks", "async_hooks", "module", "process", "timers", "vm", "string_decoder", "tty", "v8", "server-only", "client-only", "react", "react-dom"}
        for p, imp, ln in detect.imports(self.app):
            if detect.DEV.search(p) and not p.endswith(UIX):
                continue
            r = resolve(p, imp)
            if r is None:
                if detect.TEST.search(p):
                    continue
                base = os.path.normpath(os.path.join(os.path.dirname(p), imp)).replace(os.sep, "/").lower() if imp.startswith(".") else re.sub(r"^[@~]/", "", imp).lower()
                hit = next((lower[k] for k in lower if any(k == base + e or k.endswith("/" + base + e) for e in ("", ".ts", ".tsx", ".js", ".jsx", ".vue", ".svelte", "/index.ts", "/index.tsx", "/index.js"))), None)
                self.add("case-mismatch" if hit else "import-missing", p, ln, f"{imp}" + (f" (the file is {hit})" if hit else ""))
            elif r is False and node and re.match(r"^(@[a-z0-9][\w.-]*/)?[a-z0-9][\w.-]*(/|$)", imp) and not imp.startswith("node:") and "supabase/functions/" not in p:
                pkg = "/".join(imp.split("/")[:2 if imp.startswith("@") else 1])
                near = [d for d in node if d == "" or p.startswith(d + "/")]
                have = set().union(*[node[d] for d in near]) if near else None
                if have and pkg not in have and "@types/" + pkg not in have and pkg not in built and pkg not in names and not detect.TEST.search(p) and not re.match(r"@?(virtual|astro|next|nuxt|svelte|\$)", pkg):
                    self.add("package-undeclared", p, ln, pkg)
        for p, t in self.all.items():
            if not p.endswith(JS + UIX):
                continue
            for m in re.finditer(r"\buse(?:Layout)?Effect\(\s*(?:\(\)|function\s*\(\))\s*(?:=>)?\s*\{", t):
                call, b = block(t, m.start(), "(", ")"), block(t, m.end() - 1)
                if re.search(r"setInterval\(|addEventListener\(|\.subscribe\(|new WebSocket\(", b) and not re.search(r"\breturn\s*(?:\(\)|function|[a-zA-Z_]\w*\s*;|\w+\s*\n)|return\s+\w+|once\s*:\s*true|signal", b):
                    self.add("effect-leak", p, self.at(p, m.start()))
                if re.search(r"\}\s*\)\s*$", call) and re.search(r"\bset[A-Z]\w*\(", b):
                    self.add("effect-loop", p, self.at(p, m.start()))
            if p.endswith((".tsx", ".jsx")):
                for m in re.finditer(r"\{\s*(?:new Date\(\)\.(?!getFullYear)\w+|Date\.now\(\)|Math\.random\(\))|useState\(\s*(?:window|localStorage|document)\.", t):
                    if set(self.m["stack"].get("framework", [])) & {"Next.js", "Remix", "Astro", "TanStack Start"}:
                        self.add("hydration-risk", p, self.at(p, m.start()))
                for m in re.finditer(r"key=\{\s*(?:i|idx|index)\s*\}", t):
                    self.add("list-key-index", p, self.at(p, m.start()))
            if self.client(p):
                for m in re.finditer(r"(?:await\s+)?(?<![\w.])fetch\(", t):
                    after, before = t[m.start():m.start() + 900], t[max(0, m.start() - 900):m.start()]
                    if not re.search(r"\.ok\b|\.status\b|\.catch\(|catch\s*[({]|onError|isError", after) and not re.search(r"queryFn|useSWR|mutationFn|fetcher", before[-200:]):
                        self.add("fetch-no-error", p, self.at(p, m.start()))
        # links to pages
        pages = self.m["pages"]
        if pages:
            rx = [re.compile("^" + re.escape(q.replace("//", "/")).replace(r"\*", ".+") + "/?$") for q in pages]
            files_ = {"/" + re.sub(r"^public/", "", p) for p in self.app.paths} | {"/" + p for p in self.app.paths}
            server = {r[1] for r in self.m["routes"]}
            catch_all = any("[..." in p and not re.search(r"/api/|not-?found|404", p) and re.search(r"(^|/)(app|pages)/", p) for p in self.app.paths)
            for p, t in self.all.items():
                for m in re.finditer(r"(?:href|to)=(?:\{\s*)?(['\"`])(/(?!/)(?:(?!\1).)*)\1|\b(?:navigate|router\.push|router\.replace)\(\s*(['\"`])(/(?!/)(?:(?!\3).)*)\3", t):
                    q = detect.norm_route(m[2] or m[4])
                    if q == "/" or re.search(r"^/api/|\.(?!html$)\w{2,5}$|^/\*", q) or q in files_ or q + ".html" in files_ or q in server or catch_all:
                        continue
                    if not any(r.match(q) for r in rx) and not any(re.match("^" + re.escape(q).replace(r"\*", "[^/]+") + "$", x) for x in pages):
                        self.add("page-missing", p, self.at(p, m.start()), q)
        fw = set(self.m["stack"].get("framework", []))
        names = " ".join(self.app.paths)
        if fw & {"React", "Next.js", "Vue", "Nuxt", "Svelte", "SvelteKit", "Remix"} and pages:
            boundary = re.search(r"ErrorBoundary|componentDidCatch|errorElement|onErrorCaptured|errorCaptured|errorComponent", self.everything) or re.search(r"(^|[/ ])(app/(\S*/)?(global-)?error|error|\+error|_error)\.\w+", names)
            missing = re.search(r"not-?found|404|path=[\"'{]+\*", names + self.everything, I) or "Next.js" in fw
            if not boundary or not missing:
                self.add("no-error-page", "(project)", 0, " and ".join(x for x in ("no error boundary" if not boundary else "", "no not-found page" if not missing else "") if x))
        for p in self.app.paths:
            if re.search(r"\.(png|jpe?g|gif|bmp)$", p, I) and not detect.TEST.search(p) and not detect.DEV.search(p):
                kb = os.path.getsize(os.path.join(self.app.root, p)) // 1024
                if kb > 700:
                    self.add("image-heavy", p, 0, f"{kb:,} KB")

    def interface(self):
        """The existing front-end scanner, sorted into the engine's checks."""
        if not any(p.endswith(tuple(audit_ui.EXT)) for p in self.all):
            return
        sev = {"HIGH": "high", "MEDIUM": "medium", "LOW": "low"}
        for f in audit_ui.scan(self.app.root)[0]:
            p = os.path.relpath(f["file"], self.app.root).replace(os.sep, "/")
            check = UI.get(f["rule"])
            if not check or (p != "." and p not in self.all) or re.search(r"e-?mails?[-_/]|\.email\.", p, I):  # mail programs need old-style markup
                continue
            conf = "look" if f["rule"] in {"LAY-26", "TYP-04", "ICO-08", "TYP-08", "CPY-09", "SLOP-01", "QA-12", "LAY-02", "COL-17"} else "likely"
            self._put(f["rule"], check, sev[f["severity"]], conf, f["message"], "", f"See rule {f['rule']} in the skill's modules", f["rule"], "(project)" if p == "." else p, f["line"], "" if f["line"] else f["message"])
        for p, t in self.all.items():
            for m in re.finditer(r"<title>\s*(Vite \+ \w+(?: \+ TS)?|React App|Document|My App|Create Next App|Lovable App|vite_react_shadcn_ts|Home)\s*</title>|title\s*:\s*['\"](Create Next App|My App|v0 App)['\"]|content=[\"'](Lovable Generated Project|Generated by create next app|Web site created using create-react-app)[\"']|description\s*:\s*['\"](Generated by create next app|Created with v0)['\"]|lovable\.dev/opengraph", t, I):
                self.add("template-left", p, self.at(p, m.start()))
        css = {p: t for p, t in self.all.items() if p.endswith((".css", ".scss", ".less", ".html") + UIX) and not re.search(r"e-?mails?[-_/]", p, I)}
        colours = collections.Counter(h.lower() for p, t in css.items() for h in re.findall(r"(?<!&)#[0-9a-fA-F]{6}\b(?![^<]*</(?:svg|path))", re.sub(r"--[\w-]+\s*:[^;]+;|<svg[\s\S]*?</svg>", "", t)))
        utils = {m for t in css.values() for m in re.findall(r"\b(?:bg|text|border)-((?:red|blue|green|yellow|purple|pink|indigo|gray|slate|zinc|neutral|stone|orange|amber|lime|emerald|teal|cyan|sky|violet|fuchsia|rose))-\d{2,3}\b", t)}
        radii = {m for t in css.values() for m in re.findall(r"border-radius\s*:\s*(\d+(?:\.\d+)?(?:px|rem))", t)}
        if len(colours) > 12:
            self.add("style-scatter", "(project)", 0, f"{len(colours)} different colours written directly in the code")
        if len(utils) > 9:
            self.add("style-scatter", "(project)", 0, f"{len(utils)} colour families: " + ", ".join(sorted(utils)))
        if len(radii) > 5:
            self.add("style-scatter", "(project)", 0, f"{len(radii)} corner sizes: " + ", ".join(sorted(radii)[:10]))
        libs = set(self.m["stack"].get("design", [])) & {"MUI", "Ant Design", "Chakra UI", "Mantine", "Bootstrap", "Radix UI", "Vuetify", "Angular Material"}
        if len(libs) > 1:
            self.add("ui-libraries", "(project)", 0, ", ".join(sorted(libs)))

    # ------------------------------------------------------------------ tests, delivery, running, upkeep
    def tests(self):
        files = {p: t for p, t in self.src.items() if detect.TEST.search(p) and os.path.splitext(p)[1] in detect.LANG}
        program = any(p.endswith(SERVER + UIX) for p in self.all)
        if not self.m["tests"] and program:
            self.add("no-tests", "(project)")
        elif not re.search(r"@playwright/test|playwright|cy\.visit|selenium|webdriver|detox|maestro|capybara|integration_test|Dusk", "\n".join(files.values()) + " ".join(self.deps), I) and self.m["pages"]:
            self.add("no-e2e", "(project)")
        for p, t in files.items():
            for m in re.finditer(r"\b(?:it|test|describe)\.(?:only|skip)\(|\bx(?:it|describe)\(|@pytest\.mark\.skip\b|@unittest\.skip\b|\bt\.Skip\(", t):
                self.add("test-skipped", p, self.at(p, m.start()))
            for m in re.finditer(r"\b(?:it|test)\(\s*(['\"`]).*?\1\s*,\s*(?:async\s*)?(?:\([^)]*\)\s*=>\s*|function\s*\w*\([^)]*\)\s*|\w+\s*=>\s*)\{", t):
                b = block(t, m.end() - 1)
                if not re.search(r"expect|assert|should|\bt\.\w+\(|toHave|verify|check\w*\(|throws|cy\.|waitFor|toBe", b):
                    self.add("test-empty", p, self.at(p, m.start()))
            for m in re.finditer(r"expect\(\s*(true|1)\s*\)\.to(?:Be|Equal)\(\s*\1\s*\)|(?m:^\s*assert True\s*$)", t):
                self.add("test-empty", p, self.at(p, m.start()))

    def infra(self):
        man, paths = detect.manifests(self.app), self.app.paths
        root_pkg = {p: self.app.json(p) for p in man if p.endswith("package.json")}
        for p, d in man.items():
            loose = [n for n, v in d.items() if str(v).strip() in {"*", "latest", "x"}]
            if loose:
                self.add("loose-version", p, 0, ", ".join(loose[:8]))
            if p.endswith("requirements.txt"):
                bare = [n for n, v in d.items() if not v]
                if bare:
                    self.add("loose-version", p, 0, ", ".join(bare[:8]))
        if root_pkg and any(d for p, d in man.items() if p in root_pkg) and not any(re.search(r"(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$", l) for l in self.m["lockfiles"]):
            self.add("no-lockfile", next(iter(root_pkg)))
        needs = [k for k, v in self.m["env"].items() if not v["documented"]]
        readme = " ".join(t for p, t in self.app.text.items() if re.search(r"readme[^/]*$", p, I))
        needs = [k for k in needs if k not in readme]
        if needs:
            self.add("env-undocumented", "(project)", 0, f"{len(needs)}: " + ", ".join(needs[:8]))
        for p, j in root_pkg.items():
            s = j.get("scripts") or {}
            if os.path.dirname(p) == "" and any((detect.label(d) or "").startswith(("framework", "backend")) for d in man[p]) and not ({"start", "build", "preview"} & set(s)):
                self.add("no-start", p)
            if re.search(r"\b(?:next dev|vite(?!\s+(?:build|preview))\s*$|nodemon|react-scripts start|tsx watch)", str(s.get("start", ""))) and self.m["stack"].get("deploy"):
                self.add("dev-server-prod", p, 0, f"start: {s['start']}")
        self.grep("dev-server-prod", r"(?m)^(?:CMD|ENTRYPOINT)[^\n]*(?:\bdev\b|runserver|--reload|flask['\", ]+run)", where={p: t for p, t in self.src.items() if "Dockerfile" in p and "dev" not in p.lower()})
        for p, t in self.all.items():
            for m in [] if "BaseSettings" in t else re.finditer(r"['\"`]https?://(?:localhost|127\.0\.0\.1)(?::\d+)?[^'\"`]*['\"`]", t):
                line = t[t.rfind("\n", 0, m.start()) + 1:t.find("\n", m.end()) if t.find("\n", m.end()) > 0 else len(t)]
                if not re.search(r"env|\|\||\?\?|getenv|default|DEV\b|console|print|listening|origins?|allowed|===|includes", line, I):
                    self.add("local-address", p, self.at(p, m.start()))
            for m in re.finditer(r"['\"`](?:/Users/\w+/|/home/(?!app|node|site|runner)\w+/|[A-Z]:\\\\?Users\\)", t):
                self.add("local-path", p, self.at(p, m.start()))
            if self.server(p) or re.search(r"(^|/)(index|app|main|server)\.\w+$", p):
                for m in re.finditer(r"\.listen\(\s*\d{4,5}\b", t):
                    self.add("port-fixed", p, self.at(p, m.start()))
        short = set(self.m["stack"].get("deploy", [])) & {"Vercel", "Netlify", "Cloudflare"} or ("serverless" == self.m["shape"] and not self.m["stack"].get("deploy", []) == ["Docker"])
        if short:
            self.grep("serverless-sqlite", r"new (?:Database|DatabaseSync|sqlite3\.Database)\(\s*['\"`](?!:memory:|file::memory)[^'\"`]+|provider\s*=\s*\"sqlite\"|writeFileSync?\(\s*(?:path\.join\([^)]*['\"]data|['\"`]\.?/?data)")
            for p, t in self.src.items():
                if p.endswith(".prisma") and re.search(r"provider\s*=\s*\"sqlite\"", t):
                    self.add("serverless-sqlite", p, self.at(p, re.search(r"provider\s*=\s*\"sqlite\"", t).start()))
        ci = {p: t for p, t in self.src.items() if re.search(r"^\.github/workflows/|^\.gitlab-ci\.yml$|^\.circleci/|azure-pipelines|bitbucket-pipelines", p)}
        if not ci and self.all:
            self.add("no-ci", "(project)")
        elif ci and self.m["tests"] and not re.search(r"\btest\b|pytest|vitest|jest|playwright|rspec|phpunit", "\n".join(ci.values())):
            self.add("ci-no-test", next(iter(ci)))
        for p, t in self.src.items():
            if not re.search(r"(^|/)Dockerfile[^/]*$", p):
                continue
            t = re.sub(r"(?m)^\s*#[^\n]*", "", t)
            stage = re.split(r"(?m)^FROM\s", t)[-1]
            if not re.search(r"(?m)^USER\s+(?!root|0)\S", stage) and not re.search(r"nonroot|distroless|unprivileged", stage):
                self.add("docker-root", p)
            for m in re.finditer(r"(?m)^FROM\s+(?:--platform=\S+\s+)?([^\s:@]+)(:latest)?\s*(?:AS\s+\w+)?\s*$", t, I):
                if m[1].lower() not in {x.lower() for x in re.findall(r"(?i)\bAS\s+(\w[\w-]*)", t)} and m[1] != "scratch" and "$" not in m[1]:
                    self.add("docker-latest", p, 0, m[1])
            ign = self.app.text.get(os.path.join(os.path.dirname(p), ".dockerignore").replace(os.sep, "/")) or self.app.text.get(".dockerignore") or ""
            if re.search(r"(?m)^(?:COPY|ADD)\s+(?:--\S+\s+)*\.\s", t) and not re.search(r"(?m)^\s*(?:\*\*/)?\.env|^\*", ign):
                self.add("docker-secrets", p)

    def reliability(self):
        obs = set(self.m["stack"].get("observability", [])) - {"Vercel Analytics", "PostHog", "Pino", "Winston", "structlog"}
        if any(p.endswith(SERVER + UIX) for p in self.all) and not obs and not re.search(r"Sentry|Bugsnag|Rollbar|Datadog|newrelic|captureException|reportError|ErrorReporting|Honeybadger|Crashlytics", self.everything):
            self.add("no-error-tracking", "(project)")
        backend = [b for b in self.m["stack"].get("backend", [])]
        if self.m["routes"] and backend and not re.search(r"health|/live|/ready|\bping\b|heartbeat", " ".join(r[1] for r in self.m["routes"]) + " ".join(self.app.paths), I) and not re.search(r"['\"]/?health", self.everything):
            self.add("no-health", "(project)")
        for p, t in self.all.items():
            if not self.server(p):
                continue
            for m in re.finditer(r"(?<![\w.])fetch\(\s*['\"`]https?://", t):
                if not re.search(r"signal|timeout", block(t, m.start(), "(", ")"), I):
                    self.add("no-timeout", p, self.at(p, m.start()))
            if p.endswith(".py"):
                for m in re.finditer(r"\brequests\.(?:get|post|put|patch|delete|request)\(", t):
                    if "timeout" not in block(t, m.start(), "(", ")"):
                        self.add("no-timeout", p, self.at(p, m.start()))

    def maintain(self):
        seen = collections.defaultdict(list)
        for p, t in self.all.items():
            n = t.count("\n") + 1
            if n > 600 and not p.endswith((".sql", ".css", ".html", ".prisma", ".graphql")) and not re.search(r"generated|types?/(?:supabase|database)|\.gen\.|locale|i18n|messages", p, I):
                self.add("file-huge", p, 0, f"{n:,} lines", severity="medium" if n > 900 else "low")
            if p.endswith((".css", ".sql", ".html", ".prisma")) or re.search(r"components/ui/|generated", p):
                continue
            rows = [(i, re.sub(r"\s+", " ", l.strip())) for i, l in enumerate(t.split("\n"), 1)]
            rows = [(i, l) for i, l in rows if len(l) > 12 and not re.match(r"import|export \{|from |\}|\)|\]", l)]
            for k in range(0, len(rows) - 11):
                seen[hash("\n".join(l for _, l in rows[k:k + 12]))].append((p, rows[k][0]))
        done, copies = set(), 0
        for places in seen.values():
            if len(places) > 1:
                a, b = places[0], places[1]
                pair = (a[0], b[0], a[1] // 40)
                if pair not in done and (a[0] != b[0] or abs(a[1] - b[1]) > 12):
                    done.add(pair)
                    copies += 1
                    if copies <= 15:
                        self.add("code-copied", a[0], a[1], f"also at {b[0]}:{b[1]}")
        for p, t in self.src.items():
            if re.search(r"(^|/)tsconfig(\.app)?\.json$", p) and re.search(r'"strict"\s*:\s*false|"noImplicitAny"\s*:\s*false', t):
                self.add("types-off", p, self.at(p, re.search(r'"strict"\s*:\s*false|"noImplicitAny"\s*:\s*false', t).start()))
            if re.search(r"next\.config\.\w+$", p):
                for m in re.finditer(r"ignoreBuildErrors\s*:\s*true|ignoreDuringBuilds\s*:\s*true", t):
                    self.add("types-off", p, self.at(p, m.start()))
        loose = sum(len(re.findall(r":\s*any\b|\bas any\b|@ts-ignore|@ts-nocheck|# type: ignore", self.app.text[p])) for p in self.all)
        if loose > 15:
            self.add("types-escaped", "(project)", 0, f"{loose} places")
        if self.all and not any(re.match(r"readme", p, I) for p in self.app.paths):
            self.add("no-readme", "(project)")


def self_sql(scan):
    if not hasattr(scan, "_sql"):
        scan._sql = "\n".join(t for p, t in scan.src.items() if p.endswith(".sql") or re.search(r"create\s+table", t, I))
    return scan._sql
