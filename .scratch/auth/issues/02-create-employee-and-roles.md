# 02: Create Employee and role rules

**What to build:** A logged-in Admin creates an Employee Account with a username and an initial password. The Employee logs in. Admin routes are for Admins only; every other authenticated route is for Employees only by default, so an Admin cannot reach inventory work and an Employee cannot manage Accounts. See the spec, sections "Access control" and "API contract".

**Blocked by:** 01 (Admin login and sessions).

**Status:** ready-for-agent

- [ ] The Account table gains a deactivated flag (default false) and created-by (the id of the Admin who created the Account; empty for Admins). A migration is generated and committed.
- [ ] `POST /employees` as an Admin with `{username, password}` answers `201 {id, username}` and records the Admin as created-by. The new Employee can log in and `GET /auth/me` shows role `employee`.
- [ ] Invalid username or password answers `400 {"error":"Invalid input", "details": ...}` naming the invalid fields. Any extra field, including `role`, answers 400.
- [ ] A username that is taken by any Account, Admin or Employee, in any letter case, answers `409 {"error":"Username taken"}`.
- [ ] Admin routes are mounted behind an explicit Admin-only guard. An Employee calling `POST /employees` gets `403 {"error":"Forbidden"}`.
- [ ] Every other authenticated route is Employee-only by default. A test route added through the app's configure hook answers 403 to an Admin and 200 to an Employee.
- [ ] `/auth/logout` and `/auth/me` keep working for both roles.
- [ ] Without a session, `POST /employees` answers 401.
- [ ] Tests go through HTTP. A test helper creates an Employee through `POST /employees` and returns that Employee's logged-in cookie.
- [ ] The README documents `POST /employees` and the role rule for new routes.
