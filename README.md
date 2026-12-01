# Blinder

Blinder is a phone-first PWA for groups deciding where to go, from team lunches to drinks with friends. Everyone votes privately and can move their one favorite as they swipe. The suggested group pick needs a second private confirmation before it is final.

## Try it

Open [Blinder](https://blinder.clevergoldfinch32.chatgpt.site/) and choose **Try a solo demo** to practice swiping with simulated friends. To test together, choose **Anything**, **Coffee**, **Brunch**, **Lunch**, **Dinner**, or **Drinks**, create a room, and share its invite link. The outing controls which sample places everyone sees. Shared rounds need an internet connection. Room links expire after 24 hours.

Choose **Montmartre, Paris** under **Where** for a curated test with real venues, including Le Moulin de la Galette, Breizh Café Abbesses, and Café Marlette. Try a room with friends or start a solo demo. Once the group confirms a winner, **Get directions** opens a route and **Open in Google Maps** opens the place search. The food photos are illustrative. The default **Sample venues** deck uses fictional places.

Open **My rooms** for invitations, group updates, and rooms you created or joined. Each room summary shows the creator, participants, date, winners, and chat. **Alex’s birthday brunch** is a sample under **Past rooms**. Signed-in participants keep past rooms across devices. Guests can reopen their active rooms on the same browser.

Blinder automatically generates a unique invite code when you create a room. Guests can open the link or enter the code in **My rooms**. Any participant can rename a room. The host can start swiping as soon as another participant joins.

Choose **My friends** and sign in with ChatGPT to set a username. Select accepted friends when creating a room or invite them from the lobby. They can join straight from their invitation in **My rooms**. Alex and Jo are simulated friends for trying a demo room.

On iPhone, use Safari’s Share menu and choose **Add to Home Screen**. On Android, use Chrome’s **Install app** or **Add to home screen**. The app and solo demo can reopen offline after the first online visit.

## Develop locally

Run the preview with Node.js 24 or later.

```sh
node worker/dev.mjs
```

Open [localhost:8093](http://localhost:8093/). The preview database resets when the process stops.

Edit the browser app under `dist/` and live room handling under `worker/`. Run `node worker/build.mjs` to create the Worker for ChatGPT Sites. GitHub holds the source and commit history.
