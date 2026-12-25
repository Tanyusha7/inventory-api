# 03: Brute-force protection for login

**What to build:** After 3 failed logins for one username within 15 minutes, every login for that username is refused with "too many attempts" for 15 minutes, even with the right password. It applies to Admins, Employees and unknown usernames alike, and survives a server restart. See the spec, section "Brute-force protection".

**Blocked by:** 01 (Admin login and sessions).

**Status:** ready-for-agent

- [ ] Failed logins are recorded per username (lower case) in the database. A migration is generated and committed.
- [ ] The 3rd failed login within 15 minutes starts a 15-minute block. During the block, `POST /auth/login` for that username answers `429 {"error":"Too many attempts"}`, with right or wrong password.
- [ ] After the block ends, the right password logs in again.
- [ ] Failures older than 15 minutes do not count toward the limit.
- [ ] A successful login clears the count for that username.
- [ ] Unknown usernames are counted and blocked the same way, so the 429 answer does not reveal which usernames exist.
- [ ] Blocking one username does not affect logins for another username.
- [ ] If the Admin password reset (ticket 06) already exists, it also clears the count for the reset username, with a test.
- [ ] Time-based tests move the app's clock (`now`); no fake global timers.
- [ ] The README documents the 429 answer.
