> Status: concept — **research snapshot** (2026-12-23). **Decided 2026-12-23** (human@batorfi): **Parallel Search, EU
> endpoint, `fast` mode**, built in r59. Prices and terms change often; re-check them before subscribing.
> Type: concept (research)
>
> Scope note: this doc compares **web search services** that KILN's research steps could use to find public pages, and
> records the choice. It covers search only. Reading a page stays KILN's own job, as r34 built it.
>
> Companion docs:
>   - Concept Engineering:       `concept-engineering.md` (§6.3 research, §7 what leaves, §21 question 3)
>   - The bench:                 `the-bench.md` (§4 research steps)
>   - Routers and gateways:      `model-routers.md` (the same question, for models)
>   - The rules:                 `../../.specify/memory/constitution.md` (VII, VIII)

# KILN — search providers for public research

## 1. In one paragraph

Today a research step can read only pages a person names, and links on them. To find pages nobody named, it needs a
search service, and that service sees every search. For early product ideas this is the most sensitive data KILN sends
out, so the comparison weighs **what the provider keeps** as heavily as quality. The choice is **Parallel Search on
its EU endpoint, in `fast` mode**: it states that it keeps no queries or results, excludes them from training, costs $1
per 1,000 searches without a subscription, and is in the leading group of both benchmarks found. KILN sends only the
search words, takes back only titles and addresses, and reads the pages itself.

## 2. What KILN needs from a search service

| Need | Why | Weight |
|---|---|---|
| **Keeps nothing, trains on nothing** | search words reveal the product before it exists (Principle VIII) | Must |
| **Terms that fit a record** | KILN stores what research found and where | Must |
| **Open to one person, pay as you go** | a workshop can be one engineer; no sales call | Must |
| **Finds the right pages** | a missed source makes a confident, wrong finding | High |
| **Plain HTTPS and JSON** | no new package; the call goes through KILN's one web module | High |
| **Domain and date limits** | the research plan limits both | Medium |
| **A hard spending limit** | an agent can search in a loop | Medium; KILN can enforce its own |
| **Speed** | research runs in the background | Low |

**A separate service, not a model's built-in search.** A built-in search tool works only with that vendor's models, so a
factory using a local model would have none. It also searches on the vendor's side, where KILN can't show, limit or
record each search first. This answers question 3 of `concept-engineering.md` §21.

## 3. The candidates

Prices are for 1,000 ordinary searches, in US dollars. "Quality" is explained in §4.

| Provider | Price | What it keeps, on pay as you go | Storing results | Quality |
|---|---|---|---|---|
| **Parallel, EU endpoint** | **$1** fast, $5 basic | **Nothing**; excluded from training | Allowed for your own use; not for others or for selling data | Top group in both |
| Parallel, default endpoint | $1 to $5 | May train on searches and results; no period stated | As above | Top group in both |
| **Exa** | $4 lite, $7 auto | Perpetual licence to store and use searches to improve its products; zero retention needs the Growth plan | Copying is broadly restricted | Top group in both |
| **Brave** | $5 | Searches kept up to 90 days; zero retention is Enterprise only | Not allowed beyond transient use | Middle in one, lower in the other |
| **Perplexity** | $5, or $1 fast | May keep and use searches; its zero retention terms exclude Search | Display inside your application | Middle to upper |
| **Tavily** (Nebius) | $8 | Perpetual licence to store searches and use them to improve its products; may pass some to other search indexes; its EU endpoint isn't open to everyone (§5) | No rule found | Lower in one, absent from the other |
| **Linkup** | $5 | Zero retention on the Enterprise plan, on request; default not stated | **Terms could not be read** | In neither |
| **Kagi** | $12 | Temporary logs, not linked to the account; 7 days for server logs | Not allowed beyond transient use | In neither |

**Free use.** Parallel gives $5 of credit a month with a card on file, about 5,000 fast searches. Exa gives $10 a month,
Linkup $20 with a professional email address, Brave $5 with a card, Tavily 1,000 credits without one.

**Not compared:** self-hosted search such as SearXNG, search services sold only as part of a cloud platform, and scrapers
of Google results.

## 4. Quality: what the benchmarks do and don't show

