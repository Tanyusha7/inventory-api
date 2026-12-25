# 06: Admin password reset from the command line

**What to build:** The server operator resets an Admin's password from the command line, so that an Admin who left can no longer log in. All of that Admin's sessions stop working at once. The script refuses Employees and unknown usernames. See the spec, "Command-line scripts".

**Blocked by:** 01 (Admin login and sessions).

**Status:** ready-for-agent

- [ ] The reset core function takes the database, username and new password. The new password follows the same rules as everywhere else.
- [ ] After a reset, the new password logs the Admin in and the old one answers 401 `Invalid credentials`.
- [ ] After a reset, every session the Admin had before answers 401.
- [ ] An Employee's username or an unknown username is an error, and nothing changes.
- [ ] If brute-force protection (ticket 03) already exists, the reset clears the failed-login count for that username, with a test.
- [ ] The `admin:reset-password` npm script asks for username and new password in the terminal, opens the database from `DATABASE_FILE`, prints the result, and exits with code 1 on error.
- [ ] Tests call the core function with an in-memory database and check the result over HTTP.
- [ ] The README documents the script.
