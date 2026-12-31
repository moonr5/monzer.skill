"""Find out what an application is made of. Reads files only; never runs or imports the project's code."""
import collections, json, os, re, subprocess

SKIP = {"node_modules", ".git", "dist", "build", ".next", ".nuxt", ".output", ".svelte-kit", "out", "coverage", "vendor", "__pycache__",
        ".venv", "venv", "env", ".quality", "target", ".turbo", ".cache", "Pods", ".gradle", ".dart_tool", "bin", "obj", ".expo", "site-packages"}
LANG = {".ts": "TypeScript", ".tsx": "TypeScript", ".mts": "TypeScript", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript", ".cjs": "JavaScript",
        ".vue": "Vue", ".svelte": "Svelte", ".astro": "Astro", ".html": "HTML", ".css": "CSS", ".scss": "CSS", ".less": "CSS", ".py": "Python", ".rb": "Ruby",
        ".php": "PHP", ".go": "Go", ".java": "Java", ".kt": "Kotlin", ".cs": "C#", ".rs": "Rust", ".swift": "Swift", ".dart": "Dart", ".ex": "Elixir",
        ".exs": "Elixir", ".sql": "SQL", ".prisma": "Prisma", ".graphql": "GraphQL", ".sh": "Shell", ".tf": "Terraform"}
TEXT = set(LANG) | {".json", ".toml", ".yml", ".yaml", ".rules", ".env", ".example", ".md", ".xml", ".gradle", ".erb", ".ejs", ".hbs", ".twig", ".conf", ".ini", ".cfg", ".properties"}
MAX = 1_000_000
# Copies of other people's libraries kept in the project: not the owner's code to repair.
VENDORED = re.compile(r"(^|/)(public|static|assets|wwwroot|js|css)/(.*/)?(font-?awesome|fa/|bootstrap[\w.-]*\.(js|css)|jquery|vendors?/|plugins/|lib/)", re.I)
TEST = re.compile(r"(^|/)(tests?|__tests__|spec|e2e|cypress|playwright|fixtures|__mocks__|testdata)/|\.(test|spec|stories|cy)\.|(^|/)test_[^/]+\.py$|_test\.(go|py|rb|dart)$|(^|/)(conftest|tests)\.py$", re.I)
DEV = re.compile(r"^(?:(?:packages|apps|services)/[^/]+/|[\w-]*(?:backend|frontend|server|client|api|web)/)?(scripts?|tools?|docs?|examples?|artifacts|seeds?|seeders|database/seed\w*|\.github|\.storybook)/|(^|/)(db-?)?(seeds?|setup|reset|db-reset|migrate)\.\w+$|\.config\.\w+$|\.d\.ts$|\.gen\.\w+$|(^|/)(generated|__generated__)/|(^|/)Gruntfile", re.I)

