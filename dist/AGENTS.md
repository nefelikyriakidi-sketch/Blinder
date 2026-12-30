# Blinder PWA

## Purpose

This folder contains the framework-free browser interface, shared round logic and demo venues.

## Ownership

- `index.html`, `styles.css`, and `app.js` own the layout, gestures, room interface, and solo demo.
- `match.js` and `match.css` own the winner screen, curated restaurant accounts, visitor posts and opt-in embeds.
- `round.js` defines room transitions and the private view returned to each participant. The Worker packages the same module.
- `venues.js` contains fictional venues and curated Athens and Montmartre addresses with official site links. `venue-photos.jpg` and `outing-photos.jpg` provide illustrative photo grids.
- `manifest.webmanifest`, the icons, and `sw.js` provide installation and offline access to the app and solo demo.

## Local Contracts

- Use the original overlapping photos and explain how swipes produce a match. Keep the first screen focused on the outing and Where. Room name and nickname are optional for hosts.
- Let the host confirm a centre and radius once with Leaflet. Never submit unconfirmed map edits. The lobby shows the saved choices and an optional Edit control. Display Google Places content only on the separate cards, with provider and author credits. Keep map tiles out of the service worker.
- In new rooms, offer Pass and Like by swipe, button and arrow keys. The first unanimous like wins immediately. Preserve the earlier favorite and confirmation rules for rounds already in progress.
- In local Maps Demo Key tests, distinguish live venue details from illustrative photos and show a restart path on quota exhaustion. Keep credential entry outside the PWA.
- Use the same outing and radius for everyone. Only show matching demo venues inside the circle when using local data. Label the demo and its illustrative photos. Keep saved personal places separate from radius results.
- Only load Instagram and TikTok frames on explicit preview. Keep direct links available if embeds fail. Identify the official account from venue sources. Distinguish shared brand pages and manually entered profiles. Match a branch before adding booking links. Use visitor posts about the right location and fall back to a named TikTok search. Allow up to three shared posts per match and clear them on restart.
- Show a single directions action on the winner. Keep the Maps listing in Details. Use stable IDs for past winners.
- Keep My friends, My rooms, My profile and Terms and privacy in the right-hand menu. My places is inside My profile. Put friends before discovery and use chat previews for rooms. Distinguish demo friends, scripted replies, simulated votes and sample history from signed-in activity.
- Keep sharing, guest codes, signed-in invitations and a clear waiting message in the lobby flow. Only hosts can remove people from group rooms. Removing a friend is a separate action. Any participant can rename a room or edit its description.
- Use text nodes for user content. Keep room summaries, dates, past winners, active guest rooms, timestamped chat and archived conversations accessible.
- Keep asset and service-worker URLs relative. Update the precache list and increment the cache version when cached files change. Keep live room responses out of the cache.
- Treat `server/` as generated Worker output.

## Verification

- Verify a match with social previews, a missing account, post sharing and removal. Check that the swipe screen makes no requests to social platforms.
- Check the solo demo and installability at a phone-sized viewport.
- Verify changing cities and radius, offline reopening, both swipe directions and an immediate match across three independent browser sessions. Two likes in a three-person group must leave voting open.
- Check direct invites, guest code entry, and room summaries with independent signed-in and guest sessions.
- Check that a Montmartre room keeps its area across rounds and that directions and the Details listing target the verified address.
