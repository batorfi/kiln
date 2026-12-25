# Contract: the front door

## Addresses

| Address | Answers |
|---|---|
| `/` | the overview of all factories |
| `/needs`, `/coming-back`, `/records`, `/feed`, `/health`, `/policy`, `/policy/roles`, `/team`, `/people`, `/explore`, `/setup` | pages of the workshop |
| `/f/<factory>/` | the factory's page: Now |
| `/f/<factory>/roadmap`, `/record`, `/code`, `/foundations`, `/knowledge`, `/bench`, `/concepts` | the factory's other pages |
| `/f/<factory>/gate?id=` | one gate brief |
| `/f/<factory>/feature?name=` | one feature's record |
| `/api/…` | the workshop's data and acts |
| `/f/<factory>/api/…` | passed on to the factory, for the paths of a fixed list |

The addresses of today (`/s8-knowledge.html` and the others) lead to the new ones. An address that KILN knows but has not built says so in one sentence. An unknown one says that there is no such page.

## Rules for every request

- Only from this machine, with the right host, origin and secret. Every act needs the secret in the header.
- The person is the owner of the workshop. A name in the request is refused, not ignored.
- An act of FR-007 without a confirmation answers `200` with `{ seen, digest }` and does nothing. With a digest that no longer fits it answers `409` with the new `{ seen, digest }`.
- Refusals: `400` what was sent is wrong, `403` not allowed, `404` not found, `409` it changed, `503` the factory does not answer or is not running. Each has a sentence for the person. None has a path of the server or the text of an item.
- An answer that the door passes on is no page: it has a policy of its own under which nothing in it runs.
- An address or cookie that cannot be read is refused like any other request. It ends no process.
- The value of a key is never in an answer, an error or a log.

## The frame

`GET /api/frame` gives the whole frame. `GET /api/frame/events` sends it again, in part, when something changed. After a break the browser asks once for the whole.

## Between the door and an owner

New on the owner's socket: `web.door` answers its port and secret. New on the workshop's socket: `workshop.owner-up { factory, store }`, a notice; its answer is the workshop's address without the secret. The door keeps its own connection to the owner's socket, and its end is the end of the owner.

## Terminal

```text
kiln workshop start [--web-port <n>] serves the workshop, prints its address, and says which factories run
kiln owner --store <dir>             as today; prints the workshop's address when one runs, otherwise its own
kiln init                            opens the browser at /setup
```

Everything else in the terminal stays as it is (FR-072).