# dependency name (or prefix ending in *) -> (kind, label)
DEPS = {
    "next": "framework:Next.js", "react": "framework:React", "vue": "framework:Vue", "nuxt": "framework:Nuxt", "@angular/core": "framework:Angular", "svelte": "framework:Svelte",
    "@sveltejs/kit": "framework:SvelteKit", "astro": "framework:Astro", "@remix-run/react": "framework:Remix", "react-router": "routing:React Router", "react-router-dom": "routing:React Router",
    "@tanstack/react-router": "routing:TanStack Router", "@tanstack/react-start": "framework:TanStack Start", "solid-js": "framework:Solid",
    "react-native": "mobile:React Native", "expo": "mobile:Expo", "@capacitor/core": "mobile:Capacitor", "@ionic/react": "mobile:Ionic", "electron": "desktop:Electron", "flutter": "mobile:Flutter",
    "express": "backend:Express", "fastify": "backend:Fastify", "koa": "backend:Koa", "hono": "backend:Hono", "@nestjs/core": "backend:NestJS", "@trpc/server": "api:tRPC",
    "graphql": "api:GraphQL", "@apollo/server": "api:GraphQL", "graphql-yoga": "api:GraphQL", "socket.io": "api:WebSocket", "ws": "api:WebSocket",
    "django": "backend:Django", "flask": "backend:Flask", "fastapi": "backend:FastAPI", "djangorestframework": "api:Django REST", "streamlit": "framework:Streamlit",
    "rails": "backend:Rails", "sinatra": "backend:Sinatra", "laravel/framework": "backend:Laravel", "symfony/framework-bundle": "backend:Symfony",
    "github.com/gin-gonic/gin": "backend:Gin", "github.com/labstack/echo": "backend:Echo", "github.com/gofiber/fiber": "backend:Fiber", "github.com/go-chi/chi": "backend:chi",
    "spring-boot": "backend:Spring Boot", "actix-web": "backend:Actix", "axum": "backend:Axum", "microsoft.aspnetcore": "backend:ASP.NET Core",
    "@supabase/supabase-js": "database:Supabase", "@supabase/ssr": "database:Supabase", "supabase": "database:Supabase", "firebase": "database:Firebase", "firebase-admin": "database:Firebase",
    "pg": "database:PostgreSQL", "postgres": "database:PostgreSQL", "@neondatabase/serverless": "database:PostgreSQL (Neon)", "@vercel/postgres": "database:PostgreSQL", "psycopg": "database:PostgreSQL",
    "psycopg2": "database:PostgreSQL", "psycopg2-binary": "database:PostgreSQL", "asyncpg": "database:PostgreSQL", "mysql2": "database:MySQL", "mysql": "database:MySQL", "pymysql": "database:MySQL",
    "better-sqlite3": "database:SQLite", "sqlite3": "database:SQLite", "mongodb": "database:MongoDB", "mongoose": "database:MongoDB", "pymongo": "database:MongoDB", "redis": "database:Redis",
    "ioredis": "database:Redis", "@upstash/redis": "database:Redis", "convex": "database:Convex",
    "@prisma/client": "orm:Prisma", "prisma": "orm:Prisma", "drizzle-orm": "orm:Drizzle", "typeorm": "orm:TypeORM", "sequelize": "orm:Sequelize", "knex": "orm:Knex", "sqlalchemy": "orm:SQLAlchemy",
    "flask-sqlalchemy": "orm:SQLAlchemy", "gorm.io/gorm": "orm:GORM",
    "next-auth": "auth:Auth.js", "@auth/core": "auth:Auth.js", "@clerk/*": "auth:Clerk", "@auth0/*": "auth:Auth0", "better-auth": "auth:Better Auth", "passport": "auth:Passport",
    "jsonwebtoken": "auth:JWT", "jose": "auth:JWT", "pyjwt": "auth:JWT", "python-jose": "auth:JWT", "flask-login": "auth:Flask-Login", "devise": "auth:Devise", "iron-session": "auth:iron-session",
    "express-session": "auth:express-session", "bcrypt": "auth:bcrypt", "bcryptjs": "auth:bcrypt", "argon2": "auth:Argon2",
    "stripe": "integration:Stripe", "@stripe/*": "integration:Stripe", "openai": "ai:OpenAI", "@anthropic-ai/sdk": "ai:Anthropic", "anthropic": "ai:Anthropic", "@google/generative-ai": "ai:Google", "@google/genai": "ai:Google",
    "ai": "ai:Vercel AI SDK", "@ai-sdk/*": "ai:Vercel AI SDK", "langchain": "ai:LangChain", "@langchain/*": "ai:LangChain", "resend": "integration:Resend", "@sendgrid/mail": "integration:SendGrid", "nodemailer": "integration:SMTP email",
    "twilio": "integration:Twilio", "@aws-sdk/*": "integration:AWS", "boto3": "integration:AWS", "cloudinary": "integration:Cloudinary", "algoliasearch": "integration:Algolia",
    "bullmq": "jobs:BullMQ", "bull": "jobs:Bull", "inngest": "jobs:Inngest", "celery": "jobs:Celery", "rq": "jobs:RQ", "sidekiq": "jobs:Sidekiq", "node-cron": "jobs:node-cron", "@trigger.dev/sdk": "jobs:Trigger.dev",
    "tailwindcss": "design:Tailwind CSS", "@radix-ui/*": "design:Radix UI", "@mui/material": "design:MUI", "antd": "design:Ant Design", "@chakra-ui/react": "design:Chakra UI", "@mantine/core": "design:Mantine",
    "bootstrap": "design:Bootstrap", "class-variance-authority": "design:shadcn-style components", "styled-components": "design:styled-components", "@emotion/react": "design:Emotion", "vuetify": "design:Vuetify", "@angular/material": "design:Angular Material",
    "lucide-react": "design:Lucide icons", "framer-motion": "design:Motion", "motion": "design:Motion", "recharts": "design:Recharts", "chart.js": "design:Chart.js",
    "@tanstack/react-query": "state:TanStack Query", "swr": "state:SWR", "zustand": "state:Zustand", "redux": "state:Redux", "@reduxjs/toolkit": "state:Redux Toolkit", "pinia": "state:Pinia", "jotai": "state:Jotai", "mobx": "state:MobX",
    "zod": "validation:Zod", "yup": "validation:Yup", "joi": "validation:Joi", "valibot": "validation:Valibot", "pydantic": "validation:Pydantic", "react-hook-form": "validation:React Hook Form",
    "vitest": "test:Vitest", "jest": "test:Jest", "mocha": "test:Mocha", "@playwright/test": "test:Playwright", "cypress": "test:Cypress", "@testing-library/*": "test:Testing Library", "pytest": "test:pytest", "phpunit/phpunit": "test:PHPUnit",
    "rspec-rails": "test:RSpec", "axe-core": "test:axe-core", "@axe-core/*": "test:axe-core", "supertest": "test:Supertest", "msw": "test:MSW",
    "vite": "build:Vite", "webpack": "build:webpack", "turbo": "build:Turborepo", "nx": "build:Nx", "typescript": "build:TypeScript", "eslint": "build:ESLint", "@biomejs/biome": "build:Biome", "ruff": "build:Ruff",
    "@sentry/*": "observability:Sentry", "sentry-sdk": "observability:Sentry", "pino": "observability:Pino", "winston": "observability:Winston", "structlog": "observability:structlog", "@opentelemetry/*": "observability:OpenTelemetry",
    "prom-client": "observability:Prometheus", "posthog-js": "observability:PostHog", "@vercel/analytics": "observability:Vercel Analytics",
    "express-rate-limit": "protection:rate limit", "@upstash/ratelimit": "protection:rate limit", "@fastify/rate-limit": "protection:rate limit", "slowapi": "protection:rate limit", "flask-limiter": "protection:rate limit", "helmet": "protection:security headers",
    "next-intl": "i18n:next-intl", "i18next": "i18n:i18next", "react-i18next": "i18n:i18next", "vue-i18n": "i18n:vue-i18n",
    "lovable-tagger": "made-with:Lovable", "@replit/*": "made-with:Replit",
}
FILES = [(r"(^|/)Dockerfile[^/]*$", "deploy:Docker"), (r"(^|/)(docker-)?compose[^/]*\.ya?ml$", "deploy:Docker Compose"), (r"(^|/)vercel\.json$", "deploy:Vercel"), (r"(^|/)netlify\.toml$", "deploy:Netlify"),
         (r"(^|/)wrangler\.(toml|jsonc?)$", "deploy:Cloudflare"), (r"(^|/)fly\.toml$", "deploy:Fly.io"), (r"(^|/)render\.yaml$", "deploy:Render"), (r"(^|/)railway\.(json|toml)$", "deploy:Railway"), (r"(^|/)Procfile$", "deploy:Procfile"),
         (r"(^|/)serverless\.ya?ml$", "deploy:Serverless Framework"), (r"\.tf$", "deploy:Terraform"), (r"(^|/)(Chart\.yaml|kustomization\.ya?ml)$", "deploy:Kubernetes"), (r"(^|/)nginx[^/]*\.conf$", "deploy:nginx"),
         (r"^\.github/workflows/.+\.ya?ml$", "ci:GitHub Actions"), (r"^\.gitlab-ci\.yml$", "ci:GitLab CI"), (r"^\.circleci/", "ci:CircleCI"), (r"(^|/)supabase/(config\.toml|migrations/)", "database:Supabase"),
         (r"(^|/)(firebase\.json|firestore\.rules)$", "database:Firebase"), (r"(^|/)components\.json$", "design:shadcn/ui"), (r"(^|/)\.storybook/", "design:Storybook"),
         (r"^\.replit$|^replit\.(md|nix)$", "made-with:Replit"), (r"^\.bolt/", "made-with:Bolt"), (r"^\.(cursor/|cursorrules$)", "made-with:Cursor"), (r"^\.windsurf(rules$|/)", "made-with:Windsurf"), (r"^(CLAUDE\.md$|\.claude/)", "made-with:Claude Code"),
         (r"(^|/)AndroidManifest\.xml$", "mobile:Android"), (r"\.xcodeproj/", "mobile:iOS"), (r"(^|/)manage\.py$", "backend:Django"), (r"(^|/)artisan$", "backend:Laravel")]
