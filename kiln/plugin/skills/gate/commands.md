# All commands of /kiln:gate

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln gate read` | the document that waits for you, by its parts | reads |
| `kiln gate brief` | the whole brief of a gate | reads |
| `kiln gate state` | the state of a gate | reads |
| `kiln gate built` | what was built: requirements, commits, files, and what KILN ran | reads |
| `kiln gate commands` | what KILN runs after each task, and what came of it | reads |
| `kiln gate commands --allow` | KILN may run in this project: --allow | **prepared**, the person confirms |
| `kiln gate commands --packages` | KILN may fetch packages with: --packages | **prepared**, the person confirms |
| `kiln gate comment` | keeps a comment on … until you decide | writes the person's own |
| `kiln gate answer` | keeps an answer to … until you decide | writes the person's own |
| `kiln gate change` | keeps your own words for … until you decide | writes the person's own |
| `kiln gate approve` | approves the gate that waits. The factory goes on | **prepared**, the person confirms |
| `kiln gate revise` | sends the document back to its writer, with what you wrote | **prepared**, the person confirms |
| `kiln gate reject` | rejects it. The work goes back to --target | **prepared**, the person confirms |
| `kiln gate look-again` | the judge reads the document again | **prepared**, the person confirms |
| `kiln gate clarify` | KILN looks for what is unclear in the specification, and asks you | **prepared**, the person confirms |
| `kiln gate wait` | this gate waits for the feature --for | **prepared**, the person confirms |
| `kiln gate wait --end` | this gate does not wait any longer | **prepared**, the person confirms |
| `kiln gate try-together` | tries this feature together with others again: the project's commands run on this machine | **prepared**, the person confirms |
| `kiln gate move` | decides --gate: --kind | **prepared**, the person confirms |
| `kiln gate open` | opens a gate, for a script | **prepared**, the person confirms |
| `kiln gate evidence` | asks a model for more evidence at --gate | **prepared**, the person confirms |
| `kiln gate opinion` | asks a model for its opinion at --gate | **prepared**, the person confirms |
| `kiln gate delegate` | lets KILN decide later gates of --feature by itself | **prepared**, the person confirms |
| `kiln gate delegate disarm` | KILN decides no gate of --feature by itself any more | **prepared**, the person confirms |
| `kiln unit steer` | tells the worker of --unit: --text | **prepared**, the person confirms |
| `kiln unit decide-risky` | decides whether a worker may do something risky | **prepared**, the person confirms |
| `kiln feature state` | the state of a feature | reads |
| `kiln feature journey` | where the time of a feature went, gate by gate | reads |
| `kiln feature trace` | the steps, requests and tools of a feature, in the order of time | reads |
| `kiln feature admit` | takes a feature into the factory | **prepared**, the person confirms |
| `kiln feature next` | the factory begins its next feature | **prepared**, the person confirms |
| `kiln feature go-on` | a feature that stands still goes on | **prepared**, the person confirms |
| `kiln feature go-on end` | ends the feature that stands still | **prepared**, the person confirms |
| `kiln feature go-on self` | you go on yourself with the feature that stands still | **prepared**, the person confirms |
| `kiln feature limit` | changes what the feature --feature may cost | **prepared**, the person confirms |
| `kiln feature move` | moves the feature --feature to another gate. What was decided after it is decided again | **prepared**, the person confirms |
| `kiln feature publish` | pushes the branch and opens the pull request again | **prepared**, the person confirms |
| `kiln feature merge` | merges the feature into the main branch of the project | **prepared**, the person confirms |

## How each is written

```text
kiln gate commands [--in <factory>|--store <dir>] [--feature <f>]    what KILN runs after each task, and what came of it at the safe point
kiln gate commands --allow "<command>" [--allow "<command>"] [--packages "<command>"] [--local] [--minutes <n>] [--yes]
kiln gate built [--gate <id>]    what was built: requirements, commits, files, and what KILN ran
kiln feature go-on [again|self|end] [--hint "<text>"] [--yes]    a feature that stands still
kiln feature go-on model <model> [--hint "<text>"]
kiln gate clarify [--gate <id>] [--in <factory>|--store <dir>]    KILN looks for what is unclear in the specification that waits for you, and asks at most 5 questions, one at a time
    --yes                                    begin without being asked
    one step at a time, for a script:
    --answer <a|"your own words">  --suggested  --stop  --again
    --undo <n>                               takes answer n back
    --take <part>  --keep <part>             a proposal for words that are yours
    --json                                   the state as data
