// A team space in a folder of its own, with real keys: what a workshop has after `kiln team init` or `join` and a confirmation, without git.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fingerprint, generateKeyPair, type KeyPair } from "#team/keys.ts";
import { ensureSkeleton, writeMember, writeRoadmapHead, writeRulesHead, type RoadmapHead } from "#team/repository.ts";
import { confirm } from "#team/subscribe.ts";
import { publishedState, stateCode } from "#team/trust.ts";

export type Keys = Record<string, KeyPair>;
export function found(repoPath: string, members: string[], head: Omit<RoadmapHead, "keys">): Keys {
  ensureSkeleton(repoPath);
  const keys: Keys = {};
  for (const id of members) {
    keys[id] = generateKeyPair();
    writeMember(repoPath, id, { publicKeyPem: keys[id].publicKeyPem, joinedAt: "2026-01-01T00:00:00.000Z" });
  }
  writeRoadmapHead(repoPath, { ...head, keys: Object.fromEntries(head.deciders.map((d) => [d, fingerprint(keys[d].publicKeyPem)!])) });
  writeRulesHead(repoPath, { rules: [] });
  return keys;
}
export function confirmNow(repoPath: string): void {
  const p = publishedState(repoPath);
  if ("problem" in p) throw new Error(p.problem);
  const t = confirm(repoPath, stateCode(p.state), "human@test");
  if ("refused" in t) throw new Error(t.refused);
}
export async function withDir(run: (dir: string) => Promise<void> | void): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k60-team-"));
  try {
    await run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
/** `<dir>/team-space`, founded and confirmed. */
export const withTeam = (members: string[], head: Omit<RoadmapHead, "keys">, run: (repoPath: string, keys: Keys) => Promise<void> | void): Promise<void> => withDir(async (dir) => {
  const repoPath = join(dir, "team-space");
  mkdirSync(repoPath);
  const keys = found(repoPath, members, head);
  confirmNow(repoPath);
  await run(repoPath, keys);
});