ENV = [re.compile(p) for p in (r"process\.env\.([A-Z][A-Z0-9_]+)", r"process\.env\[\s*['\"]([A-Z][A-Z0-9_]+)", r"import\.meta\.env\.([A-Z][A-Z0-9_]+)", r"os\.environ(?:\.get\(|\[)\s*['\"]([A-Z][A-Z0-9_]+)", r"os\.getenv\(\s*['\"]([A-Z][A-Z0-9_]+)",
                                r"\benv\(\s*['\"]([A-Z][A-Z0-9_]+)", r"ENV(?:\.fetch\(|\[)\s*['\"]([A-Z][A-Z0-9_]+)", r"os\.Getenv\(\s*\"([A-Z][A-Z0-9_]+)", r"System\.getenv\(\s*\"([A-Z][A-Z0-9_]+)", r"Deno\.env\.get\(\s*['\"]([A-Z][A-Z0-9_]+)")]
ENV_BUILTIN = {"NODE_ENV", "PORT", "HOST", "CI", "DEV", "PROD", "MODE", "SSR", "BASE_URL", "HOME", "PATH", "TZ", "VERCEL", "VERCEL_ENV", "VERCEL_URL", "NEXT_RUNTIME", "SUPABASE_URL_INTERNAL", "PWD", "USER", "DEBUG", "LOG_LEVEL"}


def git(root, *args):
    try:
        r = subprocess.run(["git", "-c", "core.fsmonitor=", "-C", root, *args], capture_output=True, text=True, timeout=30)
        return r.stdout if r.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        return None


