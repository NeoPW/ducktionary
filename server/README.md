# Backup server (Cloudflare Workers + D1)

Ducktionary works without any server. With this one, signed-in users get an automatic cloud backup and can restore
their library on a new phone. It is a small Worker with a SQLite (D1) database and fits Cloudflare's free plan,
which does not pause unused projects.

**How it stays safe in an open-source app**

- The app only contains the server's address. Every request needs a personal **access code** (256 random bits).
- **Nobody can create an account**: the users and their codes are one server secret, `USER_TOKENS`.
- Every query is limited to the user the code belongs to. Backups can't be changed, each is capped at 5 MB, and the
  newest 30 per user are kept.
- `npm run smoke` checks all of that against a running server.

All commands below run in this folder (`npm install` once).

## Run it locally

Create `.dev.vars` (git-ignored) with two test users; `npm run -s token` prints a new code:

```
USER_TOKENS=smoke-a=<code>,smoke-b=<code>
```

`npm run dev` creates the local tables and serves http://localhost:8787. Check it from a second terminal with
`npm run smoke -- http://localhost:8787 <code a> <code b>`. Local data lives in `.wrangler/`; delete it to start over.

## Deploy

1. `npx wrangler login`
2. `npx wrangler d1 create ducktionary`, then put the printed `database_id` into `wrangler.jsonc`.
3. `npm run deploy` — creates the tables and prints the address (`https://ducktionary.<account>.workers.dev`).
4. `npx wrangler secret put USER_TOKENS` — enter `name=code` pairs separated by commas, including `smoke-a` and
   `smoke-b`. Keep the whole list in your password manager: Cloudflare never shows it again.
5. `npm run smoke -- https://ducktionary.<account>.workers.dev <code a> <code b>`; every line must show ✓. Then set
   the secret again without the two smoke users.
6. **Connect the app**: put the address into `.env.local` in the repo root and restart with `npx expo start --clear`.
   For EAS builds, set the same variable as an EAS environment variable (preview and production).

   ```
   EXPO_PUBLIC_BACKUP_URL=https://ducktionary.<account>.workers.dev
   ```

Later changes only need `npm run deploy`.

## Users

- **Add, remove or give a new code**: set `USER_TOKENS` again with the changed list (step 4).
- The **name** owns the backups. Keep it when replacing a code; never give a used name to someone else.
- Someone can have several codes (one per phone) by appearing more than once with the same name.
- To also delete a removed user's backups:
  `npx wrangler d1 execute ducktionary --remote --command "DELETE FROM backups WHERE user = '<name>'"`
