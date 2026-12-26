# r44 designs: KILN in Zed, part 1

**Status**: proposed on 2026-12-26, for approval. They follow the suggested answers to the three open questions of the [specification](../spec.md). `./render.sh` draws the pictures again.

| File | Shows | Story |
|---|---|---|
| `1-findings` | a Code review brief: findings with places, one without, one with a wrong place | 1 |
| `2-place` | every state of a place: moved, changed, gone, merged, no copy, no Zed | 1 |
| `3-agents` | who may ask KILN, who tried and got nothing | 2 |
| `3b-allow` | allowing an agent, with the second look | 2 |
| `3c-agent` | one agent: what it asked, what it got, what was held back | 2 |
| `4-zed` | tasks and keys to copy, whether Zed is there, where your copies are | 3 |
| `5-tasks` | what the tasks say in Zed's terminal, also when something is missing | 3 |
| `6-knowledge` | preparing a knowledge base for Zed | 4 |
| `7-narrow` | four of them at 390 px | all |

Dark: `1-findings-dark`, `3b-allow-dark`. Small headings above a box name a state for the reader of the drawing. People, factories, paths and numbers are invented. `1-findings` leaves out the parts of the brief that do not change.

**Not certain yet**: which extension follows `[[links]]` in Zed, and what its setting is called. `6-knowledge` names Markdown Oxide as an example. The plan tries it first.

## Decisions to approve

1. **A place looks the same everywhere**: its name unfolds the lines, then come whose copy it is, *Open in Zed* and *Copy*.
2. **KILN speaks up only when something is wrong.** If the lines are the cited ones, Zed opens at the first press. If they moved or changed, KILN says so on the page first.
3. **A finding never hides that its place is missing or wrong.** It says so in one line, and has no link.
4. **The hint that a folder is the factory's copy** is shown at a gate until the person has read it once.
5. **Two new tabs under Models & policy**: *Other agents* and *Zed*. The menu stays as it is.
6. **"Elsewhere, or I do not know" is chosen beforehand** when an agent is allowed. It is the stricter answer.
7. **An agent that was refused is shown at the top of its page**, and not under *Needs you*.

## The charter, 0.10.0

- S9 **Models & policy** gains *Other agents* and *Zed*.
- S6 **Gate brief**: findings of a judge on code show their place.
- New journey J17 **Work in the editor**: open a place from a brief → read it → ask KILN from the editor → let another agent ask → see what it was given. Screens: S6, S9, S8.
- The rule on decisions outside of a gate names one more: allowing another agent to ask KILN.
