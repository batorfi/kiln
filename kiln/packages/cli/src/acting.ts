// r68 T003 (FR-007, research R1): who runs this command. Claude Code sets marks in the environment of what it starts, and any one of them is enough: a mark too many asks the person once more than needed, a mark too few would let a decision of nobody count as theirs.
// A program that takes them all away on purpose passes for the person. That protects from mistakes, and the page Other agents says so.
export const CLAUDE_CODE = "Claude Code";
/** What the plugin and KILN expect of each other. Both carry this number (`kiln/plugin/bin/kiln`, `kiln/plugin/skills/setup`), and it goes up when one needs a newer other one. The program of the plugin reads this line as it stands here. */
export const PLUGIN_FITS = 1;
/** What the program of the plugin sets itself, so that KILN knows it also when Claude Code names its marks in another way. */
export const OWN_MARK = "KILN_ASKED_BY";
const MARKS = /^(CLAUDECODE|CLAUDE_CODE_\w+|KILN_ASKED_BY)$/;
const isMark = (name: string, value: string | undefined): boolean => value !== undefined && value !== "" && (MARKS.test(name) || (name === "AI_AGENT" && /claude/i.test(value)));
/** The agent that runs it, or null: the person. */
export const askedBy = (env: NodeJS.ProcessEnv = process.env): string | null => (Object.entries(env).some(([k, v]) => isMark(k, v)) ? CLAUDE_CODE : null);
/** The same surroundings without the marks: for what a person has confirmed. */
export const asPerson = (env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(env).filter(([k, v]) => !isMark(k, v)));
