# Temple content platform

## Production boundary

- Repository: `BadeBabaKharadi/ShriAndinathJinalay`
- Branch strategy: feature branch and pull request into `master`; never use UAT.
- Firebase project: `jain-community-platform`
- Firestore database: `jcp-firestore-db-001` in `asia-south1`.
- The website remains statically hosted on GitHub Pages. Public content is delivered through the `getTempleHomeContent` callable Cloud Function; the browser does not access Firestore directly.
- Firestore client rules remain deny-all. Cloud Functions use the Admin SDK and enforce tenant-scoped administrator custom claims for writes.

## Collections

| Collection | Document identity | Important fields |
|---|---|---|
| `templeMemories` | Stable memory id | date, tithi, entries[], status, order |
| `templeSchedules` | Stable schedule id | startDate, endDate, items[], priority, status |
| `templeAnnouncements` | Stable announcement id | startDate, endDate, title, description, imageUrl, priority, status |
| `jainQuotes` | Stable quote id | text, order, status |
| `jainCalendar` | YYYY-MM-DD | date, englishDate, hindiDate, special, specialType, status |
| `templeGallery` | Stable image id | title, subtitle, event date, imageUrl/fileName, status |
| `templeSiteSettings` | `public` | defaultSchedule[], site.heroImageUrl, site.heroImageAlt |

All date ranges are inclusive and interpreted in `Asia/Kolkata`. Draft and archived records are never returned by the public endpoint. Memories are sorted newest date first. Gallery records default to newest event date first; visitors can switch to oldest date or title order and optionally filter by year, month or exact date. Legacy gallery order fields are ignored.

## Schedule precedence

1. A published exact-date override.
2. A published date-range override.
3. The default daily schedule stored in `templeSiteSettings/public.defaultSchedule`.

Within a schedule, sort by `order`, then `startTime`. Default schedule starts with:
- 07:20 — अभिषेक प्रारंभ
- 07:40 — शांतिधारा प्रारंभ

## Admin security

The non-publicly-linked admin route is only an additional discovery barrier. Authorization is enforced by Firebase Authentication ID tokens carrying both custom claims:
- `templeAdmin: true`
- `templeId: "badebaba-kharadi"`

The custom claim must be granted by a trusted operator using Firebase Admin credentials. The bootstrap script accepts the administrator email, resolves the Firebase Authentication account with getUserByEmail, rejects disabled accounts, and grants claims to the resolved UID. The website must never allow a user to grant their own claim. Admin APIs write audit fields (`createdBy`, `updatedBy`, `createdAt`, `updatedAt`) and soft-delete records by changing status.

Storage uploads are limited to the `temple-content/{category}/` namespace, authenticated tenant admins, image/jpeg|png|webp and files under 10 MiB. Other Storage paths remain denied.

## Migration

Run from the repository root:

```bash
npm --prefix migration run migrate-temple-content
```

This is a read-only dry run by default. It maps the legacy quote, Jain calendar, memory and temple gallery JSON files into stable document IDs, and writes the default schedule and site configuration. It backs up every overwritten document before writes, records newly created IDs, skips unchanged source hashes on reruns, and never deletes unrelated Firestore documents. The backup is stored under `migration/backups/`. Only after backup, review, Functions deployment and administrator approval should the operator run:

```bash
npm --prefix migration run migrate-temple-content -- --apply --confirm-production
```

Use Application Default Credentials for the production project. Do not commit service-account keys or secrets. The script targets the named production database, not `(default)`. A rollback plan can be reviewed without writes using `npm --prefix migration run rollback-temple-content -- migration/backups/<backup-file>.json`; applying requires both `--apply --confirm-production`. Rollback restores overwritten documents and deletes only newly-created documents whose source hash still matches the migration, refusing to delete records modified after migration.

## Rollout

1. Deploy Functions and Storage rules only after the production project configuration and Firebase Authentication setup are verified.
2. Run the migration in dry-run mode and review the document counts.
3. Back up existing content and run the approved idempotent migration.
4. Verify public reads and authenticated admin CRUD with a least-privilege admin account.
5. Deploy the Pages build after the required GitHub Actions checks pass.
6. Keep the legacy JSON files during the rollback window; they remain the frontend fallback until the Firebase rollout is verified.

## Administrator bootstrap

The admin page intentionally remains inactive until the Firebase Web App's public configuration is supplied in `js/temple-admin-config.js`. Obtain this from Firebase Console → Project settings → Your apps (Web app). The API key is a public Firebase client identifier, not a service-account credential; apply Firebase API-key restrictions where supported. Do not paste private keys into this file.

Create or identify the administrator in Firebase Authentication, then grant the tenant-scoped custom claims from a trusted environment with Application Default Credentials:

```bash
node functions/scripts/grant-temple-admin.cjs arpit.j.jain@gmail.com --confirm
```

This operation preserves existing custom claims and never grants access based on the hidden URL or an email supplied by the browser. The script prints the resolved email and UID for audit. The administrator must sign out and sign in again to refresh the ID token. Never expose service-account credentials in GitHub Pages or commit them to the repository.

## GitHub Actions deployment prerequisites

The `Deploy temple Firebase services` workflow uses Google Workload Identity Federation (no long-lived service-account JSON key). Configure the GitHub Actions secrets `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_SERVICE_ACCOUNT`, and the `firebase-production` environment. The Google service account must be restricted to this repository's GitHub OIDC subject and granted the minimum Firebase/Cloud Functions deployment roles plus Service Account User for the Functions runtime identity. Without these secrets, Firebase Functions and Storage rules cannot be deployed; Pages CI remains separate.
