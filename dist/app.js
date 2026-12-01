import { applyAction, areaLabels, createRound, deckFor, member, outingLabels, roomCodePattern, viewOf } from "./round.js";
import { venues } from "./venues.js";

const screen = document.querySelector("#screen");
const menuButton = document.querySelector("#room-menu");
const friendsButton = document.querySelector("#friends-menu");
const roomsButton = document.querySelector("#rooms-menu");
const roomNav = document.querySelector("#room-nav");
const outingChip = document.querySelector("#outing-chip");
const sheet = document.querySelector("#sheet");
const sheetTitle = document.querySelector("#sheet-title");
const sheetBody = document.querySelector("#sheet-body");
const toast = document.querySelector("#toast");
const installButton = document.querySelector("#install");
const params = new URL(location.href).searchParams;
const requested = params.get("room");
const roomCode = roomCodePattern.test(requested ?? "") ? requested : null;
const previewArea = params.get("area") === "montmartre" ? "montmartre" : "sample";
const keyName = (code) => `blinder-room:${code}`;
const lastRoomKey = "blinder:last-room";
const guestRoomsKey = "blinder:guest-rooms";
const roomLifetime = 24 * 60 * 60 * 1000;
const demoFriends = ["Alex", "Jo"];
const sampleStart = Date.UTC(2026, 10, 28, 8, 30);
const sampleRoom = {
  code: "sample-room", title: "Alex’s birthday brunch", sample: true, outing: "brunch",
  creator: "Alex", people: [...demoFriends, "You"], created: sampleStart, expires: sampleStart + roomLifetime,
  winner: 18,
  winners: [{ place: 22, time: sampleStart + 18 * 60000 }, { place: 18, time: sampleStart + 28 * 60000 }],
  messages: [
    { sender: "Alex", text: "Birthday brunch! I’m free after 11.", time: sampleStart + 60000 },
    { sender: "Jo", text: "Saturday Club looks good. Shall we say 11:30?", time: sampleStart + 29 * 60000 },
    { sender: "You", text: "11:30 works. See you there!", time: sampleStart + 31 * 60000 },
  ],
};
let key = roomCode ? localStorage.getItem(keyName(roomCode)) : null;
let view;
let demo;
let busy = false;
let polling = false;
let toastTimer;
let installPrompt;
let sheetMode;
let account;
let threads;
let accountPolling = false;
let accountWriting = false;
let accountVersion = 0;
let checkedRoom;
const sentInvites = new Set();

const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function button(label, method, className = "primary") {
  const node = element("button", label, className);
  node.type = "button";
  node.addEventListener("click", method);
  return node;
}

function tell(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}

function inviteLink(code = view.code) {
  const url = new URL("./", location.href);
  url.searchParams.set("room", code);
  return url.href;
}

async function copyInvite(value, fullMessage = false) {
  try {
    await navigator.clipboard.writeText(value);
    tell(fullMessage ? "Invitation copied." : "Invite link copied.");
  } catch {
    const link = element(fullMessage ? "textarea" : "input");
    if (fullMessage) link.rows = 6;
    link.value = value;
    link.readOnly = true;
    link.setAttribute("aria-label", fullMessage ? "Invitation" : "Invite link");
    const select = () => link.select();
    openSheet("Share this room", [link, button(fullMessage ? "Select invitation" : "Select link", select, "secondary")]);
    select();
  }
}

function shareInvite() {
  const title = view.title || "an outing";
  const url = inviteLink();
  const text = [`${view.name} invited you to ${title} on Blinder.`, view.inviteMessage,
    `Room code ${codeLabel(view.code)}`].filter(Boolean).join("\n");
  const body = encodeURIComponent(text + "\n" + url);
  const whatsapp = pageLink("WhatsApp", "https://wa.me/?text=" + body, "secondary");
  whatsapp.target = "_blank";
  whatsapp.rel = "noopener noreferrer";
  const preview = element("p", text, "invite-preview");
  const content = [preview, whatsapp, pageLink("Text message", "sms:?body=" + body, "secondary"),
    pageLink("Email", `mailto:?subject=${encodeURIComponent("Join " + title + " on Blinder")}&body=${body}`, "secondary")];
  if (navigator.share) content.push(button("More sharing options", async () => {
    try { await navigator.share({ title, text, url }); }
    catch (error) { if (error.name !== "AbortError") tell("Choose a sharing option or copy the link."); }
  }, "secondary"));
  content.push(button("Copy invitation", () => copyInvite(text + "\n" + url, true), "text-button"));
  openSheet("Share invite", content);
}

function openSheet(title, content, mode) {
  sheetMode = mode;
  sheetTitle.textContent = title;
  sheetBody.replaceChildren(...content);
  if (!sheet.open) sheet.showModal();
}

const feedKey = (feed) => `blinder-read:${view.code}:${feed}`;
const feedItems = (feed) => view?.[feed] ?? [];
const unread = (feed) => feedItems(feed).filter((entry) =>
  !entry.mine && entry.id > Number(localStorage.getItem(feedKey(feed)) ?? 0)).length;
const pendingInvites = () => (account?.invites ?? []).filter(invite => !invite.joined);
const roomsUnread = () => pendingInvites().length
  + (threads?.updates ?? []).filter(entry => entry.time > threads.seenAt).length;
const codeLabel = (code) => code.toUpperCase().match(/.{1,4}/g).join("-");
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function badge(control, label, count) {
  control.replaceChildren(label);
  control.setAttribute("aria-label", count ? `${label}, ${count} unread updates` : label);
  if (count) control.append(element("span", String(count), "unread-count"));
}

