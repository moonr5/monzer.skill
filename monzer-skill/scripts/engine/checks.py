"""What is judged: twelve categories, and the checks inside each one.

A check earns points only from evidence. `scan` checks can be partly judged by reading files; the others stay
unproven until something was run or looked at and recorded. Weights add up inside a category."""

CATEGORIES = [
    # key, name, weight in the overall score
    ("visual", "Visual design", 7), ("ux", "User experience", 9), ("accessibility", "Accessibility", 8), ("frontend", "Front-end quality", 9), ("backend", "Back-end quality", 10),
    ("database", "Database integrity", 9), ("security", "Security", 14), ("performance", "Performance", 7), ("testing", "Testing coverage", 8), ("infrastructure", "Infrastructure", 7),
    ("reliability", "Reliability", 7), ("maintainability", "Maintainability", 5)]

# id: (category, weight, judged by reading files, needs, what must be true, how to prove it)
# needs: "" always, "ui", "api", "db", "auth", "ai", "deploy"
CHECKS = {
    "VIS-HIERARCHY": ("visual", 3, 0, "ui", "Each screen has one clear focus, and type, spacing and colour follow a system", "Look at screenshots of the main screens at phone and desktop width"),
    "VIS-CONSISTENT": ("visual", 3, 1, "ui", "The same thing looks the same everywhere", "Compare buttons, cards, forms and headings across screens"),
    "VIS-ORIGINAL": ("visual", 2, 1, "ui", "It looks made for this product, not left over from a template", "Look at the first screen beside a stock template"),
    "UX-JOURNEY": ("ux", 4, 0, "ui", "The main journeys can be finished by a new user", "Do each journey in a real browser from an empty account"),
    "UX-WORKS": ("ux", 3, 1, "ui", "Every button, link and form does what it says", "Click every control on every screen"),
    "UX-STATES": ("ux", 2, 1, "ui", "Loading, empty, error and no-permission states exist and help", "Force each state in the browser"),
    "UX-COPY": ("ux", 1, 1, "ui", "No placeholder text; wording is clear", "Read every screen"),
    "A11Y-AUTO": ("accessibility", 3, 0, "ui", "No serious automated accessibility failures", "Run axe on every page"),
    "A11Y-MARKUP": ("accessibility", 3, 1, "ui", "Controls have names, labels and visible focus", "Read the markup"),
    "A11Y-KEYBOARD": ("accessibility", 3, 0, "ui", "Everything works by keyboard alone", "Do a journey with the keyboard"),
    "A11Y-REFLOW": ("accessibility", 2, 0, "ui", "No sideways scrolling at 320 px", "Open every page at 320 px"),
    "FE-BUILD": ("frontend", 3, 0, "ui", "The production build succeeds", "Run the build"),
    "FE-IMPORTS": ("frontend", 2, 1, "ui", "Every import points at something that exists", "Build or type-check"),
    "FE-RUNTIME": ("frontend", 3, 0, "ui", "No console errors or failed requests in use", "Open every page in a browser"),
    "FE-CORRECT": ("frontend", 2, 1, "ui", "State, effects and rendering are handled safely", "Read the components"),
    "BE-REAL": ("backend", 4, 1, "api", "Features are backed by real storage and real services", "Create something, restart the server, find it again"),
    "BE-CONTRACT": ("backend", 2, 1, "api", "The front end and the API agree", "Call each endpoint the front end uses"),
    "BE-VALIDATION": ("backend", 3, 1, "api", "The server checks everything it is sent", "Send missing, wrong and oversized input"),
    "BE-ERRORS": ("backend", 2, 1, "api", "Failures are caught, logged and reported without leaking detail", "Force a failure"),
    "BE-REPEAT": ("backend", 2, 1, "api", "Repeats and simultaneous requests do no harm", "Send the same request twice at once"),
    "DB-SCHEMA": ("database", 3, 1, "db", "Keys, constraints and types protect the data", "Read the schema; try to insert bad rows"),
    "DB-QUERIES": ("database", 2, 1, "db", "Queries are indexed, bounded and not repeated in loops", "Run the query plan on realistic data"),
    "DB-MIGRATIONS": ("database", 2, 1, "db", "Schema changes are recorded and safe on live data", "Apply them to a copy"),
    "DB-BACKUP": ("database", 3, 0, "db", "Backups exist and a restore has been tried", "Restore into a scratch database"),
    "SEC-SECRETS": ("security", 4, 1, "", "No secret is in the code, the browser or the history", "Search the code, the built files and the history"),
    "SEC-ACCESS": ("security", 5, 1, "api", "The server decides who may see and change each record", "Sign in as user A and ask for user B's records"),
    "SEC-INJECTION": ("security", 4, 1, "", "Input never becomes code, SQL, markup, a path or an address", "Send hostile input to each entry point"),
    "SEC-SESSION": ("security", 3, 1, "auth", "Passwords, tokens and sessions are handled safely", "Read the sign-in code; inspect the cookie"),
    "SEC-ABUSE": ("security", 2, 1, "api", "Expensive and guessable actions are rate limited", "Repeat sign-in until it is refused"),
    "SEC-CONFIG": ("security", 2, 1, "", "Origins, headers and debug settings are safe", "Read the live response headers"),
    "SEC-DEPS": ("security", 2, 0, "", "No known serious vulnerability in dependencies", "Run the package manager's audit"),
    "SEC-AI": ("security", 3, 1, "ai", "Untrusted text cannot steer the AI into harm, leaks or cost", "Try injected instructions; read which tools it can call"),
    "PERF-VITALS": ("performance", 4, 0, "ui", "Pages load fast and do not jump", "Measure LCP and CLS on a production build"),
    "PERF-LOADING": ("performance", 2, 1, "ui", "Images, fonts and scripts are the right size", "Read the build output and network log"),
    "PERF-API": ("performance", 3, 0, "api", "The API answers quickly with realistic data", "Time the slowest endpoints"),
    "TEST-EXIST": ("testing", 3, 1, "", "Tests cover the logic that matters", "Read the tests beside the risky code"),
    "TEST-PASS": ("testing", 4, 0, "", "The whole test suite passes", "Run it"),
    "TEST-E2E": ("testing", 3, 1, "ui", "The main journey is tested in a browser", "Run the browser tests"),
    "OPS-REPRODUCIBLE": ("infrastructure", 3, 1, "", "A clean checkout can be installed, configured and started", "Do it in an empty folder"),
    "OPS-PIPELINE": ("infrastructure", 2, 1, "", "Checks run by themselves before a release", "Read the last pipeline run"),
    "OPS-PORTABLE": ("infrastructure", 3, 1, "", "Nothing depends on the developer's own machine", "Run the production build with production-like settings"),
    "OPS-ROLLBACK": ("infrastructure", 2, 0, "", "A bad release can be undone", "Roll back once, on staging"),
    "REL-MONITOR": ("reliability", 3, 1, "", "Someone finds out when it breaks", "Cause an error and see the alert"),
    "REL-HEALTH": ("reliability", 2, 1, "api", "A health check proves the parts are reachable", "Stop the database and call it"),
    "REL-FAILURE": ("reliability", 3, 1, "", "Slow or broken outside services do not take the app down", "Block a service and use the app"),
    "MNT-STRUCTURE": ("maintainability", 3, 1, "", "Files are a readable size, without copied logic", "Read the largest files"),
    "MNT-TYPES": ("maintainability", 2, 1, "", "Type checks and linting are on and clean", "Run them"),
    "MNT-DOCS": ("maintainability", 2, 1, "", "A new developer can start from the README", "Follow it"),
}
SEVERITY = ["critical", "high", "medium", "low"]


def applies(check, model):
    need, st = CHECKS[check][3], model["stack"]
    if check == "FE-BUILD" and not st.get("framework") and not set(st.get("build", [])) & {"Vite", "webpack"} and not any("build" in s for s in model["scripts"].values()):
        return False  # files are served as written: there is nothing to build
    if not need:
        return True
    ui = model["kind"] in {"frontend-only application", "full-stack application", "mobile application", "desktop application"}
    managed = bool(set(st.get("database", [])) & {"Supabase", "Firebase", "Convex"})
    api = bool(model["routes"] or st.get("backend") or managed)
    return {"ui": ui, "api": api, "db": bool(st.get("database") or st.get("orm")), "auth": bool(st.get("auth") or managed or model.get("has_login")), "ai": bool(st.get("ai"))}[need]
