# Vercel environment checklist

Names only. Do not paste values into Git, the README, logs, or this file.

The application is not linked to a Vercel project. Set these in the Vercel project after the owner selects the project. The academic Supabase project is `mediaiq-academic` (`dbbtclevlbllzofdbbiz`). Do not set `MEDIAIQ_EVIDENCE_DATABASE_URL` on Vercel.

| Variable | Class | Build or runtime | Required for the hosted app | Where it is used | Hosted status |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public configuration | Build and runtime | Yes | Browser and server Supabase client for `https://dbbtclevlbllzofdbbiz.supabase.co` | Requires user action. Not verified on Vercel. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public configuration | Build and runtime | Yes | Browser and server Supabase client. This is the publishable key, not the service-role key. | Requires user action. Not verified on Vercel. |
| `SITE_URL` | Server-only configuration | Runtime | Yes | Authentication email links. HTTPS origin only, with no path, query, or credentials. Set it to the verified deployment origin. | Requires user action after the deployment origin exists. |
| `MEDIAIQ_SECURITY_DATABASE_URL` | Server-only secret | Runtime | Yes, for sign-in audit | `mediaiq_security_writer` through the hosted transaction pooler. The password is created outside migration SQL. | Requires user action. |
| `MEDIAIQ_AUDIT_SIGNING_KEY` | Server-only secret | Runtime | Yes | 64-character lowercase hex of the existing 32-byte secret for key id 1. The database writer must not be able to read it. | Requires user action. |
| `MEDIAIQ_AUDIT_SIGNING_KEY_ID` | Server-only configuration | Runtime | Yes | Numeric id matching the signing key. Academic value is `1`. | Requires user action. |
| `MEDIAIQ_RATE_LIMIT_PEPPER` | Server-only secret | Runtime | Yes | Mixed into rate-limit subject hashes. | Requires user action. |
| `MEDIAIQ_OPENAI_API_KEY` | Server-only secret | Runtime | Yes, for a real AI answer | Read only by the server provider client. It is not a `NEXT_PUBLIC_` variable. | Requires user action. P3 and P4 remain separately gated. |
| `MEDIAIQ_EVIDENCE_DATABASE_URL` | Development-only secret | Runtime | No | Refused when `NODE_ENV` is `production` and when `VERCEL_ENV` is `production` or `preview`. Evidence and Ask MIA use the signed-in session. | Must stay unset on Vercel. |
| `VERCEL` | Platform | Runtime | Set by Vercel | Turns on HSTS. Do not invent it. | Set by the platform after a deployment exists. |
| `VERCEL_ENV` | Platform | Runtime | Set by Vercel | `production` and `preview` keep the evidence-writer refusal. Do not override it. | Set by the platform after a deployment exists. |

Optional or unused on Vercel:

- Local Supabase status output is development-only. It is not copied into Vercel.
- The operator password is not an application variable.
- The service-role key is not an application variable.

Hosted Auth settings, outside Vercel:

- Site URL matches `SITE_URL`.
- Redirect allow-list includes `/auth/confirm/enroll` and `/auth/confirm/recovery`.
- Confirmation email and recovery email are enabled.

A genuine AI request spends provider money. The application still enforces one dispatch and a maximum of USD 0.00055 for each approved summary attempt or question.
