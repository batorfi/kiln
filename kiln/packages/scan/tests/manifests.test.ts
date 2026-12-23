// r43 T010: declared packages and packages of others, with file and line. What cannot be read is said.
import { test } from "node:test";
import assert from "node:assert/strict";
import { looseJson, readManifests, readToml } from "#scan/lang/manifests.ts";

const read = (files: Record<string, string>) => readManifests(Object.keys(files), async (p) => files[p] ?? null);

test("TOML: tables, lists over several lines, inline tables, comments and quoted keys", () => {
  const { data, lines } = readToml('a = 1 # one\n[x."y.z"]\nlist = [\n  "p", # c\n  \'q\',\n]\nt = { path = "../x", on = true }\n[[many]]\nn = "1"\n[[many]]\nn = """two\nlines"""\n');
  assert.deepEqual(JSON.parse(JSON.stringify(data)), { a: "1", x: { "y.z": { list: ["p", "q"], t: { path: "../x", on: true } } }, many: [{ n: "1" }, { n: "two\nlines" }] });
  assert.equal(lines.get("x\0y.z\0t"), 7);
});
test("JSON with comments and trailing commas; a `//` inside a text stays", () => {
  assert.deepEqual(looseJson('{ // c\n "a": "http://x", /* d */ "b": [1, 2, /* e */ ], }'), { a: "http://x", b: [1, 2] });
});
test("Python: setup.cfg, setup.py and requirements", async () => {
  const r = await read({
    "a/setup.cfg": "[metadata]\nname = alpha\n[options]\ninstall_requires =\n    requests>=2\n    # c\n    attrs\n",
    "a/setup.py": "from setuptools import setup\nsetup()\n",
    "b/setup.py": 'setup(\n  name="beta",\n  install_requires=["six==1.0"],\n)\n',
    "c/setup.py": "setup(name=NAME, install_requires=load())\n",
    "requirements-dev.txt": "-r x.txt\npytest==8.0 # c\n\nuvicorn[standard]>=0.1\n",
  });
  assert.deepEqual(r.packages.map((p) => `${p.name} ${p.root} ${p.manifest}:${p.line}`).sort(), ["alpha a a/setup.cfg:2", "beta b b/setup.py:2", "c c c/setup.py:1"]);
  assert.deepEqual(r.thirdParty.map((t) => `${t.name} ${t.version} ${t.file}:${t.line}`).sort(), ["attrs * a/setup.cfg:7", "pytest ==8.0 requirements-dev.txt:2", "requests >=2 a/setup.cfg:5", "six ==1.0 b/setup.py:3", "uvicorn >=0.1 requirements-dev.txt:4"]);
  assert.deepEqual(r.problems.map((p) => p.why).sort(), ["its dependencies are worked out when it runs", "its name is worked out when it runs"]);
});
test("C#: versions kept in one file, a missing project is reported", async () => {
  const r = await read({ "Directory.Packages.props": '<PackageVersion Include="Serilog" Version="4.0" />', "a/A.csproj": '<PackageReference Include="Serilog" />\n<!-- <PackageReference Include="No" Version="1" /> -->\n<PackageReference Include="Moq">\n  <Version>4.2</Version>\n</PackageReference>\n<ProjectReference Include="..\\b\\B.csproj" />' });
  assert.deepEqual(r.thirdParty.map((t) => `${t.name} ${t.version}:${t.line}`), ["Serilog 4.0:1", "Moq 4.2:3"]);
  assert.match(r.problems[0].why, /B\.csproj is not in this repository/);
});
test("a manifest that is broken is named with its reason, and the others are read", async () => {
  const r = await read({ "package.json": "{ nope", "x/Cargo.toml": "[package\nname=", "ok/package.json": '{ "name": "ok" }', "go.mod": "// nothing\n" });
  assert.deepEqual(r.packages.map((p) => p.name), ["ok"]);
  assert.deepEqual(r.problems.map((p) => p.file).sort(), ["go.mod", "package.json", "x/Cargo.toml"]);
});
