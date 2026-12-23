// r43 T003: the language of a file, by its ending. One list for the inventory and the profile.
const EXT_LANGUAGE: Record<string, string> = {
  ".ts": "TypeScript", ".tsx": "TypeScript", ".mts": "TypeScript", ".cts": "TypeScript", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript", ".cjs": "JavaScript",
  ".py": "Python", ".pyi": "Python", ".go": "Go", ".rs": "Rust", ".cs": "C#", ".java": "Java", ".kt": "Kotlin", ".swift": "Swift", ".rb": "Ruby", ".php": "PHP", ".scala": "Scala",
  ".c": "C", ".h": "C", ".cpp": "C++", ".cc": "C++", ".hpp": "C++", ".sql": "SQL", ".sh": "Shell", ".vue": "Vue", ".svelte": "Svelte",
};
const TEXT_LANGUAGE: Record<string, string> = { ".md": "Markdown", ".json": "JSON", ".yaml": "YAML", ".yml": "YAML", ".css": "CSS", ".html": "HTML" };
export const extensionOf = (path: string): string => { const name = path.slice(path.lastIndexOf("/") + 1); const dot = name.lastIndexOf("."); return dot > 0 ? name.slice(dot) : ""; };
export const languageOf = (path: string): string | null => EXT_LANGUAGE[extensionOf(path)] ?? TEXT_LANGUAGE[extensionOf(path)] ?? null;
/** Null for text and settings, which hold no code. */
export const codeLanguageOf = (path: string): string | null => EXT_LANGUAGE[extensionOf(path)] ?? null;
