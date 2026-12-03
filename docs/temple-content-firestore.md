# Firestore temple content migration

The public site will transition its content reads only after the Firebase Auth web client and production admin identity are configured and tested. Existing JSON files remain the rollback source and are not deleted.

## Collections

- `templeContent_memories`: date, tithi, ordered `items[]`; render newest date first.
- `templeContent_schedule`: `scope=default|date|range`, start/end dates and ordered items.
- `templeContent_announcements`: title, description, image URL and inclusive start/end dates.
- `templeContent_quotes`: text and sort order.
- `templeContent_jainCalendar`: date, Hindi tithi, optional festival fields.
- `templeContent_gallery`: image URL, title, alt text and sort order.
- `templeContent_hero`: hero image metadata.

All documents use `status=draft|published|archived`, `createdAt`, `updatedAt`, and `updatedBy`. Public reads must expose published content only. Writes require Firebase Auth custom claim `templeContentAdmin=true`, `roles` containing `TEMPLE_CONTENT_ADMIN`, or the equivalent `role` claim. Claims must be granted by a trusted administrator, never by the client.

## Migration safety

From `migration/`, install dependencies and run:

```sh
npm ci
npm run migrate
```

This is dry-run only. Review counts, project and database IDs. Applying requires an explicit production change window and ADC credentials scoped to the intended project:

```sh
GCLOUD_PROJECT=jain-community-platform FIRESTORE_DATABASE_ID=jcp-firestore-db-001 npm run migrate -- --apply
```

The script backs up overwritten documents before committing, uses deterministic document IDs and a source hash to skip unchanged documents, and retains all legacy JSON. Never delete legacy source files as part of migration. The backup file is the rollback input; restore the captured documents with an audited operator script if a migration must be reversed.

## Current security boundary

Firestore and Storage client rules remain deny-all. The initial callable API uses Firebase Authentication identity and a server-verified custom claim for writes; Admin SDK access is not governed by client rules. Image uploads are not enabled until authenticated upload validation, size/type limits, object ownership and public delivery policy have been reviewed. Do not upload production images through an unauthenticated endpoint.

## Deployment gate

Do not deploy or apply migration until:
1. A real temple content administrator identity is provisioned with the custom claim.
2. Firebase web app configuration and Auth sign-in method are confirmed.
3. Authenticated admin UI and upload flow are tested in an isolated Firebase project/emulator.
4. Production rules/indexes and Functions deployment permissions are confirmed.
5. Migration dry-run is reviewed, backup destination is protected, and rollback procedure is rehearsed.
