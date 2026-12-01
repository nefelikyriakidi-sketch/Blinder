# Blinder database migrations

## Purpose

Define the D1 schema for room codes, rooms, profiles, friendships, invitations, room archives, and notification read receipts.

## Local Contracts

- Append a migration for each schema change and register it in `meta/_journal.json`.
- Preserve applied migrations. Keep sample venue records and room data outside this directory.
- Keep issued code reservations independent of live rooms so room cleanup leaves them intact.
- Keep each saved room’s area with its outing. Existing archives default to the sample area.

- Keep permanent friend-pair room keys unique, personal places account-scoped, and archived custom winners readable independently of the original saved list.

## Verification

- Start the local Worker and exercise room creation and profile invites before deploying a migration.
