// r53 (checks/boundaries.json: `cli` may not import `workshop` directly — only `server` may, the SAME rule
// `health/store.ts` already documents): a thin re-export, nothing more — every real method lives in
// `workshop/src/store.ts`/`feed-events.ts`/`feed-raw-store.ts`.
export {
  WorkshopStore, FeedRoutingAlreadyActive,
  type FeedItem, type FeedKind, type FeedItemState, type FeedDestination, type FeedProposal,
  type FeedProposalDestination, type FeedRouting, type FeedRoutingState, type CaptureItemInput,
} from "#workshop/store.ts";
export { captureItem, recordSorted, recordSortFailed, routeItem, unrouteItem, withdrawRouting } from "#workshop/feed-events.ts";
export { writeRawContent, readRawContent, writeExtractedText, readExtractedText } from "#workshop/feed-raw-store.ts";
export { scheduleFeedSortUnit, awaitFeedSortOutput, validateSorterOutput, type FeedSorterOutput } from "#workshop/feed-sort.ts";