class App:
    """The project's files, read once. Paths are relative and use /."""

    def __init__(self, root):
        self.root = os.path.abspath(root)
        self.paths, self.text, self.skipped = [], {}, []
        for d, dirs, names in os.walk(self.root):
            dirs[:] = sorted(x for x in dirs if x not in SKIP and not os.path.islink(os.path.join(d, x)))
            for n in sorted(names):
                full = os.path.join(d, n)
                rel = os.path.relpath(full, self.root).replace(os.sep, "/")
                if os.path.islink(full):
                    continue
                self.paths.append(rel)
                ext = os.path.splitext(n)[1].lower()
                if not (ext in TEXT or n.startswith((".env", "Dockerfile")) or n in {"Gemfile", "Procfile", "Makefile", "go.mod", "artisan", ".gitignore", ".dockerignore", ".replit"} or n.startswith("requirements")):
                    continue
                if n in {"package-lock.json", "composer.lock", "pnpm-lock.yaml"} or ".min." in n or VENDORED.search(rel):
                    continue
                try:
                    if os.path.getsize(full) > MAX:
                        self.skipped.append(rel)
                        continue
                    with open(full, encoding="utf-8", errors="replace") as h:
                        t = h.read()
                    if len(t) > 5000 and ext in {".js", ".css", ".mjs", ".cjs"} and len(t) / (t.count("\n") + 1) > 400:
                        continue  # minified: somebody else's code, and slow to search
                    self.text[rel] = t
                except OSError:
                    self.skipped.append(rel)
        tracked = git(self.root, "ls-files", "-z")
        self.tracked = set(tracked.split("\0")) if tracked is not None else None

    def code(self, *exts, tests=False, dev=False):
        for p, t in self.text.items():
            if (not exts or os.path.splitext(p)[1] in exts) and (tests or not TEST.search(p)) and (dev or not DEV.search(p)):
                yield p, t

    def json(self, path):
        try:
            return json.loads(self.text.get(path, "null")) or {}
        except ValueError:
            return {}


def manifests(app):
    """Declared dependencies: {manifest: {name: version}}."""
    out = {}
    for p, t in app.text.items():
        n = p.rsplit("/", 1)[-1]
        deps = {}
        if n == "package.json":
            j = app.json(p)
            for k in ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies"):
                if isinstance(j.get(k), dict):
                    deps.update({a: str(b) for a, b in j[k].items()})
        elif n.startswith("requirements") and n.endswith(".txt"):
            for m in re.finditer(r"(?m)^\s*([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*([=<>~!][^#;\n]*)?", t):
                deps[m[1].lower().replace("_", "-")] = (m[2] or "").strip()
        elif n == "pyproject.toml":
            for m in re.finditer(r"[\"']([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*([=<>~!][^\"';]*)?[\"']", " ".join(re.findall(r"dependencies\s*=\s*\[(.*?)\]\s*(?:\n|$)", t, re.S))):
                deps[m[1].lower()] = (m[2] or "").strip()
            sec = re.search(r"\[tool\.poetry\.dependencies\](.*?)(?:\n\[|\Z)", t, re.S)
            for m in re.finditer(r"(?m)^([A-Za-z0-9][\w.-]*)\s*=\s*(.+)$", sec[1] if sec else ""):
                deps[m[1].lower()] = m[2].strip("\"' ")
        elif n == "Gemfile":
            deps = {m[1]: m[2] or "" for m in re.finditer(r"(?m)^\s*gem\s+['\"]([^'\"]+)['\"](?:\s*,\s*['\"]([^'\"]+))?", t)}
        elif n == "composer.json":
            j = app.json(p)
            deps = {**(j.get("require") or {}), **(j.get("require-dev") or {})}
        elif n == "go.mod":
            deps = {re.sub(r"/v\d+$", "", m[1]): m[2] for m in re.finditer(r"(?m)^\s*(?:require\s+)?([\w.-]+\.[\w.-]+/\S+)\s+(v\S+)", t)}
        elif n in ("pom.xml", "build.gradle", "build.gradle.kts") or n.endswith((".csproj",)):
            for key in ("spring-boot", "microsoft.aspnetcore", "junit"):
                if key in t.lower():
                    deps[key] = ""
        elif n == "Cargo.toml":
            sec = re.search(r"\[dependencies\](.*?)(?:\n\[|\Z)", t, re.S)
            deps = {m[1]: m[2] for m in re.finditer(r"(?m)^([\w-]+)\s*=\s*(.+)$", sec[1] if sec else "")}
        elif n == "pubspec.yaml":
            deps = {"flutter": ""} if "flutter:" in t else {}
        else:
            continue
        out[p] = deps
    return out


def label(dep):
    if dep in DEPS:
        return DEPS[dep]
    return next((v for k, v in DEPS.items() if k.endswith("*") and dep.startswith(k[:-1])), None)


def norm_route(p):
    """/users/:id, /users/[id], /users/{id}, /users/${x} -> /users/*"""
    p = re.split(r"[?#]", p)[0]
    p = re.sub(r"\$\{[^}]*\}|<[^>]+>|\{[^}]+\}|\[\[?\.{0,3}[^\]]+\]?\]|:[A-Za-z_]\w*\??", "*", p)
    return ("/" + p.strip("/")).replace("//", "/")


