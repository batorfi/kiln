# Research: The whole of KILN in the browser

From reading the code on 2026-12-25. Nothing was tried yet. What rests on a number that nobody measured says so.

## R1 The workshop's process is the front door

**Decision**: `kiln workshop start` serves the one address. It holds the registry of factories, health, and the settings of the workshop already, and is one per machine folder. Its own pages need no factory. What belongs to a factory lies under `/f/<factory>/` and is passed on to that factory's owner.

**Why not one process for everything**: a factory's store has exactly one owner, and an owner that ends must not take the others with it.

**Why not links between addresses**: each owner has another port at every start, and the session cookie goes to every port of this machine.

**Without a workshop process**: `kiln owner` serves the same pages for its one factory, under the same paths, and says that the workshop has an address of its own. There is one implementation, given one factory or many.

## R2 The address stays

**Decision**: port and secret are kept in a file in the workshop's folder that only the person can read. If the port is taken, KILN chooses another, says so, and keeps that one. A new port has a new secret: for a browser, whoever has the old port later is the same place, and could read there what the browser kept for KILN. The browser keeps the secret for this address and sends it in a header; the cookie opens pages only and does not contain the secret, because a browser sends a cookie to every port of a machine.

**Why**: today the port is new at every start, so no address can be opened again (FR-005).

## R3 How a request reaches a factory

**Decision**: the door asks an owner for its port and secret over the owner's socket, which only the person's account can open. It passes on only the paths of a fixed list, with headers of its own. The factory's secret never reaches the browser, and a cookie or header of the browser never reaches the factory. The door checks host, origin and secret before it passes anything on.

**In the pages**: `frame.js` puts the factory's part of the page's own address before each path and sends the secret. It is the only file of the pages that talks to KILN.

**Menu entries without a factory** (Knowledge, Concepts, Bench) open the factory that was used last, or the first that runs, and the page names it. The Feed is the workshop's, and any running owner answers for it.

## R4 The door knows who runs without asking around

**Decision**: an owner tells the workshop when it starts, over the workshop's socket. That is only a notice. The door then connects to the owner's own socket, and the end of that connection means that the owner has ended. When the workshop starts later than its owners, it tries each registered factory once. An owner whose factory is not registered and that began before the workshop is seen when it starts again.

**The frame** gets its facts from one stream: the door follows the events of every running owner and sends the browser what changed. Pages ask for nothing at intervals. What no event tells (the list of factories, the Feed's count, the memory) is looked at every 30 seconds by the door.

## R5 The page's model is built from the record

**Finding**: `read-model.ts` is filled by a consumer that remembers how far it has read. After a restart it goes on from there, so counts and features are empty. It also keeps one open gate only.

**Decision**: at start the model is built by reading the record once. The consumer then adds what is newer, and an event whose number was already counted is skipped. Open gates are kept as a list, with the feature and the time. A feature's page is read from the record when it is opened, not held in memory.

**To be measured first (T003)**: how long reading takes with 100,000 events. If it is more than two seconds, the lists are answered when the reading is done and the page says "KILN is reading the record".

**After archiving**: a finished feature keeps its events, and the texts of its briefs move to the archive. Its page reads them there and says so when the file is gone.

## R6 A factory that is not running

**Decision**: the door opens its record for reading only, as `kiln record show` does. Records and the feature page work. Everything that acts is closed and says how to start the factory. A store of a newer version, or a broken one, gives a sentence for that factory only.

## R7 The person's name

**Decision**: the owner of the workshop, as the Bench finds it. `human@web` stays only in the code that recognises old records.

**Finding**: the terminal's gate commands take any name with `--by`, and no role is checked for a move. This row does not change that. Where the terminal checks a role (roster, charter, design system, team), the browser goes the same way.

## R8 Confirming exactly what was shown

**Decision**: the pattern of `bench-routes.ts` (`twice`) moves to a file of its own and is used for every act of FR-007. The first request answers with what would happen and its digest. The second carries the digest. If something changed in between, nothing is done and the new state is shown.

## R9 One service for each act

**Finding**: Knowledge, Bench, Feed and Concepts have services that terminal and browser share. `team`, `init`, `scan`, `explore`, `decision`, `brief`, `constitution`, `charter`, `design-system`, `skeleton`, `health`, `roster` and `factory` do their work inside the command, mixed with printing.

**Decision**: for each, the work moves to a service that returns facts, first, in a step without any change of behaviour. The command keeps its output, proven by its present tests. Then the page is built on the service.

**Alternative**: to run the commands from the front door and read their output. It would need no moving, but refusals, confirmations and progress would be guesses from text.

## R10 The list of commands

**Decision**: `cli/src/places.ts` names every command with its page and act, or the reason why it has none (`contracts/places.md`). A test takes the commands from `main.ts` and from the usage texts, and fails when one is missing in the list, when a page or path of the list is not served, or when a reason is used that FR-070 does not allow.

## R11 Acts that take minutes

**Decision**: nothing new. Scans, drafts and planner steps are recorded work of the owner, and their state is read from there. A scan in *Explore* runs as a process of its own today and keeps its state in the space. The model download reports through the setup's file.

## R12 Setup in the browser

**Decision**: `kiln init` starts the front door with the setup pages. Each of the seven steps gets two halves: what it found and would write, and doing exactly that. Terminal and browser use both halves and the same `setup.yaml`. When the first factory exists, `kiln init` starts its owner as a process of its own, so that no second command is needed for the first Roadmap gate (SC-006). It ends both when it is ended and says how to start them again.

**Checks of `kiln doctor`** are the first step of setup, and stand on *Health* later.

**Downloads**: name, source and size are shown before the yes. Where the size is not known, the page says so.

## R13 The new product's foundations

**Decision**: one page with the state of each foundation, and one reader with an editor for its text. Drafting is a step of the owner. What the person approves is the text they saw, by its digest. Rules for amending stay where they are (`amendment-guard.ts`).

## R14 Explore

**Decision**: `explore` is reached from the door, not through a factory, as a space belongs to none. The commands of a repository's tests are shown word for word and run after a yes to exactly those. Text from the repository is shown as text. The map is drawn from the measured module list by the page itself, as SVG, with the same facts as a list below.

## R15 Protection and sample data

**Decision**: every page gets the content policy that four pages have. Scripts inside the old pages move to files, since the policy refuses them. A page with sample data is no longer served: the pages and `data/*.js` of r57 move to `packages/web/samples/`, where they can be opened as files. A test looks for every name in the samples in everything that a real KILN serves.

## R16 What is not touched

Pausing and aborting, Flows, Insights, Hosts, editing roles, other machines, several people signing in.
