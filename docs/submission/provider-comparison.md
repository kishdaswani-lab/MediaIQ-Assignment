# Provider comparison

**Status:** research for the owner. No provider or model is selected. P3 and P4 remain pending.

**Retrieval date:** 5 December 2026.

Register A1, in `docs/submission/owner-decision-register.md` version 1.3, approves this candidate set: GPT-6 Luna, Claude Haiku 5.5, GPT-6.1 Terra, GPT-6.2 Sol, and Claude Sonnet 5.5. Astra is a later follow-up only if every initial candidate fails. A1 does not approve P3 or P4.

The current client posts to `https://api.openai.com/v1/responses` and sends `model: gpt-6-luna`. That constant is an implementation default. It is not a selection.

No live request was sent. No campaign text was sent. Latency figures below are not measurements.

## Sources

| Candidate | Official page | What was checked |
| --- | --- | --- |
| GPT-6 Luna | https://developers.openai.com/api/docs/models/gpt-6-luna | Model id `gpt-6-luna`, context, price, structured outputs, Responses API |
| GPT-6.1 Terra | https://developers.openai.com/api/docs/models/gpt-6.1-terra | Model id `gpt-6.1-terra`, context, price, tool-calling note |
| GPT-6.2 Sol | https://developers.openai.com/api/docs/models/gpt-6.2-sol | Model id `gpt-6.2-sol`, context, price, reasoning-effort limit |
| OpenAI pricing | https://developers.openai.com/api/docs/pricing | Standard short-context rates for Terra and Sol |
| OpenAI data controls | https://developers.openai.com/api/docs/guides/your-data | Training opt-in, abuse-log retention, ZDR approval |
| Claude Haiku 5.5 | https://platform.claude.com/docs/en/models/haiku-5-5/overview | Model id `claude-haiku-5-5`, context, price |
| Claude Sonnet 5.5 | https://platform.claude.com/docs/en/models/sonnet-5-5/overview | Model id `claude-sonnet-5-5`, context, price |
| Claude pricing | https://platform.claude.com/docs/en/about-claude/pricing | Short and long Haiku rates; Sonnet rates |
| Claude retention | https://platform.claude.com/docs/en/manage-claude/api-and-data-retention | Default retention and Covered Models |

Third-party pages were not used as evidence.

## Verified public facts

| Item | GPT-6 Luna | GPT-6.1 Terra | GPT-6.2 Sol | Claude Haiku 5.5 | Claude Sonnet 5.5 |
| --- | --- | --- | --- | --- | --- |
| Official model id | `gpt-6-luna` | `gpt-6.1-terra` | `gpt-6.2-sol` | `claude-haiku-5-5` | `claude-sonnet-5-5` |
| API family | OpenAI Responses and Chat Completions | OpenAI. Tool calling requires Responses | OpenAI Responses and Chat Completions | Anthropic Messages | Anthropic Messages |
| Context | 1,050,000 | 1,050,000 | 1,050,000 | 1,000,000 | 1,000,000 |
| Max output | 128,000 | 128,000 | 128,000 | 128,000 | 128,000 |
| Structured output | Supported | Supported | Supported | Messages API structured outputs are documented as eligible for the retention arrangements | Same family as Haiku |
| Standard input price | $0.10 / 1M | $1 / 1M | $2 / 1M | $0.10 / 1M up to 100,000 prompt tokens, then $0.50 / 1M | $2 / 1M |
| Standard output price | $0.50 / 1M | $5 / 1M | $10 / 1M | $0.50 / 1M up to the same threshold, then $2.50 / 1M | $10 / 1M |
| Training on API data by default | OpenAI says API data is not used to train models unless the customer opts in | Same OpenAI policy | Same OpenAI policy | Anthropic says retained data is not used for training without express permission | Same Anthropic policy |
| Default retention | Abuse-monitoring logs may include prompts and responses for up to 30 days. ZDR requires OpenAI approval | Same | Same | The retention page says conversation content is not retained by default, except Covered Models. The named Covered Models on that page are Fable and Mythos lines, not Haiku 5.5 or Sonnet 5.5 | Same page |

Long-context OpenAI rates apply above 272,000 input tokens. MIA’s current ceiling is 3,000 input tokens, so those rates are outside this workload. Haiku’s higher band starts at 100,000 prompt tokens, which this workload also does not reach if the packet stays inside the current ceiling.

Published rate-limit numbers are account-tier values. They were not copied because they are not a property of the model alone.

Published latency numbers were not on the model pages used above. Marketing words such as “fast” are not a p50 or p95. Latency is **not verified**.

Evidence-grounded answer quality is **not verified**. Register P1, the live benchmark, was not run.

## Workload fit

MIA sends a small summary: evidence id, period, currency codes, channel and campaign names, reference rows, the question, and sometimes the previous question and server-rendered answer. It does not send the CSV. The server renders numbers. The useful model behavior is structured references, refusal of unsupported questions, and a short answer. It is not a long reasoning or coding task.

