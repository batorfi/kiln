// r67: every step of a deep research, by the first word of its name.
import type { DeepStep } from "../session.ts";
import { ask } from "./ask.ts";
import { meaning } from "./meaning.ts";
import { plan } from "./plan.ts";
import { revise } from "./revise.ts";
import { section } from "./section.ts";
import { around, readAgain, write } from "./write.ts";

export const STEPS: Record<string, DeepStep> = { ask, plan, section, write, "read-again": readAgain, around, meaning, revise };