def routes(app):
    """Server endpoints we can recognise: (method, path, file, line). Mounted prefixes are followed for Express and FastAPI."""
    out, prefixes = [], collections.defaultdict(set)
    line = lambda t, i: t.count("\n", 0, i) + 1
    for p, t in app.code(".js", ".ts", ".mjs", ".cjs", ".py"):
        for m in re.finditer(r"\.use\(\s*['\"`](/[^'\"`]*)['\"`]\s*,\s*(?:[^)]*,\s*)?(?:require\(\s*['\"]([^'\"]+)['\"]\s*\)|(\w+))", t):
            target = m[2]
            if not target:
                i = re.search(r"(?:import\s+(?:\{[^}]*\b)?" + re.escape(m[3]) + r"\b[^'\"]*from\s*|\b" + re.escape(m[3]) + r"\s*=\s*require\(\s*)['\"]([^'\"]+)['\"]", t)
                target = i[1] if i else None
            if target and target.startswith("."):
                prefixes[re.sub(r"\.\w+$", "", os.path.normpath(os.path.join(os.path.dirname(p), target)).replace(os.sep, "/"))].add(m[1])
        for m in re.finditer(r"include_router\(\s*(\w+)(?:\.\w+)?[^)]*?prefix\s*=\s*['\"]([^'\"]+)", t):
            prefixes["py:" + m[1]].add(m[2])
    for p, t in app.code(".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs", ".py", ".php", ".rb", ".go", ".java", ".kt"):
        ext = os.path.splitext(p)[1]
        stem = re.sub(r"\.\w+$", "", p)
        if ext in {".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs"}:
            m = re.search(r"(?:^|/)(?:src/)?app/(.*?)/?route$", stem)
            if m:
                path = norm_route("/".join(s for s in m[1].split("/") if not re.match(r"^\(.*\)$|^@", s)))
                found = [(x[1] or x[2], x.start()) for x in re.finditer(r"export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b|export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\b", t)]
                found += [(v, x.start()) for x in re.finditer(r"export\s*(?:const\s*)?\{([^}]*)\}", t) for v in re.findall(r"\b(GET|POST|PUT|PATCH|DELETE)\b", x[1])]
                out += [(v, path, p, line(t, i)) for v, i in found]
                continue
            m = re.search(r"(?:^|/)(?:src/)?pages/(api/.*)$", stem)
            if m and "export default" in t:
                out.append(("ANY", norm_route(re.sub(r"/index$", "", m[1])), p, 1))
                continue
            m = re.search(r"(?:^|/)supabase/functions/([^/]+)/index$", stem)
            if m:
                out.append(("ANY", "/functions/v1/" + m[1], p, 1))
                continue
            m = re.search(r"(?:^|/)server/(api|routes)/(.+?)(?:\.(get|post|put|patch|delete))?$", stem)
            if m and "defineEventHandler" in t:
                out.append(((m[3] or "any").upper(), norm_route(("api/" if m[1] == "api" else "") + re.sub(r"/?index$", "", m[2])), p, 1))
                continue
            m = re.search(r"(?:^|/)routes/(.*?)/?\+server$", stem)
            if m:
                out += [(x[1], norm_route(m[1]), p, line(t, x.start())) for x in re.finditer(r"export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b", t)]
                continue
            pre = prefixes.get(stem) or prefixes.get(re.sub(r"/index$", "", stem)) or {""}
            for x in re.finditer(r"\b(\w*(?:app|router|server|route|api|fastify)\w*)\.(get|post|put|patch|delete|all)\(\s*['\"`](/[^'\"`]*|)['\"`]\s*,", t, re.I):
                if re.search(r"axios|client|http$|fetch", x[1], re.I):
                    continue
                out += [("ANY" if x[2] == "all" else x[2].upper(), norm_route(b + x[3]), p, line(t, x.start())) for b in pre]
            ctl = re.search(r"@Controller\(\s*(?:['\"]([^'\"]*)['\"])?\s*\)", t)
            if ctl:
                out += [(x[1].upper(), norm_route((ctl[1] or "") + "/" + (x[2] or "")), p, line(t, x.start())) for x in re.finditer(r"@(Get|Post|Put|Patch|Delete)\(\s*(?:['\"]([^'\"]*)['\"])?\s*\)", t)]
        elif ext == ".py":
            rp = {m[1]: m[2] for m in re.finditer(r"(\w+)\s*=\s*(?:APIRouter|Blueprint)\([^)]*?(?:url_)?prefix\s*=\s*['\"]([^'\"]+)", t)}
            mod = os.path.basename(stem)
            for x in re.finditer(r"@(\w+)\.(get|post|put|patch|delete)\(\s*['\"]([^'\"]*)", t):
                for b in prefixes.get("py:" + x[1]) or prefixes.get("py:" + mod) or {""}:
                    out.append((x[2].upper(), norm_route(b + rp.get(x[1], "") + x[3]), p, line(t, x.start())))
            for x in re.finditer(r"@(\w+)\.route\(\s*['\"]([^'\"]*)['\"]([^)]*)\)", t):
                for v in re.findall(r"['\"](GET|POST|PUT|PATCH|DELETE)['\"]", x[3]) or ["GET"]:
                    out.append((v, norm_route(rp.get(x[1], "") + x[2]), p, line(t, x.start())))
            for x in re.finditer(r"\b(?:re_)?path\(\s*r?['\"]([^'\"]*)['\"]\s*,\s*(?!include)", t):
                out.append(("ANY", norm_route(x[1].strip("^$")), p, line(t, x.start())))
        elif ext == ".php":
            base = "/api" if p.endswith("routes/api.php") else ""
            out += [(x[1].upper(), norm_route(base + "/" + x[2]), p, line(t, x.start())) for x in re.finditer(r"Route::(get|post|put|patch|delete|any)\(\s*['\"]([^'\"]*)", t)]
        elif ext == ".rb" and p.endswith("routes.rb"):
            out += [(x[1].upper(), norm_route(x[2]), p, line(t, x.start())) for x in re.finditer(r"(?m)^\s*(get|post|put|patch|delete)\s+['\"]([^'\"]+)", t)]
            out += [("ANY", "/" + x[1], p, line(t, x.start())) for x in re.finditer(r"(?m)^\s*resources?\s+:(\w+)", t)]
        elif ext == ".go":
            out += [(x[1].upper(), norm_route(x[2]), p, line(t, x.start())) for x in re.finditer(r"\.(GET|POST|PUT|PATCH|DELETE|Get|Post|Put|Patch|Delete)\(\s*\"(/[^\"]*)\"", t)]
            out += [(x[1] or "ANY", norm_route(x[2]), p, line(t, x.start())) for x in re.finditer(r"\.HandleFunc\(\s*\"(?:(GET|POST|PUT|PATCH|DELETE) )?(/[^\"]*)\"", t)]
        elif ext in {".java", ".kt"}:
            base = re.search(r"@RequestMapping\(\s*(?:value\s*=\s*|path\s*=\s*)?\"([^\"]*)\"[^)]*\)\s*(?:@\w+[^\n]*\s*)*(?:public\s+)?class", t)
            out += [(x[1].upper(), norm_route((base[1] if base else "") + "/" + (x[2] or "")), p, line(t, x.start())) for x in re.finditer(r"@(Get|Post|Put|Patch|Delete)Mapping(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?\"([^\"]*)\")?", t)]
    return sorted(set(out), key=lambda r: (r[1], r[0], r[2]))


