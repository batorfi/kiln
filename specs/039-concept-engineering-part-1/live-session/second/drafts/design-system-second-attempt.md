## Foundations
Proposed: High-contrast color palette (White #FFFFFF, Black #000000, and Safety Yellow #FFD700) to ensure visibility for inspectors in low-light environments like basements and lift shafts.
Proposed: Minimum touch target size of 48x48dp for all interactive elements to allow for easy use by inspectors who may be in awkward physical positions or wearing protective gear.
Proposed: Sans-serif typography (Roboto) for high legibility on Android devices and browser views.

## Tokens
This system uses three tiers of tokens:
1. Primitive: Raw values such as `color-grey-100`, `spacing-16`, or `font-size-medium`.
2. Semantic: Values mapped to meaning, such as `color-status-synced` (Proposed: Green #28A745 to indicate data has reached the office) and `color-status-pending` (Proposed: Amber #FFC107 to indicate data is still on the phone).
3. Component: Values specific to a UI element, such as `button-primary-bg`.

## Core components
- Sync Status Indicator: A visual marker (Proposed: colored dot) used in the Android app to show whether a record has reached the office.
- Defect Entry Form: Large text inputs and photo attachment buttons for Android.
- Side-by-Side Comparison View: A browser-based layout allowing office personnel to view two records from the same building part and day simultaneously.
- Office Notification Alert: A high-visibility banner (Proposed: Red #DC3545 background) for office personnel when no data arrives by the end of the day.
- Data Record Card: A summary component used in both Android and browser views to represent a single defect.

## Specimen page
- Android Record Screen: A page featuring a "Save" button, a photo upload field, and a "Pending" status icon (Amber #FFC107) to confirm the record is saved locally while waiting for the network.
- Office Resolution Screen: A browser view showing two Data Record Cards side-by-side with a "Mark as Correct" action button for office personnel to resolve duplicates.