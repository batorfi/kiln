---
id: F:motion
status: beta
---
# Motion

Motion confirms, never decorates. It has one more use: it says that KILN works. Durations 120 ms (hover, focus) and 200 ms (open/close). Nothing animates to attract attention to a waiting item — waiting never escalates (X7). 

**Work (since 0.4.0).** While a step runs, and only then, the line to the active gate moves (1.8 s for one pass, linear). While a judge reads, a ring turns around the gate as well (2.4 s for one turn). After work was sent back, the line moves the other way. A gate that waits, a stopped feature, a KILN that does not run and a lost connection all stand still. The step always stands beside it in words. Nothing else on a page moves for longer than 200 ms.

**Reduced motion:** all transitions drop to 0 ms and live updates replace content without sliding; nothing depends on motion to be understood.
