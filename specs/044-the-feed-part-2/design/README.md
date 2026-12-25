# r54 designs: the Feed

**Status**: approved by human@batorfi on 2026-12-25, with the six decisions and charter 0.8.0. `./render.sh` draws the pictures again.

| File | Shows | Story |
|---|---|---|
| `1-feed` | the Feed: feeding, filters, items with their drafts | 1 |
| `2-item` | one item: what was fed, KILN's draft, every place it could go | 1, 2 |
| `3-note` | after *keep as a note*, with an item from the editor and its trail | 2, 3 |
| `4-candidate` | making it a candidate, and what others will see | 2 |
| `5-states` | a picture, a secret, no draft, no model, fed twice, and what cannot be taken back | 1, 2 |
| `5b-choose` | choosing a gate or a step, and how the item stands there afterwards | 1 |
| `6-share` | sharing, the team's side, a secret, no connection | 5 |
| `7-settings`, `7b-folder` | who sorts; the watched folder, before and after it is on | 1, 4 |
| `8-changes` | the new rows under *Changes* | 4 |
| `9-anywhere` | *Feed KILN* from another screen | 1 |
| `10-empty` | the first visit | 1 |
| `11-narrow` | three of them at 390 px | all |

Dark: `1-feed-dark`, `2-item-dark`. Small headings above a box name a state for the reader of the drawing. They are not on the screen. People and factories are invented.

## Decisions, approved

1. **All places have the same button.** KILN's drafts come first and say so. None is highlighted, so a draft does not look like a decision.
2. **An item is dealt with after the first choice.** It leaves *Waiting for you*, stays under *Dealt with*, and can still go elsewhere. *Not now* puts it there too, without creating anything.
3. **Who sorts, and the watched folder, are set on one page in the Feed**, not in Models & policy. Their changes are listed there under *Changes*, without the folder's name, since the factory's other readers see that list.
4. **A gate or a step shows the item's text to others**, and the person is told so before choosing.
5. **`feed-sorter` gets the tier `local`** in `kiln.config/tiers.yaml`. Today it has none and would use the strongest model, which is in the cloud. The setting on the page decides whether a model elsewhere may sort; then it names that model.
6. **The Feed's place in the charter grows** (version 0.8.0, below).

## The charter, 0.8.0

- J13 **Feed an idea**: J13.3 names the note, the candidate and taking back. New: J13.5 feed from the editor or a watched folder → J13.6 share one item with the team. Screens: S19, S10.
- S19 Feed gains the page of one item, and the page for sorting and the watched folder. Its designs are here.
- S9's *Changes* also lists the watched folder and who may sort.
- S6 shows, in its evidence, what a person put there from the Feed.
- *Feed KILN* opens on the page where the person is, on every screen that shows it.
