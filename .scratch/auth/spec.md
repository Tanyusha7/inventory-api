# Spec: Authentication of Admins and Employees

Status: ready-for-agent

## Problem Statement

The inventory API has no authentication. Anyone who can reach the server could read or change inventory data once inventory endpoints exist. The shop has no way to give Employees personal Accounts, to stop an Employee who left from using the system, or to keep management of Accounts apart from work with the inventory.

## Solution

Every person who uses the API has an Account with a username, a password and exactly one role: Admin or Employee.

- An Admin manages Employee Accounts: creates them, lists them and deactivates them. An Admin does not work with the inventory.
- An Employee works with the inventory. An Employee cannot manage Accounts.
- Admins are created only from the server's command line. An Admin cannot create other Admins and cannot be deactivated. If an Admin leaves, the server operator resets that Admin's password from the command line.
- A person logs in with username and password. The server creates a session in the database and sends its token in a cookie. A session lives 7 days from login and is never extended. Deleting a session invalidates it at once.
- Without a session, only the health check and login are available. Every other route, including every future route, requires a session. By default, a new route is for Employees only.
- Repeated failed logins for one username are blocked for a while.

## User Stories

### Logging in and out

1. As an Employee, I want to log in with my username and password, so that I can work with the inventory.
2. As an Admin, I want to log in with my username and password, so that I can manage Employee Accounts.
3. As an Employee, I want my username to work in any letter case, so that I do not fail to log in because of Caps Lock or a capital first letter.
4. As an Employee, I want to stay logged in for up to 7 days, so that I do not type my password on every visit.
5. As a shop owner, I want a session to end 7 days after login even if it is in use, so that a stolen session cannot be used forever.
6. As an Employee, I want to log out, so that nobody else can use my session on a shared computer.
7. As an Employee, I want to stay logged in on several devices at once, so that I can use the warehouse terminal and my own laptop.
8. As an Employee, I want logging out on one device to leave my other devices logged in, so that I do not lose work elsewhere.
9. As an Employee, I want to see who I am logged in as, so that I know I use my own Account on a shared terminal.
10. As a frontend developer, I want an endpoint that returns the current Account and its role, so that the frontend can show the right screens.
11. As a frontend developer, I want login to return the Account's id, username and role, so that the frontend needs no extra request after login.
12. As a person who mistyped a password, I want a clear "invalid credentials" answer, so that I know to try again.
13. As a shop owner, I want the same answer for an unknown username and for a wrong password, so that an outsider cannot find out which usernames exist.

### Access rules

14. As a shop owner, I want every route except the health check and login to require a session, so that no data leaks to anonymous callers.
15. As a developer, I want every new route to require a session by default, so that I cannot expose data by forgetting a check.
16. As a developer, I want every new route to be for Employees only by default, so that an Admin does not see inventory data by accident.
17. As a developer, I want to mark a route as Admin-only explicitly, so that Account management is reachable only by Admins.
18. As a shop owner, I want an anonymous caller to get 401 even on a route that does not exist, so that outsiders cannot map the API.
19. As an Employee, I want a route that does not exist to answer 404 when I am logged in, so that I can tell a wrong URL from a missing login.
20. As a shop owner, I want an Employee who calls an Admin route to get 403, so that Employees cannot manage Accounts.
21. As a shop owner, I want an Admin who calls an Employee route to get 403, so that Account management stays apart from inventory work.
22. As a monitoring system, I want the health check to stay public, so that I can check the server without credentials.

### Session security

23. As a shop owner, I want the session token to be unreadable by page scripts, so that an injected script cannot steal it.
24. As a shop owner, I want the cookie to be sent only over HTTPS and only to our own site, so that other sites cannot act on behalf of a logged-in person.
25. As a shop owner, I want the database to store only a hash of each session token, so that a copy of the database gives nobody a live session.
26. As a shop owner, I want passwords to be stored only as salted hashes, so that a copy of the database does not reveal them.
27. As a shop owner, I want an expired session to be rejected and removed, so that old sessions do not pile up or work again.

### Admins

28. As the server operator, I want to create an Admin from the command line, so that the shop has a first Admin without any public registration.
29. As the server operator, I want to create more Admins from the command line, so that the shop can have a spare Admin.
30. As the server operator, I want the Admin creation script to ask for the password in the terminal, so that the password is not left in files or shell history.
31. As a shop owner, I want nobody to be able to create an Admin through the API, so that an Admin's Account cannot be used to spread Admin rights.
32. As the server operator, I want to reset an Admin's password from the command line, so that an Admin who left can no longer log in.
33. As the server operator, I want an Admin password reset to end all of that Admin's sessions, so that a session that is already open stops working too.
34. As the server operator, I want the reset script to refuse an Employee's username or an unknown username, so that I do not change the wrong Account.
35. As the server operator, I want an Admin password reset to clear the failed-login block for that Admin, so that the new password works at once.