function refreshRoomMenu() {
  badge(friendsButton, "My friends", (account?.friends ?? []).filter(friend => !friend.accepted && !friend.sent).length);
  badge(roomsButton, "My rooms", roomsUnread());
  roomNav.hidden = !view || Boolean(demo);
  if (!view || demo) return;
  badge(menuButton, `Room · ${view.people.length}`, unread("messages") + unread("activity"));
  if (sheetMode === "room" && sheet.open) {
    sheetTitle.textContent = view.title || "Group room";
    for (const control of sheetBody.querySelectorAll("[data-feed]")) {
      const unseen = unread(control.dataset.feed);
      control.textContent = unseen ? `${control.dataset.label} · ${unseen}` : control.dataset.label;
    }
  }
}

function pageLink(label, href, className = "primary") {
  const link = element("a", label, className);
  link.href = href;
  return link;
}

function signInLink(panel = "friends") {
  const current = new URL(location.href);
  current.searchParams.set(panel, "1");
  const link = pageLink("Sign in with ChatGPT",
    `/signin-with-chatgpt?return_to=${encodeURIComponent(current.pathname + current.search)}`);
  link.target = "_top";
  return link;
}

function entryForm(label, hint, maxLength, submitLabel, submit, value = "") {
  const form = element("form", undefined, "entry-form");
  const field = element("label", label);
  const input = element("input");
  input.name = "value";
  input.placeholder = hint;
  input.maxLength = maxLength;
  input.required = true;
  input.value = value;
  field.append(input);
  const submitButton = element("button", submitLabel, "primary");
  submitButton.type = "submit";
  form.append(field, submitButton);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || submitButton.disabled) return;
    submitButton.disabled = true;
    try {
      await submit(text);
    } finally {
      submitButton.disabled = false;
    }
  });
  return form;
}

function renameRoom() {
  const form = entryForm("Room name", "e.g. Alex’s birthday", 48, "Save room name", async title => {
    if (await act({ type: "rename", title })) {
      sheet.close();
      refreshAccount();
    } else {
      accountStatus("Could not save the room name. Try again.");
    }
  }, view.title);
  openSheet("Name your room", [form]);
}

const accountStatus = (message) => {
  let status = sheetBody.querySelector(".account-status");
  if (!status) {
    status = element("p", "", "account-status");
    status.setAttribute("role", "status");
    sheetBody.append(status);
  }
  status.textContent = message;
};

async function accountAction(action) {
  if (accountWriting) return false;
  accountWriting = true;
  accountVersion++;
  try {
    account = await request("./api/account", { method: "POST", body: JSON.stringify(action) });
    refreshRoomMenu();
    return true;
  } catch (error) {
    accountStatus(error.status ? error.message : "Could not reach Blinder. Try again.");
    return false;
  } finally {
    accountWriting = false;
  }
}

function friendsMenu() {
  const title = "My friends";
  if (!account?.signedIn) {
    openSheet(title, [
      element("p", "Sign in so your friends and invites follow you across devices. Friends see the Blinder username you choose."),
      signInLink(),
      button("Try a room with demo friends", () => friendRoomForm(demoFriends, true), "secondary"),
    ], "friends");
    return;
  }
  const signOut = pageLink("Sign out", "/signout-with-chatgpt?return_to=%2F", "text-button");
  signOut.target = "_top";
  if (!account.handle) {
    openSheet(title, [
      element("p", "Choose a username friends can use to find you."),
      entryForm("Blinder username", "e.g. alex", 20, "Save username", async handle => {
        if (await accountAction({ type: "profile", handle })) friendsMenu();
      }),
      signOut,
    ], "friends");
    return;
  }
  const contents = [element("p", `You’re @${account.handle}.`)];
  if (account.friends.length) {
    const people = element("ul", undefined, "people account-list");
    for (const friend of account.friends) {
      const row = element("li");
      const label = element("div");
      const labelText = friend.accepted ? "Friend" : friend.sent ? "Request sent" : "Wants to connect";
      label.append(element("strong", `@${friend.handle}`), element("p", labelText));
      const options = element("div", undefined, "account-actions");
      if (!friend.accepted && !friend.sent) options.append(button("Accept", async () => {
        if (await accountAction({ type: "accept-friend", handle: friend.handle })) friendsMenu();
      }, "text-button"));
      options.append(button(friend.accepted ? "Remove" : friend.sent ? "Cancel" : "Decline", async () => {
        if (await accountAction({ type: "remove-friend", handle: friend.handle })) friendsMenu();
      }, "text-button"));
      row.append(label, options);
      people.append(row);
    }
    contents.push(element("h3", "Friends"), people);
  }
  const friends = account.friends.filter(friend => friend.accepted);
  if (friends.length) contents.push(button("Create room with friends", () => friendRoomForm(friends.map(friend => friend.handle))));
  contents.push(entryForm("Friend’s username", "e.g. @alex", 21, "Send friend request", async handle => {
    if (await accountAction({ type: "add-friend", handle })) friendsMenu();
  }), element("h3", "Demo friends"),
  button("Try a room with Alex and Jo", () => friendRoomForm(demoFriends, true), "secondary"), signOut);
  openSheet(title, contents, "friends");
}

function addAreaOptions(select) {
  for (const [value, label] of Object.entries(areaLabels)) select.add(new Option(label, value));
  select.value = previewArea;
}

function inviteMessageField() {
  const details = element("details", undefined, "invite-note");
  const label = element("label", "Message to your group");
  const input = element("input");
  input.name = "inviteMessage";
  input.maxLength = 180;
  input.placeholder = "e.g. Meet near Abbesses at 10?";
  label.append(input);
  details.append(element("summary", "Add an invite message"), label);
  return details;
}

