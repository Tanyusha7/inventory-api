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

### Inventory

**Product**:
A kind of goods that the shop keeps, with a name, a SKU and one unit of measure.
_Avoid_: Item, Goods, Article

**SKU**:
The code that the shop gives a Product. No two Products have the same SKU, also if one of them is archived.
_Avoid_: Article number, Code

**Archived Product**:
A Product that the shop no longer keeps. Its Balance is zero and it accepts no Movements until it is restored.
_Avoid_: Deleted, Inactive, Deactivated

**Movement**:
One Receipt or one Write-off, recorded by one Employee. It has one or more Lines and is never changed or deleted.
_Avoid_: Transaction, Operation

**Line**:
One Product and its quantity within a Movement. A Product appears in at most one Line of a Movement.
_Avoid_: Position, Row, Entry

**Receipt**:
A Movement that brings Products into the inventory.
_Avoid_: Delivery, Arrival, Purchase

**Write-off**:
A Movement that takes Products out of the inventory for any reason: sale, damage, loss or own use.
_Avoid_: Sale, Issue, Expense

**Balance**:
The quantity of a Product that the shop has now. It is never negative.
_Avoid_: Stock, Remainder, Stock level

**Minimum Balance**:
The Balance at which a Product must be ordered again. Each Product has its own, or none.
_Avoid_: Threshold, Reorder point, Safety stock

**To Reorder**:
Said of a Product whose Balance is at or below its Minimum Balance. An Archived Product or a Product without a Minimum Balance is never To Reorder.
_Avoid_: Low stock, Out of stock, On order
