# Milestone 16: controlled MIA live test

Local unpublished record. 8 December 2026.

Live test: **RUN**. Acceptance: **not accepted**. Production: **NO-GO**.

Two provider requests were sent. Three of the five cases did not call the provider. Measured spend is **$0.0001367**. The $0.05 ceiling was not reached. No request was retried. The 3,000-input and 500-output ceilings were not changed. No credit was purchased. No database, deployment, or git operation was performed.

## Gates checked before the calls

| Check | Result |
| --- | --- |
| `MEDIAIQ_OPENAI_API_KEY` in `.env.local` | Present and non-empty. The value was not printed. |
| Restarted dev server | The Next.js process listening on port 3000 is this repository's development server. It started at `2026-12-07T15:51:21Z`, after `.env.local` was last saved. Next.js loads that file at startup. The process environment was not dumped. |
| Model | `gpt-6-luna`, confirmed in the adapter and again in each request body before it was sent. |
| Endpoint | `POST https://api.openai.com/v1/responses`. OpenAI's model page lists that route as supported. |
| Retries | The adapter sends one request. The runner did not send a replacement after either result. |
| Ceilings | Input 3,000 and output 500, unchanged. |
| Pricing used | Standard short-context rates from OpenAI on 7 December 2026: $0.10 per 1M uncached input tokens, $0.01 per 1M cached input tokens, $0.50 per 1M output tokens. https://developers.openai.com/api/docs/models/gpt-6-luna and https://developers.openai.com/api/docs/pricing |
| Worst case for five requests | $0.003125 at a cache-write input rate plus the output ceiling. Under $0.05. |
| Data | Synthetic campaign rows only. No customer file. |

The calls used the adapter directly: the same request builder and `executeProviderRequest`. They were not sent by a browser session, and no evidence row was written.

## Requests

| Case | Live call | HTTP | Disposition | Input tokens | Cached input | Output tokens | Other billable | Latency | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Small Spring summary | Yes | 200 | completed | 566 | 0 | 19 | none | 6,154 ms | $0.0000661 |
| Medium North summary | No | — | input ceiling, no body | — | — | — | — | — | $0 |
| 400-campaign summary | No | — | no body | — | — | — | — | — | $0 |
| Search click-through follow-up | Yes | 200 | completed | 371 | 0 | 67 | none | 1,760 ms | $0.0000706 |
| Budget recommendation | No | — | refused in application code | — | — | — | — | — | $0 |

Provider request ids: `req_9697c41634b243eb83d5cf6d24914df9` and `req_328d76ac58f046048e2c8171ab979858`.

Both completed responses reported input tokens, cached input tokens, and output tokens. Neither reported tokens outside that sum. Usage was measurable, so the run was not stopped for accounting. Both input counts are under 3,000 and both output counts are under 500.

## What the product did with the responses

The small file is the two-row Spring file: Search `$10.00` and Social `$5.00`, spend `$15.00`, revenue `$70.00`. Its packet includes the schema-scope note and omitted-rate notes. It does not treat those omitted rates as zero.

The provider returned a completed object. The server refused it with `That response could not be checked against the saved evidence.` No sentence was rendered, so no displayed figure can be compared with the saved totals. The raw model payload was not stored. The same message is used when the structured output cannot be parsed, when it contains no renderable fact, and when a follow-up reference is outside the one selected fact.

The medium file has Search, Social, and Display. The full model text did not fit the input ceiling, so no request was created. The saved summary still has all three channels and every campaign row that was calculated. That is a closed failure, not a silent drop. The coverage mark is only added when a reduced body is still sent. This body was not sent.

The 400-campaign summary also produced no request body. The packet still lists 400 campaigns.

The follow-up text contained the previous question and the server-side answer `Total spend is 15.00 USD.` It did not contain the CSV. The provider completed. The server again refused the output and rendered no figure.

`Should we increase the budget?` was refused before a provider call: `MIA cannot recommend a campaign or budget change from this evidence.`

## Cost against the estimate

The pre-test worst case used the ceilings. The measured tokens were much smaller: 937 input tokens and 86 output tokens across two calls, all uncached. Measured spend **$0.0001367**. The estimate was an upper bound, not a prediction of the token count. No ceiling change is recommended from these two calls.

The first response took 6.2 seconds, above the register's 5-second median and below the 10-second p95. One call is not a latency result.

## Acceptance

Not accepted. Authentication and usage measurement worked, the ceiling and the recommendation refusal held, and the large inputs were not sent. The two supported responses did not become evidence-grounded sentences. Live summary quality is not proven.

## Still open

The cross-owner reservation release still returns HTTP 500 for `P0002` while the hold stays unchanged. The sign-out and sign-in cycle from Milestone 14E was not repeated.

## Checks

Application source was not changed. The test suite, lint, typecheck, and production build were not run again.

Production remains **NO-GO**.
