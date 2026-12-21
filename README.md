# Cultivate Church Hub

Cultivate Church Hub, the church's pastoral care app. Leaders see who to reach each week, log
each contact, and Daniel sees how everyone is being cared for.

Everything about people lives in **Planning Center People**. The app stores no
names, notes or statuses. It keeps only login sessions, push subscriptions and
thank-you hearts in Cloudflare KV.

## How it uses Planning Center

| In the app | In Planning Center | Who changes it |
| --- | --- | --- |
| Who is in care, and their leader | "Care Leader" dropdown on the Pastoral Care tab | Daniel, in Planning Center |
| Care status | "Care Status" dropdown | Daniel (in the app or Planning Center) |
| Next steps | "Following Jesus", "Baptised", "Small Group", "Serving" yes/no fields | Daniel |
| Flag for Daniel | "Flagged for Ps Dan" yes/no field | Leaders raise it, Daniel clears it |
| Contact log | A note in the "Pastoral Care" note category, written as the leader | Leaders |

Contact notes start with a line such as `Contact: Phone call` or
`Contact: Text (no answer)`, then the leader's note. Notes written straight in
Planning Center in that category count as contacts too.

**Weekly list.** A person is due if they have had no successful contact since
the start of last week (a two-week rhythm), or if their status is Needs Care
or Urgent. Weeks start Monday in Melbourne.

**Leaders.** The `LEADERS` setting in `wrangler.toml` maps each Care Leader
dropdown option to that leader's Planning Center person id. Add the 7th leader
in both places.

## Code

- `src/worker.js`: the Cloudflare Worker (API, sign-in, Monday job)
- `src/pco.js`: Planning Center API client
- `src/care.js`: who is due, leader activity, note format
- `src/weekly.js`: Monday 5pm email and push
- `src/push.js`: web push (no personal data in the push itself)
- `public/`: the web app (plain HTML, CSS and JavaScript, no build step)

## Running it locally

```sh
npm install
node test/mock-pco.mjs &        # a pretend Planning Center with fictional people
printf 'PCO_BASE=http://localhost:9999\nPCO_CLIENT_ID=test\nPCO_CLIENT_SECRET=test\n' > .dev.vars
npx wrangler dev
npm test
```

## Deploying

Every push to `main` runs the tests and deploys to Cloudflare through GitHub
Actions. These GitHub secrets are needed (Settings, Secrets and variables, Actions):

- `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
- `PCO_CLIENT_ID`, `PCO_CLIENT_SECRET` (from the Planning Center developer app)
- `RESEND_API_KEY` (for the Monday email)

Settings that aren't secret (`APP_URL`, `EMAIL_FROM`, `VAPID_SUBJECT`) are in
`wrangler.toml`.

The Planning Center developer app's redirect URI must be
`<app address>/auth/callback`.

## Tasks, events and minutes

These live in the hub's own Cloudflare database (D1), not in Planning Center.
Event files and nightly backups (kept 30 days) are in Cloudflare R2.
The deploy workflow creates both and applies `migrations/`. It needs the
Cloudflare API token to have **D1: Edit** and **Workers R2 Storage: Edit**, and R2
turned on in the Cloudflare dashboard. Without them it deploys without these features.

- Only the pastor creates tasks and events, approves date changes, sends nudges
  and turns meeting action items into tasks. Leaders update status, propose new
  dates and add files and links to events.
- Tuesday 9am: each leader's open tasks due in the next 7 days (push + email).
- Minutes: Circleback posts each meeting to `/api/hooks/circleback`, signed with
  HMAC-SHA256. Save Circleback's signing secret as the GitHub secret `CIRCLEBACK_SECRET`.
  Summary, attendees and action items are kept; transcripts and recordings are not.
