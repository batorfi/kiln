# Research: Observability in full

Looked up or tried on 2026-12-26. Measurements are from this machine and say what order of size to expect.

**R1. The past is read again from the beginning, without stored snapshots.** 100,000 entries were read and turned into events in about 80 ms, from memory. The database comes on top and is measured in the first task. *Instead*: snapshots every 1,000 entries. They would be a second truth that can be wrong, for no need.

**R2. The same code shows now and then.** `foldLine`, `featureRecord` and `entriesOf` in `server/src/records.ts` get an upper limit `to`. Without it they give now. That is how FR-035 holds. Documents that are not events (names of features, role and model of a step) are from today and are marked so. Notes are found by a reference with a digest, so they are the ones of then.

**R3. One time belongs to one thing.** From admission to the end, each moment is exactly one of: a gate waits for a person; a step runs; neither. A gate that waits wins over a step that runs beside it, such as gathering evidence. So the three always add up to the whole. *Instead*: today's two sums, `workedMs` and `waitedMs`, which count steps at the same time twice. They are replaced.

**R4. A step belongs to the gate that opens next**, or to the one that is open while it runs. The walk goes one after the other, so this is certain. Work after a gate sent it back counts for the next round of the gate that is reached.

**R5. When KILN did not run is not recorded today.** The catalog has `server.started`, and nothing writes it. From now on the owner writes it when it starts. The time before it, back to the last sign of life (an entry, a request, a tool), counts as "KILN did not run". For older records, the time between two beginnings of the same step is "not known", and is in *neither*.

**R6. What an entry was caused by.** Most entries name a task or a command, not an entry. KILN follows a named entry; for a step it goes to the entry that queued it; from there to the decision before it in the same feature. The page says which of these it did.

**R7. New facts, in the record for good.** `unit.settled` gets, all optional: `role`, `model`, `verdict`, `findings` (a number). `model.request-settled` gets `unit` and `ms`. Optional fields need no new version, as with `unit.failed`'s reason. So insights need no archive file. For older features, objections are known only where they ended a delegation or a round of fixes, and the measure says since when it counts.

**R8. Tools go into a file of their own**, one per feature, under the workshop's folder: step, name of the tool, begin, duration, whether it failed. Nothing else, so there is nothing to clean. It is telemetry: it can be lost or age out (90 days, can be changed). *Instead*: events in the workshop's log. That log is read whole at each write (15 ms at 100,000 lines), and tools are many.

**R9. The number of a trace is worked out, not stored.** It is a digest of factory, feature and the first entry; that of a part, of its place. So the same part always has the same number, an export can be repeated without doubles, and older features have one too. The event's field `trace` stays empty: it would hold only what can be worked out. This departs from the wording of `the-record.md`, and is noted there.

**R10. Export is written by hand**: OTLP over HTTP with JSON, port 4318, path `/v1/traces` (OTLP 1.12.0, read on the specification's page). Numbers of traces are hexadecimal, times are decimal strings in nanoseconds, kinds are numbers. 200 is success, also with a part refused, which is not sent again. 408, 429, 502, 503 and 504 are tried again, others not. The page does not speak of plain HTTP on the same machine; collectors accept it, and a played one is used in tests. *Instead*: the OpenTelemetry library, a large dependency for one format.

**R11. The export reads behind the record**, with its own cursor. A collector that is gone delays nothing and loses nothing while tools are kept. Only `127.0.0.1` and `::1` are accepted, by number; `localhost` is turned into the first. No redirect is followed.

**R12. The setting for export belongs to this machine**, not to `kiln.config`, which travels with the repository. Otherwise a colleague's pull would turn it on.

**R13. Insights are kept in memory and go on from the last entry**, as the list of features does. Before a record is counted, it is checked once per start whether it is whole.

**R14. Medians, not averages.** One brief left over a weekend would move an average by days. The page says "the middle of 34".

**R15. Charts are drawn by hand** as HTML and SVG, as the map in Explore. Two new colours were tried with a validator, light and dark, also for colour blindness: teal `#008A7C`/`#1FA898` for KILN's work and amber `#C97A12`/`#D08A1E` for waiting. *Neither* is a neutral grey.

**R16. Flows need no new reader.** `readFlowFiles` stops at the first broken file. It gets a form that reads each by itself and keeps the reason.
