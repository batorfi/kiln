// r25 (data-model.md §1-§2): the workshop supervisor's own events — the factory registry and the worktree/
// overlap lifecycle. These commit to the supervisor's own store (`kiln.host/`), never a factory's own record;
// `factoryId` ties each back to a `FactoryRegistryEntry` the supervisor itself keeps. `store` is a filesystem
// path, never content (CONTENT_KEYS/FR-006 is about free text, not a path a person already typed on the
// command line), so no `contentPair` is needed here.
import { arrayOf, entry, nonEmpty, obj, str, type CatalogEntry } from "./builder.ts";

export const workshopEntries: CatalogEntry[] = [
  entry("workshop.factory-registered", obj({ factoryId: nonEmpty, store: nonEmpty, name: nonEmpty }, ["factoryId", "store", "name"])),
  entry("workshop.factory-retired", obj({ factoryId: nonEmpty }, ["factoryId"])),
  entry("workshop.worktree-created", obj({ factoryId: nonEmpty, path: nonEmpty }, ["factoryId", "path"])),
  entry("workshop.worktree-removed", obj({ factoryId: nonEmpty, path: nonEmpty }, ["factoryId", "path"])),
  entry(
    "workshop.overlap-detected",
    obj(
      {
        featureA: obj({ factoryId: nonEmpty, feature: nonEmpty }, ["factoryId", "feature"]),
        featureB: obj({ factoryId: nonEmpty, feature: nonEmpty }, ["factoryId", "feature"]),
        files: arrayOf(str),
      },
      ["featureA", "featureB", "files"],
    ),
    false, // r66: not written any more; the board of the features (`workshop/src/board.ts`) took its place. Old records stay readable
  ),
];
