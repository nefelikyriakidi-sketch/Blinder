# Blinder

A framework-free PWA for choosing where to go with friends. The host sets an outing and search radius once. Everyone privately passes or likes. The first place everyone likes wins immediately.

## Try it

Open [Blinder](https://blinder.clevergoldfinch32.chatgpt.site/). Choose Anything, Coffee, Brunch, Lunch, Dinner or Drinks. Confirm the area under **Where**, create a room and share the link. Start when everyone is in. The winner has one Google Maps directions button.

Shared rooms require internet. Group invitations last 24 hours. For a quick test use **Try a solo demo** or add Alex or Jo under **Invite friends**. The public demo filters four central Athens venues and nine in [Montmartre](https://blinder.clevergoldfinch32.chatgpt.site/?area=montmartre) by distance and outing. Pins for Athens are approximate and the photos are illustrative.

Install via Safari’s Share → Add to Home Screen on iPhone or Chrome’s Install app on Android. The solo demo can reopen offline after an online visit. See the [designer journey and product status](USER-JOURNEY.md).

## Explore a match

The winner screen offers directions and available menu, website, phone and booking actions. To see the restaurant’s Instagram grid, choose Dinner in Athens, start a solo demo, like Athénée and tap **Preview posts**. To see a visitor post, choose Coffee in [Montmartre](https://blinder.clevergoldfinch32.chatgpt.site/?area=montmartre), pass twice and like Café des Deux Moulins.

The sample directory links to 13 Instagram profiles and selected public TikToks for three Paris venues. These are curated links. Instagram controls which posts appear. TikTok can ask for cookie consent. Previews only contact these platforms after a tap. Where an account is unknown, search for it and preview a profile on this device. **Search TikTok** opens a venue-specific search. **Add a TikTok** shares a public visitor post with this match. The contributor or host can remove it. Only three group posts fit, and restarting clears them.

## Develop locally

Run `node worker/dev.mjs` with Node.js 24 or later and open [localhost:8093](http://localhost:8093/). The local database resets when the process stops. Edit the browser app under `dist/` and room handling under `worker/`. Run `node worker/build.mjs` and `node --check dist/server/index.js` before publishing. GitHub holds source history and ChatGPT Sites serves the Worker.

## Test Google Places without billing

1. Run `node worker/dev.mjs 8134` and open [the local setup page](http://127.0.0.1:8134/places-test). The server binds to this computer only. Its rooms cannot be joined from another phone.
2. Select [Get a Maps Demo Key](https://console.cloud.google.com/google/maps-hosted/tos) using an eligible personal Google account. Read the terms. Stop if asked for a payment method, billing account or upgrade. Keep billing disconnected.
3. Paste only the unbilled demo key into the local form, confirm and choose **Test Athens**. This sends one request to Google. Blinder cannot verify the billing status of a key. Never send it in chat, commit it or put it in Sites.
4. Choose **Open Blinder**, create a room, add Alex or Jo under **Invite friends** and start swiping. Try a solo demo always uses sample venues.
5. Return to the local setup page and disconnect, or stop the server. It holds the key in memory and ignores ambient production credentials.

[Google’s demo limits](https://developers.google.com/maps/documentation/javascript/demo-key) apply across sessions. Blinder stops at 80 attempts per local server run or earlier if Google returns a quota error. Disconnecting and reconnecting does not reset the local counter. When paused, start a new round with sample places in Athens or Montmartre. Existing votes never switch decks mid-round. [The demo excludes Google photos and reviews](https://developers.google.com/maps/documentation/places/web-service/get-api-key). Cards use labelled illustrations.

Run `node --test worker/*.test.mjs` to check safeguards with simulated responses.

At the start of a shared round, [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search) requests up to 20 candidates within the host’s circle. Blinder selects up to 12 operational places matching the outing. Dinner and lunch require the relevant meal flag. Coffee and brunch also accept a specific place type if the flag is missing. Drinks uses bar types. This does not check opening hours. Place details load on demand, usually one request per card viewed per browser. The demo request also asks for rating, price, opening hours, website and phone. Show available details on the match without a second lookup. Only Google place IDs persist in room history.

Without a key the shared deck uses labelled demo data. The solo demo always uses local venues. A failed live search leaves the room open for a retry or an area change.
