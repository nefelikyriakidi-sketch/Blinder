const names = ["Alex", "Jo"];
const titles = { Alex: "Paris with Alex", Jo: "You and Jo" };
const prefix = "blinder:demo-chat:v1:";
const inMemory = new Map();

function save(name, messages) {
  const recent = messages.slice(-100);
  inMemory.set(name, recent);
  try { localStorage.setItem(prefix + name, JSON.stringify(recent)); } catch {}
  return recent;
}

function read(name) {
  try {
    const stored = JSON.parse(localStorage.getItem(prefix + name));
    if (Array.isArray(stored)) return stored;
  } catch {}
  if (inMemory.has(name)) return inMemory.get(name);
  if (name === "Alex") {
    const yesterday = Date.now() - 86400000;
    return save(name, [
      { sender: "Alex", text: "Dinner near Abbesses after the walk?", time: yesterday },
      { sender: "You", mine: true, text: "Yes! I saved a crêperie we could try.", time: yesterday + 60000 },
      { sender: "Blinder", text: "You both chose Breizh Café Abbesses.", place: "Breizh Café Abbesses", time: yesterday + 300000 },
    ]);
  }
  return null;
}

export function demoChatList() {
  return names.map(name => {
    const messages = read(name);
    return { name, title: titles[name], updated: messages?.at(-1)?.time, exists: messages !== null,
      preview: messages?.at(-1)?.text || (messages ? "Say hello" : "Start a chat") };
  });
}

function reply(name, text, history, profileName) {
  const alex = name === "Alex";
  if (/\b(last time|last winner|last pick|where did we|where are we going)\b/i.test(text)) {
    const winner = history.findLast(message => message.place)?.place;
    return winner ? `Our last pick was ${winner}. Want to choose somewhere new?` : "We haven’t picked a place together yet. Shall we swipe?";
  }
  if (/\b(coffee|café|cafe|latte|brunch|breakfast)\b/i.test(text)) {
    return alex ? "Coffee sounds good. Somewhere near Abbesses with a table outside?" : "Yes please! I’d go for a flat white and a pastry. Shall we look at cafés?";
  }
  if (/\b(dinner|eat|food|lunch|pizza|sushi|crêpes|crepes|hungry)\b/i.test(text)) {
    return alex ? "I’m hungry too. I’m up for somewhere we can sit and talk. Let’s see what we both like." : "Count me in. I’ll try something new if we can walk there. Want to swipe?";
  }
  if (/\b(drinks?|bar|cocktails?|beer|wine)\b/i.test(text)) {
    return alex ? "Drinks work for me. I’d love a quiet bar. Shall we pick one?" : "Yes to drinks! A terrace sounds good to me.";
  }
  if (/\b(hello|hi|hey|bonjour)\b/i.test(text)) {
    const hello = profileName ? `Hey ${profileName}!` : "Hey!";
    return hello + (alex ? " What do you feel like doing in Paris today?" : " Are you thinking coffee, food or drinks?");
  }
  if (/\b(when|time|meet|where|walk|near|hotel)\b/i.test(text)) {
    return alex ? "I can meet near Abbesses. Is that an easy walk for you?" : "I’m still near the hotel. Let’s choose a spot and meet there.";
  }
  const suggestions = alex
    ? ["What sort of place do you have in mind?", "I’m happy to try a few places in the deck. Want to pick together?"]
    : ["I’m keen. What are you in the mood for?", "Let’s use the cards. I’ll star my favorite."];
  return suggestions[history.filter(message => message.mine).length % suggestions.length];
}

export function recordDemoWinner(name, place) {
  const venueName = typeof place === "string" ? place : place?.name;
  if (!names.includes(name) || !venueName) return;
  save(name, [...(read(name) || []), { sender: "Blinder", text: `You both chose ${venueName}.`, place: venueName, time: Date.now() }]);
}

export function openDemoChat(name, { openSheet, element, button, chatBubble, startOuting, profileName, back }) {
  if (!names.includes(name)) return;
  const messages = read(name) ?? save(name, []);
  const list = element("ol", undefined, "room-feed chat-feed");
  list.setAttribute("role", "log");
  list.setAttribute("aria-label", `Chat with ${name}`);
  for (const message of messages) list.append(chatBubble(message));
  const empty = element("li", `Send the first message to ${name}.`);
  if (!messages.length) list.append(empty);

  const form = element("form", undefined, "chat-form");
  const input = element("input");
  input.name = "message";
  input.maxLength = 300;
  input.required = true;
  input.autocomplete = "off";
  input.placeholder = `Message ${name}`;
  input.setAttribute("aria-label", input.placeholder);
  const send = element("button", "Send", "primary");
  send.type = "submit";
  form.append(input, send);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const history = read(name) || [];
    const own = { sender: "You", mine: true, text, time: Date.now() };
    const response = { sender: name, text: reply(name, text, history, profileName), time: own.time };
    save(name, [...history, own, response]);
    empty.remove();
    list.append(chatBubble(own), chatBubble(response));
    input.value = "";
    list.scrollTop = list.scrollHeight;
    input.focus();
  });

  openSheet(titles[name], [
    element("p", `Demo room · ${name}’s replies are simulated on this device.`, "caption"),
    list, form, button("Pick a place together", () => startOuting(name), "secondary"),
    button("Back to my friends", back, "text-button"),
  ], "demo-chat:" + name);
  list.scrollTop = list.scrollHeight;
}