function friendRoomForm(friends, testing = false) {
  const form = element("form", undefined, "entry-form friend-picker");
  const name = element("label", "Room name");
  const title = element("input");
  title.name = "title";
  title.maxLength = 48;
  title.required = true;
  title.placeholder = "e.g. Alex’s birthday";
  name.append(title);
  const outingLabel = element("label", "Outing");
  const outing = element("select");
  outing.name = "outing";
  for (const [value, label] of Object.entries(outingLabels)) outing.add(new Option(label, value));
  outingLabel.append(outing);
  const where = element("label", "Where");
  const area = element("select");
  area.name = "area";
  addAreaOptions(area);
  where.append(area);
  const people = element("fieldset");
  people.append(element("legend", "Choose friends"));
  for (const friend of friends) {
    const label = element("label", undefined, "contact-choice");
    const check = element("input");
    check.type = "checkbox";
    check.name = "friend";
    check.value = friend;
    check.checked = testing;
    label.append(check, testing ? friend : `@${friend}`);
    people.append(label);
  }
  const create = element("button", testing ? "Start demo room" : "Create room and invite", "primary");
  create.type = "submit";
  form.append(name, outingLabel, where, ...(testing ? [] : [inviteMessageField()]), people, create);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const selected = new FormData(form).getAll("friend");
    if (!selected.length) return accountStatus("Choose at least one friend.");
    if (!title.value.trim()) return accountStatus("Enter a room name.");
    if (testing) {
      sheet.close();
      startDemo({ title: title.value.trim(), outing: outing.value, area: area.value, friends: selected });
      return;
    }
    create.disabled = true;
    try {
      const { view: next } = await request("./api/rooms", { method: "POST",
        body: JSON.stringify({ name: account.handle, title: title.value, outing: outing.value, area: area.value,
          inviteMessage: form.elements.inviteMessage.value, invite: selected }) });
      location.assign(inviteLink(next.code));
    } catch (error) {
      accountStatus(error.status ? error.message : "Could not create your room. Try again.");
      create.disabled = false;
    }
  });
  openSheet(testing ? "New demo room" : "New room", [form, button("Back to my friends", friendsMenu, "text-button")]);
}

function guestRoomList() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(guestRoomsKey)); } catch {}
  const rooms = Array.isArray(saved) ? saved : [];
  const last = localStorage.getItem(lastRoomKey);
  if (last && localStorage.getItem(keyName(last)) && !rooms.some(room => room.code === last)) {
    rooms.push({ code: last, title: "Recent room", expires: Infinity });
  }
  return rooms;
}

function rememberGuestRoom(current) {
  if (!key || current.linked) return;
  const { code, title, outing, area, expires } = current;
  const saved = guestRoomList().filter(room => room.code !== code && Number.isFinite(room.expires) && room.expires > Date.now());
  localStorage.setItem(guestRoomsKey, JSON.stringify([{ code, title, outing, area, expires }, ...saved]));
}

function roomsMenu() {
  const contents = [];
  const invites = pendingInvites();
  if (invites.length) {
    const list = element("ul", undefined, "people account-list");
    for (const invite of invites) {
      const row = element("li");
      const label = element("div");
      label.append(element("strong", invite.title || "Group room"), element("p", `Invited by @${invite.sender}`));
      if (invite.inviteMessage) label.append(element("p", invite.inviteMessage));
      const options = element("div", undefined, "account-actions");
      const join = button("Join", async () => {
        join.disabled = true;
        try {
          await request(`./api/rooms/${invite.code}`, { method: "POST", body: JSON.stringify({ type: "accept-invite" }) });
          location.assign(inviteLink(invite.code));
        } catch (error) {
          accountStatus(error.status ? error.message : "Could not join this room. Try again.");
          join.disabled = false;
        }
      }, "text-button");
      options.append(join, button("Dismiss", async () => {
        if (await accountAction({ type: "dismiss-invite", code: invite.code })) roomsMenu();
      }, "text-button"));
      row.append(label, options);
      list.append(row);
    }
    contents.push(element("h3", "Invitations"), list);
  }
  const updates = (threads?.updates ?? []).filter(entry => entry.time > threads.seenAt);
  if (updates.length) {
    const list = element("ul", undefined, "room-feed");
    for (const entry of updates) {
      const row = element("li");
      row.append(button(entry.title || "Group room", () => roomDetails(entry.code), "text-button"), element("p", entry.text));
      list.append(row);
    }
    contents.push(element("h3", "New room activity"), list, button("Mark activity as read", async () => {
      try {
        const { seenAt } = await request("./api/threads", { method: "POST", body: JSON.stringify({ through: threads.checkedAt }) });
        threads.seenAt = Math.max(seenAt, threads.seenAt);
        refreshRoomMenu();
        roomsMenu();
      } catch {
        accountStatus("Could not mark activity as read. Try again.");
      }
    }, "text-button"));
  }
  const rooms = (threads?.chats ?? []).map(room => room.code === view?.code
    ? { ...room, title: view.title, winner: view.winners.at(-1)?.place } : room);
  const now = Date.now();
  for (const room of guestRoomList().filter(room => room.expires > now && localStorage.getItem(keyName(room.code)))) {
    if (!rooms.some(saved => saved.code === room.code)) rooms.push({ ...room, guest: true });
  }
  if (!rooms.length) contents.push(element("p", "Rooms you create or join will appear here."));
  for (const [heading, group] of [["Active rooms", rooms.filter(room => room.expires > now)],
    ["Past rooms", [...rooms.filter(room => room.expires <= now), sampleRoom]]]) {
    if (!group.length) continue;
    const list = element("ul", undefined, "people");
    for (const room of group) {
      const row = element("li");
      const open = button(room.title || "Group room", () => {
        if (room.sample) showRoomSummary(room);
        else roomDetails(room.code, room.guest);
      }, "text-button room-record");
      const winner = venues[room.winner]?.name;
      open.append(element("small", [room.sample && "Sample room",
        room.created ? dates.format(room.created) : outingLabels[room.outing],
        room.area === "montmartre" && areaLabels[room.area], winner].filter(Boolean).join(" · ")));
      row.append(open);
      list.append(row);
    }
    contents.push(element("h3", heading), list);
  }
  if (!account?.signedIn) contents.push(element("p", "Sign in to keep room history and receive invites from friends."), signInLink("rooms"));
  contents.push(entryForm("Code from your invite", "e.g. 3CD1-7EA0-52F9-B304", 24, "Join with a code", code => {
    const normalized = code.toLowerCase().replace(/[\s-]/g, "");
    if (!roomCodePattern.test(normalized)) return accountStatus("Check the code on your invite and try again.");
    location.assign(inviteLink(normalized));
  }));
  openSheet("My rooms", contents, "rooms");
}

