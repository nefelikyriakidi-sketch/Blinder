import {defaultArea, athensArea} from "./geography.js";
import {areaPicker} from "./area-map.js";
import {profilePanel, placesPanel, readGuestProfile} from "./profile.js";
import {demoChatList, openDemoChat, recordDemoWinner} from "./demo-chats.js";
import { applyAction, areaLabels, createRound, roomDeck, member, outingLabels, roomCodePattern, viewOf } from "./round.js";
import { venues } from "./venues.js";

const screen = document.querySelector("#screen");
const menuButton = document.querySelector("#room-menu");
const roomNav = document.querySelector("#room-nav");
const sheet = document.querySelector("#sheet");
const sheetTitle = document.querySelector("#sheet-title");
const sheetBody = document.querySelector("#sheet-body");
const toast = document.querySelector("#toast");
const installButton = document.querySelector("#install");
const params = new URL(location.href).searchParams;
const requested = params.get("room");
const initialArea = params.get("area") === "montmartre" ? defaultArea : athensArea;
let liveDiscovery = false;
let testingPlaces = false;
let currentCard;
let loadingCard;

const roomCode = roomCodePattern.test(requested ?? "") ? requested : null;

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

const friendsButton = button("My friends",friendsMenu,"secondary");
const roomsButton = button("My rooms",roomsMenu,"secondary");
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
  const text = [`${view.name} invited you to ${title} on Blinder.`, view.description,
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
  document.querySelector("#nav-menu").setAttribute("aria-label", roomsUnread() ? "Open menu, unread updates" : "Open menu");
  document.querySelector("#nav-menu").classList.toggle("has-unread",Boolean(roomsUnread()));
  roomNav.hidden = !view || Boolean(demo);
  if (!view || demo) return;
  badge(menuButton, `Room · ${view.people.length}`, unread("messages"));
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

function friendsMenu(demoOnly = false) {
  const simulated = demoOnly === true || !account?.signedIn;
  const accepted = (account?.friends ?? []).filter(friend => friend.accepted);
  const items = [];
  const friends = simulated ? visibleDemoFriends() : accepted;
  if (friends.length) {
    const list = element("ul", undefined, "social-list");
    for (const friend of friends) {
      const name = simulated ? friend.name : friend.displayName || friend.handle;
      const identity = simulated ? "Demo friend" : "@" + friend.handle;
      const row = element("li");
      const chat = button("", async () => {
        if (simulated) return demoConversation(name);
        chat.disabled = true;
        try {
          const { code } = await request("./api/direct", { method: "POST", body: JSON.stringify({ handle: friend.handle }) });
          if (view?.code === code) openChat();
          else location.assign(inviteLink(code) + "#chat");
        } catch (error) {
          accountStatus(error.message);
        } finally {
          chat.disabled = false;
        }
      }, "social-open");
      chat.setAttribute("aria-label", "Chat with " + name + " · " + identity);
      const avatar = element("span", name.slice(0, 1).toUpperCase(), "social-avatar");
      avatar.setAttribute("aria-hidden", "true");
      if (friend.photo) {
        const image = element("img");
        image.src = friend.photo;
        image.alt = "";
        avatar.replaceChildren(image);
      }
      const copy = element("span", undefined, "social-copy");
      copy.append(element("strong", name), element("small", identity));
      chat.append(avatar, copy);
      const manage = button("•••", () => {
        const cancel = () => friendsMenu(demoOnly);
        const confirm = button("Remove friend", async () => {
          confirm.disabled = true;
          if (simulated) removeDemoFriend(name);
          else if (!await accountAction({ type: "remove-friend", handle: friend.handle })) {
            confirm.disabled = false;
            return;
          }
          cancel();
          tell(name + " removed from My friends.");
        }, "secondary");
        openSheet("Manage friendship", [element("p", "Remove " + name + " from your friends list?"), confirm, button("Cancel", cancel, "text-button")]);
      }, "social-more");
      manage.setAttribute("aria-label", "Manage friendship with " + name);
      row.append(chat, manage);
      list.append(row);
    }
    items.push(list);
    if (!simulated) items.push(button("Create room with friends", () => friendRoomForm(accepted.map(friend => friend.handle)), "secondary"));
  }
  if (!simulated) {
    for (const friend of (account?.friends ?? []).filter(person => !person.accepted)) {
      items.push(element("p", "@" + friend.handle + (friend.sent ? " · Request sent" : " wants to connect")));
      if (!friend.sent) items.push(button("Accept", async () => {
        if (await accountAction({ type: "accept-friend", handle: friend.handle })) friendsMenu();
      }, "secondary"));
      items.push(button(friend.sent ? "Cancel request" : "Decline", async () => {
        if (await accountAction({ type: "remove-friend", handle: friend.handle })) friendsMenu();
      }, "text-button"));
    }
  }
  items.push(button("Add or invite a friend", addFriend, "secondary"));
  openSheet(demoOnly === true ? "Demo friends" : "My friends", items, demoOnly === true ? "demo-friends" : "friends");
}
function addFriend() {
  const url=new URL("./",location.href); if(account?.handle) url.searchParams.set("from",account.handle);
  const invite=element("input");invite.value=url.href;invite.readOnly=true;invite.setAttribute("aria-label","Friend invitation link");
  const items=[element("p","Already on Blinder? Send a request using their permanent @username.")];
  if(account?.handle) items.push(entryForm("Friend’s username","@alex",21,"Send friend request",async handle=>{if(await accountAction({type:"add-friend",handle})) friendsMenu();},params.get("from")||""));
  else items.push(button("Set up my profile",myProfile));
  items.push(element("p","New to Blinder? Share an invitation link."),invite,button("Share friend invite",async()=>{
    try {if(navigator.share) await navigator.share({text:"Join me on Blinder",url:url.href}); else {await navigator.clipboard.writeText(url.href);tell("Link copied.");}}
    catch(e){if(e.name!=="AbortError")invite.select();}
  },"secondary"));openSheet("Add a friend",items);
}
function demoFriendsPanel() { friendsMenu(true); }

function visibleDemoFriends() {
  return demoChatList().filter(friend => !localStorage.getItem("blinder:hide-demo:" + friend.name));
}

function removeDemoFriend(name) {
  localStorage.setItem("blinder:hide-demo:" + name, "1");
}

function profileUI(){return {account,element,button,openSheet,accountAction,accountStatus,onProfile:myProfile,onPlaces:myPlaces,signInLink};}
function myProfile(){
  profilePanel(profileUI());
  if(params.get("from") && account?.handle && params.get("from")!==account.handle)
    sheetBody.append(button("Connect with @"+params.get("from").slice(0,20),addFriend,"secondary"));
}
function myPlaces() { placesPanel(profileUI()); }
function demoConversation(name){openDemoChat(name,{element,button,openSheet,chatBubble,back:friendsMenu,profileName:readGuestProfile().displayName,
  startOuting:()=>{sheet.close(); startDemo({title:"Out with "+name,area:"nearby",friends:[name],chat:name});}});}
function addDeckFields(form, where, initial = initialArea) {
  where.append(areaPicker(initial, area => {
    form.geometry = area;
    if (form.id === "join-form") refreshSourceNote();
  }));
}

function refreshSourceNote() {
  const form = screen.querySelector("#join-form");
  if (!form?.geometry || roomCode) return;
  const count = roomDeck({instant:true, outing:form.elements.outing.value, geometry:form.geometry, area:"nearby"}).length;
  const note = form.querySelector("#source-note");
  note.textContent = testingPlaces ? "Google Maps test · Real places, sample photos" : liveDiscovery ? "" : count ? "Demo · " + count + (count === 1 ? " place" : " places") + " in your area"
    : "No demo places here. Try central Athens or Montmartre.";
  form.querySelector("#join-submit").disabled = !liveDiscovery && !count;
}

function editSettings(){
  const form=element("form",undefined,"entry-form");
  const label=element("label","Outing"), select=element("select");
  for(const [key,name] of Object.entries(outingLabels)) select.add(new Option(name,key));
  select.value=view.outing;label.append(select);
  const where=element("div","Where");form.append(label,where);addDeckFields(form,where,view.geometry || initialArea);
  const save=element("button","Save outing","primary");form.append(save);
  form.onsubmit=async e=>{e.preventDefault();if(await act({type:"settings",outing:select.value,geometry:form.geometry,places:[]}))sheet.close();};
  openSheet("Outing settings",[form]);
}
function editDescription(){
  const input=element("input");input.maxLength=180;input.value=view.description||"";input.setAttribute("aria-label","Room description");
  openSheet("Room description",[input,button("Save description",async()=>{if(await act({type:"describe",text:input.value}))sheet.close();})]);
}
function venueFor(id,room=view){
  if (typeof id === "string" && id.startsWith("google:")) {
    if (currentCard?.id === id) return currentCard;
    return { name:"Google Maps", maps:"https://www.google.com/maps/search/?api=1&query=place&query_place_id="+encodeURIComponent(id.slice(7)) };
  }
  if(venues[id])return venues[id];
  const p=room?.customPlaces?.find(x=>x.id===id);if(!p)return;
  const dest=encodeURIComponent(p.name+", "+p.address);
  return {...p,dish:"Group suggestion",description:p.address,photo:9,maps:"https://www.google.com/maps/search/?api=1&query="+dest,directions:"https://www.google.com/maps/dir/?api=1&destination="+dest};
}

function friendRoomForm(friends) {
  const form = element("form", undefined, "entry-form friend-picker");
  const name = element("label", "Room name");
  const title = element("input");
  title.name = "title";
  title.maxLength = 48;

  title.placeholder = "e.g. Alex’s birthday";
  name.append(title);
  const outingLabel = element("label", "Outing");
  const outing = element("select");
  outing.name = "outing";
  for (const [value, label] of Object.entries(outingLabels)) outing.add(new Option(label, value));
  outingLabel.append(outing);
  const where = element("div", "Where");
  const people = element("fieldset");
  people.append(element("legend", "Choose friends"));
  for (const friend of friends) {
    const label = element("label", undefined, "contact-choice");
    const check = element("input");
    check.type = "checkbox";
    check.name = "friend";
    check.value = friend;

    label.append(check, `@${friend}`);
    people.append(label);
  }
  const create = element("button", "Create room and invite", "primary");
  create.type = "submit";
  form.append(name, outingLabel, where, people, create);
  addDeckFields(form,where);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const selected = new FormData(form).getAll("friend");
    if (!selected.length) return accountStatus("Choose at least one friend.");
    create.disabled = true;
    try {
      const { view: next } = await request("./api/rooms", { method: "POST",
        body: JSON.stringify({ name: account.handle, title: title.value.trim() || outingLabels[outing.value] + " together", outing: outing.value, area: "nearby",
          geometry: form.geometry, places:[], invite: selected }) });
      location.assign(inviteLink(next.code));
    } catch (error) {
      accountStatus(error.status ? error.message : "Could not create your room. Try again.");
      create.disabled = false;
    }
  });
  openSheet("New room", [form, button("Back to my friends", friendsMenu, "text-button")]);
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
  const message = current.messages?.at(-1);
  const recent = {code,title,outing,area,expires,created:expires-roomLifetime,areaLabel:current.geometry?.label,
    preview:message?.text,lastSender:message?.sender,updated:message?.time ?? current.activity?.at(-1)?.time};
  const saved = guestRoomList().filter(room => room.code !== code && Number.isFinite(room.expires) && room.expires > Date.now());
  localStorage.setItem(guestRoomsKey, JSON.stringify([recent, ...saved]));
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
      if (invite.description) label.append(element("p", invite.description));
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
  const now = Date.now();
  const rooms = [...(threads?.chats ?? [])];
  for (const room of guestRoomList().filter(room => room.expires > now && localStorage.getItem(keyName(room.code)))) {
    if (!rooms.some(saved => saved.code === room.code)) rooms.push({ ...room, guest: true });
  }
  if (!account?.signedIn) {
    for (const friend of visibleDemoFriends().filter(friend => friend.exists)) {
      rooms.push({ demoFriend: friend.name, title: friend.title, preview: friend.preview, updated: friend.updated, expires: Infinity });
    }
  }
  const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  const shortTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
  const groups = [
    ["Chats", rooms.filter(room => room.expires > now)],
    ["Past rooms", [...rooms.filter(room => room.expires <= now), sampleRoom]],
  ];
  for (const [heading, group] of groups) {
    if (!group.length) continue;
    const list = element("ul", undefined, "social-list");
    group.sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
    for (const room of group) {
      const current = view && view.code === room.code ? view : room;
      const title = current.title || "Group room";
      const message = current.messages?.at(-1);
      const time = message?.time || room.updated || room.created;
      const sender = message?.sender || room.lastSender;
      const lastText = message?.text || room.preview;
      const preview = lastText ? [sender, lastText].filter(Boolean).join(" · ")
        : current.geometry?.label || room.areaLabel || current.description || outingLabels[room.outing] || "Open chat";
      const summary = () => room.sample ? showRoomSummary(room) : roomDetails(room.code, room.guest);
      const primary = button("", () => {
        if (room.demoFriend) return demoConversation(room.demoFriend);
        if (room.sample || room.expires <= now) return summary();
        if (view?.code === room.code) openChat();
        else location.assign(inviteLink(room.code) + "#chat");
      }, "social-open room-record");
      const avatar = element("span", (room.demoFriend || title).slice(0, 1).toUpperCase(), "social-avatar");
      avatar.setAttribute("aria-hidden", "true");
      const winner = venues[current.winners?.at(-1)?.place ?? room.winner];
      if (winner) avatar.replaceChildren(photoOf(winner));
      const copy = element("span", undefined, "social-copy");
      const top = element("span", undefined, "social-heading");
      top.append(element("strong", title));
      if (time) {
        const date = new Date(time);
        const format = date.toDateString() === new Date(now).toDateString() ? shortTime : shortDate;
        const stamp = element("time", format.format(date));
        stamp.dateTime = date.toISOString();
        stamp.title = dates.format(date);
        top.append(stamp);
      }
      copy.append(top, element("small", [room.sample ? "Sample room" : room.demoFriend ? "Demo" : "", preview].filter(Boolean).join(" · ")));
      primary.append(avatar, copy);
      const row = element("li");
      row.append(primary);
      if (!room.demoFriend && room.expires > now) {
        const info = button("ⓘ", summary, "social-more");
        info.setAttribute("aria-label", "Room details for " + title);
        row.append(info);
      }
      list.append(row);
    }
    contents.push(element("h3", heading), list);
  }
  const updates = (threads?.updates ?? []).filter(entry => entry.time > threads.seenAt);
  if (updates.length) {
    const list = element("ul", undefined, "room-feed");
    for (const entry of updates) {
      const row = element("li");
      row.append(button(entry.title || "Group room", () => roomDetails(entry.code), "text-button"), element("p", entry.text));
      list.append(row);
    }
    const drawer = element("details", undefined, "social-drawer");
    drawer.append(element("summary", "Room activity · " + updates.length), list, button("Mark activity as read", async () => {
      try {
        const { seenAt } = await request("./api/threads", { method: "POST", body: JSON.stringify({ through: threads.checkedAt }) });
        threads.seenAt = Math.max(seenAt, threads.seenAt);
        refreshRoomMenu();
        roomsMenu();
      } catch {
        accountStatus("Could not mark activity as read. Try again.");
      }
    }, "text-button"));
    contents.push(drawer);
  }
  const codeEntry = element("details", undefined, "social-drawer");
  codeEntry.append(element("summary", "Join with a code"), entryForm("Code from your invite", "e.g. 3CD1-7EA0-52F9-B304", 24, "Join room", code => {
    const normalized = code.toLowerCase().replace(/[\s-]/g, "");
    if (!roomCodePattern.test(normalized)) return accountStatus("Check the code on your invite and try again.");
    location.assign(inviteLink(normalized));
  }));
  contents.push(codeEntry);
  if (!account?.signedIn) contents.push(signInLink("rooms"));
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
  if (room.geometry || room.area === "montmartre") fields.push(["Where", room.geometry ? room.geometry.label+" · "+room.geometry.radiusKm+" km" : areaLabels[room.area]]);
  for (const [label, value] of fields) {
    const line = element("div");
    line.append(element("dt", label), element("dd", value));
    details.append(line);
  }
  const winners = element("ul", undefined, "people");
  for (const winner of [...room.winners].reverse()) {
    const row = element("li", undefined, "winner-record");
    const venue = venueFor(winner.place,room);
    if (venue?.photo !== undefined) row.append(photoOf(venue));
    const info = element("div");
    info.append(element("strong", venue?.name ?? "Group pick"));
    if (winner.time) info.append(element("small", dates.format(winner.time)));
    if (venue?.maps) info.append(...links(venue, [["maps", "Open in Google Maps"]], "text-button"));
    row.append(info);
    winners.append(row);
  }
  const contents = [details, ...(room.description ? [element("p",room.description)] : []), element("h3", "Previous winners"), winners.children.length ? winners : element("p", "No winner yet.")];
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
  const friends = (account?.friends ?? []).filter(friend => friend.accepted);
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
  }
  if (visibleDemoFriends().length) {
    const list = element("ul", undefined, "social-list");
    for (const {name} of visibleDemoFriends()) {
      const row = element("li");
      const joined = view.people.some(person => person.simulated && person.name === name);
      const add = button(joined ? "Joined" : "Add", async () => {
        add.disabled = true;
        if (await act({type:"add-demo", name})) inviteFriends();
        else add.disabled = false;
      }, "text-button");
      add.disabled = joined;
      row.append(element("span", name[0], "social-avatar"), element("strong", name, "social-copy"), add);
      list.append(row);
    }
    contents.push(element("h3", "Demo friends"), list);
  }
  contents.push(button("Share link", shareInvite, "secondary"));
  openSheet("Invite friends", contents, "invite-friends");
}

