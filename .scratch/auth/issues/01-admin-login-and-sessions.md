# 01: Admin login and sessions

**What to build:** The server operator creates an Admin from the command line. The Admin logs in with username and password, gets a session cookie, sees their own Account through the "who am I" endpoint, and logs out. Without a session, only the health check and login answer; every other path, including unknown ones, answers 401. See the spec, sections "Authentication", "Access control", "API contract" and "Command-line scripts", and ADR 0002.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The schema has an Account table (id, username unique in lower case, password hash, role `admin` or `employee`, created-at) and a session table (token hash, Account id, created-at, expires-at). A Drizzle migration is generated and committed.
- [ ] Passwords are hashed with `scrypt` from Node's crypto module, with a random salt per password and a constant-time comparison. No new dependency.
- [ ] The Admin creation core function takes the database, username and password, checks them with the shared rules (username 3–32 characters from `a–z0–9._-` after lower-casing; password 12–128 characters), and creates an Account with role `admin`. A taken username is an error.
- [ ] The `admin:create` npm script asks for username and password in the terminal, calls the core function, opens the database from `DATABASE_FILE`, and exits with code 1 on error.
- [ ] `POST /auth/login` with valid credentials answers `200 {id, username, role}` and sets the cookie `session` with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` and a 7-day `Max-Age`. The username matches in any letter case.
- [ ] The session token is 32 random bytes; the database stores only its SHA-256 hash. Each login creates a new session; older sessions stay valid.
- [ ] Unknown username and wrong password both answer `401 {"error":"Invalid credentials"}`. A body that is not `{username, password}` strings answers `400 {"error":"Invalid input"}`.
- [ ] `GET /auth/me` answers `200 {id, username, role}` for a valid session.
- [ ] `POST /auth/logout` deletes the current session, clears the cookie and answers `204`. Other sessions of the same Account still work.
- [ ] The app dependencies accept an optional clock (`now`), defaulting to the current time. A session is rejected with 401 and deleted once its expires-at (login time plus 7 days) has passed, even if it was used in between.
- [ ] `GET /health` and `POST /auth/login` work without a session. Any other path without a valid session answers `401 {"error":"Unauthorized"}`, including a path that does not exist.
- [ ] An authenticated request to a path that does not exist still answers `404 {"error":"Not Found"}`. The existing 404 test is updated to log in first; a new test covers the anonymous 401 on an unknown path.
- [ ] Tests go through HTTP with supertest and an in-memory database, plus the core function for creating the Admin. A test helper creates an Admin and returns a logged-in cookie.
- [ ] The README documents the new endpoints and the `admin:create` script.
