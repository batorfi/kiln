// r32 (research R6): the form in which this KILN writes a workshop: its databases, its log and its settings. It gets the next number when an older KILN could not read what is written now.
export const FORM = 1;
/** How a workshop of an older form becomes one of the next: `1` makes form 2 out of form 1. A step that is broken off is begun again from the copy, so it need not be able to go on. */
export const STEPS: Readonly<Record<number, (home: string) => void | Promise<void>>> = {};
