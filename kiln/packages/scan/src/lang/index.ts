// r43 T009: which reader reads a file.
import { extensionOf } from "../languages.ts";
import { csharp } from "./csharp.ts";
import { go } from "./go.ts";
import { javascript } from "./javascript.ts";
import { python } from "./python.ts";
import type { LanguageReader } from "./reader.ts";
import { rust } from "./rust.ts";

export const READERS: readonly LanguageReader[] = [javascript, python, rust, csharp, go];
export const readerFor = (path: string): LanguageReader | undefined => { const e = extensionOf(path); return READERS.find((r) => r.extensions.includes(e)); };