def calls(app):
    """Requests the front end makes to its own API: (method, path, file, line)."""
    out = []
    for p, t in app.code(".js", ".ts", ".jsx", ".tsx", ".mjs", ".vue", ".svelte", ".html"):
        for m in re.finditer(r"(?:\bfetch|\baxios(?:\.(get|post|put|patch|delete))?|\$fetch|\buseFetch|\buseSWR(?:<[^>]*>)?|\bapi\.(get|post|put|patch|delete))\(\s*(['\"`])(/(?:api|functions)/(?:(?!\3).)*)\3", t):
            tail = t[m.end():m.end() + 160].split("fetch(")[0]
            v = m[1] or m[2] or (re.search(r"method\s*:\s*['\"](\w+)", tail) or [0, "GET"])[1]
            more = "/*" if re.match(r"\s*\+", t[m.end():]) and m[4].endswith("/") else ""  # "/api/orders/" + id
            out.append((v.upper(), norm_route(m[4] + more), p, t.count("\n", 0, m.start()) + 1))
    return out


def pages(app):
    out = set()
    for p, t in app.code(".js", ".ts", ".jsx", ".tsx", ".vue", ".svelte", ".astro", ".html"):
        s = re.sub(r"\.\w+$", "", p)
        m = re.search(r"(?:^|/)(?:src/)?app/(.*?)/?page$", s) or re.search(r"(?:^|/)(?:src/)?routes/(.*?)/?\+page$", s)
        if m:
            out.add(norm_route("/".join(x for x in m[1].split("/") if not re.match(r"^\(.*\)$|^@", x))))
            continue
        m = re.search(r"(?:^|/)(?:src/)?pages/(?!api/)([a-z\[][\w\[\].-]*(?:/[\w\[\].-]+)*)$", s)
        if m and not re.search(r"(^|/)_", m[1]):
            out.add(norm_route(re.sub(r"(^|/)index$", "", m[1])))
        out |= {norm_route(re.sub(r"/_\w+|\(\w+\)", "", x)) for x in re.findall(r"createFileRoute\(\s*['\"]([^'\"]+)", t)}
        out |= {norm_route(x) for x in re.findall(r"<Route\b[^>]*\bpath=[{\"']+([^\"'}]+)", t)}
        m = re.match(r"(?:public/|static/|www/)?([^/]+\.html)$", p)
        if m:
            out |= {"/" + m[1]} | ({"/"} if m[1] == "index.html" else set())
    return sorted(out)


