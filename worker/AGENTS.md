# Live room Worker

## Purpose

Serve the Blinder PWA and synchronize shared rounds across browsers.

## Ownership

- `index.js` validates room requests, authenticates individual participants by bearer key, and stores state in D1.
- `profiles.js` uses Sites account identity for usernames, accepted friendships, and direct invites.
- `archive.js` indexes saved rooms by signed-in member and serves summaries, chat history, and activity notifications.
- `build.mjs` bundles the browser assets and shared round rules into the Sites Worker.
- `dev.mjs` runs the same Worker locally with an in-memory SQLite database.

## Local Contracts

- Use the room revision when writing to keep simultaneous votes consistent.
- Validate the host’s area and outing when creating a room and keep both in its saved summary. Older rooms use sample venues and fall back to the mixed deck when the outing is absent.
- Members can edit the room description after creation. Save shared deck settings and snapshots of explicitly included personal places with the room. Keep those winners readable in the archive.
- Direct chat rooms belong to an accepted friend pair, reuse the same room in either direction, and admit only those two members. Public room code expiry applies to shared outing invitations.
- Keep profile photos, display names and personal place lists tied to the signed-in account.
- Return only the caller's private selections and group-level outcomes. Keep room keys out of invite links and API responses for other participants.
- Allow chat and activity only for room participants. Keep the latest 50 entries in each feed and omit the identity behind an anonymous rejection.
- Guest room links and codes expire 24 hours after creation. Save room history for signed-in participants and recover still-stored rooms created before archival. Apply storage changes via `../drizzle/`.
- Generate 16-character hexadecimal invite codes on the server. Reserve each new code in the same transaction as room creation and never recycle it. Keep accepting existing 12-character codes through their original expiry.
- Let any joined member rename a live room and any saved member rename an expired room. Only the host can send direct invites while joining is open. Require an accepted friendship for sending and receiving direct invites. Use a site-scoped account ID and chosen handle and keep sign-in email and account IDs out of browser responses.
- Archive membership, room summaries, winners, and messages transactionally with live room changes. Keep archived data readable by signed-in members only.
- Publish build output to the existing Sites project. Keep authored code in the GitHub repository.

## Verification

- Run `node worker/build.mjs` from the repository root and check the generated Worker.
- Verify a host and two guests can finish the same round without exposing individual votes.
- Verify direct invitations and access to archived rooms after live play has expired.
- Check that a collision with a previously reserved code generates another code, including after the original room expires.
