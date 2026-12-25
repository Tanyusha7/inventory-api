# 04: Deactivate an Employee

**What to build:** An Admin deactivates an Employee who left. The Employee's open sessions stop working at once, and the Employee can no longer log in. The Account stays in the database and its username stays taken. Admins cannot be deactivated. See the spec, "API contract" and the glossary term Deactivated Employee.

**Blocked by:** 02 (Create Employee and role rules).

**Status:** ready-for-agent

- [ ] `POST /employees/:id/deactivate` as an Admin answers `204` and sets the deactivated flag.
- [ ] All sessions of that Employee are deleted: a request with the Employee's earlier cookie answers 401.
- [ ] A login by the Deactivated Employee with the right password answers `401 {"error":"Invalid credentials"}`, the same as a wrong password.
- [ ] Deactivating an already Deactivated Employee answers `204` and changes nothing.
- [ ] An unknown id, a malformed id, or an Admin's id answers `404 {"error":"Not Found"}`.
- [ ] An Employee calling the endpoint gets 403; without a session, 401.
- [ ] Creating a new Employee with the Deactivated Employee's username answers 409.
- [ ] If the list of Employees (ticket 05) already exists, a test shows the Deactivated Employee with `deactivated: true`.
- [ ] The README documents the endpoint.
