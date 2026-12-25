# Anime Vault

**[Open the live website](https://anime-vault-ina.pages.dev/)**

A personal anime watchlist and release tracker built for fast everyday browsing. Visitors can explore the collection, completed-title galleries and public decision wheel without an account; the owner manages the collection from a secured administration workspace.

## Features
- Watchlist categories, episode progress, search and three interchangeable views (spotlight carousel, grid and compact list)
- Infinite spherical poster gallery and 3D spiral gallery
- Native, touch-friendly scrolling and bounded mobile carousel rendering
- Manual release calendar and a temporary public decision wheel
- Owner-only inline editing, dedicated administration, bulk TXT/PDF/DOCX import and JSON export
- Supabase-backed shared collection with verified owner authentication and database-enforced permissions

## Architecture

| Layer | Technology |
| --- | --- |
| Frontend | Native JavaScript modules, CSS, HTML, WebGL and Canvas |
| Deployment | Cloudflare Pages |
| Data | Supabase Postgres + Row Level Security |
| Authentication | Supabase password and TOTP MFA; a local PIN is a device convenience lock only |

The public repository contains the application, migrations, tests and deployment tooling. The actual watchlist lives in the database and is not embedded in application source. Anime cover art is referenced from its original providers; artwork remains the property of its respective rights holders. See the source links in the app for verified release metadata. Covers without a verified match use a neutral placeholder. Unreleased episode totals may change.

## Local setup

Requires Node.js 22.13+ (or 24+) and npm.

```bash
npm ci
cp .env.example .env
# Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in .env.
npm run build
npm run check
npm run preview
```

A Supabase publishable key is designed for client use; never place an admin/service-role key or account password in frontend code, repository history or the build output. Apply the SQL files under `supabase/migrations/` to your own project using a privileged database migration runner. For a new deployment, manually create and verify the intended owner in Supabase Authentication, insert their UUID into `vault_private.owner_accounts`, then disable public signups. The singleton constraint deliberately allows only one owner.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for exact Cloudflare Pages commands, database setup, security checks, user onboarding and backups.

## Security model

All visitors have public SELECT access to the collection; the database independently restricts INSERT, UPDATE and DELETE to the allowlisted owner and a valid `aal2` MFA session. A local PIN is not a replacement for authentication or a server-side security boundary. The admin dashboard requires recent authenticator verification. Public users can spin a custom wheel without changing stored data.

## Metadata and credits

Episode metadata is cross-referenced from the [Anime Offline Database](https://github.com/ipkpjersi/anime-offline-database), [maintained fork](https://github.com/athanasso/anime-offline-database), current AniList records and official broadcasters or distributors. Database metadata is attributed under the applicable ODbL/DbCL licenses. Release counts refer to matched releases, not unverified cumulative franchise totals. Artwork copyrights remain with their owners; no third-party anime artwork collection is redistributed in this repository. PDF.js is bundled with its license. Fonts include their accompanying licenses.

## Privacy and analytics

Google Analytics is optional and not loaded until a visitor explicitly accepts. Declining does not affect the collection or tools; Privacy preferences allows revocation. Analytics records the canonical public homepage view, not search terms, form inputs, or owner screens. The tag is excluded from the owner workspace and trusted-device sessions.
