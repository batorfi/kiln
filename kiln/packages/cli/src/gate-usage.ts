// The usage text of the owner and gate commands. Kept apart from gate-commands.ts so that `kiln check` can print it without loading the durable package (and, through it, the library).
export const GATE_USAGE = `usage: kiln check model <id> --store <dir> [--by <actor>] [--config-dir <dir>]  (r17: a real round trip, commits model.checked)
       kiln check config --apply --store <dir> [--by <actor>] [--config-dir <dir>]  (r17: commits config.changed/agent.version-changed for every file changed since the record's last word on it)
       kiln owner --store <dir> [--config-dir <dir>] [--host-dir <dir>] [--factory-id <name>] [--vault-path <dir>]  (for a factory that kiln init made, --store is enough. For another, --vault-path says where its knowledge base is: without it, the one beside KILN itself)
       kiln gate open  --store <dir> --key <k> --gate <id> --gate-key <g> --flow v1|v2 --brief <file.json> [--by <who>] [--returns-to <target,…>]
       kiln gate move  --store <dir> --gate <id> --key <k> --kind <kind> --by <decider> --brief-ref <hash> --state-version <digest> [--note <text>] [--target <gate|@build|roadmap>] [--admit <file.json>] [--begin <feature>] [--shows yes|no] [--limit <dollars>] [--accept "O1: <why>; O2: <why>"]   (r63: at a factory's Roadmap gate, --begin says which feature begins and --limit the most it may cost)
       kiln gate wait --for <feature>|--end, kiln gate try-together [--with <feature>], kiln gate read together  (r66: other features)
       kiln gate read [part] [--all] [--changes] [--file <document>] [--gate <id>] [--in <factory>|--store <dir>]  (r63: the document that waits for you, by its parts)
       kiln gate comment <part> "<text>"  (r63: kept until you decide)
       kiln gate answer <question> <a|b|"text">
       kiln gate change <part> --with <file>|--undo
       kiln gate approve|revise|reject [--note <text>] [--target <gate>] [--yes]  (r63: decides, and sends what you wrote. --accept "O2: <why>" for each objection that is still open, --looked "SC-004: met" for what only a person can judge)
       kiln gate look-again [--gate <id>] [--in <factory>|--store <dir>]  (r63: the judge reads the document again, with your own words in it)
       kiln gate clarify [--yes] [--gate <id>] [--in <factory>|--store <dir>]  (r65: KILN looks for what is unclear in the specification that waits, and asks one question at a time. For a script: --answer, --suggested, --stop, --undo <n>, --take|--keep <part>, --again, --json)
       kiln gate commands [--allow "<command>"] [--packages "<command>"]  (r63: what KILN runs after each task, and what came of it at the safe point)
       kiln gate built [--gate <id>]  (r63: what was built, by requirement and commit, and what KILN ran)
       kiln gate state --store <dir> --gate <id>
       kiln gate brief --store <dir> --gate <id>  (r20: the full ten-part brief, as readable text)
       kiln gate evidence --store <dir> --gate <id> --key <k> --by <actor> --model <model> --workspace <dir>  (r20: request more evidence — additive, costed, policy-bound)
       kiln gate opinion --store <dir> --gate <id> --key <k> --model <model> --workspace <dir>  (r20: KILN's own opinion, only on explicit request — never a recommendation inside the brief)
       kiln gate delegate arm --store <dir> --feature <f> --spec-gate <gateId> --key <k> --by <actor> [--merge-included true|false]  (r21: arm the unattended tail — only at the Specification gate, by the SAME person who just approved it)
       kiln gate delegate disarm --store <dir> --feature <f> --key <k> --by <actor>  (r21: voluntarily end an armed, not-yet-objected-to delegation)
       kiln unit steer --store <dir> --unit <id> --text <text> --by <actor>  (r21: a short message to a running work step — never a judge)
       kiln unit decide-risky --store <dir> --unit <id> --call <callId> --tool <tool> --decision allow|refuse --by <actor>  (r21: allow or refuse one waiting risky tool call)
       kiln notify set --store <dir> --person <actor> --gates <key,key,…>  (r21: which gate kinds should actively notify this person — information only)
       kiln needs --store <dir> [--order default|oldest-first|teammates-first|by-factory]  (r20: Needs you — waiting on you, suggestions, worth knowing)
       kiln status --store <dir>  (r20: the same workshop/factory projection the browser's live view shows)
       kiln now [--in <factory>|--store <dir>] [--json]  (r63: where each feature is, whose turn it is, and since when)
       kiln feature admit --store <dir> --key <k> --feature <f> --walk <file.json>
       kiln feature next  --store <dir> --feature <f> [--after <gateId>]     (waits for an event; one JSON line)
       kiln feature state --store <dir> --feature <f>
       kiln feature journey <feature> [--in <factory>] [--store <dir>]     (r36: where its time went, gate by gate)
       kiln insights [gates|time|models|judges] [--in <factory>|--store <dir>] [--days 30|90|365|0] [--cases <name>]     (r36: what the record says in numbers)
       kiln flow list [--flow <name>] [--store <dir>]     (r36: which gates a feature passes, flow by flow)
       kiln trace export|keep [--in <factory>|--store <dir>]     (r36: traces to a program on this machine, and how long their details are kept)
       kiln feature go-on [again|model <model>|self|end] [--hint "<text>"]     (r63: a feature that stands still)
       kiln feature publish [--feature <f>] [--yes]     (r63: how it stands after Merge was approved; after a stop, push and open the pull request again)
       kiln feature merge [--way merge|squash|rebase] [--yes]     (r63: merge exactly the approved commit)
       kiln feature limit --store <dir> --feature <f> --key <k> --by <person> --to <dollars>   (r63: a higher limit for what a feature may spend on models elsewhere)
       kiln feature move  --store <dir> --feature <f> --key <k> --by <decider> --target <gate|@build> --note <text>   (always a reject)
       kiln record show|status|verify --store <dir> [--run <feature>] [--from <n>] [--to <n>]
       kiln record at <entry|"18 Dec 03:12"> [--in <factory>|--store <dir>]     (r36: a factory, or with a time all of them, as they were)
       kiln record why <entry> [--in <factory>|--store <dir>]     (r36: what led to an entry)
       kiln record rebuild-log --store <dir> --run <feature> [--out <file>]
       kiln record archive-show --store <dir> --archive <name|path> [--verify yes] [--kind header|doc|task|event|text]`;
