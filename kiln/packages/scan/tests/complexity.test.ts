// r43 T024 (FR-015, research.md R4): nesting added up over the lines of code. A person can recount it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { complexityOf } from "#scan/complexity.ts";

test("the file's own indent step decides what one level is", () => {
  const four = "def a():\n    if x:\n        return 1\n", two = "function a() {\n  if (x) {\n    return 1;\n  }\n}\n", tab = "func a() {\n\tif x {\n\t\treturn\n\t}\n}\n";
  assert.deepEqual(complexityOf("a.py", four), { value: 3, lines: 3 }); // 0 + 1 + 2
  assert.deepEqual(complexityOf("a.ts", two), { value: 4, lines: 5 }); // 0 + 1 + 2 + 1 + 0
  assert.deepEqual(complexityOf("a.go", tab), { value: 4, lines: 5 });
});
test("comments, blank lines and long texts do not count", () => {
  assert.deepEqual(complexityOf("a.py", 'def a():\n    """Long\n            deep\n    """\n\n    # note\n    return 1\n'), { value: 1, lines: 2 });
  assert.deepEqual(complexityOf("a.php", "<?php\n// note\n    # note\n    /* a\n     * b\n     */\n    echo 1;\n"), { value: 1, lines: 2 });
});
test("a flat file has none, and an empty one no lines", () => {
  assert.deepEqual(complexityOf("a.ts", "const a = 1;\nconst b = 2;\n"), { value: 0, lines: 2 });
  assert.deepEqual(complexityOf("a.ts", ""), { value: 0, lines: 0 });
});
