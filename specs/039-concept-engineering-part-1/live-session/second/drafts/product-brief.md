<!-- kiln:drafted -->
## Problem
Building inspections in challenging environments, such as basements and lift shafts, are hindered by signal loss. This leads to missing notes, the use of paper records that must be re-entered manually, and delayed reporting. Such tool failures can result in missed defects that may cause physical harm.

## Users
- Approximately 40 building inspectors working in three cities in challenging environments (e.g., basements, roofs, and plant rooms).
- 6 office personnel accountable for the findings.

## Outcomes
- An Android phone app that allows inspectors to record defects and photos without a network connection.
- A browser-based view for office personnel.
- A workflow where recording never waits for the network and no data is typed twice.
- Ability for inspectors to see which records have reached the office and which have not.
- A mechanism for the office to resolve duplicates by viewing records from the same building part and day side-by-side.
- Office notification if no data arrives by the end of the day after an inspection has started.

## Non-goals
- Project management software.
- Chat application.
- General file store.

## Constraints
- Hardware: Company-provided Android phones.
- Data Privacy: Photos of flats must be encrypted on the phone and remain within the EU.
- Resources: Two developers.
- Timeline: First version by summer.
- Not decided yet: How long may a record stay on a phone before someone is told?

## Quality attributes
- Availability: An inspector must never have to stop their work because of the tool.
- Data Integrity: No records should be lost over a three-month period.

## Success measures
- No record is lost in three months.
- Nobody types anything twice.