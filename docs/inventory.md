# Inventory Management

Phase 3 adds real database-backed coworking inventory foundations.

## Records

- Locations
- Buildings where required
- Floors and zones
- Amenities
- Cabins
- Individual seats

All records are operator-scoped through `operatorId`. API services must resolve `operatorId` from authenticated membership scope, never from a browser-supplied body field.

## Business Rules

- Cabin number is unique within operator, location, and floor.
- Seat label is unique within operator and cabin.
- Cabin capacity cannot be reduced below the current active seat count unless a safe operation is explicitly requested.
- Archived locations, floors, and cabins are excluded from availability.
- Prices are stored as integer paise.
- Branch Managers can manage only their assigned locations.
- Historical inventory is archived with soft delete instead of hard delete.

## Availability

Available cabins require:

- active location
- active floor
- active cabin
- no archive timestamp on any parent

Tenant allocation is intentionally not implemented in Phase 3.
