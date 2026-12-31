# 19 · Stacks: where each one usually breaks

Read only the parts that match the map. Versions change: check the project's lockfile, and the official documentation before relying on a detail.

## Contents
- [Apps made with AI builders](#apps-made-with-ai-builders)
- [React and Vite](#react-and-vite) · [Next.js](#nextjs) · [Vue, Nuxt, Svelte](#vue-nuxt-svelte)
- [Supabase](#supabase) · [Firebase](#firebase)
- [Node APIs](#node-apis) · [Python](#python) · [PHP, Ruby, Go, Java](#php-ruby-go-java)
- [Mobile](#mobile) · [Databases](#databases) · [Hosting](#hosting) · [Works here, fails online](#works-here-fails-online)

## Apps made with AI builders

Expect a good-looking surface over missing parts. In this order, ask: is data saved, who can read it, which buttons do nothing, what happens when a request fails?

| Made with | Usually | Look first at |
|---|---|---|
| **Lovable** | React, Vite, Tailwind, shadcn/ui, Supabase | Row level security on **every** table; policies that say `true`; service key in the browser; pages that hide things instead of the server refusing |
| **Bolt** | Vite front end, sometimes Express or Supabase | Data in memory or `localStorage`; no server at all; no lockfile |
| **v0** | Next.js, Tailwind, shadcn/ui | Components with sample data inside; no error, empty or loading state; buttons without a handler |
| **Replit** | One server for everything, often Express or Flask | Development server used live; default secrets; addresses and ports that exist only there |
| **Cursor, Claude Code, Windsurf** | Anything | The same thing solved three ways; unused files; tests that check nothing; swallowed errors; packages that do not exist or are misspelt |

- Work in the exported code or connected repository. If the owner still edits in the builder, ask how changes flow back, or the next prompt may overwrite the repair.
- Do not remove the builder's own files (`components.json`, `.replit`, lovable tagger) without checking what uses them.
- Tell the owner which repairs live outside the code, in the builder's or provider's dashboard.

## React and Vite

- Every `VITE_` value is public. So is anything imported by the page.
- Effects: clean up listeners, timers and requests; ignore answers that arrive late. State that can be calculated does not belong in an effect.
- One error boundary near the root and one per risky area. Refreshing `/orders/5` must work on the host, not only by clicking.
- Split code by route before anything cleverer. Measure first.

## Next.js

- **Server Actions and route handlers are public addresses.** Check the user and the record inside each one. A check in a page, layout or middleware alone is not enough.
- `NEXT_PUBLIC_` is public. Mark server-only modules with `import "server-only"`.
- Return only the fields the page needs: everything passed to a client component is sent to the browser.
- Know what is cached: private data must never enter a shared cache. Defaults differ between major versions.
- `error.tsx`, `not-found.tsx` and `loading.tsx` exist where people arrive. `ignoreBuildErrors` hides real faults.
- Database clients: one shared instance in development, a connection pool on serverless.

## Vue, Nuxt, Svelte

- `v-html` and `{@html}` need cleaned input. Nuxt: only `runtimeConfig` outside `public` is private; check access in `server/api`. SvelteKit: check in `+page.server` and `+server` files, as layout loads do not protect them.
- State declared at module level is shared between visitors during server rendering.

## Supabase

- The browser key is meant to be public, so **row level security is the whole defence**. It must be on for each table in an exposed schema, with policies for read, insert, update and delete.
- `using (true)` lets everyone in. A policy for `authenticated` lets in every person who can sign up. Insert and update also need `with check`, or a user can hand a record to someone else.
- Never trust `user_metadata` in a policy: the user can edit it. Keep roles in a table they cannot write.
- Views and `security definer` functions can bypass policies. Storage buckets need their own policies.
- The service role key belongs only on a server. Edge functions check the user unless they are webhooks, and those check a signature.
- **The files may not match the live project.** Ask the owner to open the dashboard's Security Advisor, or test with two accounts.

## Firebase

- Rules are the defence. `allow read, write: if true`, or a date that has not passed, is open to the world. `request.auth != null` only means "anyone who signed up".
- Rules are not filters: a query that could return forbidden records fails. Test rules in the emulator.
- Callable functions check `auth` and the record. Add App Check and a budget alert.

## Node APIs

- Express 4 does not catch errors from async handlers; Express 5 does. The error handler has four parameters and comes last.
- Validate the body with the project's validator. Take named fields only. Set a body size limit.
- `cors()` with no options allows every site. Behind a proxy, set `trust proxy` to the real number of hops, or rate limits count everyone as one person, or can be avoided.
- Close properly on `SIGTERM`. Outgoing requests need a time limit.
- NestJS: guards on the class, `ValidationPipe({ whitelist: true })`. Fastify: a schema on each route.

## Python

- **Flask:** `debug=True` lets anyone run code; use gunicorn or similar online. `render_template_string` with input is code execution.
- **FastAPI:** blocking calls inside `async def` stop the whole server. Give `response_model`, so private fields do not leave. Access checks go in dependencies.
- **Django:** run `python manage.py check --deploy`. Watch `DEBUG`, `ALLOWED_HOSTS`, `SECRET_KEY`, `csrf_exempt`, `fields = "__all__"`, `.raw()`, and loops without `select_related`.
- Never `pickle.loads` or `yaml.load` on input. Pin versions with a lockfile.

## PHP, Ruby, Go, Java

- **Laravel:** `APP_DEBUG=false`; `$fillable` rather than `$guarded = []`; policies on each action; `{!! !!}` prints raw markup; only `public/` is served.
- **Plain PHP:** prepared statements, `htmlspecialchars` on output, `password_hash`, a new session ID after sign-in.
- **Rails:** strong parameters without `permit!`; find through the owner (`current_user.orders.find`); no text joined into `where`.
- **Go:** the default HTTP client and server have no time limit. Check every `err`. Close `rows`. Use `html/template`.
- **Spring:** list what is public and refuse the rest; close actuator endpoints; do not return entities; watch lazy loading in loops.

## Mobile

- Anything in the app can be read by its users: keys go on a server. Tokens go in Keychain or Keystore (`expo-secure-store`), not AsyncStorage.
- Test on a real small phone: keyboard over fields, no network, app closed halfway, large text, permission refused, back gesture.
- Old versions stay installed for months, so the API must keep serving them.
- `browser_check.mjs` works only for the web build. Use the platform's own tools (Maestro, Detox, Flutter tests) for the rest.

## Databases

- Rules belong in the database too: keys, `NOT NULL`, unique, references. An application check alone loses to two requests at once.
- Money as whole minor units or exact decimals. Times in UTC with their zone known.
- An index for each foreign key and each filter used on a big table; prove it with the query plan on realistic data.
- SQLite is fine for one server with a real disk. It loses data on serverless hosts, whose disk is temporary. Turn on `foreign_keys` for each connection.
- MongoDB: an object from the user inside a query is an injection. Use a schema and unique indexes.

## Hosting

- **Vercel, Netlify and similar:** no lasting disk, time limits per request, many short processes. Memory, local files, timers and in-memory rate limits do not work across them.
- **Render, Railway, Fly and similar:** listen on `PORT` and on `0.0.0.0`; the disk is temporary unless a volume is attached; add the health check.
- **Docker:** exact base version, a non-root user, `.dockerignore`, no secrets in layers.
- **Pipelines:** tests before deploy, least permission, no secrets for code from strangers.

## Works here, fails online

Check in this order:
1. A setting exists here but not there. Compare names, never print values.
2. The build differs from development: run the production build locally.
3. `localhost`, `http://` or a personal folder in the code.
4. Capital letters in file names: they matter on Linux.
5. A package listed only for development, or no lockfile.
6. Saved to disk or memory on a host that forgets.
7. The database refuses the host, or the migration never ran there.
8. Origins, cookies (`Secure`, `SameSite`, domain) and sign-in return addresses.
9. Refreshing an inner page gives 404.
10. Another version of Node or Python, or another time zone.
