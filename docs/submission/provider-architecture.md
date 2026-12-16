# MIA provider architecture

**Status:** design note. The provider client was not changed. No adapter was added. `MIA_MODEL` was not changed.

## Recommendation

Keep one OpenAI Responses transport until the owner selects a model.

If P3 selects `gpt-6-luna`, `gpt-6.1-terra`, or `gpt-6.2-sol`, the change is the model id, the price checks, and a regression of the existing parser. A provider interface is not required for that set.

If P3 selects `claude-haiku-5-5` or `claude-sonnet-5-5`, add a narrow transport adapter. Do not build it before that decision. The common contract is the one the server already uses: a JSON schema request, a parsed disposition, validated usage, and no application-visible model prose.

A single OpenAI-compatible client cannot be assumed for Claude. The official Claude id is called through the Messages API, not `https://api.openai.com/v1/responses`.

## Current path

`src/server/mia/provider.ts`

- `miaProviderClient()` returns null when `MEDIAIQ_OPENAI_API_KEY` is missing, unless a test double is installed.
- The request is a Responses body: `store: false`, `max_output_tokens`, `instructions`, `input`, and a strict `json_schema`.
- `executeProviderRequest` posts to `https://api.openai.com/v1/responses` with `Authorization: Bearer`.
- Timeout is `MIA_TIMEOUT_MS` (30 seconds) via `AbortController`. A timeout is a transport failure. Provider text is not stored as an answer.
- Usage must match the validated shape before it counts as reliable. The database, not the model, is the usage record.
- `evidenceText` sends reference rows and a `quality` line of short tokens. It does not send CSV source text or amounts. The instructions name those tokens.

`src/server/mia/service.ts` resolves references and renders the answer the user sees. Model numbers are not the displayed figures.

## Contracts to preserve

| Contract | Rule |
| --- | --- |
| Request | Summary references, the question, and at most the latest validated exchange for the same owner and evidence. |
| Response | Structured references or a refusal. Malformed output is not shown as prose. |
| Evidence packet | No CSV. Quality notes remain a specified gap. Do not add them under this design note. |
| Numbers | The server resolves references from stored evidence. |
| Refusal | Missing metrics, mixed currency, recommendations, and benchmarks are refused without a provider call when the selector already knows. |
| Errors | Network, HTTP rejection, malformed body, and timeout stay distinct. Ambiguous outcomes are not retried. |
| Retry | The current provider tests reject a second fetch after a non-200, a transport failure, or a malformed body. |
| Usage | Unpriced or incomplete usage stays unknown. No guessed cost. |
| Follow-up | Attached only when a client exists and the exchange belongs to that evidence. |
| Health | Absence of a key is a pending state, not an answer and not a failed model. |
| Secret | The key stays in server environment. It is not a `NEXT_PUBLIC_` variable. |

## Adapter shape, if Claude is selected later

One interface:

- `respond(body, timeout) -> disposition, output, usage, transport`
- OpenAI implementation: today’s `executeProviderRequest`
- Anthropic implementation: `POST https://api.anthropic.com/v1/messages` with `x-api-key` and `anthropic-version`, mapping the same JSON schema and the same usage fields into `ProviderUsage`

The selector, reference resolver, and UI stay where they are. The model id remains a configuration value approved under P3, not a hardcoded switch in the UI.

## Cost and timeout safeguards

The code ceilings are 3,000 input tokens and 500 output tokens. They are not register O2. The 30-second abort is not register O3. A future owner decision can replace them. Until then they are the only application limits, and they are not a monthly spend cap. Register O8 says there is no hard monthly question cap by default.

`store: false` is already set on the OpenAI body. OpenAI’s data-controls page says ZDR forces `store` false on Responses. Setting it in the body does not mean the account has ZDR. Abuse-log retention is an account control.

## Migration effort

| P3 result | Code change |
| --- | --- |
| An OpenAI candidate | Model id, fixtures, and a mocked contract test. No new HTTP host. |
| An Anthropic candidate | New transport, header, body, and usage mapper, plus the same contract tests. The OpenAI path can remain for tests until the old model is removed. |
| No selection | Leave the pending state. Do not invent an answer. |
