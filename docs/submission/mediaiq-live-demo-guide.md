# MediaIQ live demo guide

The current signed-in workflow, including a new Ask MIA question, is in `docs/submission/mediaiq-evaluator-runbook.md`. This guide describes an earlier replay. The latest Harbor exchange is now the click-through-rate answer recorded in milestone 54, not the earlier clicks comparison.

MediaIQ helps a user understand what one saved campaign file says. It calculates the recorded metrics, shows an AI reading of that evidence, and answers one comparative question with the saved figures. It also shows when conversions and revenue were not in the file. It does not run campaigns, change budgets, or tell the user what to do next.

The two AI results in this walkthrough were completed in earlier provider demonstrations. This demo reads those saved records. It does not send a new provider request and it does not add provider cost.

## 1. What the audience should see

- One Harbor file, owned by the signed-in account.
- Recorded totals: USD 20 spend, 1,500 impressions, and 300 clicks.
- Two channels: Search and Social.
- An AI reading that Search's recorded scope is larger than Social's, next to figures calculated from the file.
- A saved answer that Search has more clicks: 200 compared with Social's 100.
- A clear statement that conversions and revenue were not in the file.

## 2. Start the local application

Use the machine that already has the local MediaIQ database. Do not point the demo at a hosted database.

1. Start Docker Desktop if it is not already running.
2. Confirm the local database container `supabase_db_MediaIQ` is running and publishes port `54322`. Do not reset or migrate that database.
3. In the repository root, start the app with system certificate trust and without disabling TLS checks:

```powershell
if (Test-Path Env:NODE_TLS_REJECT_UNAUTHORIZED) { Remove-Item Env:NODE_TLS_REJECT_UNAUTHORIZED }
$env:NODE_USE_SYSTEM_CA = "1"
npm run dev
```

4. Open `http://localhost:3000`. Do not use `http://127.0.0.1:3000`. That host does not share the signed-in cookie.
5. Sign in with the account that owns the saved Harbor file. The header shows that account's email. Do not publish the address, and do not create a second account during the demo.

The app is Next.js on port 3000. Evidence and the saved AI results are in the local PostgreSQL database on port 54322. No separate frontend process is required.

## 3. Navigation

Stay on Performance. Do not open Upload, and do not open Commercial, Audience, Cross-Media, Intelligence, Media Planner, Reports, or Settings. Those areas are not part of this demonstration.

1. Choose **Performance**.
2. Open the evidence dated **13 Dec 2026, 13:33 UTC**. Its address is `http://localhost:3000/evidence/80567983-9cd9-4716-b4e1-454985f19d74`. Older rows on the list are different files with the same campaign shape. Do not open them.
3. Leave the page on **Guided View** for the totals. Switch to **Advanced View** only when you want the shared summary request id and the evidence labels beside individual sentences.
4. Scroll in this order: Quality notes, Performance overview, Channel performance, Latest exchange.

Do not click **Ask MIA**, a suggested question, **Approve summary experiment**, **Approve question experiment**, or **Delete evidence**. Ask MIA and the approval controls can start a new attempt. Delete removes the saved file. None of those actions is part of this replay.

## 4. Harbor evidence

| Item | Saved value |
| --- | --- |
| Evidence | `80567983-9cd9-4716-b4e1-454985f19d74` |
| Owner | `the signed-in owner` |
| Uploaded | 13 Dec 2026, 13:33 UTC |
| Period | 2026-03-01 to 2026-03-02 |
| Campaign | Harbor |
| File spend | $20.00 USD |
| Impressions | 1,500 |
| Clicks | 300 |
| Search | $12.00 USD, 1,000 impressions, 200 clicks |
| Social | $8.00 USD, 500 impressions, 100 clicks |
| Conversions | Not in the file |
| Revenue | Not in the file |

Performance overview shows the file totals, including **Conversions: This file did not include conversions.** Channel performance shows the Search and Social figures separately. Currencies are not added across currencies; this file has USD only.

## 5. Saved AI Summary

Request `bcf646e7-4738-4557-9847-d69c5f571ca8` is `completed`. Advanced view shows that id as **Shared summary request**.

Point at the **MIA summary** paragraph on Performance overview. It has four labeled parts:

- **Observed** and **Comparison** are MediaIQ's figures from the saved file: $20.00 USD and 300 clicks for the file, Search $12.00 USD and 200 clicks, Social $8.00 USD and 100 clicks, Search at 60 percent of file spend, Social at 40 percent, and Search clicks at 2 times Social clicks.
- **Reading** is the AI interpretation: `The recorded scope for Search is larger than for Social.`
- **Limits** says conversions and revenue were not in the file.

