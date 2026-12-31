# Running your own Subcanvas

Subcanvas needs two things: a [Supabase](https://supabase.com) project (database, sign-in, real-time sync, storage) and somewhere to run the Next.js app. The app keeps no state of its own, so any host that runs Node 22 works.

A self-hosted server has no plan limits and no billing. Nothing needs switching off.

Plan on about half an hour. You need a Supabase account, a host, and a domain.

## 1. Create the Supabase project

Create a project at supabase.com and keep the database password you choose. Note the **project ref**: the id in the dashboard URL, `supabase.com/dashboard/project/<ref>`.

## 2. Create the database schema

From a copy of this repository, with the [Supabase CLI](https://supabase.com/docs/guides/local-development) installed:

```sh
supabase login
supabase link --project-ref <ref>      # asks for the database password
supabase db push --dry-run             # lists the migrations, changes nothing
supabase db push
```

The migrations also create the two private Storage buckets that hold the pictures and videos people put on whiteboards (`media-images`, 10 MB a file; `media-videos`, 100 MB a file) and the policies that guard them. There is nothing to create by hand, but check one setting: under **Storage → Settings**, the project's **global file size limit** must be at least 100 MB, or videos larger than it are refused whatever the bucket allows. Supabase's free plan caps that limit at 50 MB, so on it a video can be 50 MB at most; the app reports the refusal and nothing else breaks. To allow less, lower the buckets' `file_size_limit` and the numbers at the top of `src/lib/whiteboard/media.ts` together.

Files go from the browser straight to Supabase Storage and are played from it, so the host of the Next.js app sees none of that traffic and its request size limits (4.5 MB on Vercel) do not apply. If the app is served with a `Content-Security-Policy`, allow the Supabase project's address in `img-src`, `media-src` and `connect-src`.

## 3. Configure sign-in

In the Supabase dashboard, under **Authentication**:

| Setting | Value |
|---|---|
| URL Configuration → Site URL | `https://your-domain` |
| URL Configuration → Redirect URLs | `https://your-domain/**` |
| Sign In / Providers → Email | On (the default). Subcanvas signs people in with a password or an emailed link. |

**Set up email before inviting anyone.** Supabase's built-in mailer sends only a few emails an hour, which is enough to try things and not enough for a team. Under Authentication → Emails → SMTP Settings, add an SMTP provider (Resend, Postmark, Amazon SES), and add the DNS records that provider asks for to your domain. That covers sign-in links and password resets, which Supabase sends. Invitations and abuse reports are sent by the app itself, through the `SMTP_` variables in step 4; the same provider and credentials serve both.

**Agents (optional).** To let people connect Claude, Cursor, and other MCP clients, turn on Supabase's OAuth server as described in [MCP.md](MCP.md#turning-it-on). The app looks for it (at most every five minutes) and, while it is off, offers no Connect an agent page and does not mention agents on the landing page.

**Google or GitHub sign-in (optional).** Create an OAuth app with each provider, using `https://<ref>.supabase.co/auth/v1/callback` as its redirect URI. Enable the provider under Sign In / Providers with the app's client id and secret, then list it in `NEXT_PUBLIC_AUTH_PROVIDERS` below.

## 4. Run the app

Give your host these environment variables (they are also listed in [`.env.example`](../.env.example)). The keys are under Project Settings → API Keys.

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key. Safe to expose: row-level security is what protects the data. |
| `SUPABASE_SECRET_KEY` | A secret key. Server only. Error reports are stored with it ([OPERATIONS.md](OPERATIONS.md#errors)). It bypasses row-level security, so never give it to a build that runs untrusted code, such as a preview deployment of someone's pull request. Billing uses it, and so does deleting a workspace, to remove its pictures and videos from Storage. People delete their own accounts with it too (Settings → Profile): only this key may call the database function that does it. Without billing you can leave it out: a deleted workspace's files then stay in the buckets, unreachable, until you remove them (below), and accounts are deleted by you, on request (below). |
| `OAUTH_CLIENT_ID_GITHUB`, `OAUTH_CLIENT_SECRET_GITHUB` | Optional, both or neither. Server only. The id and secret of a GitHub OAuth app, the one behind "Continue with GitHub" or any other. Import from GitHub uses them to read public repositories at 5,000 requests an hour; without them GitHub allows this server 60 an hour, about 20 imports. They read nothing a stranger could not, and there is no token to create or rotate. |
| `APP_ID_GITHUB`, `APP_CLIENT_ID_GITHUB`, `APP_SLUG_GITHUB`, `APP_CLIENT_SECRET_GITHUB`, `APP_PRIVATE_KEY_GITHUB` | Optional, all five or none. Server only. A GitHub App for Connect GitHub, so workspaces can import private repositories. Register it with the callback `https://<your domain>/api/github/callback`, "Request user authorization (OAuth) during installation" on, the webhook off, and Repository permissions → Contents: Read-only. The private key is the whole `.pem` file; a key on one line with `\n` for its line breaks works too. Without these, Settings has no GitHub section and only public repositories can be imported. |
| `NEXT_PUBLIC_AUTH_PROVIDERS` | Optional: `google`, `github`, or `google,github` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | Optional. Server only. The SMTP server the app sends its own email through: invitations, and abuse reports to you. `SMTP_PORT` is 587 when unset; on 465 the connection is encrypted from the start, and on other ports it switches to encryption when the server offers it. `EMAIL_FROM` is the sender, for example `Subcanvas <hello@your-domain>`, on a domain your provider has verified. With Resend: host `smtp.resend.com`, port `465`, user `resend`, and an API key as the password. Without `SMTP_HOST` the app sends no email, and admins copy each invite's link and send it themselves. |
| `OPERATOR_EMAIL` | Optional. Where the app emails you about each new account (who, how they signed up, and when) and a summary of each day, from the step record described in [OPERATIONS.md](OPERATIONS.md#seeing-what-new-accounts-do). `LEGAL_CONTACT` when unset; with neither, the steps are only in the database. |
| `CRON_SECRET` | Optional. Server only. Any long random string (`openssl rand -hex 32`). The daily summary's route, `/api/cron/daily-summary`, answers only a request that carries `Authorization: Bearer <CRON_SECRET>`, and nobody at all without it set. On Vercel the cron job in `vercel.json` sends it by itself each day at 13:00 UTC; on any other host, have a scheduler call the route ([below](#things-to-know)). The summary also needs `SMTP_HOST` and `SUPABASE_SECRET_KEY`. |
| `ABUSE_EMAIL` | Optional. Where abuse reports are emailed, and the address given to a workspace whose project you took down. `LEGAL_CONTACT` when unset; with neither, reports are only in the database. See [OPERATIONS.md](OPERATIONS.md). |
| `LEGAL_OPERATOR`, `LEGAL_CONTACT`, `LEGAL_GOVERNING_LAW` | Optional, all three or none: the person or company running the server, the address for legal and privacy requests, and the US state whose law governs (for example `California`). When set, the server has a Terms of Service at `/terms` and a Privacy Policy at `/privacy`, linked from the landing page and the sign-in card. The text describes subcanvas.app's setup (Supabase, Vercel, Resend, Stripe, Cloudflare; no analytics), so read both pages and change what does not match yours before publishing them under your name. Google requires both links on its OAuth consent screen. |
| `SHUTDOWN_DATE` | Optional. Server only. For closing a server: its last day, as `YYYY-MM-DD`. The landing page, the sign-in card and every page in the app then say when it closes and how to export ([EXPORTING.md](EXPORTING.md)), and no way to make an account or a workspace is offered. Turn off sign-ups in Supabase Auth as well: the OAuth buttons and sign-in links make an account for a new email by themselves. |

**On Vercel:** import your copy of the repository, add the variables (the secret key to the Production environment only), and add your domain.

**On any other Node host:**

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start          # serves on port 3000
```

**With Docker:**

```sh
docker build -t subcanvas \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key> \
  --build-arg NEXT_PUBLIC_AUTH_PROVIDERS=google,github \
  .
docker run -p 3000:3000 --env-file subcanvas.env subcanvas
```

The `NEXT_PUBLIC_` values are compiled into the browser bundle, which is why they are build arguments: changing one means rebuilding the image. Everything else in the table (the `LEGAL_` and `SMTP_` variables, `SUPABASE_SECRET_KEY`, `CRON_SECRET`, the Stripe keys) is read when the container runs, so it goes in the env file, and secrets never end up in an image layer. The container listens on port 3000 as a non-root user and keeps no state: all data is in Supabase, so it can be replaced or run in several copies freely. Put it behind something that terminates TLS.

Point your domain at the host, open it, and sign up. Every account starts with a workspace, named after the person; invite people to it from Members, or make another with "New workspace" in the sidebar, below the workspaces.

## 5. Keeping it up to date

Pull the new version, rebuild the app, and run `supabase db push` again. Migrations are written so that the previous version of the app keeps working while the new one rolls out.

To have GitHub push migrations whenever your `main` changes, use [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml). Create a `production` environment in your repository (Settings → Environments), restrict it to the `main` branch, add yourself as a required reviewer, and give it:

| Kind | Name | Value |
|---|---|---|
| Environment secret | `SUPABASE_ACCESS_TOKEN` | Supabase → Account → Access tokens |
| Environment secret | `SUPABASE_DB_PASSWORD` | From step 1 |
| Repository variable | `SUPABASE_PROJECT_REF` | From step 1 |
| Repository variable | `DEPLOY_ENABLED` | `true`. Set it last: until then the migration job is skipped. |

Environment secrets, unlike repository secrets, are released only to approved runs on the allowed branch, so a workflow pushed to some other branch cannot read them.

## Things to know

- **Anyone who finds your server can sign up** and create their own workspaces. They cannot see yours: every workspace's data is isolated by row-level security. Restricting who may sign up is not built yet.
- **Deleting an account.** People do it themselves under Settings → Profile when the server has `SUPABASE_SECRET_KEY`. It deletes every workspace nobody else is in, with everything in them, and then the account; workspaces other people are still in keep what they made. It is refused while they are the only owner of a workspace with other members, or while a workspace it would delete has a running subscription. To do it for someone yourself, run `select * from public.delete_account('<user id>');` in SQL, then remove the files it lists in the Storage browser; [OPERATIONS.md](OPERATIONS.md#deleting-an-account-by-hand) has the whole procedure. Deleting a user in the dashboard deletes the workspaces nobody else is in with them, and is refused while they are the only owner of a workspace with other members.
- **Invites are emailed when the app can send email** (`SMTP_HOST`); without it, an admin copies each invite's link and sends it. Either way the link works once, only for the invited address, for 7 days. Each person can have 50 invites emailed a day, so that a server open to sign-ups is not a way to send spam; past that, invites are still made and their links are there to copy.
- **Your providers' limits are yours to check.** Supabase's free plan pauses a project after a week without activity, and caps real-time connections and messages. Vercel's Hobby plan does not allow commercial use. On paid plans, turn on Supabase's spend cap (the organization's billing page, Cost Control) and give Vercel a budget with Pause production deployments on (Settings → Billing → Spend Management): then a flood of traffic or an abusive account costs you an outage, not a bill. Neither covers everything: Supabase's cap leaves out compute and branches, and Vercel's leaves out seats and stored deployments.
- **Back up the database.** Supabase's paid plans take daily backups. On any plan, `supabase db dump` writes a copy you can keep.
- **Pictures and videos are files, not rows.** They live in Supabase Storage, which `supabase db dump` does not copy: back the two `media-` buckets up separately if they matter to you (they speak S3). They do not count toward the plan limits; how much each workspace may keep is capped only if you set a limit ([below](#limiting-storage-optional)). A deleted picture's file is removed once no node shows it and the deletion can no longer be undone, which is when the person who deleted it leaves the whiteboard; files are also removed when their whiteboard is deleted from the trash for good. What that can leave behind is the files of pictures deleted from a tab that was killed before it could say so, the pictures in pages that still exist, and, on a server without `SUPABASE_SECRET_KEY`, the files of deleted workspaces. To list the last kind: `select bucket_id, name from storage.objects where bucket_id like 'media-%' and split_part(name, '/', 1)::uuid not in (select id from public.orgs);` and remove them in the dashboard's Storage browser, never with SQL, which would leave the bytes behind.
- **What the pages say follows your setup.** Without billing, the landing page shows one free plan and makes no claim about storage; the sign-in card names only the providers in `NEXT_PUBLIC_AUTH_PROVIDERS`. With billing on, the landing page's plans are subcanvas.app's (unlimited editors and documents and 1 GB of pictures and videos free; $5 a month per workspace and 100 GB paid): if you set other limits or prices, change them in `src/app/page.tsx` too. Without billing, the Terms and Privacy pages leave out payment, refunds and Stripe.
- **Public projects.** An admin can make a project readable by anyone with the link. Reports are emailed to you when the app sends email. Reviewing them, taking a project down, and reversing a takedown are SQL, described in [OPERATIONS.md](OPERATIONS.md) with deleting an account by hand.
- **What new accounts do** is kept in a step record in the database (which steps each account reached and when, nothing it wrote), and emailed to you when the server sends email: a line about each new account, and a summary of each day. On Vercel the summary is a cron job (`vercel.json`) and needs only `CRON_SECRET`. On any other host, call it once a day from cron or any scheduler: `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/daily-summary`, which sends the day before (UTC); add `?day=2026-10-05` for another. Reading the record yourself is in [OPERATIONS.md](OPERATIONS.md#seeing-what-new-accounts-do).
- **Errors are kept in your database**, with nothing to set up and no outside service: what the server catches, and what goes wrong in people's browsers, one row per distinct error with a count, the route as a pattern, and no account, address or content ([OPERATIONS.md](OPERATIONS.md#errors)). It needs `SUPABASE_SECRET_KEY`; without it the server logs its errors as one line of JSON each and stores nothing. Reports not seen for 30 days are deleted by the daily summary's route, so on a host without Vercel's cron, the scheduler that calls it keeps the table small too.
- **There is no published Docker image.** The repository has a `Dockerfile` (section 4), and the image has to be built with your own Supabase URL and key, so a public one would be of little use.

## Limiting storage (optional)

Anyone who can sign up can upload pictures and videos, and a server open to the public is otherwise free file hosting. To cap how much each workspace keeps, across both `media-` buckets, set a number of bytes for free workspaces, for paid ones, or both. A workspace is paid while its subscription is (see [Selling subscriptions](#selling-subscriptions-optional)); on a server without billing every workspace is free.

```sql
update private.config
set free_media_storage_limit_bytes = 1073741824,   -- 1 GB for a free workspace
    paid_media_storage_limit_bytes = 107374182400; -- 100 GB for a paid one
```

Either can be `null`, meaning no cap, which is where a new server starts. The database enforces them, whatever the client: an upload that would take its workspace past its plan's cap is refused and its bytes are removed, and people see why in the whiteboard. Settings → General shows each workspace how much it uses while its plan has a cap. Lowering a cap below what a workspace already keeps, or a workspace that stops paying and is back on the free cap, deletes nothing; new files are refused until the workspace is back under it. A file counts until it is removed: when nothing shows it any more and its deletion cannot be undone, or when its whiteboard is deleted from the trash (see [Things to know](#things-to-know)).

The deploy workflow can keep them set for you: add the repository variables `FREE_MEDIA_STORAGE_LIMIT_BYTES` and `PAID_MEDIA_STORAGE_LIMIT_BYTES` (a whole number of bytes, or `none`). Each is applied only when it is set, so an unset one leaves its value in the database as it is.

To give one workspace more than its plan, for example storage sold to an enterprise, add a row for it; it replaces the plan's cap for as long as the row exists, whether the workspace pays or not, so remove it when the agreement ends:

```sql
insert into private.org_media_storage_limits (org_id, limit_bytes, note)
values ('<workspace id>', 536870912000, '500 GB, agreed 2026-10-01');
```

## Selling subscriptions (optional)

This is how subcanvas.app is run. Skip it unless you want a paid plan on your own server.

1. In Stripe, create a product with a recurring price of $5 a month. Each workspace that subscribes buys one, whatever its size. Name it Pro: that is what the app calls the paid plan, and Stripe shows the product's name at checkout and on invoices.
2. Add a webhook endpoint at `https://your-domain/api/stripe/webhook` for these events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
3. Give the app `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` (the endpoint's signing secret), and `SUPABASE_SECRET_KEY`. Start with Stripe's test mode.
4. Set the limits Pro raises. Until you do, a free workspace has everything Pro has. subcanvas.app's Pro sells room for pictures and videos: set the two storage caps ([Limiting storage](#limiting-storage-optional)). The free plan can also limit private documents and editors, which subcanvas.app does not:
   ```sql
   update private.config set free_private_document_limit = 100, free_editor_limit = 1;
   ```
   The deploy workflow can keep these set for you: add the repository variables `FREE_PRIVATE_DOCUMENT_LIMIT` and `FREE_EDITOR_LIMIT` (a number, or `none`).