| | [AIMultiple](https://aimultiple.com/agentic-search), updated 2026-12-19 | [OpenBenchmarks](https://openbenchmarks.com/web-search/best-web-search-apis-and-mcps-for-ai-agents), measured 2026-12-18 |
|---|---|---|
| Test | 120 questions, one agent, three model judges | 246 documentation questions, three tries each, graded by code |
| Parallel fast | 79.7% | 86.4% |
| Exa | 82.6% (fast); lite not listed | 90.7% (lite) |
| Perplexity fast | 71.6 to 76.5% | 82.0% |
| Brave LLM Context | 68.7 to 77.9% | 63.7% |
| Tavily | 56.5 to 70.6% | not listed |

- **They don't pick a winner.** AIMultiple says its ranges overlap and each setup ran once. OpenBenchmarks calls Exa
  lite and two Parallel modes statistically tied.
- **Independence is uncertain.** AIMultiple's page appears to name Parallel among its customers. OpenBenchmarks doesn't
  say who pays for it.
- **They test something else.** Both score a whole agent that uses the service's page extracts. KILN would use only the
  addresses.
- **Neither names Parallel's EU endpoint.** Parallel says its results match the default one. That claim is untested here,
  and the endpoint uses its own EU index.

So quality puts Parallel and Exa ahead, but only a trial with our own questions can confirm it (§7).

## 5. The choice: Parallel, EU endpoint, `fast` mode

**Why it leads.** Its [EU documentation](https://docs.parallel.ai/resources/eu-data-residency.md) says that requests to
`eu.parallel.ai` run with zero data retention by default, for every customer, at the normal price. Its
[FAQ](https://docs.parallel.ai/resources/faqs.md) excludes that traffic from training. Of the services compared, it is the
only one found to state this for an ordinary pay-as-you-go account.

**What speaks against it.**

| Concern | What to do |
|---|---|
| The no-training promise is in the documentation. The [Customer Terms](https://parallel.ai/customer-terms) (2026-11-10) still allow training and name no EU exception | **Ask Parallel to confirm it in writing before using it for sensitive ideas** |
| The default address, `api.parallel.ai`, has none of these promises | KILN's adapter knows only the EU address and has no fallback |
| Its spending limit only sends an email; it never stops requests | KILN enforces its own limit (§6) |
| It is a US company; billing and content-free logs stay in the US | Accept it, or stay with named pages |
| No live fetching, and at most 20 results | Enough: KILN reads the pages itself, live |

**When another choice is better.**

- **Exa** if finding the best pages matters most. For zero retention you need its Growth plan, whose price I couldn't
  find on the page.
- **Brave** if you prefer its own long-running index. Its request style already fits the settings r34 built, so it needs
  the least new code. Accept 90 days of search logs.
- **Tavily** if easy setup matters most: a free plan of 1,000 searches a month without a card, and ISO 27001 and SOC 2
  Type II certificates. Its [terms](https://www.tavily.com/terms) (§9.2) give it a lasting right to store and use
  searches. Its [EU endpoint](https://www.tavily.com/eu) offers zero query retention as an option, but only for selected
  customers, with no launch date. If that opens to everyone, it deserves a second look.
- **Kagi** if you want little logging and a real spending cap, at twelve times the price and without benchmark evidence.

## 6. How KILN would use it

```
 person confirms the plan ──▶ KILN checks policy, limit, secrets ──▶ search words ──▶ provider
                                                                                        │
 cited finding ◀── KILN reads each page itself (robots.txt, limits) ◀── titles, addresses ┘
```

1. **It is the default, accepted once.** Setup proposes web search, and a person accepts it for the workshop. New
   factories then start with it on. The choice is in `policies/research.yaml`, and the key
   stays in an environment variable. A `local-only` factory can't search.
2. **The plan names it first.** It shows the provider, the most searches it may make, their highest cost, and what the
   words reveal. Nothing is sent before a person confirms.
3. **Only the search words leave.** The conversation and the draft are not sent. But the model chooses the words from what
   it reads, so they can still reveal part of an idea. The plan says so, and the person can see the words afterwards.
   Parallel also accepts a description of the goal; KILN doesn't send one. The existing secret check still runs.
4. **Only titles and addresses come back in.** The provider's extracts are dropped. A finding cites the page KILN read,
   never a search result.
5. **Results are kept only inside that research.** A restart can reuse them; a later research asks again. They are never
   shared, promoted to knowledge or used for training. This follows the strictest direction in the terms above, but
   Brave's and Kagi's "transient" rule would need a shorter period.
6. **KILN holds the spending limit.** It counts searches per research and per month, and stops at the limit.
7. **A failure is said plainly.** Without a key, or when the service fails, research continues with named pages. It never
   switches to another provider or address.
8. **Everything is in the record** — provider, number of searches and cost, never the words.

### What has to be built

r34 can already call a search service, but only one that takes the search words in the web address and returns a simple
list. Parallel and Exa take a JSON request instead. So the work is:

- a named provider (`provider: parallel`) with its request and reply in one small adapter, sent through the existing web
  module, with no new package;
- the monthly search limit, and the search cost in the plan and the record;
- results kept only for the research that asked;
- tests against recorded replies, and one opt-in live check.

A second provider would be one more adapter. r59 builds only the chosen one.

## 7. Trial before relying on it

After you subscribe, run 20 real questions from KILN's own concept work. For each, note by hand which pages a good
researcher would want.

- **Pass:** at least 16 of 20 have a useful primary source in the first ten results.
- **Also check:** the EU address answers, refusals are clear, and the counted cost matches the provider's bill.
- **If it fails:** try `basic` mode at $5 per 1,000, then Exa.

The trial costs a few cents at most. The thresholds are a proposal.

## 8. The decision

**A was chosen by human@batorfi on 2026-12-23.** The options were:

| Option | Choose it when |
|---|---|
| **A. Parallel, EU endpoint, `fast`** (chosen) | privacy comes first, with strong quality and no subscription |
| **B. Exa** | quality comes first, and you accept its data terms or the Growth plan |
| **C. Brave** | you prefer its own index and the least new code, and accept 90 days of logs |
| **D. None for now** | research reads only named pages, as today |

**You create the account, accept the terms and add the key yourself**. The key never goes into the
repository or a chat. r59 was built and tested without it, against replies made after
Parallel's public documentation. **The trial in §7 has not been run**: it needs the key and your agreement.

Web search is the default answer at setup. A person accepts it once for the workshop, and new factories then start with it. The details are in r59's spec (FR-053, FR-057 to FR-059) and
plan (`research.md` R16 to R18).

## 9. What was checked, and what wasn't

- Read on 2026-12-23: each provider's own price, privacy, terms and API pages as far as they were available.
- **The key clauses of Parallel, Exa and Tavily were read directly.** Facts on the others come from an assisted reading
  of their pages.
- **Not found:** Exa's Growth price, Linkup's terms, and default retention periods at Exa, Tavily, Perplexity and Linkup.
- **Not done:** no account was created and no search was run.
- The readings of the terms here are an engineer's, not legal advice.

## 10. Sources

- **Parallel:** [EU data residency](https://docs.parallel.ai/resources/eu-data-residency.md) ·
  [FAQ](https://docs.parallel.ai/resources/faqs.md) · [Search API](https://docs.parallel.ai/api-reference/search/web.md) ·
  [prices](https://docs.parallel.ai/getting-started/pricing.md) · [plans](https://parallel.ai/pricing.md) ·
  [Customer Terms](https://parallel.ai/customer-terms)
- **Exa:** [prices](https://exa.ai/pricing) · [zero data retention](https://exa.ai/docs/admin/security/zero-data-retention.md) ·
  [terms](https://exa.ai/terms-of-service) · [privacy](https://exa.ai/privacy-policy)
- **Brave:** [prices](https://api-dashboard.search.brave.com/documentation/pricing) ·
  [terms](https://api-dashboard.search.brave.com/documentation/resources/terms-of-service) ·
  [privacy](https://api-dashboard.search.brave.com/privacy-policy) ·
  [LLM Context](https://api-dashboard.search.brave.com/documentation/services/llm-context)
- **Perplexity:** [prices](https://docs.perplexity.ai/docs/getting-started/pricing.md) ·
  [Search terms](https://www.perplexity.ai/hub/legal/perplexity-api-terms-of-service-search) ·
  [privacy](https://docs.perplexity.ai/docs/resources/privacy-security.md)
- **Tavily:** [credits](https://docs.tavily.com/documentation/api-credits.md) · [terms](https://www.tavily.com/terms) ·
  [privacy](https://www.tavily.com/privacy) · [EU endpoint](https://www.tavily.com/eu)
- **Linkup:** [prices](https://www.linkup.so/pricing) ·
  [data processing](https://docs.linkup.so/pages/security-and-privacy/data-processing-privacy.md)
- **Kagi:** [prices](https://kagi.com/api/pricing) · [API terms](https://kagi.com/privacy/api) ·
  [privacy](https://kagi.com/privacy)
- **Benchmarks:** [AIMultiple](https://aimultiple.com/agentic-search) ·
  [OpenBenchmarks](https://openbenchmarks.com/web-search/best-web-search-apis-and-mcps-for-ai-agents)

## 11. One sentence

KILN should let research search the public web through one provider that a person has chosen, that keeps nothing, and that
sees only the search words, while KILN reads, cites and records the pages itself.
