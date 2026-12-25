# Inventory

The inventory of a small shop and its warehouse, and the people who work with it.

## Language

### People

**Account**:
A person's identity in the system: a username, a password and exactly one role, Admin or Employee.
_Avoid_: User, Login, Member

**Employee**:
A person who works in the shop or its warehouse and works with the inventory.
_Avoid_: Worker, Staff

**Deactivated Employee**:
An Employee who no longer works in the shop. Their Account is kept but cannot be used. Only an Employee can be deactivated, never an Admin.
_Avoid_: Deleted, Fired, Disabled, Blocked

**Admin**:
A person who creates Accounts for Employees. An Admin is not an Employee and does not work with the inventory.
_Avoid_: Administrator, Manager, Superuser
