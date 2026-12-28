# Notes on the trial with a real model (T022, SC-005)

2026-12-28, `gemini-4-neon` over OpenRouter, version 1 of `spec-clarifier.md`, through KILN's own message, workers and reader of the reply. The specifications are invented. Each is one page and complete but for one planted gap, and two are complete.

| Specification | Planted gap | Asked about it | Questions | Time | Cost |
|---|---|---|---|---|---|
| Export the orders of a month | who may export names and addresses | yes, first | 4 | 151 s | $0.27 |
| Delete a customer's account | what happens to past orders and invoices | yes, first | 4 | 103 s | $0.20 |
| Send a webhook again | when it gives up | yes, first | 5 | 107 s | $0.20 |
| Edit a shared page | two people save the same page | yes, first | 3 | 112 s | $0.21 |
| Search in old tickets | two sentences contradict each other | yes, first | 4 | 81 s | $0.14 |
| Invite a colleague | how long an invitation is valid | yes, first | 3 | 140 s | $0.23 |
| Add a picture to a product | the largest size of a picture | yes, first | 5 | 126 s | $0.24 |
| Use a voucher | several vouchers in one order | yes, first | 4 | 176 s | $0.32 |
| Remind of an appointment | how long before it is sent | yes, first | 5 | 136 s | $0.23 |
| Move money between own accounts | what a large amount is | not finished: the limit of the trial was reached | | | |
| Choose light or dark | none, it is complete | | 0 | 54 s | $0.10 |
| Cancel an order | none, it is complete | | 0 | 156 s | $0.27 |

- **SC-005 is met.** It asked about the gap in 9 of 9, each time first, and nothing about the two complete ones. The criterion wants 8 of 10, so the tenth, which was cut off, cannot change that. Whether a question hits its gap was judged by the author of the specifications, who knew the gaps.
- Every reply was in the right form at the first try.
- One answer was worked in ("Managers and accountants may export monthly orders; clerks may not"), for $0.14. It changed the summary, the scenarios with a new one for a clerk, and FR-001, and added a requirement. Nothing was missed, and nothing was added that the person had not decided.
- **It is dearer and slower than the design assumed.** One look takes one to three minutes and costs $0.10 to $0.32. Nearly all of it is the model's thinking: 4,000 to 16,000 tokens before a short answer. By the one answer that was measured, a clarification with five answers would cost about $0.90.

Not tried: whether the model finds the same with less thinking, a long specification, and one in another language.

In all $2.57.
