// `kiln director accept|reject|ask-draft|ask` (r18 T021/T029/T039, contracts/director-draft.md,
// director-proposal.md, director-question.md). `accept`/`reject` go through the owner's live channel —
// `gate-commands.ts`'s own pattern (a proposal is live feature state, research R8), never the ownerless
// admin writer `config-commands.ts`/`model-commands.ts` use. `ask-draft`/`ask` are offline reads — never an
// owner — `record-commands.ts`'s own header convention: "the record read from outside, offline, through a
// fresh reader". Exit codes match `gate-commands.ts`'s own: 0 any ANSWERED request (a refusal is an answer),
// 2 usage, 3 the owner cannot be reached, 4 outcome unknown (retry the same key).
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { readDraft } from "#director/store.ts";
import { answerQuestion } from "#director/questions.ts";
import { flags, need } from "./cli-flags.ts";

const USAGE = `usage: kiln director accept <proposal-id> --store <dir> --draft <draft-id> --key <key> --by <actor>
       kiln director reject <proposal-id> --store <dir> --draft <draft-id> --key <key> --by <actor>
       kiln director ask-draft <draft-id> --store <dir>
       kiln director ask <template> --store <dir> [--feature <id>] [--gate <key>] [--since <seq>] [--event <id>]`;

const usage = (why: string): number => {
  console.error(`${why}\n${USAGE}`);
  return 2;
};

async function decide(sub: "accept" | "reject", id: string | undefined, args: string[]): Promise<number> {
  if (id === undefined) return usage(`"${sub}" needs a proposal id`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store", "draft", "key", "by"]);
  if (bad) return usage(bad);
  let client;
  try {
    client = await connect(channelSocketPath(f.store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
  try {
    const result = await client.decideProposal(f.key, f.draft, id, sub === "accept" ? "accepted" : "rejected", f.by);
    console.log(JSON.stringify(result));
    const unknown = (result as { reason?: string; detail?: string }).reason === "store-error" && ["connection-lost", "timeout"].includes((result as { detail?: string }).detail ?? "");
    return unknown ? 4 : 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}

async function askDraft(draftId: string | undefined, args: string[]): Promise<number> {
  if (draftId === undefined) return usage(`"ask-draft" needs a draft id`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const draft = await readDraft(f.store, draftId);
  if (!draft) {
    console.log(JSON.stringify({ error: "not-found", detail: `no draft "${draftId}"` }));
    return 1;
  }
  if (!draft.checked) {
    console.log(JSON.stringify({ draftId, label: "draft", status: "not yet checked" }));
    return 0;
  }
  console.log(JSON.stringify(draft.checked.result === "pass" ? { draftId, label: "draft", status: "checked, passed" } : { draftId, label: "failed check", faults: draft.checked.faults }));
  return 0;
}

async function ask(template: string | undefined, args: string[]): Promise<number> {
  if (template === undefined) return usage(`"ask" needs a template name`);
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const bad = need(f, ["store"]);
  if (bad) return usage(bad);
  const answer = await answerQuestion(f.store, template, f);
  console.log(JSON.stringify(answer));
  return "refused" in answer ? 1 : 0;
}

export async function directorCommand(sub: string | undefined, args: string[]): Promise<number> {
  const [id, ...rest] = args;
  if (sub === "accept" || sub === "reject") return decide(sub, id, rest);
  if (sub === "ask-draft") return askDraft(id, rest);
  if (sub === "ask") return ask(id, rest);
  return usage(`unknown director command "${String(sub)}"`);
}
