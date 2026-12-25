# r61 designs: the whole of KILN in the browser

**Status**: approved on 2026-12-25 by human@batorfi, with the eight decisions and the charter 0.9.0. `./render.sh` draws the pictures again.

| File | Shows | Part |
|---|---|---|
| `1-overview` | the first page: all factories, today, and the new menu | 1, 4 |
| `1b-states` | not built, empty, KILN ended, a factory that cannot be read | 1 |
| `2-needs-you` | everything that waits, from all factories and the team | 2 |
| `2b-gate` | a gate brief in ten readable parts, with *Reject* chosen and a place to send the work | 2 |
| `2c-roadmap-gate` | the Roadmap gate, with the settings of an approval | 2 |
| `2d-live` | one factory now, with a risky call and a delegation | 2 |
| `2e-records` | all features, whether the record is whole, one decision | 2 |
| `3-roadmap`, `3b-compare` | proposals, planned features, the director; two versions and an alternative | 3 |
| `4-health` | a problem, an unknown, all checks, the support bundle | 4 |
| `4b-policy`, `4c-agents` | changing what may leave and what it may cost; roles, for reading | 4 |
| `5-team`, `5b-sign` | the team, claims, requests; reading and signing a proposal | 5 |
| `5c-join`, `5d-people` | joining, trusting, a changed rule, a conflict; roles | 5 |
| `6-setup` | one step of the first setup, with a download that asks first | 6 |
| `6b-foundations`, `6c-scan` | a new product's foundations; what KILN knows of the code | 6 |
| `6d-explore`, `6e-ask` | the new Explore screen: map, answer, trace | 6 |
| `7-narrow` | four of them at 390 px | all |

Dark: `2b-gate-dark`, `6d-explore-dark`. Small headings above a box name a state for the reader of the drawing. They are not on the screen. People, factories and numbers are invented.

**No new drawing**: Coming back and Feature record keep their approved designs of r57, with real data. The other steps of setup follow `6-setup`, and the other tabs of Explore follow the lists shown here. Knowledge, Bench, Feed and Concepts only get the new frame.

## Decisions, approved

1. **The menu changes.** *Explore* and *Health* are new. *Insights* leaves it until r36 builds the page. People is a tab of Team space, and roles are a tab of Models & policy.
2. **Each factory has one page with five tabs**: Now, Roadmap, Record, Code, Foundations.
3. **The first page is an overview of all factories.** The long page of today is divided among the pages it speaks of.
4. **At a gate the person first chooses a move, then fills in what that move needs.** Nothing is selected beforehand, and the button names the move: “Reject and send back”.
5. **Sensitive changes are confirmed on the same page**: a yellow box says what is different afterwards, and the button names it. No window opens in front.
6. **No buttons to pause or abort a step.** KILN cannot do it yet (Q2).
7. **Where a model runs is always said in the same two words**: *here* and *elsewhere*, with the provider where it matters.
8. **The code for trusting a team** is compared with a colleague by another way than the address came. Both answers have a button.

## The charter, 0.9.0

- S0 lists all factories of the workshop, and the menu is that of decision 1.
- S1 is the overview of all factories. S4, S7 and the record of a factory are reached from its tabs.
- New: S22 **Explore**, to understand a codebase before or without a factory. New journey J16 **Understand a codebase**: open a repository → see its map → ask → follow a request through the code → keep an answer. Screens: S22, S8.
- J4.2 loses *pause* and J4.4 loses *abort*, until KILN can do both.
- The rule on decisions outside of a gate names, besides those of S21: changing models, policy and budgets (S9), giving a role (S18), signing for the team or accepting its rules (S10), accepting a roadmap proposal (S7), approving a foundation of a new product (S11). Each shows what it changes, is recorded under the person's name and moves no gate.
- J7 names every step of setup in the browser, and gains the foundations of a new product.
