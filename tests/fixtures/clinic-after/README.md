# SmileCare booking

Patients book a visit; staff see, call and cancel. Node 22.13 or newer, Express and SQLite.

    npm ci
    cp .env.example .env
    npm run password -- "at least 12 characters"    # put the printed line in .env
    npm start                                       # http://localhost:3000, staff at /admin
    npm test

**Data.** Everything is in the file named by `DB_FILE`. New versions update it by themselves and first leave a copy beside it, named `clinic.db.before-…`. To go back: stop the server, put the older code and that copy in place, start again. The server also makes one copy a day in `BACKUP_DIR` and keeps 14. They are on the same machine, so also copy that folder somewhere else; nothing here does that for you.

**Hosting.** Needs one server with a disk that survives restarts, behind HTTPS. Remove `INSECURE_COOKIES` there. `GET /api/health` answers when the database can be read. Set `ALERT_URL` to be told about errors.