async function roomDetails(code, guest = false) {
  const mode = `room-summary:${code}`;
  openSheet("Room summary", [element("p", "Loading room…"), button("Back to my rooms", roomsMenu, "text-button")], mode);
  let room;
  try {
    if (guest) {
      const guestKey = localStorage.getItem(keyName(code));
      const { view: current } = await request(`./api/rooms/${code}`, { headers: { Authorization: `Bearer ${guestKey}` } });
      room = { ...current, creator: current.people[0]?.name, people: current.people.map(person => person.name),
        created: current.expires - roomLifetime };
    } else {
      room = await request(`./api/threads?room=${code}`);
    }
  } catch (error) {
    if (sheet.open && sheetMode === mode) accountStatus(error.status ? error.message : "Could not load the room. Try again.");
    return;
  }
  if (!sheet.open || sheetMode !== mode) return;
  showRoomSummary(room);
}

function showRoomSummary(room) {
  const { code } = room;
  const details = element("dl", undefined, "room-summary");
  const fields = [["Created by", room.creator], ["People", room.people.join(", ")],
    ["Created", dates.format(room.created)], ["Outing", outingLabels[room.outing]]];
  if (room.area === "montmartre") fields.push(["Where", areaLabels[room.area]]);
  for (const [label, value] of fields) {
    const line = element("div");
    line.append(element("dt", label), element("dd", value));
    details.append(line);
  }
  const winners = element("ul", undefined, "people");
  for (const winner of [...room.winners].reverse()) {
    const row = element("li", undefined, "winner-record");
    const venue = venues[winner.place];
    if (venue) row.append(photoOf(venue));
    const info = element("div");
    info.append(element("strong", venue?.name ?? "Group pick"));
    if (winner.time) info.append(element("small", dates.format(winner.time)));
    if (venue?.maps) info.append(...links(venue, [["maps", "Open in Google Maps"]], "text-button"));
    row.append(info);
    winners.append(row);
  }
  const contents = [details, element("h3", "Previous winners"), winners.children.length ? winners : element("p", "No winner yet.")];
  if (room.area === "montmartre" && room.winners.length) contents.push(element("small", "Illustrative photos", "photo-note"));
  if (room.sample || room.expires <= Date.now()) {
    const list = element("ol", undefined, "room-feed chat-feed");
    for (const message of room.messages) list.append(chatBubble(message, room.sample && message.sender === "You"));
    contents.push(element("h3", "Room chat"), list.children.length ? list : element("p", "No messages yet."));
  } else {
    contents.push(view?.code === code ? button("Open room chat", openChat) : pageLink("Open room chat", inviteLink(code) + "#chat"));
  }
  if (room.sample) {
    contents.unshift(element("p", "Sample room", "eyebrow"));
  } else if (room.expires > Date.now()) {
    contents.push(view?.code === code ? button("Open live room", roomMenu, "secondary") : pageLink("Open live room", inviteLink(code), "secondary"));
  } else {
    contents.push(button("Rename room", () => {
      const form = entryForm("Room name", "e.g. Alex’s birthday", 48, "Save room name", async title => {
        try {
          await request(`./api/threads?room=${code}`, { method: "POST", body: JSON.stringify({ title }) });
          await roomDetails(code);
          await refreshAccount();
        } catch (error) {
          accountStatus(error.status ? error.message : "Could not save your room name. Try again.");
        }
      }, room.title);
      openSheet("Rename room", [form, button("Back to room summary", () => roomDetails(code), "text-button")]);
    }, "secondary"));
  }
  contents.push(button("Back to my rooms", roomsMenu, "text-button"));
  openSheet(room.title || "Group room", contents, `room-summary:${code}`);
}

function openSampleFromHash() {
  if (location.hash === "#sample-room") showRoomSummary(sampleRoom);
}

