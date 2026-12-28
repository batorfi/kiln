// r64 T002: an invented knowledge base of forty pages with twenty relations that belong there, five of them between pages that share hardly a word, and eight pairs that only look alike. It was written before the code that picks pages, and is
// not changed to please it.
import type { RelationKind } from "#knowledge/related/section.ts";

const PAGES: Record<string, [title: string, body: string]> = {
  "payment-retries": ["Trying a payment again", "A payment that fails is tried again after 1, 5 and 30 minutes. After the third try the system stops, and support calls the customer.\n\n## Why it stops there\n\nMore tries bring nothing: most cards that fail three times are empty or blocked. The customer gets a message with a link to pay in another way."],
  "bank-rules": ["Card payments: what the bank allows", "From the meeting with the bank in October. A card may be charged at most three times in 24 hours for the same order. Whoever does it more often pays a fee of 25 cents for each further try.\n\nThe amount may not change between the tries. These rules hold from January 2026."],
  "card-rules-2024": ["Card rules 2024", "The bank lets us charge a card up to ten times in a day. There is no fee for a try that fails. The rules were agreed in March 2024."],
  "billing-job": ["The nightly billing job", "At 02:00 the job reads all subscriptions that are due and makes one invoice for each. It notes the number of the subscription and the month before it charges anything. If the job breaks off and starts again, it leaves out every subscription that has such a note for this month."],
  "safe-repeat": ["Twice must be the same as once", "Every action that a machine may carry out a second time has to leave the same result as after the first. Give each request a name of its own and remember it. Whoever builds something that writes, sends or books asks: what happens if this arrives again?"],
  "refunds": ["Refunds", "Money goes back the way it came. A refund is made within five working days after the goods have arrived in the warehouse. Above 500 euros a second person has to agree."],
  "returns": ["Sending goods back", "A customer can send goods back within 30 days. They print the slip, and the parcel costs nothing. When it arrives, the warehouse checks the goods and marks the order as returned. Then the money is paid back."],
  "checkout-flow": ["From basket to paid order", "The customer goes through four screens: basket, address, card details, confirmation. Each screen can be left and opened again without losing anything. An order exists from the moment of the confirmation."],
  "card-form": ["The screen for card details", "The third screen asks for the number of the card, its date and the three digits. The fields belong to the payment provider, so the digits never reach our servers. A mistake is shown beside its field."],
  "data-retention": ["How long we keep things", "Orders and invoices are kept for ten years, then deleted. Accounts that nobody uses are deleted after two years. Logs are kept for 30 days."],
  "tax-duty": ["What the tax office asks for", "Invoices and everything that belongs to them must be readable for ten years after the end of the year. The office may ask for them at any time and wants them in a common format."],
  "two-regions": ["Why we run in two places", "Every service runs in Frankfurt and in Dublin. Each side can carry the full load alone. It costs about 40 percent more, and it was decided in the summer by the whole team."],
  "outage-march": ["The day everything stood still", "On 14 March the data centre lost its cooling. The shop was gone for nine hours, and we could do nothing but wait. We lost about 1,900 orders. Nobody had a second home for the machines."],
  "session-length": ["Signed in for thirty minutes", "Whoever does nothing for thirty minutes has to enter the password again. Before, a person stayed signed in for two weeks. For staff the time is fifteen minutes."],
  "audit-spring": ["What the auditors told us", "The report from April names three points. Open screens in the office let anybody act under a colleague's name. Two former employees still had keys. The list of administrators was out of date."],
  "packing-limits": ["Packing a parcel", "No parcel may be heavier than 31.5 kilograms. Heavier orders are split. Put the slip on top, and close the box with two strips of tape."],
  "carrier-contract": ["The contract with the carrier", "The carrier takes parcels up to 31.5 kilograms at the agreed price. Anything above goes by freight and costs 60 euros. The contract runs until the end of 2027."],
  "night-wakeups": ["Who gets the call at night", "First the phone of the person on duty rings. If they do not answer within ten minutes, it is their deputy's turn, then the head of engineering. Everybody writes down in the morning how often they were up."],
  "incident-process": ["When something breaks", "1. Somebody declares an incident and takes the lead. 2. The right people are brought in, at any hour. 3. Customers are told within 30 minutes. 4. A review follows within a week, without blame."],
  "stock-count": ["The nightly stock count", "Every night at 02:00 the stock is counted from the bookings of the day. A negative number is shown in red, and the early shift looks for the goods."],
  "warehouse-day": ["A day in the warehouse", "The early shift begins at 06:00 with the list from the stock count. Until noon goods are received, in the afternoon orders are packed. The last truck leaves at 18:00. The shift leader notes everything unusual in the log book."],
  "api-errors": ["How our API reports an error", "An error has a code that never changes, a sentence for people, and the field it is about. Return 409 when two requests get in each other's way. Never return the text of an exception."],
  "api-style": ["Style of our APIs", "Names are in the plural and in lower case. Dates are in UTC. Lists come in pages of 50. How errors look, how versions are named and how access is checked is the same in each of our APIs."],
  "new-search-rollout": ["How the new search went live", "In the first week 1 percent of the visitors saw the new search, then 10, then half. On the third day the share of empty results rose. We switched back within a minute, corrected it and went on."],
  "small-steps": ["Release in small steps", "A change reaches a few visitors first. If the numbers hold, it goes to more of them. It must be possible to switch back within a minute, without a new release."],
  "address-check": ["Checking an address", "While the customer types, a provider proposes addresses. If it does not answer within 300 milliseconds, the field works without proposals, and nobody notices."],
  "outside-services": ["When a service that is not ours is slow", "Set a limit for the time you wait for a provider. Decide before what the customer sees when no answer comes. Never let a page hang because of somebody else."],
  "queue-postgres": ["Jobs wait in the database", "Since September jobs wait in a table of PostgreSQL. A worker takes one with SKIP LOCKED. There is one system less to run, and a job is saved together with the data that it belongs to."],
  "queue-rabbit": ["Jobs wait in RabbitMQ", "Each job is a message in RabbitMQ. A worker confirms it when it is done. Three machines are needed, so that no message is lost."],
  "support-chat": ["Support by chat", "Customers write to us in the chat, from 8 to 20 on every day. The waiting time is shown. There is no phone number any more since May."],
  "support-phone": ["Support by phone", "Customers call us from 9 to 17 on working days. Four people answer. A call lasts six minutes on average."],
  "backup-schedule": ["Copies of the database", "Every Sunday a full copy of the database is written to another account. It is tested once in a quarter."],
  "recovery-promise": ["What we promise large customers", "If our systems fail, at most one hour of their work is lost. We are back within four hours. This is part of every contract with a company."],
  "image-sizes": ["Pictures of products", "The photographers deliver pictures with 2,400 pixels. On the product page each is shown in full size, about 2 MB. There are up to eight for each product."],
  "mobile-budget": ["How heavy a page may be", "On a phone a product page may load at most 600 KB, everything included. More than half of the visitors come with a slow connection. A page above this weight is not released."],
  "log-privacy": ["What must not be in a log", "No names, no addresses, no numbers of cards. Write the number of the account instead. A log is read by many people, and it is copied to other systems."],
  "search-ranking": ["The order of search results", "First come products whose name holds all words, then those with the words in the description. Products that are sold out go to the end. A word and its synonyms count the same."],
  "product-names": ["How we name products", "Brand, kind, size, colour, in this order. Use the word that customers use, not the one from the maker. Synonyms go into a field of their own."],
  "canteen": ["Canteen", "Order lunch before 10:00. An order can be changed until then. You pay by card at the counter, and the basket for used cups is beside the door."],
  "office-cards": ["Cards for the office", "The card opens the front door and the garage. If you lose it, tell reception, and the card is blocked at once. A new card costs 15 euros."],
};
export type Planted = [a: string, kind: RelationKind, b: string];
export const PLANTED: Planted[] = [
  ["payment-retries", "rests on", "bank-rules"], ["data-retention", "rests on", "tax-duty"], ["two-regions", "rests on", "outage-march"], ["session-length", "rests on", "audit-spring"], ["packing-limits", "rests on", "carrier-contract"],
  ["card-form", "part of", "checkout-flow"], ["night-wakeups", "part of", "incident-process"], ["stock-count", "part of", "warehouse-day"], ["api-errors", "part of", "api-style"],
  ["billing-job", "example of", "safe-repeat"], ["new-search-rollout", "example of", "small-steps"], ["address-check", "example of", "outside-services"],
  ["bank-rules", "replaces", "card-rules-2024"], ["queue-postgres", "replaces", "queue-rabbit"], ["support-chat", "replaces", "support-phone"],
  ["backup-schedule", "contradicts", "recovery-promise"], ["image-sizes", "contradicts", "mobile-budget"],
  ["refunds", "see also", "returns"], ["log-privacy", "see also", "data-retention"], ["search-ranking", "see also", "product-names"],
];
/** Of these, the pages share hardly a word. */
export const FAR = ["two-regions", "session-length", "night-wakeups", "billing-job", "backup-schedule"];
/** They share words and have nothing to do with each other. */
export const ALIKE: [string, string][] = [["canteen", "checkout-flow"], ["office-cards", "card-form"], ["office-cards", "bank-rules"], ["stock-count", "billing-job"], ["returns", "api-errors"], ["queue-postgres", "support-chat"], ["carrier-contract", "mobile-budget"], ["warehouse-day", "log-privacy"]];
const text = ([title, body]: [string, string]): string => `---\norigins: [external]\nmaturity: exploratory\nsources: [raw/notes.md]\n---\n# ${title}\n\n${body}\n`;
export const relatedBase = (): Record<string, string> => ({
  ...Object.fromEntries(Object.entries(PAGES).map(([n, p]) => [`pages/${n}.md`, text(p)])), "raw/notes.md": "Notes from meetings.\n", "log.md": "# Log\n",
  "index.md": `# Index\n\n${Object.entries(PAGES).map(([n, [t]]) => `- [[${n}]]: ${t}`).join("\n")}\n`,
});