kiln gate read [part] [--all] [--changes] [--file <document>] [--gate <id>] [--in <factory>|--store <dir>]    the document that waits for you, by its parts
kiln gate read together    at Merge: what came of trying this feature together with others
kiln gate comment <part> "<text>"    kept until you decide. "" takes it back
kiln gate answer <question> <a|b|"text">
kiln gate change <part> --with <file>    your own words for a part, from a file. --undo takes them back
kiln gate approve|revise|reject [--note <text>] [--target <gate>] [--yes]
kiln gate approve --accept "O2: <why you accept it>"    needed for each objection that is still open
kiln gate approve|reject --looked "SC-004: met"    for a success criterion that only a person can judge, or "SC-004: not met, <what is missing>"
kiln gate clarify    KILN looks for what is unclear in a specification, and asks you
kiln gate look-again    the judge reads the document again, with your own words in it
kiln gate open  --store <dir> --key <k> --gate <id> --gate-key <g> --flow v1|v2 --brief <file.json> [--by <who>] [--returns-to <target,…>]
kiln gate move  --store <dir> --gate <id> --key <k> --kind <kind> --by <decider> --brief-ref <hash> --state-version <digest> [--note <text>] [--target <gate|@build|roadmap>] [--admit <file.json>] [--begin <feature>] [--shows yes|no] [--limit <dollars>] [--accept "O1: <why>; O2: <why>"]    (at a factory's Roadmap gate, --begin says which feature begins and --limit the most it may cost)
kiln gate state --store <dir> --gate <id>
kiln gate brief --store <dir> --gate <id>  (the full ten-part brief, as readable text)
kiln gate evidence --store <dir> --gate <id> --key <k> --by <actor> --model <model> --workspace <dir>  (request more evidence — additive, costed, policy-bound)
kiln gate opinion --store <dir> --gate <id> --key <k> --model <model> --workspace <dir>  (KILN's own opinion, only on explicit request — never a recommendation inside the brief)
kiln gate delegate arm --store <dir> --feature <f> --spec-gate <gateId> --key <k> --by <actor> [--merge-included true|false]  (arm the unattended tail — only at the Specification gate, by the SAME person who just approved it)
kiln gate delegate disarm --store <dir> --feature <f> --key <k> --by <actor>  (voluntarily end an armed, not-yet-objected-to delegation)
kiln unit steer --store <dir> --unit <id> --text <text> --by <actor>  (a short message to a running work step — never a judge)
kiln unit decide-risky --store <dir> --unit <id> --call <callId> --tool <tool> --decision allow|refuse --by <actor>  (allow or refuse one waiting risky tool call)
kiln feature admit --store <dir> --key <k> --feature <f> --walk <file.json>
kiln feature next  --store <dir> --feature <f> [--after <gateId>]    (waits for an event; one JSON line)
kiln feature state --store <dir> --feature <f>
kiln feature limit --store <dir> --feature <f> --key <k> --by <person> --to <dollars>    (a higher limit for what a feature may spend on models elsewhere)
kiln feature move  --store <dir> --feature <f> --key <k> --by <decider> --target <gate|@build> --note <text>    (always a reject)
kiln feature journey <feature> [--in <factory>] [--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    where its time went, gate by gate
    --in is needed where the workshop has more than one factory. --store names a record in place of a factory
kiln gate read [together] --in <factory>    what other features have to do with the one at this gate
kiln gate wait --for <feature> --in <factory>    at Work plan and Merge: the gate waits for another feature. It decides nothing
kiln gate wait --end --in <factory>
kiln gate try-together [--with <feature>] --in <factory>    at Merge: try them together again
kiln feature publish [--in <factory>|--store <dir>] [--feature <f>] [--yes]    how a feature that is approved at Merge stands; and after a stop, push and open the pull request again
kiln feature merge [--way merge|squash|rebase] [--yes]    merge it, at exactly the commit that you approved
kiln feature trace <feature> [--step <number>] [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    its gates, steps, requests and tools, in the order of time
    --step lists the requests and tools of one step, one by one
```

For all of a group:

```text
Commands run without network and without keys, and can write only in the copy of the feature. The one for packages may use the network.
A part is its number (FR-002, T007), Q1 for a question, S1 for a drawing (S1@40,25 for a place in it, in % from its left and top), or the number that "read" shows, as in 4. Every command takes --file, --gate, --in and --store.
Exit: 0 done, 1 refused, 2 wrong use, 3 the factory does not run.
Approving at Merge pushes the branch and opens the pull request: kiln gate approve. Colleagues' remarks, failed checks and conflicts are settled on the page of the factory.
```