All five context windows are far larger than this packet. Window size does not distinguish them for this MVP.

The current request body sets `store: false`, `max_output_tokens` 500, and a strict JSON schema. That body matches the OpenAI Responses API. It does not match the Anthropic Messages API. Claude needs a separate transport. The response parser reads OpenAI usage fields (`input_tokens`, `output_tokens`, `input_tokens_details.cached_tokens`).

## Scoring

Weights from the milestone are retained as the decision frame. A number is used only where a public fact supports it. Quality and latency stay unscored.

| Criterion | Weight | How it was judged |
| --- | --- | --- |
| Evidence-grounded answer quality | 25% | Not scored. Needs the approved benchmark. |
| Privacy and data handling | 20% | Scored from the official retention pages, not from a signed contract. |
| API reliability and integration fit | 15% | Scored from protocol match with `src/server/mia/provider.ts`. |
| Cost for this MVP shape | 15% | Scored from the illustrative table below. |
| Latency | 10% | Not scored. |
| Structured output | 10% | All five have a documented structured-output path. No separation. |
| Operational simplicity | 5% | One OpenAI transport is simpler than adding Anthropic. |

Privacy notes, before any contract:

- OpenAI’s default is no training, with up to 30 days of abuse logs, unless ZDR or Modified Abuse Monitoring is approved.
- Anthropic’s fetched page says conversation content is not retained by default except Covered Models, and training of retained data needs express permission. Legacy ZDR is an organization arrangement enabled by Anthropic, not a switch in this repository.
- Neither default is a signed acceptance of terms. P4 is still required.
- Campaign names, channel names, and questions can be commercially sensitive even without the raw CSV. The packet includes those names.

No candidate is disqualified on the public pages alone. ZDR is not assumed to be on.

## Illustrative cost

These are not forecasts and not approved limits. They use the verified standard short-context prices. They assume one successful request, no cache, no retry, and no reasoning-token surplus. If the provider bills hidden reasoning tokens, the cost is higher. That surplus was not published as a fixed amount.

| Shape | Input tokens | Output tokens |
| --- | --- | --- |
| Short question | 2,000 | 300 |
| Longer question near the current code ceiling | 3,000 | 500 |
| Follow-up, previous exchange included | 3,500 | 500 |

The 3,500-token follow-up is an illustration past the current 3,000 code ceiling. The code would refuse that body today. It is included so the price ratio stays visible.

Cost = input tokens / 1,000,000 × input price + output tokens / 1,000,000 × output price.

| Shape | Luna | Haiku 5.5, short band | Terra | Sol | Sonnet 5.5 |
| --- | --- | --- | --- | --- | --- |
| Short | $0.00035 | $0.00035 | $0.0035 | $0.007 | $0.007 |
| Longer | $0.00055 | $0.00055 | $0.0055 | $0.011 | $0.011 |
| Illustrated follow-up | $0.00060 | $0.00060 | $0.0060 | $0.012 | $0.012 |

Monthly, if every question matched the short row and every request succeeded once:

| Questions | Luna or Haiku | Terra | Sol or Sonnet |
| --- | --- | --- | --- |
| 100 | $0.035 | $0.35 | $0.70 |
| 500 | $0.175 | $1.75 | $3.50 |
| 1,000 | $0.35 | $3.50 | $7.00 |

Register A5’s planning figure of 50 questions per subscriber is not a cap and is not used as a price commitment. At these verified rates, model price is small beside the privacy and quality questions. A 20× price difference between Luna and Sol does not by itself justify Sol until a benchmark shows a quality gap on this packet.

## Recommendation

**Preferred candidate:** GPT-6 Luna, model id `gpt-6-luna`.

Reasons that are verified: the application already speaks the Responses API and already names this model; structured outputs are supported; the standard price is the lowest of the five, tied with short-prompt Haiku; the packet is a small structured task, which matches OpenAI’s own positioning of Luna. Reasons that are not verified: answer quality and latency against the other four.

**Second choice:** Claude Haiku 5.5, model id `claude-haiku-5-5`.

Same published short-prompt price. Anthropic’s default retention statement is attractive for campaign names. It needs a new Messages transport, a new usage parser, and a separate key. That work should wait for P3.

**Not recommended as the first production model:** GPT-6.1 Terra, GPT-6.2 Sol, and Claude Sonnet 5.5. Their published prices are 10× to 20× Luna on this shape, and no benchmark shows that this MVP needs the extra capability. They stay in the A1 set. A failed Luna and Haiku evaluation can reopen them. Astra was not compared, because A1 holds it back unless the initial set fails.

## What P3 and P4 must include

P3 chooses one provider and one model id. This note recommends Luna and does not make that choice.

P4 accepts that provider’s commercial terms and data-use terms, decides whether default abuse retention is acceptable, and only then allows a production key in the server environment. The key is not created by this repository.

A live quality and latency check remains P1. The weighted quality and latency cells stay empty until that run exists. A low illustrative bill is not a reason to skip it.
