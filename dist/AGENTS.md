# Blinder PWA

## Purpose

This folder contains the framework-free browser interface and the sample venue deck.

## Ownership

- `index.html`, `styles.css`, and `app.js` own the layout, gestures, room interface, and solo demo.
- `round.js` defines room transitions and the private view returned to each participant. The Worker packages the same module.
- `venues.js` contains fictional venues and curated Montmartre addresses with official site links. `venue-photos.jpg` and `outing-photos.jpg` provide illustrative photo grids.
- `manifest.webmanifest`, the icons, and `sw.js` provide installation and offline access to the app and solo demo.

## Local Contracts

- Keep Pass and Like available by button and horizontal swipe. Favorite also Likes the current card and replaces the previous favorite.
- The host picks an area and sets Anything, Coffee, Brunch, Lunch, Dinner, or Drinks. Use the same area and outing for the opening deck, any extra cards, and subsequent rounds. Preserve stable venue IDs for saved winners.
- Use the original overlapping photo cards on the homepage. The intro names brunch, lunch, dinner, and drinks and explains that friends swipe to agree where to go.
- Show the same group recommendation to all participants. Keeping other matches open for browsing leaves the current confirmation intact.
- Use the right-hand menu for My friends, My rooms, My places and My profile. List accepted friends first and put discovery last. Keep scripted demo chats separate from account friends.
- Put direct invitations, room activity, and active and past rooms in My rooms. Order room details with creator, members, creation date and winners above chat. Keep active guest rooms visible on the browser that joined. Show a labeled, read-only sample in Past rooms, even for signed-out visitors.
- Room creation sets the name, outing, map radius and optional saved places. Members add or edit the description once inside. Preserve secure links, codes and one-tap direct invitations.
- The embedded map uses Leaflet, OpenStreetMap tiles, and on-demand city search. Keep offline tiles out of the service worker. Personal places explicitly included by the host join the shared deck.
- Let joined participants rename a room. Explain when the lobby is waiting for its second participant. Keep live chat and voting controls in the current room.
- Use text nodes for nicknames and room content. Let members open the conversation directly from an active room summary. Use timestamped chat bubbles and keep archived conversations readable.
- On a confirmed real winner, show its address and one Google Maps directions action. Keep the place listing in Details. Label illustrative photos on real venue cards and use thumbnails in room summaries.
- Keep asset and service-worker URLs relative. Update the precache list and increment the cache version when cached files change. Keep live room responses out of the cache.
- Treat `server/` as generated Worker output.

## Verification

- Check the solo demo and installability at a phone-sized viewport.
- Verify outing selection, a movable favorite, anonymous rejection, offline reopening, and a shared round across three independent browser sessions.
- Check direct invites, guest code entry, and room summaries with independent signed-in and guest sessions.
- Check that a Montmartre room keeps its area across rounds and that directions and the Details listing target the verified address.