def resolver(app):
    """Returns resolve(file, import) -> path | None (missing) | False (package or not ours to judge)."""
    have = set(app.paths)
    alias, bases = [], []
    for p in app.text:
        if re.search(r"(^|/)(tsconfig[\w.]*|jsconfig)\.json$", p):
            t = re.sub(r"(?m)^\s*//.*$|/\*.*?\*/", "", app.text[p], flags=re.S) if '"@/*"' not in app.text[p] else app.text[p]
            base = (re.search(r'"baseUrl"\s*:\s*"([^"]+)"', t) or [0, "."])[1]
            if '"baseUrl"' in t:
                bases.append((os.path.dirname(p), os.path.normpath(os.path.join(os.path.dirname(p), base)).replace(os.sep, "/")))
            for m in re.finditer(r'"([^"\s]+)/\*"\s*:\s*\[\s*"([^"]+)/\*"', t):
                alias.append((os.path.dirname(p), m[1] + "/", os.path.normpath(os.path.join(os.path.dirname(p), base, m[2])).replace(os.sep, "/")))
        elif re.search(r"(^|/)vite\.config\.\w+$", p):
            m = re.search(r"['\"]?@['\"]?\s*:\s*[^,\n]*['\"]\.?/?(src|app)/?['\"]", app.text[p])
            if m:
                alias.append((os.path.dirname(p), "@/", os.path.normpath(os.path.join(os.path.dirname(p), m[1])).replace(os.sep, "/")))
    exts = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".vue", ".svelte", ".astro", ".json", ".css", ".scss", ".d.ts", "/index.ts", "/index.tsx", "/index.js", "/index.jsx", "/index.mjs", "/index.vue", "/index.d.ts"]

    def resolve(f, imp):
        imp = re.split(r"[?#]", imp)[0]
        if imp.startswith("."):
            cands = [os.path.normpath(os.path.join(os.path.dirname(f), imp)).replace(os.sep, "/")]
        else:
            cands = [("" if d == "." else d + "/") + imp[len(a):] for scope, a, d in alias if imp.startswith(a) and (not scope or f.startswith(scope + "/"))]
            if not cands:
                for scope, b in bases:  # "baseUrl" lets project files be named like packages
                    c = imp if b == "." else f"{b}/{imp}"
                    hit = next((c + e for e in exts if c + e in have), None)
                    if hit and (not scope or f.startswith(scope + "/")):
                        return hit
                return False
        for c in cands:
            for e in exts:
                if c + e in have:
                    return c + e
            if re.search(r"\.(js|mjs|jsx)$", c):  # TypeScript written with .js endings
                for e in (".ts", ".tsx", ".mts"):
                    if re.sub(r"\.\w+$", "", c) + e in have:
                        return re.sub(r"\.\w+$", "", c) + e
        if any(c.startswith("..") or re.search(r"(^|/)(generated|__generated__|dist|build|\.\w[\w-]*)(/|$)|\.gen$", c) for c in cands):
            return False  # outside the folder we were given, or made by a build step
        return None
    return resolve


IMPORT = re.compile(r"(?m)(?:^\s*(?:import|export)\b[^'\"\n;]*?(?:\n[^'\"\n;]*?){0,40}?from\s*|^\s*import\s*|\brequire\(\s*|\bimport\(\s*)['\"]([^'\"\n]+)['\"]")


def imports(app):
    for p, t in app.code(".js", ".ts", ".jsx", ".tsx", ".mjs", ".cjs", ".mts", ".vue", ".svelte", ".astro", tests=True, dev=True):
        clean = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m[0]), t, flags=re.S)
        clean = re.sub(r"(?m)^\s*//[^\n]*", "", clean)
        for m in IMPORT.finditer(clean):
            yield p, m[1], clean.count("\n", 0, m.start(1)) + 1


def langs_php(src):
    return any(p.endswith(".php") for p, _ in src)


def inspect(app):
    man = manifests(app)
    tags = collections.defaultdict(set)
    for deps in man.values():
        for d in deps:
            v = label(d)
            if v:
                tags[v.split(":")[0]].add(v.split(":", 1)[1])
    for p in app.paths:
        for rx, v in FILES:
            if re.search(rx, p):
                tags[v.split(":")[0]].add(v.split(":", 1)[1])
    schema = "\n".join(t for p, t in app.text.items() if p.endswith(".prisma"))
    m = re.search(r"provider\s*=\s*\"(postgresql|mysql|sqlite|mongodb|sqlserver|cockroachdb)\"", schema)
    if m:
        tags["database"].add({"postgresql": "PostgreSQL", "mysql": "MySQL", "sqlite": "SQLite", "mongodb": "MongoDB"}.get(m[1], m[1]))
    src = [(p, t) for p, t in app.code()]
    blob = lambda *e: "\n".join(t for p, t in src if p.endswith(e))
    if re.search(r"(?m)^\s*(import sqlite3|from sqlite3)|sqlite:///|node:sqlite", blob(".py", ".js", ".mjs", ".ts")):
        tags["database"].add("SQLite")
    if re.search(r"(?m)^\s*(from|import) http\.server|node:http|require\(['\"]http['\"]\)", blob(".py", ".js", ".mjs", ".ts")) and not tags["backend"]:
        tags["backend"].add("plain HTTP server")
    if langs_php(src) and not tags["backend"]:
        tags["backend"].add("plain PHP")
    if "SvelteKit" in tags["framework"]:
        tags["framework"].discard("Svelte")
    langs = collections.Counter()
    for p in app.paths:
        l = LANG.get(os.path.splitext(p)[1].lower())
        if l and p in app.text:
            langs[l] += app.text[p].count("\n") + 1
    rts, cls, pgs = routes(app), calls(app), pages(app)
    used = collections.defaultdict(list)
    for p, t in app.code(dev=True):
        if os.path.splitext(p)[1] in {".md", ".json"}:
            continue
        for rx in ENV:
            for m in rx.finditer(t):
                if m[1] not in ENV_BUILTIN and not re.match(r"PLAYWRIGHT|CI_|ANALYZE$|TEST_", m[1]):
                    used[m[1]].append(f"{p}:{t.count(chr(10), 0, m.start()) + 1}")
    documented = set()
    for p, t in app.text.items():
        if re.search(r"(^|/)(\.env[\w.-]*|[\w.-]*env[\w.-]*example)$", p):
            documented |= set(re.findall(r"(?m)^\s*#?\s*(?:export\s+)?([A-Z][A-Z0-9_]+)\s*=", t))
    resolve = resolver(app)
    graph, packages = collections.Counter(), set()

    def area(p):
        s = p.split("/")
        s = s[1:] if s[0] in {"src", "app", "lib"} and len(s) > 2 else s
        return "/".join(p.split("/")[:len(p.split("/")) - len(s) + 1]) if "/" in p else "(root)"
    for p, imp, _ in imports(app):
        if TEST.search(p):
            continue
        r = resolve(p, imp)
        if r and area(p) != area(r):
            graph[(area(p), area(r))] += 1
        elif r is False:
            packages.add(imp)
    has_ui = bool(tags["framework"] or pgs or any(p.endswith((".html", ".erb", ".ejs", ".twig", ".hbs")) for p, _ in src))
    has_api = bool(rts or tags["backend"])
    managed = tags["database"] & {"Supabase", "Firebase", "Convex"}
    services = [p for p in man if man[p] is not None and not TEST.search(p)]
    compose = "\n".join(t for p, t in app.text.items() if re.search(r"compose[^/]*\.ya?ml$", p))
    builds = len({x.rstrip("/") for x in re.findall(r"(?m)^\s+(?:build|context)\s*:\s*['\"]?([^\s'\"#]+)", compose)})
    kind = ("mobile application" if tags["mobile"] else "desktop application" if tags["desktop"] else "full-stack application" if has_ui and (has_api or managed) else "frontend-only application" if has_ui else "backend service" if has_api
            else "library or script" if src else "no application code found")
    shape = ("microservices" if builds >= 3 else "monorepo" if len(services) > 2 else "serverless" if rts and tags["framework"] & {"Next.js", "Nuxt", "SvelteKit", "Remix"} or any("supabase/functions" in r[2] for r in rts) else "single application")
    pm = [n for n in ("package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb", "bun.lock", "poetry.lock", "uv.lock", "Pipfile.lock", "Gemfile.lock", "composer.lock", "go.sum", "Cargo.lock") if any(p.rsplit("/", 1)[-1] == n for p in app.paths)]
    scripts = {p: app.json(p).get("scripts") or {} for p in man if p.endswith("package.json")}
    return {"root": app.root, "kind": kind, "shape": shape, "files": len(app.paths), "read": len(app.text), "too_large": app.skipped, "languages": dict(langs.most_common()),
            "stack": {k: sorted(v) for k, v in sorted(tags.items()) if v}, "manifests": {p: len(d) for p, d in man.items()}, "lockfiles": pm, "scripts": scripts,
            "pages": pgs, "routes": [list(r) for r in rts], "calls": [list(c) for c in cls],
            "env": {k: {"used": v[:5], "documented": k in documented} for k, v in sorted(used.items())},
            "tests": sum(1 for p in app.paths if TEST.search(p) and os.path.splitext(p)[1] in LANG and re.search(r"\.(test|spec|cy)\.|test_|_test\.|Test\.", p)),
            "graph": [[a, b, n] for (a, b), n in graph.most_common(60)], "packages": sorted(packages), "git": app.tracked is not None}


