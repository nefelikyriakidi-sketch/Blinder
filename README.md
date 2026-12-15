# Blinder

A framework-free PWA for choosing where to go with friends. The host sets an outing and search radius once. Everyone privately passes or likes. The first place everyone likes wins immediately.

## Try it

Open [Blinder](https://blinder.clevergoldfinch32.chatgpt.site/). Choose Anything, Coffee, Brunch, Lunch, Dinner or Drinks. Confirm the area under **Where**, create a room and share the link. Start when everyone is in. The winner has one Google Maps directions button.

Shared rooms require internet. Group invitations last 24 hours. For a quick test use **Try a solo demo** or add Alex or Jo under **Invite friends**. The public demo filters four central Athens venues and nine in [Montmartre](https://blinder.clevergoldfinch32.chatgpt.site/?area=montmartre) by distance and outing. Pins for Athens are approximate and the photos are illustrative.

Install via Safari’s Share → Add to Home Screen on iPhone or Chrome’s Install app on Android. The solo demo can reopen offline after an online visit. See the [designer journey and product status](USER-JOURNEY.md).

## Develop locally

Run `node worker/dev.mjs` with Node.js 24 or later and open [localhost:8093](http://localhost:8093/). The local database resets when the process stops. Edit the browser app under `dist/` and room handling under `worker/`. Run `node worker/build.mjs` and `node --check dist/server/index.js` before publishing. GitHub holds source history and ChatGPT Sites serves the Worker.

## Google Places

Use a billing-enabled project with [Places API (New)](https://developers.google.com/maps/documentation/places/web-service/get-api-key) enabled. Restrict the key to that API and review quotas and pricing before enabling public use. Set `GOOGLE_PLACES_API_KEY` as a server secret in Sites and redeploy, or supply it in the local preview process environment. Keep it out of source, browser code and chat.

At the start of a shared round, [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search) requests up to 20 candidates within the host’s circle. Blinder selects up to 12 operational places matching the outing. Dinner and lunch require the relevant meal flag. Coffee and brunch also accept a specific place type if the flag is missing. Drinks uses bar types. This does not check opening hours. Place details and photos load on demand. Only Google place IDs persist in room history.

Without a key the shared deck uses labelled demo data. The solo demo always uses local venues. A failed live search leaves the room open for a retry or an area change.
