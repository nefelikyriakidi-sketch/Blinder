# Blinder · User journey and product status

[Public prototype](https://blinder.clevergoldfinch32.chatgpt.site/)

## From a link to a place

1. **Open Blinder.** Nef discovers the link on her phone. She can host immediately, try a solo demo or install the PWA later.
2. **Choose the outing.** She picks Dinner, opens Where and confirms Athens within 2 km. The map shows her circle. Her nickname and a custom room name are optional.
3. **Invite friends.** Create room keeps her choices. She can edit them, share a link with Alex and Jo or invite existing friends. Guests enter a nickname. The host sees Start swiping when a second person joins and can wait for everyone before starting.
4. **Swipe privately.** Everyone sees the same places in the same order. Swipe left to pass or right to like, or tap the corresponding button. Details opens more information. Two likes in a group of three leave voting open.
5. **See the match.** The third like on the same place gives everyone an immediate match. Tap Get directions in Google Maps. If everyone finishes without a match, the host can start another round and adjust the search.
6. **Check the winner.** Nef gets directions and sees the available menu, website, call and reservation actions. She can preview the restaurant’s Instagram, look for TikToks by visitors and add a public TikTok link for the group. The match shows up to three posts. Shared links disappear from the next round.

## What works today

**Live.** Shared rooms, private voting, instant matches, chat and directions work across browsers. The host controls the group and can remove a member. Anyone in the room can edit its name or description. Share links expire after 24 hours. My rooms includes invitations, conversation previews and saved history. Signed-in friends have direct invitations and reusable chats. My profile holds a permanent username, editable name and photo, and My places. Personal lists stay separate from the outing.

**Social previews.** The 13 sample venues have curated Instagram accounts. Instagram chooses what it can display. For some brands this covers multiple locations. Three Paris venues have selected visitor TikToks. Other results use venue-specific search. Any participant can add public posts for this match. Contributors and hosts can remove them. Previews load on demand and may require platform consent. A profile entered by the user stays in the current local view.

**Demo.** The public deck uses four central Athens venues with approximate pins and nine Montmartre venues with illustrative photos. The outing and distance filter this set. For Paris, search for Montmartre or [open the Montmartre preset](https://blinder.clevergoldfinch32.chatgpt.site/?area=montmartre). The solo demo works offline after an online visit. Alex and Jo can join as simulated voters. Their replies and the sample room history are scripted.

**Local Google test.** A tester with an unbilled Maps Demo Key can use the [local setup](README.md#test-google-places-without-billing) on a Mac. Start a room and add Alex or Jo. The match can include a rating and count, price level, hours, phone and website where Google supplies them. The photos are illustrative. Quota exhaustion returns new rounds to sample places. This flow has been checked with simulated Google responses. Live data still needs verification. The public prototype continues to use the curated decks.

**Outside this test.** Google Maps list import, contact matching, automatic emails, push notifications and account deletion remain future work.

## Designer check

Try inviting two people who have never used Blinder. Can they tell when to start, why the place won and how to get there without the host explaining? Try a second round for coffee and see if the group can change just the outing.
