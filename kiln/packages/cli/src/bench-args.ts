// r34: arguments of `kiln note` and `kiln research` — words, `--name value` pairs (a name may be repeated), and the few names that take no value. Pure.
export interface BenchArgs { words: string[]; one(name: string): string | undefined; all(name: string): string[]; has(name: string): boolean }

export function benchArgs(args: string[], known: { values: string[]; switches: string[] }): BenchArgs | { error: string } {
  const words: string[] = [];
  const given = new Map<string, string[]>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--") { words.push(...args.slice(i + 1)); break; }
    if (!a.startsWith("--")) { words.push(a); continue; }
    const name = a.slice(2);
    if (known.switches.includes(name)) { given.set(name, []); continue; }
    if (!known.values.includes(name)) return { error: `unknown option "${a}"` };
    if (args[i + 1] === undefined) return { error: `${a} needs a value` };
    given.set(name, [...(given.get(name) ?? []), args[++i]]);
  }
  return { words, one: (n) => given.get(n)?.at(-1), all: (n) => given.get(n) ?? [], has: (n) => given.has(n) };
}