The AI reading does not invent a conversion count, a revenue amount, or a recommendation. The displayed amounts come from the calculated evidence. Say that distinction out loud. Do not describe the reading as a new live answer.

## 6. Saved comparative answer

Scroll to **Latest exchange**. It shows:

Question: `Which platform is delivering more clicks?`

Answer: `Clicks for Search was 200. Clicks for Social was 100. Clicks for Search is greater than Clicks for Social. 200 compared with 100. This comparison is only about clicks. It does not show conversions, revenue, or overall performance.`

Request `03f8c6df-fa10-4c7b-8388-222b998337db` is `completed`. The stored references are channel clicks for Search and channel clicks for Social, both on this evidence, for 2026-03-01 through 2026-03-02. The exchange panel shows the question and the answer. It does not draw those references as a separate list. Point from the answer's 200 and 100 to the Search and Social click figures in Channel performance. That is why Search is identified as delivering more clicks. The comparison is two to one because 200 is compared with 100. The answer does not use the word "twice." The summary paragraph does say Search clicks are 2 times Social clicks.

## 7. Missing conversion and revenue data

Use the evidence already on screen. Do not ask a new question to produce a refusal.

- Quality notes say conversions were not in the saved file and revenue was not in the saved file.
- Performance overview says this file did not include conversions.
- The summary **Limits** section repeats both absences.
- The saved click answer says the comparison does not show conversions, revenue, or overall performance.
- File CPC and Harbor CPC are omitted because those rates are not exact decimals. Do not present an omitted rate as zero.

A recommendation or an unsupported question can be refused without treating the refusal as an answer. Do not type one during this demo. A new submission can create a request even when it does not call the provider.

## 8. What MediaIQ does not do

MediaIQ is an intelligence and diagnostic product for one saved file. It calculates recorded metrics, uses AI to interpret the available evidence, and answers a comparative question from those figures. It does not execute a campaign, optimize advertising, forecast, compare the file with an outside benchmark, or tell the user how to implement a change. The shell links for other products are not connected analytics modules.

## 9. Questions the audience may ask

- **Is this a live model call?** No. Both results were saved earlier and are being shown again.
- **Can it say why Search won?** No. The answer compares recorded clicks. It does not give a cause.
- **Can it recommend a budget move?** No. That is outside this product.
- **Where are the references?** They are stored on the question request as Search clicks and Social clicks for this evidence. The screen shows the answer and the same channel figures, not a separate reference list.
- **What if I click Ask MIA?** Do not. The saved question experiments have already used their one dispatch. A new submission is not part of this replay.
- **Why are there several similar files?** Only the 13 Dec 2026, 13:33 UTC file has this saved summary and this saved answer.

## 10. These results are a replay

The AI Summary and the comparative answer are previously completed provider demonstrations. Opening the page, switching Guided and Advanced view, and reloading the page read the saved records. This demo does not make a new provider request and does not incur new provider cost. Reserved and hold balances stay at zero unless someone starts a new attempt. Do not start one.

## 11. If the demo does not load

- If port 3000 is closed, repeat the startup commands above. Do not set `NODE_TLS_REJECT_UNAUTHORIZED`.
- If the header says Sign in, sign in as the established local owner on `localhost`, then open the evidence address in section 3.
- If the list is showing, choose **13 Dec 2026, 13:33 UTC** only.
- If the summary or Latest exchange is missing, reload that same address once. The summary text must still contain `The recorded scope for Search is larger than for Social.` The exchange must still contain `200 compared with 100`.
- If those sentences are absent, stop. Do not upload a file, approve an experiment, click Generate AI Summary, or submit Ask MIA to recreate them.
- If the database container is stopped, start Docker and the existing local Supabase database. Do not reset it and do not run a new migration.

## 12. Checks already made

On 14 Dec 2026 the signed-in owner opened the Performance list and this evidence on `localhost:3000`. Guided view showed the Harbor totals, the channel figures, the saved summary, and the quality notes. Advanced view showed summary request `bcf646e7-4738-4557-9847-d69c5f571ca8`. Latest exchange showed the saved question and answer. A reload kept both results. The evidence still had three requests. USD spent stayed `0.000904100000000000000000`, PHP spent stayed `0.06364864000000000000`, and reserved and hold amounts stayed 0. No provider request was made during this preparation.
