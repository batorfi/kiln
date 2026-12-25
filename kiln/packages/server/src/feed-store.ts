// r53 (checks/boundaries.json: `cli` may not import `workshop` directly — only `server` may, the SAME rule
// `health/store.ts` already documents): a thin re-export, nothing more — every real method lives in
// `workshop/src/store.ts`/`feed-events.ts`/`feed-raw-store.ts`.
export {
  WorkshopStore, FeedRoutingAlreadyActive, mayHoldSecret, STANDS,
  type FeedItem, type FeedKind, type FeedItemState, type FeedDestination, type FeedDetail, type FeedOrigin, type FeedProposal,
  type FeedProposalDestination, type FeedRouting, type FeedRoutingState, type FeedShare, type CaptureItemInput, type Visit,
} from "#workshop/store.ts";
export { beginRouting, captureItem, clearSecret, finishRouting, putAside, recordSorted, recordSortFailed, recordShared, setFolder, setSorting, sortingSetting, unrouteItem, withdrawRouting, type FeedWay, type SortingSetting } from "#workshop/feed-events.ts";
export { writeRawContent, readBeginning, readRawContent, writeExtractedText, readExtractedText } from "#workshop/feed-raw-store.ts";
export { checkDraft, type Draft, type Places } from "#workshop/feed-sort.ts";
export { checkFolder, leftOutNow, lookInFolder, realOf, watchedFolder, type FolderCheck, type LeftOut, type OwnPlace } from "#workshop/feed-folder.ts";
