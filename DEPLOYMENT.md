# Anime Vault deployment and owner setup

## 1. Database

Create a separate Supabase project in your chosen region. Apply the files in `supabase/migrations/` in order. The public collection is empty on a new installation. Import a JSON collection as privileged database owner or use the authenticated dashboard once the owner has set up MFA. The schema requires each row's ID, payload, position and revision; see the SQL migration for constraints.

- In Supabase → Authentication → Users, manually create the owner with a strong unique password; auto-confirm the email.
- In the SQL editor, grant exactly that user access (replace the UUID with the actual verified owner UUID):

```sql
insert into vault_private.owner_accounts(singleton, user_id)
values (true, 'YOUR-AUTH-USER-UUID');
```

- Disable Allow new users to sign up in Authentication settings. Do not disable email/password sign-in or TOTP MFA.
- Never add an unauthenticated write permission or weaken the owner/MFA policies.

## 2. Build

```bash
npm ci
cp .env.example .env
# Fill only the public project URL and sb_publishable_ key.
npm run build
npm run check
```

The build bundles the pinned Supabase JS client and generates a project-specific CSP. `dist/config.mjs`, the generated SDK bundle and the generated `dist/_headers` are ignored in Git; they are regenerated on every deployment. Content security policy blocks inline scripts other than the hashed bootstrap. HTTPS is enforced with HSTS; the pinned PDF parser is refreshed during builds. Keep a unique owner password and MFA enabled; leaked-password checking is available on eligible Supabase plans. Static asset responses are configured for revalidation.

## 3. Deploy to Cloudflare Pages

```bash
npx wrangler login
npx wrangler pages project create anime-vault --production-branch main --force
npm run build
npx wrangler pages deploy dist --project-name anime-vault --branch main
```

The first create uses the CLI’s classic Pages option; the existing production project is anime-vault and its public URL is https://anime-vault-ina.pages.dev/. On later deployments skip project creation and do not use --force. If connecting this repository to Pages Git integration instead, set the build command to `npm ci && npm run build`, output directory to `dist`, and supply the two public build variables in Pages settings. No admin API credential is required by the frontend.

The public homepage is the sole canonical URL in the sitemap. Gallery and administration screens share the homepage using fragment navigation (e.g. `#admin`); fragments are not separate HTTP routes. Unknown paths receive the static 404 page. Robots directives are crawler guidance, not access control; owner authentication and RLS remain mandatory. When deploying a fork or custom domain, update canonical/share URLs and the crawler files (`dist/robots.txt`, `dist/sitemap.xml`, `dist/llms.txt`) to its public HTTPS URL.

### Optional IndexNow ownership proof

For an established deployment, retain its existing host-specific IndexNow key file in `dist/` when rebuilding and deploying. The file must be publicly accessible at the website root, but its filename and value are intentionally excluded from source control and the public sitemap. To generate a key once for a new host, run:

```bash
node -e 'const {randomBytes}=require("node:crypto"); const fs=require("node:fs"); const key=randomBytes(16).toString("hex"); fs.writeFileSync("dist/"+key+".txt",key,{flag:"wx"});'
```

Keep a private copy of that host key. For a build on another machine or Git-integrated host, supply the same value using the optional build environment variable `INDEXNOW_KEY` (32 lowercase hex characters); the build recreates the proof file in `dist/`. Do not put the key or its filename in a README, commit, or public issue. Submit only canonical public URLs to IndexNow, following the [official protocol documentation](https://www.indexnow.org/documentation). This verification is unrelated to owner authentication.

## 4. Owner onboarding

Open the deployed site. Choose Owner access → Open admin dashboard → Verify owner access. Sign in with the account created in Supabase. For first use, scan the TOTP QR into your authenticator and enter its current six-digit code. The owner is now able to edit. A dashboard session requests fresh TOTP after the app's 15-minute dashboard access window. Back to vault locks editing; click Unlock inline editing to set a private 6–12 digit quick PIN after real account verification. On an already verified trusted device, the PIN unlocks the inline UI without requiring a new login. It is salted and hashed locally; the RLS checks remain the actual authorization. Use Sign out when leaving an untrusted/shared device. Reset device PIN clears the convenience lock and signs out, so a proper password/MFA sign-in is required again.

Set up an additional authenticator factor or maintain a safe backup of your authenticator according to your provider's instructions. There is no public registration or public password reset flow in the app.

## 5. Verify and maintain

- Logged-out browser: collection, both galleries and public wheel work; no edit controls.
- Owner password-only session: cannot write. Unrelated authenticated users cannot write even with MFA.
- Verified owner's MFA session: can add, edit, progress, delete, import and export; use a disposable test title and remove it after verifying.
- Keep a local JSON export from the dashboard after meaningful edits. If relevant, export any existing private-preview local changes before migrating.
- Capture a fresh database backup before structural migrations. Test on a separate project when introducing major schema changes.
- Use Cloudflare Pages deployment history for frontend rollback. Database changes require independent backups and migration care.
- Update pinned dependencies periodically and rerun the tests. Third-party remote poster availability and release metadata can change.
