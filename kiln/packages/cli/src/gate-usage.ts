// The usage text of the owner and gate commands. Kept apart from gate-commands.ts so that `kiln check` can print it without loading the durable package (and, through it, the library).
export const GATE_USAGE = `usage: kiln check model <id> --store <dir> [--by <actor>] [--config-dir <dir>]  (r17: a real round trip, commits model.checked)
       kiln check config --apply --store <dir> [--by <actor>] [--config-dir <dir>]  (r17: commits config.changed/agent.version-changed for every file changed since the record's last word on it)
       kiln owner --store <dir> [--config-dir <dir>]  (r17: check a kiln.config/-shaped tree other than the repository root's)
       kiln gate open  --store <dir> --key <k> --gate <id> --gate-key <g> --flow v1|v2 --brief <file.json> [--by <who>] [--returns-to <target,…>]
       kiln gate move  --store <dir> --gate <id> --key <k> --kind <kind> --by <decider> --brief-ref <hash> --state-version <digest> [--note <text>] [--target <gate|@build|roadmap>] [--admit <file.json>]
       kiln gate state --store <dir> --gate <id>
       kiln gate brief --store <dir> --gate <id>  (r20: the full ten-part brief, as readable text)
       kiln gate evidence --store <dir> --gate <id> --key <k> --by <actor> --model <model> --workspace <dir>  (r20: request more evidence — additive, costed, policy-bound)
       kiln gate opinion --store <dir> --gate <id> --key <k> --model <model> --workspace <dir>  (r20: KILN's own opinion, only on explicit request — never a recommendation inside the brief)
       kiln needs --store <dir> [--order default|oldest-first|teammates-first|by-factory]  (r20: Needs you — waiting on you, suggestions, worth knowing)
       kiln status --store <dir>  (r20: the same workshop/factory projection the browser's live view shows)
       kiln feature admit --store <dir> --key <k> --feature <f> --walk <file.json>
       kiln feature next  --store <dir> --feature <f> [--after <gateId>]     (waits for an event; one JSON line)
       kiln feature state --store <dir> --feature <f>
       kiln feature move  --store <dir> --feature <f> --key <k> --by <decider> --target <gate|@build> --note <text>   (always a reject)
       kiln record show|status|verify --store <dir> [--run <feature>] [--from <n>] [--to <n>]
       kiln record rebuild-log --store <dir> --run <feature> [--out <file>]
       kiln record archive-show --store <dir> --archive <name|path> [--verify yes] [--kind header|doc|task|event|text]`;
