// Stages a per-module workspace for pass 5's own understanding unit (r30, research.md R3, data-model.md §10):
// only the module's own files, its dependency-graph neighbors' entry points, and any already-written module
// page for those neighbors — nothing else, each staged under its own real repository-relative path, so the
// role's "read only what is there, never guess at a path that is not" rule (kiln.config/agents/
// codebase-understanding.md) has something concrete to mean. Content is read AT THE SCANNED COMMIT (`source.ts`,
// never the working tree) so a module's own staged files match exactly what its page will cite.
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { readVaultFile } from "#knowledge/vault.ts";
import { withholdSecrets } from "./secrets.ts";
import type { Source } from "./source.ts";
import { dependencyIds, moduleId, type ModuleStructure, type StructureResult } from "./structure.ts";

async function stageFile(workspace: string, source: Source, relPath: string): Promise<void> {
  const content = await source.text(relPath);
  if (content === null) return;
  const dest = join(workspace, relPath);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, withholdSecrets(content, relPath).text, "utf8"); // r43 T005: the model never sees a secret's value
}

/** The module's own files, its dependency-graph neighbors' entry points (or first file, when a neighbor names
 * none), and each neighbor's already-written knowledge page (when one exists — e.g. a neighbor module
 * processed earlier in this same scan run), staged under `.knowledge/<module>.md` since it is not itself a
 * repository path. Returns the fresh, empty-otherwise temp directory's own path. */
export async function stageModuleWorkspace(source: Source, vaultPath: string, module: ModuleStructure, structure: StructureResult): Promise<string> {
  const workspace = await mkdtemp(join(tmpdir(), "kiln-scan-understanding-"));
  for (const relPath of module.files) await stageFile(workspace, source, relPath);
  for (const depName of dependencyIds(module)) {
    const dep = structure.modules.find((m) => moduleId(m) === depName);
    if (!dep) continue;
    const entries = dep.entryPoints.length ? dep.entryPoints : dep.files.slice(0, 1);
    for (const relPath of entries) await stageFile(workspace, source, relPath);
    const depPage = await readVaultFile(vaultPath, `pages/codebase/modules/${depName}.md`);
    if (depPage !== undefined) {
      const dest = join(workspace, ".knowledge", `${depName}.md`);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, depPage, "utf8");
    }
  }
  return workspace;
}
