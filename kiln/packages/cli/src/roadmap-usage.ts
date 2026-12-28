// `kiln roadmap *` usage (r22, US1-US6) — real, final text (T001: filled in alongside each story's own CLI task, not a separate earlier stub).
export const ROADMAP_USAGE = `usage: kiln roadmap brief show [--config-dir <path>]
       kiln roadmap brief edit [--config-dir <path>]   (reads new YAML content from stdin; invalid content is refused, the previous content is kept)
       kiln roadmap rows --store <dir>
       kiln roadmap row add|edit <row-id> --store <dir> --by <actor> [--short <text>] [--deps <id,id,...>] [--pinned true|false] [--serves <requirement,...>]
       kiln roadmap row pin|unpin <row-id> --store <dir> --by <actor>
       kiln roadmap row move <row-id> up|down --store <dir> --by <actor>                 by one place; never above a feature that it needs
       kiln roadmap row drop <row-id> --store <dir> --by <actor> [--because <text>]      what needed it no longer does; it can be put back
       kiln roadmap row put-back <row-id> --store <dir> --by <actor>
       kiln roadmap shape --store <dir> --key <k> --model <m> --workspace <w> --tier <t> --session <id>
       kiln roadmap ask <template-or-question> --store <dir> --session <id> --by <actor> [--model <m> --workspace <w>] [template args as --<name> <value>]
       kiln roadmap alternative <request> --store <dir> --session <id> --by <actor> --model <m> --workspace <w> --tier <t>
       kiln roadmap version list --store <dir>
       kiln roadmap version diff <version-a> <version-b> --store <dir>
       kiln roadmap proposals --store <dir> [--all]              changes to rows that wait for you
       kiln roadmap proposal accept|decline <proposal-id> --store <dir> --by <actor>     one of those
       kiln roadmap evidence --store <dir> [--vault-path <dir>] [--json]      what speaks for each planned feature, what was learned, and what speaks against one
       kiln roadmap correction flag <row-id> --page <page> --because <text> --store <dir> --by <actor>      a finding speaks against a planned feature; nothing changes, and people see it
       kiln roadmap correction settle <correction-id> --because <text> --store <dir> --by <actor>            it no longer applies
       kiln roadmap proposal accept|reject <proposal-id> --store <dir> --draft <draft-id> --key <k> --by <actor>`;
