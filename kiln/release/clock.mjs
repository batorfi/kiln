// r32 T023 (FR-016): the clock of a played morning. A walk with played models takes a minute; with this, each program of the walk reads the time from a file that the walk moves on, so the record tells a morning. Only `release/demo.ts` loads it.
import { readFileSync } from "node:fs";
const Real = globalThis.Date, file = process.env.KILN_PLAYED_CLOCK; let ahead = 0, looked = -Infinity;
const now = () => { const t = Real.now(); if (t - looked > 15) { looked = t; try { ahead = Number(readFileSync(file, "utf8")) || ahead; } catch { /* it is being written */ } } return t + ahead; };
if (file) globalThis.Date = class Date extends Real { constructor(...a) { if (a.length === 0) super(now()); else super(...a); } static now() { return now(); } static [Symbol.hasInstance](x) { return x instanceof Real; } };