function inviteFriends() {
  if (!account?.handle) {
    friendsMenu();
    return;
  }
  const friends = account.friends.filter(friend => friend.accepted);
  const contents = [];
  if (friends.length) {
    const list = element("ul", undefined, "people");
    for (const friend of friends) {
      const row = element("li");
      const inviteId = `${view.code}/${friend.handle}`;
      const send = button(sentInvites.has(inviteId) ? "Invited" : "Invite", async () => {
        send.disabled = true;
        if (await accountAction({ type: "invite", handle: friend.handle, code: view.code })) {
          sentInvites.add(inviteId);
          send.textContent = "Invited";
        } else {
          send.disabled = false;
        }
      }, "text-button");
      send.disabled = sentInvites.has(inviteId);
      row.append(element("span", `@${friend.handle}`), send);
      list.append(row);
    }
    contents.push(list);
  } else {
    contents.push(element("p", "Add a friend by their Blinder username. You can invite them after they accept."));
  }
  contents.push(button("My friends", friendsMenu, "secondary"));
  openSheet("Invite friends", contents, "invite-friends");
}

function inviteControls() {
  const controls = [];
  const code = element("p", "Your invite code ", "invite-code");
  code.append(element("code", codeLabel(view.code)));
  controls.push(code);
  controls.push(button("Share invite", shareInvite), button("Copy invite link", () => copyInvite(inviteLink()), "secondary"));
  if (view.host) controls.push(button("Invite friends", inviteFriends, "secondary"));
  return controls;
}

function chatBubble(message, mine = message.mine) {
  const item = element("li", undefined, mine ? "own-message" : "");
  item.append(element("strong", mine ? "You" : message.sender), element("p", message.text));
  if (message.time) {
    const stamp = element("time", dates.format(message.time));
    stamp.dateTime = new Date(message.time).toISOString();
    item.append(stamp);
  }
  return item;
}

function refreshFeed() {
  if (!sheet.open || !["messages", "activity"].includes(sheetMode)) return;
  const list = sheetBody.querySelector(".room-feed");
  const entries = feedItems(sheetMode);
  const latest = entries.at(-1)?.id ?? 0;
  if (list.dataset.latest === String(latest)) return;
  list.dataset.latest = latest;
  const chat = sheetMode === "messages";
  const atBottom = !list.children.length || list.scrollHeight - list.scrollTop - list.clientHeight < 24;
  const rows = chat ? entries.map(entry => chatBubble(entry)) : [...entries].reverse().map(entry => element("li", entry.text));
  list.replaceChildren(...rows);
  if (!rows.length) list.append(element("li", chat ? "Say hi to your group." : "No updates yet."));
  if (chat && (atBottom || entries.at(-1)?.mine)) list.scrollTop = list.scrollHeight;
  localStorage.setItem(feedKey(sheetMode), String(latest));
  refreshRoomMenu();
}

function openActivity() {
  const list = element("ul", undefined, "room-feed");
  openSheet("Activity", [list, button("Back to room", roomMenu, "text-button")], "activity");
  refreshFeed();
}

function openChat() {
  const list = element("ul", undefined, "room-feed chat-feed");
  list.setAttribute("role", "log");
  list.setAttribute("aria-label", "Room messages");
  const form = element("form", undefined, "chat-form");
  const input = element("input");
  input.name = "message";
  input.autocomplete = "off";
  input.placeholder = "Message your group";
  input.maxLength = 300;
  input.required = true;
  input.setAttribute("aria-label", "Message your group");
  const send = element("button", "Send", "primary");
  send.type = "submit";
  const status = element("p", "", "chat-status");
  status.setAttribute("role", "status");
  form.append(input, send, status);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || send.disabled) return;
    send.disabled = true;
    status.textContent = "";
    const sent = await act({ type: "message", text });
    if (sent && input.value.trim() === text) input.value = "";
    if (!sent) status.textContent = "Message couldn’t be sent. Try again.";
    send.disabled = false;
    input.focus();
  });
  openSheet(view.title || "Room chat", [list, form, button("Back to room", roomMenu, "text-button")], "messages");
  refreshFeed();
}

function links(place, names, style = "secondary") {
  return names.flatMap(([field, label]) => {
    if (!place[field]) return [];
    const link = element("a", label, field === "directions" ? "primary" : style);
    link.href = place[field];
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return [link];
  });
}

function photoOf(place, className = "") {
  const photo = element("div", undefined, `photo ${className}`);
  const tile = place.photo % 12;
  if (place.photo >= 12) photo.classList.add("outing-photo");
  photo.style.setProperty("--x", `${(tile % 3) * 50}%`);
  photo.style.setProperty("--y", `${Math.floor(tile / 3) * 100 / 3}%`);
  photo.setAttribute("aria-hidden", "true");
  return photo;
}

function details(id) {
  const place = venues[id];
  const tags = element("div", undefined, "tags");
  tags.append(...[place.cuisine, place.vibe, place.price].filter(Boolean).map(tag => element("span", tag)));
  const related = links(place, [["menu", "Menu"], ["instagram", "Instagram"], ["website", "Website"],
    ["maps", "Open in Google Maps"], ["reviews", "Maps reviews"]]);
  openSheet(place.name, [
    photoOf(place), element("h2", place.dish), element("p", place.description),
    ...(place.address ? [element("p", place.address)] : []),
    tags, ...related, element("p", place.address ? "Illustrative photo." : "Sample venue and illustrative photo.", "caption"),
  ], "picks");
}

function cardOf(id) {
  const place = venues[id];
  const card = element("article", undefined, "card");
  const info = element("div", undefined, "card-info");
  const title = element("div");
  title.append(element("h2", place.name), element("p", place.dish));
  if (place.address) title.append(element("small", "Illustrative photo", "photo-note"));
  info.append(title, button("Details", () => details(id), "text-button details-button"));
  card.append(photoOf(place, "card-photo"), info);
  return card;
}