def markdown(m):
    s = m["stack"]
    L = [f"# Application map", "", f"**{m['kind'].capitalize()}**, {m['shape']}. {m['read']} files read of {m['files']}.", ""]
    names = [("framework", "Front end"), ("mobile", "Mobile"), ("desktop", "Desktop"), ("backend", "Back end"), ("api", "API style"), ("database", "Database"), ("orm", "Data access"), ("auth", "Sign-in"), ("integration", "Outside services"), ("ai", "AI"),
             ("jobs", "Background jobs"), ("design", "Design system"), ("state", "State"), ("routing", "Routing"), ("validation", "Validation"), ("i18n", "Languages"), ("test", "Test tools"), ("build", "Build"), ("deploy", "Deployment"), ("ci", "CI"), ("observability", "Monitoring"),
             ("protection", "Protection"), ("made-with", "Traces of")]
    L += ["| Layer | Found |", "|---|---|"] + [f"| {n} | {', '.join(s[k])} |" for k, n in names if k in s]
    L += [f"| Languages | {', '.join(f'{k} {v:,} lines' for k, v in list(m['languages'].items())[:6])} |", f"| Automated test files | {m['tests']} |", ""]
    if m["graph"]:
        ids = {}
        L += ["## How the parts depend on each other", "", "```mermaid", "graph LR"]
        for a, b, n in m["graph"][:25]:
            for x in (a, b):
                ids.setdefault(x, f"n{len(ids)}")
            L.append(f'  {ids[a]}["{a}"] -->|{n}| {ids[b]}["{b}"]')
        L += ["```", ""]
    if m["pages"]:
        L += [f"## Pages ({len(m['pages'])})", "", ", ".join(f"`{p}`" for p in m["pages"][:60]), ""]
    if m["routes"]:
        L += [f"## Endpoints ({len(m['routes'])})", "", "| Method | Path | Where |", "|---|---|---|"] + [f"| {r[0]} | `{r[1]}` | {r[2]}:{r[3]} |" for r in m["routes"][:80]] + [""]
    if m["env"]:
        L += ["## Environment variables (names only)", ""] + [f"- `{k}`{'' if v['documented'] else ' (not in an example file)'}: {v['used'][0]}" for k, v in m["env"].items()] + [""]
    L += ["This map comes from reading files. Routes built at run time, unusual frameworks and settings kept in a hosting dashboard do not appear in it."]
    return "\n".join(L) + "\n"
