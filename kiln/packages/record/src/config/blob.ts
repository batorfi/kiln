// `record/src/config/blob.ts` (r17 T040, research R10/R18, data-model.md §6): the PURE half of the
// content-addressed config blob — digest and ref-string arithmetic only, no I/O, no store. The task text
// (tasks.md's own T040) names `R/src/config/` as the write-once document helper's home, but `checks/boundaries.json`
// declares `record: { imports: ["contracts"] }` — `record` cannot import `durable`'s `Tx`/`Store` types, so the
// actual `tx.doc(...)` write lives in `durable/src/record/config-blob.ts` (the same split `durable/src/record/
// archive.ts`'s own `canonical.ts` hashing vs. `archive-task.ts`'s store-writing already uses). This file is
// the one place the hash algorithm and the `config-blob:<sha256>` ref grammar are defined, so both the writer
// (durable) and this phase's reader (T046, also in record/durable) agree on one source of truth (R10: "nothing
// is ever looked up except by the hash").
import { createHash } from "node:crypto";

/** The content-addressed key: lowercase hex SHA-256 of the exact bytes. */
export function digestOf(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

const REF_PREFIX = "config-blob:";

/** `beforeRef`/`afterRef`'s own grammar (R10) — the ref already contains the digest; `*Digest` carries it again, redundantly, per r15's own `contentPair` convention. */
export function blobRef(digest: string): string {
  return `${REF_PREFIX}${digest}`;
}

/** The inverse of `blobRef` — `undefined` for anything not shaped like one (never throws; a caller decides what "not a blob ref" means). */
export function digestFromRef(ref: string): string | undefined {
  if (!ref.startsWith(REF_PREFIX)) return undefined;
  const digest = ref.slice(REF_PREFIX.length);
  return /^[0-9a-f]{64}$/.test(digest) ? digest : undefined;
}
