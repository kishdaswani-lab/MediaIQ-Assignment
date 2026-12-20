# Reflection

MediaIQ's submitted product explains one campaign file for the person who uploaded it. I built the Campaign Evidence Explainer so a marketer can upload a CSV, see calculated totals, and ask MIA only what that saved evidence supports. The server checks the whole file, keeps exact decimals, and shows Guided and Advanced views of the same figures. AI Summary and Ask MIA read the saved summary. They do not receive the CSV, and they do not recommend a marketing change.

The hosted application is [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app). An evaluator creates an account, confirms the email, enrolls an authenticator, and uploads the sample CSV into that owner-scoped account. A password alone does not open the workspace. That security path is part of the product, not an extra screen after the analysis.

The useful AI behavior is the evidence boundary. The model can select a summary focus or help phrase an answer, but MediaIQ checks the saved facts before a figure is shown. Production Ask MIA answered `Which channel has more clicks?` with Search at 18,900 clicks and Social at 6,300 clicks. Production AI Summary completed and remained available after reload. A recommendation, cause, forecast, or unsupported comparison is refused.

What I learned is that the hard part is not the model call. The approved question has to be the question that is sent, a second click must not dispatch it again, and a missing metric has to stay missing. Deployment added a second lesson: local tests and a local demonstration are not the same as a public URL, hosted authentication, and a persisted production answer.

Testing now includes the automated suite, GitHub Actions, and the hosted application. CI run 23 for commit `20464c2` succeeded. `/api/health` only reports that the process is live.

The remaining limits are real. Ask MIA still uses controlled question wording. Primary user interviews were not done. The two-minute script exists, and the recording does not. The v2 issue is drafted and has not been filed. Future work can add another exact evidence-grounded question form or a shareable evidence brief without turning this academic MVP into the full MediaIQ platform.
