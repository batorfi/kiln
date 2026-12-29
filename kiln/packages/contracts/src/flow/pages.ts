// From the rehearsal of 2026-12-29 (design g01g): what counts as a page of the product, for "has this project an interface" and "did this feature change one".
import { firstMatch } from "./glob.ts";

/** Also a plain page of HTML: the shop of the rehearsal had three plain files in `web/`, and was taken for a product without screens. */
export const PAGE_FILES: readonly string[] = [".tsx", ".jsx", ".vue", ".svelte", ".html"];
const LOOKS: readonly string[] = [".css", ".scss", ".less", ".htm"];
/** Pages in there are written about the product, or made by its tests. */
export const NOT_THE_PRODUCT: ReadonlySet<string> = new Set(["docs", "doc", "coverage", "test", "tests", "__tests__", "fixtures", "examples"]);
/** The first changed file that people see: a page or how it looks, or what the flow itself counts as interface (`rule`). */
export function pageAmong(files: readonly string[], rule: readonly string[] = []): string | undefined {
  return files.find((f) => !f.split("/").slice(0, -1).some((d) => NOT_THE_PRODUCT.has(d)) && ([...PAGE_FILES, ...LOOKS].some((x) => f.toLowerCase().endsWith(x)) || firstMatch(rule, [f]) !== undefined));
}
