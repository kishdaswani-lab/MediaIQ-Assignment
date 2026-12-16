# Vercel environment checklist

Names only. Do not paste values into Git, the README, logs, or this file.

The application is not linked to a Vercel project. Set these in the Vercel project after the owner selects the project. Do not set `MEDIAIQ_EVIDENCE_DATABASE_URL` on Vercel.

| Variable | Class | Required for the hosted app | Where it is used |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public configuration | Yes | Browser and server Supabase client |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public configuration | Yes | Browser and server Supabase client. This is the publishable key, not the service-role key. |
| `SITE_URL` | Server-only configuration | Yes | Authentication email links. HTTPS origin only, with no path, query, or credentials. Set it to the verified deployment origin. |
| `MEDIAIQ_SECURITY_DATABASE_URL` | Server-only secret | Yes, for sign-in audit | `mediaiq_security_writer` through the hosted transaction pooler. The password is created outside migration SQL. |
| `MEDIAIQ_AUDIT_SIGNING_KEY` | Server-only secret | Yes | Signs trusted audit events. The database writer must not be able to read it. |
| `MEDIAIQ_AUDIT_SIGNING_KEY_ID` | Server-only configuration | Yes | Numeric id matching the signing key. |
| `MEDIAIQ_RATE_LIMIT_PEPPER` | Server-only secret | Yes | Mixed into rate-limit subject hashes. |
| `MEDIAIQ_OPENAI_API_KEY` | Server-only secret | Yes, for a real AI answer | Read only by the server provider client. It is not a `NEXT_PUBLIC_` variable. |
| `MEDIAIQ_EVIDENCE_DATABASE_URL` | Development-only secret | No | Refused when `NODE_ENV` is `production` and when `VERCEL_ENV` is `production` or `preview`. Evidence and Ask MIA use the signed-in session. |
| `VERCEL` | Platform | Set by Vercel | Turns on HSTS. Do not invent it. |
| `VERCEL_ENV` | Platform | Set by Vercel | `production` and `preview` keep the evidence-writer refusal. Do not override it. |

Optional or unused on Vercel:

- Local Supabase status output is development-only. It is not copied into Vercel.
- The operator password is not an application variable.
- The service-role key is not an application variable.

Hosted Auth settings, outside Vercel:

- Site URL matches `SITE_URL`.
- Redirect allow-list includes `/auth/confirm/enroll` and `/auth/confirm/recovery`.
- Confirmation email and recovery email are enabled.

A genuine AI request spends provider money. The application still enforces one dispatch and a maximum of USD 0.00055 for each approved summary attempt or question.