### Managing Employees

36. As an Admin, I want to create an Employee Account with a username and an initial password, so that a new Employee can start work.
37. As an Admin, I want to be told when a username is already taken, so that I can pick another one.
38. As an Admin, I want invalid usernames and short passwords to be rejected with details, so that I can fix the input.
39. As an Admin, I want the API to refuse a role field when I create an Employee, so that nobody can sneak in Admin rights.
40. As an Admin, I want to see a list of all Employees, so that I know who has an Account.
41. As an Admin, I want the list to show who created each Employee, so that I can find Accounts that an Admin who left created, perhaps for themselves.
42. As an Admin, I want the list to show deactivated Employees too, with a flag, so that I see the full history.
43. As an Admin, I want the list sorted by username, so that I can find a person quickly.
44. As an Admin, I want to deactivate an Employee who left, so that they can no longer use the system.
45. As an Admin, I want deactivation to end the Employee's open sessions at once, so that a logged-in Employee who left is cut off immediately.
46. As an Admin, I want a repeated deactivation to succeed without error, so that a retry after a network error is safe.
47. As a shop owner, I want a Deactivated Employee's Account to be kept, so that future inventory records still show who did what.
48. As a shop owner, I want a Deactivated Employee who tries to log in to get the usual "invalid credentials" answer, so that the system reveals nothing about the Account.
49. As an Admin, I want deactivation of an Admin's id to be refused as not found, so that Admins cannot be deactivated through the API.
50. As an Admin, I want to give a returning Employee a new Account with a new username, so that they can work again without reactivation.

### Brute-force protection

51. As a shop owner, I want logins for a username to be blocked for 15 minutes after 3 failed attempts within 15 minutes, so that nobody can guess a password by trying many.
52. As a person who is blocked, I want a "too many attempts" answer, so that I know to wait instead of retrying.
53. As a shop owner, I want the failed-attempt count to survive a server restart, so that a restart does not reset the protection.
54. As a shop owner, I want the block to apply to Admins and Employees alike, so that Admin Accounts are not easier to attack.
55. As a warehouse team behind one shared IP address, I want the block to be per username and not per IP, so that one person's typos do not lock out the whole warehouse.

## Implementation Decisions

### Domain and schema

- One **Account** table holds both roles. Columns: id, username (unique, stored lower case), password hash, role (`admin` or `employee`), deactivated flag (default false), created-at time, created-by (the id of the Admin who created the Account; empty for Admins, which the command line creates).
- A **session** table: token hash (SHA-256 of the token), Account id, created-at time, expires-at time (created-at plus 7 days). One Account may have many sessions.
- A **failed login** record per username for brute-force protection (ticket 2): enough data to count failures in a 15-minute window and to know until when the username is blocked. It is keyed by username, so it also works for usernames that do not exist.
- The deactivated flag and created-by are added in ticket 2, together with Employee creation, so that later tickets need no migration of existing Employees.
- Migrations are generated with Drizzle Kit, as ADR 0001 describes.

### Authentication

- Follows ADR 0002 (session-based authentication with a cookie).
- Password hashing: `scrypt` from Node's built-in crypto module, with a random salt per password and a constant-time comparison. No new dependency.
- Session token: 32 random bytes, sent to the client as is; only its SHA-256 hash is stored.
- Cookie: name `session`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, `Max-Age` of 7 days.
- No CSRF tokens. `SameSite=Strict` and JSON-only request bodies are the protection.
- A session is valid while its expires-at time is in the future. An expired session that arrives in a request is deleted, and the request gets 401. There is no background cleanup.
- The deactivated flag is checked on login. Deactivation also deletes all sessions of the Employee, so a session check needs no extra deactivated check.

### Access control

- The app mounts the public routes first: the health check and login. After them, one authentication middleware runs for every other path, including unknown ones. So an anonymous request to any other path gets 401, and an Employee's request to an unknown path gets the existing 404. An Admin's request to an unknown path gets 403, because every path that is not an Admin or shared route is Employee-only.
- Role checks: routes for Admins are mounted under an explicit Admin-only guard. Every other authenticated route is Employee-only by default. The shared routes `/auth/logout` and `/auth/me` are the only exceptions and allow both roles. The wrong role gets 403.
- The app dependencies gain an optional clock (`now`), defaulting to the current time. Session expiry and the brute-force window read time only through it.

### API contract

All bodies are JSON. Error bodies have the shape `{"error": "<message>"}`, like the existing 404 and 500 answers.

