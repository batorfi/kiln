// r32 T017 (data-model.md): KILN itself changed its version. In the log of the workshop.
import { bool, entry, int, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

export const kilnEntries: CatalogEntry[] = [
  entry("kiln.updated", obj({ from: nonEmpty, to: nonEmpty, form: obj({ from: int, to: int }) })),
  // `copy`: the copy of before took its place again. `missing`: how many decisions of since then are only in what was put aside
  entry("kiln.taken-back", obj({ from: nonEmpty, to: nonEmpty, copy: bool, missing: int })),
];
