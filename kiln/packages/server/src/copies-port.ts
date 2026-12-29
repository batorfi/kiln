// `server/src/copies-port.ts` (r63, research R2): the copy of the project that each feature gets. `cli` may not import `workshop`; this layer may, as for `clean-clone-port.ts`.
export { CopyError, gitIn, mainOf, makeCopy, ownFolderOf, type Copy } from "#workshop/copies.ts";
export { bringToMain, lookToMain, type ToMain } from "#workshop/to-main.ts";
export { endPlace, placeForPair, type PairPlaceOf } from "#workshop/pair.ts";
export { changedIn, commitOf, commitsOf, commitStep, commitTask, putBack, setAside, type Committed, type ToCommit } from "#workshop/commit.ts";
export { bringMain, checkAgain, closeThere, HostError, hostOf, inMain, mainIn, mainNow, mergeHere, mergeThere, openConflicts, openRequest, outputOf, pushBranch, stateOf, takeTheirs, theirsOf, toSend, type FailKind, type Host, type HostState, type MainNow, type MergeWay, type Theirs, type ToSend } from "#workshop/publish.ts";