function inviteControls() {
  if(view.direct) return [button("Open room chat",openChat,"secondary")];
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
    if (!document.hidden) input.focus();
  });
  const outing = view.direct ? [button(view.phase==="lobby" ? "Plan an outing" : "See outing",()=>{sheet.close();if(view.phase==="lobby")editSettings();},"secondary")] : [];
  openSheet(view.title || "Room chat", [list, form, ...outing, button("Back to room", roomMenu, "text-button")], "messages");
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

async function loadGoogleCard(id) {
  if (loadingCard === id) return;
  loadingCard = id;
  try {
    const card = await request("./api/rooms/" + view.code + "?card=" + encodeURIComponent(id));
    if (loadingCard !== id || ![view.next,view.proposal].includes(id)) return;
    currentCard = card;
    render();
  } catch (error) {
    if (loadingCard === id && [view.next,view.proposal].includes(id)) {
      screen.replaceChildren(error.status === 429
        ? panel("Live search paused", [element("p", "Try sample places in a new room."), pageLink("Back to Blinder", "./")])
        : panel("Place unavailable", [button("Try again", () => loadGoogleCard(id))]));
    }
  } finally {
    if (loadingCard === id) loadingCard = null;
  }
}

function photoOf(place, className = "") {
  if (place.credits) {
    const media = element("div", undefined, "place-media");
    if (place.illustrative) {
      const options = {coffee:[15,17], brunch:[12,13,14,16], drinks:[18,19,20,21,22,23]};
      const tiles = options[view.outing] ?? [0,1,2,3,4,5,6,7,8,9,10];
      const index = Array.from(place.id).reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
      media.append(photoOf({photo:tiles[index % tiles.length]}, className),
        element("small", "Sample photo · For illustration only", "map-credit"));
    }
    if (place.image) {
      const img = element("img", undefined, className);
      img.src = place.image;
      img.alt = place.name;
      img.draggable = false;
      img.onerror = () => img.remove();
      media.append(img);
    }
    const credits = element("small", "Google Maps", "map-credit");
    for (const credit of place.credits) {
      if (!credit.name) continue;
      const link = element("a",credit.name);
      if (credit.url?.startsWith("https://")) { link.href=credit.url; link.target="_blank";link.rel="noopener noreferrer"; }
      credits.append(" · ",link);
    }
    media.append(credits);
    return media;
  }
  const photo = element("div", undefined, `photo ${className}`);
  const tile = place.photo % 12;
  if (place.photo >= 12) photo.classList.add("outing-photo");
  photo.style.setProperty("--x", `${(tile % 3) * 50}%`);
  photo.style.setProperty("--y", `${Math.floor(tile / 3) * 100 / 3}%`);
  photo.setAttribute("aria-hidden", "true");
  return photo;
}

