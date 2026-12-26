// The JSON object in a model's reply. Asked for JSON and nothing else, a model still puts a code fence, a sentence, or a marker of its own (`<channel|>`, gemma4:12b, 2026-12-24) around it. What the object must hold is the caller's to check.
const parsed = (text: string): Record<string, unknown> | null => { try { const v: unknown = JSON.parse(text); return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; } };
/** Null: there is none, or it cannot be told which part it is. */
export function objectIn(text: string): Record<string, unknown> | null {
  const end = text.lastIndexOf("<channel|>"), last = end === -1 ? null : inside(text.slice(end)); // its thinking ends there, and may hold drafts of the answer: what comes after is the answer
  return last ?? inside(text);
}
function inside(text: string): Record<string, unknown> | null {
  const [a, b] = [text.indexOf("{"), text.lastIndexOf("}")];
  return a === -1 || b < a ? null : parsed(text.slice(a, b + 1));
}
