## Users
- Approximately 40 building inspectors working in challenging environments such as basements, roofs, plant rooms, and lift shafts ["Product brief", "Vision"].
- 6 office personnel accountable for the findings ["Product brief", "Vision"].

## Principles
- Recording never waits for the network ["Offline capture", "Product brief"].
- The inspector must never have to stop their work because of the tool ["Vision", "Product brief"].
- The office maintains final control over data and the resolution of duplicates ["Offline capture"].
- Inspectors must always be able to see which records have reached the office and which have not ["Offline capture"].

## Journeys
- Inspector: Recording defects and photos in areas without signal without waiting for a network connection, and later verifying which records have synchronized with the office ["Product brief", "Offline capture"].
- Office Personnel: Reviewing incoming data, resolving duplicates by viewing records from the same building part and day side-by-side, and receiving notifications if no data arrives by the end of the day after an inspection has started ["Product brief", "Offline capture"].

## Screen map
- Android App:
    - Proposed: Home screen with a "Start Inspection" button and a list of active inspections (Reason: fast entry into the workflow).
    - Proposed: Defect entry screen with a photo capture button and text input for notes (Reason: primary tool for recording findings).
    - Proposed: Sync status screen listing records as "Pending" or "Reached Office" (Reason: satisfies the requirement for inspectors to see synchronization status).
- Browser View:
    - Proposed: Inspection dashboard showing incoming data streams (Reason: overview for accountable personnel).
    - Proposed: Side-by-side duplicate resolution screen for records from the same building part and day (Reason: required for office-led data resolution).
    - Proposed: Notification center for missing end-of-day data alerts (Reason: required to trigger office calls to inspectors).

## Voice
- Proposed: Utilitarian and transparent. Use direct, functional labels such as "Upload Failed" or "Confirm Duplicate" instead of conversational language (Reason: users work in high-pressure, challenging environments and require clarity and speed over style).

## Accessibility floor
- Proposed: High-contrast interface using black text on a white or high-visibility yellow background (Reason: ensures readability in both dark basements and bright rooftops).
- Proposed: Minimum touch target size of 48x48dp for all interactive elements (Reason: inspectors may be wearing gloves or working in unstable physical positions).