function details(id) {
  const place = venueFor(id);
  const tags = element("div", undefined, "tags");
  tags.append(...[place.cuisine, place.vibe, place.price].filter(Boolean).map(tag => element("span", tag)));
  const related = links(place, [["menu", "Menu"], ["instagram", "Instagram"], ["website", "Website"],
    ["maps", "Open in Google Maps"], ["reviews", "Maps reviews"]]);
  openSheet(place.name, [
    photoOf(place), element("h2", place.dish), element("p", place.description),
    ...(place.address ? [element("p", place.address)] : []),
    tags, ...related, ...(place.credits ? [] : [element("p", place.address ? "Illustrative photo." : "Sample venue and illustrative photo.", "caption")]),
  ], "picks");
}

function cardOf(id) {
  const place = venueFor(id);
  const card = element("article", undefined, "card");
  const info = element("div", undefined, "card-info");
  const title = element("div");
  title.append(element("h2", place.name), element("p", place.dish));
  if (place.address && !place.credits) title.append(element("small", "Illustrative photo", "photo-note"));
  info.append(title, button("Details", () => details(id), "text-button details-button"));
  card.append(photoOf(place, "card-photo"), info);
  return card;
}

function swipeOptions(card) {
  const choices = element("div", undefined, "votes");
  const id = view.next;
  const choose = (choice) => act({ type: "vote", place: id, choice });
  const buttons = [["×", "Pass", "pass"], ["♥", "Like", "like"]];
  if (!view.instant) buttons.splice(1,0,["★","Favorite","favorite"]);
  else choices.classList.add("binary");
  for (const [symbol, label, choice] of buttons) {
    const choiceButton = button(label, () => choose(choice), `vote ${choice}`);
    const icon = element("span", symbol);
    icon.setAttribute("aria-hidden", "true");
    choiceButton.prepend(icon, " ");
    choices.append(choiceButton);
  }

  card.classList.add("draggable");
  let gesture;
  card.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest("button,a") || busy) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    card.setPointerCapture(event.pointerId);
  });
  card.addEventListener("pointermove", (event) => {
    if (gesture?.id !== event.pointerId) return;
    const x = event.clientX - gesture.x;
    if (Math.abs(x) > Math.abs(event.clientY - gesture.y)) {
      card.dataset.intent = Math.abs(x) > 25 ? (x > 0 ? "Like" : "Pass") : "";
      card.style.transform = `translateX(${Math.max(-60, Math.min(x, 60))}px) rotate(${x / 20}deg)`;
    }
  });
  const reset = () => {
    delete card.dataset.intent;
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
    item.append(element("span", person.name + (person.simulated ? " · Demo" : "")));
    if (administrative && !view.direct && person.id !== view.people[0].id) {
      const remove = button("Remove", () => {
        openSheet("Remove from room?", [
          element("p", person.name + " will leave this room. Your friends list stays the same."),
          button("Remove from room", async () => {
            if (await act({type:"remove-member",member:person.id})) sheet.close();
          }),
          button("Cancel", roomMenu, "secondary"),
        ]);
      }, "text-button");
      item.append(remove);
    }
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
  const options = [button("Room description",editDescription,"text-button"),feeds, peopleList(view.host), button("Rename room", renameRoom, "text-button")];
  if (view.geometry) options.unshift(element("p", [outingLabels[view.outing],view.geometry.label,view.geometry.radiusKm+" km"].join(" · ")));
  if (account?.signedIn && !view.linked && key) options.push(button("Save to my rooms", async () => {
    if (await act({ type: "link-account" })) {
      localStorage.removeItem(keyName(view.code));
      key = null;
      roomMenu();
      refreshAccount();
    }
  }, "secondary"));
  if (view.phase === "lobby") {
    if (view.host) options.push(button("Edit outing", editSettings, "text-button"));
    options.push(...inviteControls());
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
    const venue = venueFor(id);
    const open = button(venue.name, () => details(id));
    open.prepend(photoOf(venue));
    item.append(open);
    list.append(item);
  }
  openSheet("Other matches", [list], "picks");
}

