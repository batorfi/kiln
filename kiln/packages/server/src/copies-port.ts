// `server/src/copies-port.ts` (r63, research R2): the copy of the project that each feature gets. `cli` may not import `workshop`; this layer may, as for `clean-clone-port.ts`.
export { CopyError, gitIn, mainOf, makeCopy, ownFolderOf, type Copy } from "#workshop/copies.ts";
export { changedIn, commitOf, commitsOf, commitStep, commitTask, putBack, setAside, type Committed, type ToCommit } from "#workshop/commit.ts";