| Method and path | Who | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /health` | anyone | — | unchanged | unchanged |
| `POST /auth/login` | anyone | `{username, password}` | `200 {id, username, role}` and the session cookie | `400 Invalid input`; `401 Invalid credentials` (unknown username, wrong password, Deactivated Employee); `429 Too many attempts` (ticket 2) |
| `POST /auth/logout` | Admin or Employee | — | `204`, deletes the current session, clears the cookie | `401 Unauthorized` |
| `GET /auth/me` | Admin or Employee | — | `200 {id, username, role}` | `401 Unauthorized` |
| `POST /employees` | Admin | `{username, password}`, no other fields | `201 {id, username}` | `400 Invalid input` with `details`; `401`; `403 Forbidden`; `409 Username taken` (also when an Admin has that username) |
| `GET /employees` | Admin | — | `200` array of `{id, username, deactivated, createdAt, createdBy: {id, username}}`, sorted by username | `401`; `403` |
| `POST /employees/:id/deactivate` | Admin | — | `204`, also when already deactivated | `401`; `403`; `404 Not Found` for an unknown id or an Admin's id |

- Usernames: 3 to 32 characters from `a–z`, `0–9`, `.`, `_`, `-`, after conversion to lower case.
- Passwords: 12 to 128 characters, any characters, no composition rules.
- `createdAt` is an ISO 8601 time in UTC.

### Brute-force protection (ticket 2)

- After 3 failed logins for one username within 15 minutes, every login for that username answers `429 {"error":"Too many attempts"}` for 15 minutes, even with the right password.
- The count is per username (lower case), stored in the database, and applies to Admins, Employees and unknown usernames alike.
- A successful login clears the count for that username.

### Command-line scripts

- Each script has two parts: a thin wrapper that reads input in the terminal, prints the result and sets the exit code; and a core function that takes the database and the input.
- `admin:create`: asks for username and password, checks them with the same rules as the API, and creates an Account with role `admin`. A taken username is an error. It can run many times.
- `admin:reset-password` (ticket 6): asks for username and new password. For an Admin's username, it sets the new password, deletes all that Admin's sessions and clears that username's failed-login count. For an Employee's username or an unknown username, it prints an error and exits with code 1.
- The scripts open the database from `DATABASE_FILE`, like the server.

### Tickets

The tickets are in the `issues` folder next to this spec.

1. Admin login and sessions: Account and session tables, `admin:create`, login, logout, `/auth/me`, the session check for all non-public paths, the clock.
2. Create Employee and role rules: `POST /employees`, the deactivated flag and created-by, the Admin-only guard and the Employee-only default. Blocked by 1.
3. Brute-force protection. Blocked by 1.
4. Deactivation of Employees. Blocked by 2.
5. List of Employees. Blocked by 2.
6. Admin password reset from the command line. Blocked by 1.

## Testing Decisions

- A good test checks behavior that a caller can see: HTTP status, body, cookie, and the effect on later requests. It does not read tables or call internal helpers to check results. Example: to prove deactivation ends sessions, a test makes a request with the Employee's old cookie and expects 401.
- Seam 1, HTTP: the app built with an in-memory database and driven with supertest. This covers login, logout, `/auth/me`, 401, 403 and 404 rules, cookie attributes, `POST /employees`, the list, deactivation and brute-force protection. Prior art: the existing health check and error handler tests.
- Seam 2, clock: tests pass their own `now` to the app and move it forward to test the 7-day session expiry and the 15-minute brute-force window. No fake global timers.
- Seam 3, command-line core functions: tests call the Admin creation and Admin password reset functions with an in-memory database, then check the result through seam 1 (the new password logs in; an old session gets 401). The terminal wrappers are not tested automatically; they are checked by hand.
- Test helpers create an Admin through the core function, log in over HTTP and return the cookie. Employees are created through `POST /employees` as that Admin.
- The existing 404 test changes: it must log in first, because an anonymous request to an unknown route now gets 401. A new test covers the anonymous 401 on an unknown route.
- The migrations test keeps passing because the project's migrations folder will now contain real migrations.

## Out of Scope

- Public registration of any kind.
- Reactivation of a Deactivated Employee. A returning Employee gets a new Account with a new username.
- Deactivation of Admins, and creation of Admins through the API.
- Password reset and password change for Employees, and password change by an Admin through the API.
- Changing an Account's role.
- Brute-force blocking per IP address.
- Background cleanup of expired sessions and old failed-login records.
- CORS, cross-origin frontends and non-browser clients.
- Filters and pagination for the list of Employees.
- Inventory endpoints.

## Further Notes

- Known risk: an Admin cannot be deactivated. An Admin who left keeps access until the server operator resets that Admin's password (ticket 6).
- Known risk: Employees have no password reset. An Employee who forgot the password needs a new Account until a reset ticket exists.
- Browsers drop `Secure` cookies on plain-HTTP origins other than `localhost`, for example a LAN IP address in development.
- Vocabulary follows `GLOSSARY.md`: Account, Admin, Employee, Deactivated Employee.
- Related decisions: ADR 0001 (stack), ADR 0002 (session-based authentication with a cookie).