function swipeOptions(card) {
  const choices = element("div", undefined, "votes");
  const id = view.next;
  const choose = (choice) => act({ type: "vote", place: id, choice });
  for (const [symbol, label, choice] of [["×", "Pass", "pass"], ["★", "Favorite", "favorite"], ["♥", "Like", "like"]]) {
    const choiceButton = button(label, () => choose(choice), `vote ${choice}`);
    const icon = element("span", symbol);
    icon.setAttribute("aria-hidden", "true");
    choiceButton.prepend(icon, " ");
    choices.append(choiceButton);
  }

  card.classList.add("draggable");
  let gesture;
  card.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest("button") || busy) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    card.setPointerCapture(event.pointerId);
  });
  card.addEventListener("pointermove", (event) => {
    if (gesture?.id !== event.pointerId) return;
    const x = event.clientX - gesture.x;
    if (Math.abs(x) > Math.abs(event.clientY - gesture.y)) {
      card.style.transform = `translateX(${Math.max(-60, Math.min(x, 60))}px) rotate(${x / 20}deg)`;
    }
  });
  const reset = () => {
    card.style.transform = "";
    gesture = undefined;
  };
  card.addEventListener("pointerup", (event) => {
    if (gesture?.id !== event.pointerId) return;
    const x = event.clientX - gesture.x;
    const y = event.clientY - gesture.y;
    reset();
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y)) choose(x > 0 ? "like" : "pass");
  });
  card.addEventListener("pointercancel", reset);
  return choices;
}

function panel(title, body) {
  const box = element("section", undefined, "panel");
  box.append(element("h1", title), ...body);
  return box;
}

function peopleList(administrative = false) {
  const list = element("ul", undefined, "people");
  for (const person of view.people) {
    const item = element("li");
    item.append(element("span", person.name));
    if (person.paused) item.append(element("small", "Watching"));
    if (administrative && person.id !== view.people[0].id && !person.paused && view.active > 2
      && ["swipe", "confirm"].includes(view.phase)) {
      item.append(button("Pause vote", () => {
        sheet.close();
        act({ type: "pause", member: person.id });
      }, "text-button"));
    }
    list.append(item);
  }
  return list;
}

function roomMenu() {
  const feeds = element("div", undefined, "room-feed-actions");
  for (const [feed, label, open] of [["messages", "Chat", openChat], ["activity", "Activity", openActivity]]) {
    const control = button(label, open, "secondary");
    control.dataset.feed = feed;
    control.dataset.label = label;
    feeds.append(control);
  }
  const options = [feeds, peopleList(view.host), button("Rename room", renameRoom, "text-button")];
  if (account?.signedIn && !view.linked && key) options.push(button("Save to my rooms", async () => {
    if (await act({ type: "link-account" })) {
      localStorage.removeItem(keyName(view.code));
      key = null;
      roomMenu();
      refreshAccount();
    }
  }, "secondary"));
  if (view.phase === "lobby") {
    options.unshift(...inviteControls());
  }
  if (view.host && view.phase === "confirm" && view.canExtend) {
    options.push(button("Add more places", () => {
      sheet.close();
      act({ type: "extend" });
    }, "secondary"));
  }
  openSheet(view.title || "Group room", options, "room");
  refreshRoomMenu();
}

function showMatches(current) {
  const list = element("ul", undefined, "alternatives");
  for (const id of view.matches.filter((id) => id !== current)) {
    const item = element("li");
    const venue = venues[id];
    const open = button(venue.name, () => details(id));
    open.prepend(photoOf(venue));
    item.append(open);
    list.append(item);
  }
  openSheet("Other matches", [list], "picks");
}