function render() {
  refreshRoomMenu();
  screen.replaceChildren();
  if (!view) {
    screen.append(document.querySelector("#home").content.cloneNode(true));
    screen.querySelector("#nickname").value = account?.displayName || account?.handle || readGuestProfile().displayName;
    installButton.hidden = !installPrompt;
    const outing = screen.querySelector("#outing");
    for (const [value, label] of Object.entries(outingLabels)) outing.add(new Option(label, value));

    outing.addEventListener("change",refreshSourceNote);
    if (roomCode) {
      screen.querySelector("h1").textContent = "Join your friends.";
      screen.querySelector("#join-submit").textContent = "Join the room →";
      screen.querySelector("#outing-field").hidden = true;
      screen.querySelector("#area-field").hidden = true;
      screen.querySelector("#room-name-field").open = true;
      screen.querySelector("#room-name-field summary").hidden = true;
      screen.querySelector("#title-field").hidden = true;
      screen.querySelector("#nickname").placeholder = "Your name";
      screen.querySelector("#nickname").required = true;
      screen.querySelector("#try-demo").hidden = true;
      screen.querySelector(".form-fields").classList.add("joining");
    } else addDeckFields(screen.querySelector("#join-form"),screen.querySelector("#area-field"));
    screen.querySelector("#join-form").addEventListener("submit", join);
    screen.querySelector("#try-demo").addEventListener("click", () => {
      if (screen.querySelector(".area-picker")?.requireConfirmed()) startDemo();
    });
    return;
  }
  installButton.hidden = true;

  if (view.phase === "lobby") {
    const ready = view.people.length >= 2;
    const body = [];
    if (view.description) body.push(element("p", view.description, "invite-preview"));
    if (view.geometry) {
      const summary = element("div", undefined, "outing-summary");
      if (view.title !== outingLabels[view.outing] + " together") summary.append(element("strong", outingLabels[view.outing]));
      summary.append(element("p", view.geometry.label + " · " + view.geometry.radiusKm + " km"));
      if (view.host) summary.append(button("Edit", editSettings, "text-button"));
      body.push(summary);
    }
    body.push(peopleList(view.host));
    if (view.direct && !view.geometry) body.push(button("Choose an outing", editSettings));
    else if (view.host && ready) {
      const start = button("Start swiping", async () => {
        start.disabled = true;
        start.textContent = "Finding places…";
        if (!await act({type:"start"})) {
          start.disabled = false;
          start.textContent = "Start swiping";
        }
      });
      body.push(start);
    }
    if (!view.direct) {
      if (view.host) body.push(button("Invite friends", inviteFriends, ready ? "secondary" : "primary"));
      body.push(button("Share link", shareInvite, "secondary"));
    }
    if (!ready || !view.host) body.push(element("p", view.host ? "You can start when a friend joins." : "Waiting for the host to start.", "caption"));
    screen.append(panel(view.title || "Your room", body));
    return;
  }

  const cardId = view.phase === "swipe" ? view.next : view.proposal;
  if (typeof cardId === "string" && cardId.startsWith("google:") && currentCard?.id !== cardId) {
    screen.append(element("p", "Finding your next place…", "caption"));
    loadGoogleCard(cardId);
    return;
  }

  if (view.notice) screen.append(element("p", view.notice, "notice"));
  if (view.phase === "swipe" && view.next !== null) {
    const heading = element("div", undefined, "heading-row");
    heading.append(element("h1", (view.outing === "any" ? "Pick a place" : outingLabels[view.outing]) + (view.discovery === "demo" ? " · Demo" : "")), element("span", `${view.swiped + 1} / ${view.total}`, "counter"));
    const progress = element("div", undefined, "progress");
    progress.setAttribute("aria-hidden", "true");
    const fill = element("span");
    fill.style.width = `${(view.swiped + 1) * 100 / view.total}%`;
    progress.append(fill);
    const card = cardOf(view.next);
    screen.append(heading, progress, card, swipeOptions(card));
    if (view.favorite !== null) screen.append(element("p", `★ Your favorite is ${venueFor(view.favorite).name}`, "caption"));
    return;
  }

  if (view.phase === "swipe") {
    screen.append(panel(view.paused ? "You’re watching" : "Waiting for the group", [
      element("p", view.paused
        ? "You’ll see the group’s pick here. You can vote again next round."
        : "You’ll see a match as soon as everyone likes the same place."),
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
  heading.append(element("h1", view.phase === "done" ? "It’s a match!" : "Your group pick"));
  screen.append(heading, cardOf(view.proposal));
  const actions = element("section", undefined, "confirm-actions");
  if (view.phase === "done") {
    const winner = venueFor(view.proposal);
    if (winner.address) actions.append(element("p", winner.address));
    actions.append(...links(winner, [["directions", "Get directions in Google Maps"], ["booking", "Book a table"]]));
    if(demo?.settings.chat) actions.append(button("Back to chat",()=>demoConversation(demo.settings.chat),"secondary"));
    if (!demo && !view.instant) actions.append(button("Open room chat", openChat, "secondary"));
    if (!view.instant) actions.append(element("p", winner.address ? "Everyone who voted agreed." : "Everyone who voted agreed. This is a sample venue.", "caption"));
    if (view.host) actions.append(button("Start another round", restart, "text-button"));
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
  if (changed && next.instant) toast.hidden = true;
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
    if (!changed || !view.instant) tell(activity.text);
  }
}

async function join(event) {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const form = event.currentTarget;
  const submit = form.querySelector("#join-submit");
  submit.disabled = true;
  const data = new FormData(form);
  const name = data.get("name").trim() || "Host";
  const outing = data.get("outing");
  const area = "nearby";
  try {
    const { key: newKey, view: next } = await request(roomCode ? `./api/rooms/${roomCode}` : "./api/rooms", {
      method: "POST", body: JSON.stringify(roomCode ? { type: "join", name } : {
        name, outing, area, title: data.get("title").trim() || outingLabels[outing] + " together", geometry: form.geometry,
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
  const form=screen.querySelector("#join-form");
  const area=settings.area ?? demo?.room.area ?? "nearby";
  const room = createRound(host, outing, area);
  room.instant = true;
  room.discovery = "demo";
  room.geometry=settings.geometry ?? form?.geometry ?? initialArea;
  room.customPlaces=[];
  const deck=roomDeck(room);
  if(!deck.length){tell("No demo places here. Try central Athens or Montmartre.");return;}
  settings={...settings,geometry:room.geometry,customPlaces:room.customPlaces};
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
  const subject = action.type === "vote" && action.choice === "favorite" ? venueFor(action.place) : null;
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
    if(demo?.settings.chat && next.phase==="done" && view.phase!=="done") recordDemoWinner(demo.settings.chat,venueFor(next.proposal));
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
    const panel = ["friends", "rooms","profile"].find(name => url.searchParams.has(name));
    if(!previouslyLoaded && !panel && params.has("from") && !roomCode) addFriend();
    if (panel) {
      url.searchParams.delete(panel);
      history.replaceState(null, "", url);
      if (panel === "friends") friendsMenu();
      else if(panel==="profile") myProfile(); else roomsMenu();
    } else if (changed && sheet.open && sheetMode === "friends" && !sheetBody.querySelector("input")?.value) {
      friendsMenu();
    } else if ((changed || updated) && sheet.open && sheetMode === "rooms" && !sheetBody.querySelector("input")?.value) {
      roomsMenu();
    }
    const nicknameInput = screen.querySelector("#nickname");
    if (nicknameInput && !nicknameInput.value && account.handle) nicknameInput.value = account.displayName || account.handle;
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

document.querySelector("#nav-menu").onclick = () => openSheet("Menu", [friendsButton, roomsButton, button("My profile",myProfile,"secondary"),...(account?.signedIn?[button("Try demo friends",demoFriendsPanel,"text-button")]:[]),pageLink("Terms and privacy","./privacy.html","text-button")],"menu");
document.addEventListener("keydown", (event) => {
  if (loadingCard || !screen.querySelector(".vote") || sheet.open || view?.phase !== "swipe" || view.next === null || event.repeat) return;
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
if (!roomCode) request("./api/discovery").then(result => {
  liveDiscovery = result.live;
  testingPlaces = result.test;
  refreshSourceNote();
}).catch(() => {});
openSampleFromHash();
if (requested && !roomCode) tell("Check the invite link or ask the host to share it again.");
refresh();
refreshAccount();
setInterval(refresh, 1700);
setInterval(() => {
  if (account?.signedIn) refreshAccount();
}, 10000);
