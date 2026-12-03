// `kiln.config-blob/<sha256>` (r17 T040, research R10/R18): write-once by content hash. `writeConfigBlob`
// writes a document ONLY when `tx.doc`'s own "create from seed if absent" finds nothing there yet — the
// returned draft is never mutated, so an existing blob (same hash ⇒ same bytes, by construction) is left
// exactly as it already was. Reusing `record/src/config/blob.ts`'s `digestOf`/`blobRef` (the pure half: no
// `Tx`, no I/O) keeps the digest algorithm and the `config-blob:<sha256>` ref grammar in exactly one place,
// shared by this writer and `config-commands.ts`'s own T046 reader.
import { blobRef, digestFromRef, digestOf } from "#record/config/blob.ts";
import type { Store, Tx } from "../store.ts";

export interface ConfigBlob { content: string }

/** Writes `content` if no blob with its hash exists yet; a no-op otherwise (R10: "writing the same hash twice is a no-op"). Returns the ref/digest pair every `config.changed`/`agent.version-changed` event's `afterRef`/`afterDigest` (or `beforeRef`/`beforeDigest`) is built from. */
export async function writeConfigBlob(tx: Tx, content: string): Promise<{ ref: string; digest: string }> {
  const digest = digestOf(content);
  await tx.doc<ConfigBlob>("kiln.config-blob", digest, { content });
  return { ref: blobRef(digest), digest };
}

/** Reads a blob by its `config-blob:<sha256>` ref (T046's own reconstruction path) — `undefined` for a malformed ref or a digest nothing was ever written under. */
export async function readConfigBlob(store: Pick<Store, "snapshot">, ref: string): Promise<string | undefined> {
  const digest = digestFromRef(ref);
  if (!digest) return undefined;
  const blob = await store.snapshot<ConfigBlob>("kiln.config-blob", digest);
  return blob?.content;
}