function render() {
  refreshRoomMenu();
  outingChip.textContent = !view ? "" : view.area === "montmartre"
    ? `${outingLabels[view.outing]} · Montmartre` : outingLabels[view.outing];
  screen.replaceChildren();
  if (!view) {
    screen.append(document.querySelector("#home").content.cloneNode(true));
    screen.querySelector("#nickname").value = account?.handle ?? "";
    installButton.hidden = !installPrompt;
    const outing = screen.querySelector("#outing");
    for (const [value, label] of Object.entries(outingLabels)) outing.add(new Option(label, value));
    addAreaOptions(screen.querySelector("#area"));
    if (roomCode) {
      screen.querySelector("h1").textContent = "Join your friends.";
      screen.querySelector("#join-submit").textContent = "Join the room →";
      screen.querySelector("#outing-field").hidden = true;
      screen.querySelector("#area-field").hidden = true;
      screen.querySelector("#room-name-field").hidden = true;
      screen.querySelector(".form-fields").classList.add("joining");
    } else screen.querySelector("#join-submit").before(inviteMessageField());
    screen.querySelector("#join-form").addEventListener("submit", join);
    screen.querySelector("#try-demo").addEventListener("click", () => startDemo());
    return;
  }
  installButton.hidden = true;

  if (view.phase === "lobby") {
    const canStart = view.people.length >= 2;
    const hint = element("p", canStart ? "Start when everyone is here." : "Waiting for a friend to join. Start swiping turns on when someone joins.");
    hint.id = "lobby-start-hint";
    const start = button("Start swiping", () => act({ type: "start" }), "secondary");
    start.disabled = !canStart;
    start.setAttribute("aria-describedby", hint.id);
    screen.append(panel(view.title || "Group room", [
      button(view.title ? "Rename room" : "Name room", renameRoom, "text-button room-name-button"),
      ...(view.inviteMessage ? [element("p", view.inviteMessage, "invite-preview")] : []),
      ...(view.host ? [hint] : []),
      peopleList(),
      ...inviteControls(),
      ...(view.host ? [start] : [
        element("p", "Waiting for the host to start."),
      ]),
    ]));
    return;
  }

  if (view.notice) screen.append(element("p", view.notice, "notice"));
  if (view.phase === "swipe" && view.next !== null) {
    const heading = element("div", undefined, "heading-row");
    heading.append(element("h1", "Pick your places"), element("span", `${view.swiped + 1} / ${view.total}`, "counter"));
    const progress = element("div", undefined, "progress");
    progress.setAttribute("aria-hidden", "true");
    const fill = element("span");
    fill.style.width = `${(view.swiped + 1) * 100 / view.total}%`;
    progress.append(fill);
    const card = cardOf(view.next);
    screen.append(heading, progress, card, swipeOptions(card));
    if (view.favorite !== null) screen.append(element("p", `★ Your favorite is ${venues[view.favorite].name}`, "caption"));
    return;
  }

  if (view.phase === "swipe") {
    screen.append(panel(view.paused ? "You’re watching" : "Waiting for the group", [
      element("p", view.paused
        ? "You’ll see the group’s pick here. You can vote again next round."
        : "The group pick appears here when everyone finishes."),
    ]));
    return;
  }

  if (view.phase === "empty") {
    screen.append(panel("No match this round", [
      element("p", view.canExtend ? "You can look through more places." : "Start another round whenever you’re ready."),
      ...(view.host ? [view.canExtend
        ? button("Add more places", () => act({ type: "extend" }))
        : button("Start another round", restart)] : [element("p", "Waiting for the host.")]),
    ]));
    return;
  }

  const heading = element("div", undefined, "heading-row");
  heading.append(element("h1", view.phase === "done" ? "You’re going here" : "Your group pick"));
  screen.append(heading, cardOf(view.proposal));
  const actions = element("section", undefined, "confirm-actions");
  if (view.phase === "done") {
    const winner = venues[view.proposal];
    if (winner.address) actions.append(element("p", winner.address));
    actions.append(...links(winner, [["directions", "Get directions in Google Maps"], ["booking", "Book a table"]]));
    if (!demo) actions.append(button("Open room chat", openChat, "secondary"));
    actions.append(element("p", winner.address ? "Everyone who voted agreed." : "Everyone who voted agreed. This is a sample venue.", "caption"));
    if (view.host) actions.append(button("Start another round", restart, "secondary"));
  } else {
    const confirm = (choice) => act({ type: "confirm", place: view.proposal, choice });
    if (view.agreed || view.paused) {
      actions.append(element("p", view.paused ? "You’re watching this round." : "Waiting for the group.", "caption"));
    } else {
      actions.append(
        button("Agree", () => confirm("agree")),
        button("I changed my mind", () => confirm("decline"), "secondary"),
      );
    }
    if (view.matches.length > 1) actions.append(button("See other matches", () => showMatches(view.proposal), "text-button"));
  }
  screen.append(actions);
}

