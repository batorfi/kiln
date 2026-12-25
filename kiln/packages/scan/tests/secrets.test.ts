// r43 T005 (FR-041, R12): values are withheld, places are kept, and ordinary code is left alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withholdSecrets, WITHHELD } from "#scan/secrets.ts";

const hidden: [string, string, string][] = [
  ["a.py", 'DB_PASSWORD = "hunter2hunter2"', "hunter2hunter2"],
  ["a.ts", "const apiKey: string = 'abcd-1234-efgh';", "abcd-1234-efgh"],
  ["a.go", 'authToken := "s3cr3t-value"', "s3cr3t-value"],
  ["a.cs", 'private const string ClientSecret = "zz9-plural";', "zz9-plural"],
  ["a.json", '  "password": "pa\\"ss",', 'pa\\"ss'],
  [".env", "API_KEY=plainvalue123", "plainvalue123"],
  ["a.yaml", "  token: plainvalue123", "plainvalue123"],
  ["a.toml", "secret = 'x y z'", "x y z"],
  ["a.ts", 'fetch("https://ana:topsecret@example.com/x")', "topsecret"],
  ["a.md", "use sk-abcdefghij0123456789 here", "sk-abcdefghij0123456789"],
  ["a.rs", `let k = "${"Ab1/".repeat(12)}";`, "Ab1/Ab1/"],
];
for (const [file, line, value] of hidden) test(`the value is withheld in ${file}: ${line.slice(0, 24)}…`, () => {
  const r = withholdSecrets(`first\n${line}\nlast`, file);
  assert.ok(!r.text.includes(value), r.text);
  assert.ok(r.text.includes(WITHHELD));
  assert.deepEqual(r.lines, [2]);
  assert.equal(r.text.split("\n").length, 3, "every line keeps its number");
  assert.equal(withholdSecrets(r.text, file).text, r.text, "doing it twice changes nothing");
});

test("a private key is withheld whole, with its lines kept", () => {
  const r = withholdSecrets("a\n-----BEGIN RSA PRIVATE KEY-----\nMIIabc\ndef\n-----END RSA PRIVATE KEY-----\nb", "k.pem");
  assert.ok(!/MIIabc|def/.test(r.text));
  assert.equal(r.text.split("\n").length, 6);
});

test("ordinary code is not touched", () => {
  const code = [
    "interface A { token: string; password?: string }", "const token = readToken(file);", "password = os.environ['DB_PASSWORD']", "const tokenizer = 'gpt2';", 'const secret = "${VAULT_SECRET}";',
    "import { aVeryLongFunctionNameThatHasMoreThanThirtyTwoLetters } from './x.ts';", 'const p = "/usr/local/share/some/very/long/path/to/a/file.txt";', "maxTokens = 4096", 'const password = "";',
  ].join("\n");
  const r = withholdSecrets(code, "a.ts");
  assert.equal(r.text, code);
  assert.deepEqual(r.lines, []);
});

test("a text of a million letters in one line is looked through at once, whatever it is made of", () => {
  for (const unit of ["a", "0f", "Ab1+", "a.b-c_", "eyJ-", "a: ", " ", "http://a:", 'a="']) for (const text of [unit.repeat(1e6 / unit.length), `password: a${unit.repeat(1e6 / unit.length)}b`]) {
    const at = performance.now(); withholdSecrets(text); const ms = performance.now() - at;
    assert.ok(ms < 5000, `${JSON.stringify(unit)}: ${Math.round(ms)} ms`); // it took minutes
  }
});
