// r35: a note that became a page, without a model: the promotion as it stands in the private store once its page was written.
import { join } from "node:path";

/** A promotion as it stands when its page was written. */
export async function promoted(bench: string, note: string, name: string): Promise<void> {
  const { DatabaseSync } = await import("node:sqlite"), db = new DatabaseSync(join(bench, "bench.db")), columns = (db.prepare("PRAGMA table_info(promotion)").all() as { name: string; notnull: number; type: string }[]);
  const v: Record<string, string | number | null> = { id: "p-0000000001", noteIds: JSON.stringify([note]), tier: "factory", takeaways: "", origins: "[]", state: "done", pages: JSON.stringify([`pages/${name}.md`]) };
  const used = columns.filter((c) => c.name in v || c.notnull); db.prepare(`INSERT INTO promotion (${used.map((c) => `"${c.name}"`).join(", ")}) VALUES (${used.map(() => "?").join(", ")})`).run(...used.map((c) => v[c.name] ?? (c.type === "INTEGER" ? 1 : ""))); db.close();
}