async function request(path, options = {}) {
  const headers = { ...options.headers };
  if (key && !headers.Authorization) headers.Authorization = `Bearer ${key}`;
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(path, { ...options, headers, cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}

function update(next) {
  if (view && next.revision <= view.revision) return;
  const previous = view;
  const changed = previous && (next.phase !== previous.phase || next.proposal !== previous.proposal);
  view = next;
  if (!demo) rememberGuestRoom(next);
  if (changed && sheet.open && sheetMode === "picks") sheet.close();
  const scene = ({ revision, activity, messages, ...visible }) => JSON.stringify(visible);
  if (!previous || scene(previous) !== scene(next)) render();
  refreshFeed();
  refreshRoomMenu();
  if (!previous && !demo && location.hash === "#chat") {
    history.replaceState(null, "", inviteLink(next.code));
    openChat();
  }
  if (!previous || demo || sheet.open) return;
  const message = next.messages?.at(-1);
  const activity = next.activity?.at(-1);
  if (message && !message.mine && message.id > (previous.messages?.at(-1)?.id ?? 0)) {
    tell(`${message.sender} sent a message.`);
  } else if (activity && activity.id > (previous.activity?.at(-1)?.id ?? 0)) {
    tell(activity.text);
  }
}

async function join(event) {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const form = event.currentTarget;
  const submit = form.querySelector("button");
  submit.disabled = true;
  const data = new FormData(form);
  const name = data.get("name");
  const outing = data.get("outing");
  const area = data.get("area");
  try {
    const { key: newKey, view: next } = await request(roomCode ? `./api/rooms/${roomCode}` : "./api/rooms", {
      method: "POST", body: JSON.stringify(roomCode ? { type: "join", name } : {
        name, outing, area, title: data.get("title").trim(), inviteMessage: data.get("inviteMessage"),
      }),
    });
    if (newKey) {
      key = newKey;
      localStorage.setItem(keyName(next.code), key);
    }
    checkedRoom = null;
    if (newKey) localStorage.setItem(lastRoomKey, next.code);
    update(next);
    history.replaceState(null, "", inviteLink());
    screen.focus();
    refreshAccount();
  } catch (error) {
    tell(error.status ? error.message : "Could not connect. Try again or open the solo demo.");
  } finally {
    busy = false;
    submit.disabled = false;
  }
}

function startDemo(settings = demo?.settings ?? {}) {
  const host = member("solo", "You");
  const outing = settings.outing ?? demo?.room.outing ?? screen.querySelector("#outing")?.value ?? "any";
  const area = settings.area ?? demo?.room.area ?? screen.querySelector("#area")?.value ?? previewArea;
  const deck = deckFor(outing, area);
  const room = createRound(host, outing, area);
  room.title = settings.title ?? "";
  room.members.push(...(settings.friends ?? demoFriends).map((name, index) => member(`friend-${index + 1}`, name)));
  applyAction(room, host, { type: "start" });
  room.order = deck.slice(0, 12);
  const liked = new Set(deck.filter((_, index) => index % 4 !== 3));
  for (const [index, friend] of room.members.slice(1).entries()) {
    friend.votes = Object.fromEntries(deck.map((id) => [id, liked.has(id) ? "like" : "pass"]));
    friend.favorite = deck[index * 2];
  }
  demo = { room, host, settings };
  view = viewOf(room, host, "demo", 0);
  render();
  screen.focus();
}

const restart = () => demo ? startDemo() : act({ type: "restart" });

async function act(action) {
  if (busy) return false;
  busy = true;
  const subject = action.type === "vote" && action.choice === "favorite" ? venues[action.place] : null;
  const previousFavorite = view.favorite;
  try {
    let next;
    if (demo) {
      applyAction(demo.room, demo.host, action);
      if (action.type === "confirm" && action.choice === "agree" && demo.room.phase === "confirm") {
        for (const friend of demo.room.members.slice(1)) {
          applyAction(demo.room, friend, action);
        }
      }
      next = viewOf(demo.room, demo.host, "demo", view.revision + 1);
    } else {
      ({ view: next } = await request(`./api/rooms/${view.code}`, { method: "POST", body: JSON.stringify(action) }));
    }
    update(next);
    if (subject) tell(previousFavorite === null ? `Favorite set to ${subject.name}` : `Favorite moved to ${subject.name}`);
    return true;
  } catch (error) {
    tell(error.status ? error.message : "Could not save your action. Try again.");
    return false;
  } finally {
    busy = false;
  }
}

async function refresh() {
  if (demo || busy || polling || document.hidden) return;
  const code = view?.code ?? roomCode;
  if (!code || !key && (!account?.signedIn || checkedRoom === code)) return;
  polling = true;
  try {
    const { view: next } = await request(`./api/rooms/${code}`);
    if (key && !next.linked) localStorage.setItem(lastRoomKey, code);
    update(next);
  } catch (error) {
    if (error.status === 401 || error.status === 404) {
      checkedRoom = code;
      localStorage.removeItem(keyName(code));
      if (localStorage.getItem(lastRoomKey) === code) localStorage.removeItem(lastRoomKey);
      key = null;
      view = undefined;
      if (sheet.open) sheet.close();
      render();
      if (error.status === 404) tell(error.message);
    }
  } finally {
    polling = false;
  }
}

async function refreshAccount() {
  if (document.hidden || accountPolling || accountWriting) return;
  const version = accountVersion;
  const previouslyLoaded = Boolean(account);
  accountPolling = true;
  try {
    const next = await request("./api/account");
    if (version !== accountVersion) return;
    const changed = JSON.stringify(next) !== JSON.stringify(account);
    const alerted = roomsUnread();
    account = next;
    let updated = false;
    if (next.signedIn) {
      try {
        const latest = await request("./api/threads");
        if (version === accountVersion) {
          latest.seenAt = Math.max(latest.seenAt, threads?.seenAt ?? 0);
          updated = JSON.stringify({ ...latest, checkedAt: 0 }) !== JSON.stringify(threads && { ...threads, checkedAt: 0 });
          threads = latest;
        }
      } catch {
        // Keep the last room list available if history is temporarily unreachable.
      }
    } else {
      threads = null;
    }
    refreshRoomMenu();
    if (roomsUnread() > alerted && previouslyLoaded && !sheet.open) tell("You have a new update in My rooms.");
    const url = new URL(location.href);
    const panel = ["friends", "rooms"].find(name => url.searchParams.has(name));
    if (panel) {
      url.searchParams.delete(panel);
      history.replaceState(null, "", url);
      if (panel === "friends") friendsMenu();
      else roomsMenu();
    } else if (changed && sheet.open && sheetMode === "friends" && !sheetBody.querySelector("input")?.value) {
      friendsMenu();
    } else if ((changed || updated) && sheet.open && sheetMode === "rooms" && !sheetBody.querySelector("input")?.value) {
      roomsMenu();
    }
    const nicknameInput = screen.querySelector("#nickname");
    if (nicknameInput && !nicknameInput.value && account.handle) nicknameInput.value = account.handle;
    if (account.signedIn) refresh();
  } catch {
    // The guest lobby and solo demo can open without loading a profile.
  } finally {
    accountPolling = false;
  }
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = Boolean(view);
});
installButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = undefined;
  installButton.hidden = true;
  await prompt.prompt();
});
menuButton.addEventListener("click", roomMenu);
friendsButton.addEventListener("click", friendsMenu);
roomsButton.addEventListener("click", () => {
  roomsMenu();
  refreshAccount();
});
document.addEventListener("keydown", (event) => {
  if (sheet.open || view?.phase !== "swipe" || view.next === null || event.repeat) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  act({ type: "vote", place: view.next, choice: event.key === "ArrowLeft" ? "pass" : "like" });
});
window.addEventListener("offline", () => {
  if (!demo) tell("You’re offline. The solo demo is still available from home.");
});
window.addEventListener("online", refresh);
window.addEventListener("hashchange", openSampleFromHash);
document.addEventListener("visibilitychange", refresh);
document.addEventListener("visibilitychange", refreshAccount);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
render();
openSampleFromHash();
if (requested && !roomCode) tell("Check the invite link or ask the host to share it again.");
refresh();
refreshAccount();
setInterval(refresh, 1700);
setInterval(() => {
  if (account?.signedIn) refreshAccount();
}, 10000);
