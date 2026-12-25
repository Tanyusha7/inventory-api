# 05: List Employees

**What to build:** An Admin sees all Employees, active and deactivated, with who created each one, so that Accounts made by an Admin who left are easy to find. See the spec, "API contract".

**Blocked by:** 02 (Create Employee and role rules).

**Status:** ready-for-agent

- [ ] `GET /employees` as an Admin answers `200` with an array of `{id, username, deactivated, createdAt, createdBy: {id, username}}`.
- [ ] The array is sorted by username. There is no pagination and no filter.
- [ ] `createdAt` is an ISO 8601 time in UTC.
- [ ] Admins are not in the list. Password hashes and sessions are never in the answer.
- [ ] With no Employees, the answer is an empty array.
- [ ] Employees created by different Admins show the right `createdBy`.
- [ ] If deactivation (ticket 04) already exists, a test shows a Deactivated Employee with `deactivated: true`.
- [ ] An Employee calling the endpoint gets 403; without a session, 401.
- [ ] The README documents the endpoint.
