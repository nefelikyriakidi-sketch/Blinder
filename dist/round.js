import { venueCoordinates, inArea } from "./geography.js";
export const roomCodePattern = /^(?:[a-f0-9]{12}|[a-f0-9]{16})$/;
// Keep only the public post path. Discard tracking and share parameters.
export function tikTokPost(input) {
  if (typeof input !== "string" || input.length > 2000) return null;
  const path = input.trim().split(/[?#]/)[0];
  const post = path.match(/^https:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.]{0,40})\/(video|photo)\/(\d{15,22})\/?$/i);
  if (post) return { url: "https://www.tiktok.com/@" + post[1] + "/" + post[2].toLowerCase() + "/" + post[3], id:post[3], handle:post[1] };
  const short = path.match(/^https:\/\/(?:(?:vm|vt)\.tiktok\.com\/|(?:www\.)?tiktok\.com\/t\/)[a-zA-Z0-9_-]{5,32}\/?$/);
  return short ? { url:path } : null;
}
export const outingLabels = { any: "Anything", coffee: "Coffee", brunch: "Brunch", lunch: "Lunch", dinner: "Dinner", drinks: "Drinks" };
export const areaLabels = { nearby: "Nearby", sample: "Sample venues", montmartre: "Montmartre, Paris" };
const sampleDecks = {
  any: [0, 1, 2, 18, 11, 3, 24, 4, 19, 5, 25, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 20, 21, 22, 23, 26, 27, 28, 29],
  coffee: [23, 21, 22, 18],
  brunch: [18, 19, 20, 21, 22, 23],
  lunch: [0, 1, 2, 4, 6, 7, 8, 10, 19, 20, 21, 23],
  dinner: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16],
  drinks: [11, 24, 25, 26, 27, 28, 29, 17],
};
const montmartreMeals = [30, 31, 32, 33, 34, 37, 38];
const montmartreDecks = {
  any: [30, 31, 32, 33, 34, 35, 36, 37, 38],
  coffee: [35, 36, 37, 38],
  brunch: [35, 36, 37],
  lunch: montmartreMeals,
  dinner: montmartreMeals,
  drinks: [30, 32, 37, 38],
};
export const deckFor = (outing, area) => (area === "montmartre" || area === "nearby" ? montmartreDecks : sampleDecks)[outing ?? "any"];
const athensDecks = {
  any: [39,40,41,42], brunch: [39,40], coffee: [39,40], lunch: [40,41,42], dinner: [40,41,42], drinks: [39,40],
};
export function roomDeck(round) {
  if (round.placeIds) return round.placeIds;
  const builtIn = [...deckFor(round.outing, round.area)];
  if (round.geometry && round.instant) builtIn.push(...athensDecks[round.outing]);
  const local = round.geometry ? builtIn.filter(id => inArea(round.geometry, venueCoordinates[id])) : builtIn;
  if (round.instant && round.geometry) return local;
  return [...local, ...(round.customPlaces ?? []).map(place => place.id)];
}
const available = (round) => roomDeck(round).filter((id) => !round.order.includes(id));

export class RoundError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

export function shuffle(ids) {
  const result = [...ids];
  for (let end = result.length - 1; end > 0; end--) {
    const random = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
    const pick = Math.floor(random * (end + 1));
    [result[end], result[pick]] = [result[pick], result[end]];
  }
  return result;
}

export function member(id, name, tokenHash, accountId) {
  return { id, name, tokenHash, accountId, paused: false, votes: {}, favorite: null, agreed: false };
}

export function createRound(host, outing = "any", area = "sample") {
  return {
    host: host.id, members: [host], title: "", outing, area, phase: "lobby", order: [],
    shortlist: [], rejected: [], proposal: null, notice: "", extended: false,
    messages: [], activity: [], winners: [],
  };
}

const voters = (round) => round.members.filter((person) => !person.paused);
const finished = (round, person) => round.order.every((id) => Object.hasOwn(person.votes, id));

function appendTo(list, item) {
  list.push({ id: (list.at(-1)?.id ?? 0) + 1, time: Date.now(), ...item });
  if (list.length > 50) list.shift();
}

export function recordActivity(round, text) {
  appendTo(round.activity ??= [], { text });
}

export function roomTitle(value) {
  const title = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!title || title.length > 48) throw new RoundError("Enter a room name up to 48 characters.", 400);
  return title;
}

export function ensurePreviousWinner(round) {
  if (round.phase !== "done" || round.winners?.length || round.proposal == null) return;
  const confirmed = round.activity?.findLast(entry => entry.text === "The group agreed on a place.");
  if (confirmed) {
    round.winners = [{ id: 1, time: confirmed.time, place: round.proposal,
      people: voters(round).map(person => person.name) }];
  }
}

function advanceProposal(round) {
  for (const person of round.members) person.agreed = Boolean(person.simulated);
  round.proposal = round.shortlist[0] ?? null;
  round.phase = round.proposal === null ? "empty" : "confirm";
  if (round.phase === "confirm") recordActivity(round, "A group pick is ready to confirm.");
}

function settle(round) {
  const active = voters(round);
  if (round.instant && round.phase === "swipe") {
    const match = round.order.find(id => active.every(person => person.votes[id] === "like"));
    if (match !== undefined) {
      round.proposal = match;
      round.phase = "done";
      appendTo(round.winners ??= [], {place: match, people: active.map(person => person.name)});
      recordActivity(round, "It’s a match!");
    } else if (active.every(person => finished(round, person))) {
      round.phase = "empty";
    }
    return;
  }
  if (round.phase === "confirm" && active.every((person) => person.agreed)) {
    round.phase = "done";
    appendTo(round.winners ??= [], { place: round.proposal, people: active.map(person => person.name) });
    recordActivity(round, "The group agreed on a place.");
  }
  if (round.phase !== "swipe" || !active.every((person) => finished(round, person))) return;

  const weight = (id) => active.filter((person) => person.favorite === id).length;
  round.shortlist = round.order
    .filter((id) => !round.rejected.includes(id) && active.every((person) => person.votes[id] === "like"))
    .sort((first, second) => weight(second) - weight(first));
  advanceProposal(round);
}

function simulateVotes(round) {
  for (const person of round.members.filter(member => member.simulated)) {
    round.order.forEach((id, index) => {
      person.votes[id] = index % 4 === (person.name === "Alex" ? 3 : 2) ? "pass" : "like";
    });
    person.favorite = round.order[person.name === "Alex" || round.order.length < 2 ? 0 : 1];
  }
}

export function applyAction(round, person, action, resolvedId) {
  const host = person.id === round.host || round.direct;
  if (action.type === "add-clip" || action.type === "remove-clip") {
    if (round.phase !== "done" || action.place !== round.proposal) throw new RoundError("Open the current match first.");
    const clip = tikTokPost(action.url);
    if (!clip) throw new RoundError("Paste a TikTok post link.",400);
    if (resolvedId) clip.id = resolvedId;
    const clips = round.clips ??= [];
    const existing = clips.find(item => item.url === clip.url || (clip.id && clip.id === item.id));
    if (action.type === "remove-clip") {
      if (!existing || !(host || existing.by === person.id)) throw new RoundError("Only the host or contributor can remove this.",403);
      round.clips = clips.filter(item => item !== existing);
    } else {
      if (existing) throw new RoundError("This TikTok is already here.");
      if (clips.length >= 3) throw new RoundError("This match already has three shared TikToks.");
      clips.unshift({...clip, by:person.id});
    }
    return;
  }
  if (action.type === "describe") {
    if (typeof action.text !== "string" || action.text.length > 180) throw new RoundError("Use up to 180 characters.",400);
    round.description = action.text.trim(); return;
  }
  if (action.type === "rename") {
    const title = roomTitle(action.title);
    if (round.title !== title) {
      round.title = title;
      recordActivity(round, `${person.name} renamed the room to ${title}.`);
    }
    return;
  }
  if (action.type === "message") {
    const text = typeof action.text === "string" ? action.text.trim() : "";
    if (!text || text.length > 300) throw new RoundError("Enter a message up to 300 characters.", 400);
    appendTo(round.messages ??= [], { text, sender: person.name, memberId: person.id });
    return;
  }
  if (action.type === "vote") {
    if (round.phase !== "swipe" || person.paused) throw new RoundError("Voting has closed.");
    const next = round.order.find((id) => !Object.hasOwn(person.votes, id));
    if ((round.instant && action.choice === "favorite") || next === undefined || action.place !== next || !["like", "pass", "favorite"].includes(action.choice)) {
      throw new RoundError("The card has changed. Try the current card.");
    }
    person.votes[next] = action.choice === "pass" ? "pass" : "like";
    if (action.choice === "favorite") person.favorite = next;
    settle(round);
    return;
  }
  if (action.type === "confirm") {
    if (round.phase !== "confirm" || person.paused || person.agreed || action.place !== round.proposal) {
      throw new RoundError("This pick is no longer open for your vote.");
    }
    if (action.choice === "agree") {
      person.agreed = true;
      settle(round);
    } else if (action.choice === "decline") {
      round.rejected.push(round.proposal);
      round.shortlist.shift();
      round.notice = "Someone changed their mind.";
      recordActivity(round, round.notice);
      advanceProposal(round);
    } else {
      throw new RoundError("Choose Agree or I changed my mind.", 400);
    }
    return;
  }
  if (!host) throw new RoundError("The host controls the round.", 403);
  switch (action.type) {
    case "add-demo": {
      if (round.direct || round.phase !== "lobby" || !["Alex","Jo"].includes(action.name)) throw new RoundError("Choose a demo friend in the group lobby.");
      if (round.members.some(m => m.simulated && m.name === action.name)) return;
      if (round.members.length >= 12) throw new RoundError("The room is full.");
      round.members.push({...member("demo-" + action.name,action.name),simulated:true});
      recordActivity(round,action.name + " joined as a demo friend.");
      break;
    }
    case "remove-member": {
      const target = round.members.find(m => m.id === action.member);
      if (round.direct || !target || target.id === round.host) throw new RoundError("Choose a participant in a group room.");
      round.members = round.members.filter(m => m.id !== target.id);
      if (target.accountId) (round.removedAccounts ??= []).push(target.accountId);
      if (target.tokenHash) (round.removedKeys ??= []).push(target.tokenHash);
      if (["swipe","confirm"].includes(round.phase) && voters(round).length < 2) {
        round.phase = "lobby"; round.order = []; round.rejected = []; round.shortlist = []; round.proposal = null; round.extended = false;
        for (const person of round.members) Object.assign(person,{votes:{},favorite:null,agreed:false,paused:false});
      } else settle(round);
      recordActivity(round,target.name + " was removed from the room.");
      break;
    }
    case "start":
      if (round.phase !== "lobby" || round.members.length < 2) {
        throw new RoundError("Invite at least one friend to start.");
      }
      round.order = shuffle(roomDeck(round)).slice(0, 12);
      if (!round.order.length) throw new RoundError("No places here. Widen the radius or change the outing.");
      simulateVotes(round);
      round.phase = "swipe";
      recordActivity(round, "Swiping is open.");
      break;
    case "pause": {
      if (!["swipe", "confirm"].includes(round.phase) || voters(round).length <= 2) {
        throw new RoundError("At least two people need to keep voting.");
      }
      const target = round.members.find((candidate) => candidate.id === action.member && candidate.id !== round.host);
      if (!target || target.paused) throw new RoundError("This person is already watching.");
      target.paused = true;
      round.notice = "A friend is watching this round.";
      settle(round);
      break;
    }
    case "extend":
      if (!["empty", "confirm"].includes(round.phase) || round.extended || !available(round).length) {
        throw new RoundError("All places in this deck have been shown.");
      }
      round.order.push(...shuffle(available(round)).slice(0, 6));
      round.extended = true;
      simulateVotes(round);
      round.phase = "swipe";
      round.proposal = null;
      round.shortlist = [];
      round.notice = "";
      for (const voter of round.members) voter.agreed = false;
      break;
    case "restart":
      if (!["done", "empty"].includes(round.phase)) throw new RoundError("This round is still open.");
      Object.assign(round, createRound(round.members[0], round.outing, round.area), {
        members: round.members.map(m => ({...member(m.id,m.name,m.tokenHash,m.accountId),simulated:m.simulated})),
        title: round.title ?? "",
        activity: round.activity ?? [],
        messages: round.messages ?? [],
        winners: round.winners ?? [],
      });
      delete round.placeIds;
      delete round.clips;
      recordActivity(round, "The host opened another round.");
      break;
    default:
      throw new RoundError("Unknown round action.", 400);
  }
}

export function viewOf(round, person, code, revision, expires) {
  const active = voters(round);
  return {
    code, revision, expires, phase: round.phase, host: round.host === person.id || Boolean(round.direct),
    outing: round.outing ?? "any", area: round.area ?? "sample",
    title: round.title ?? "",
    name: person.name, paused: person.paused, linked: Boolean(person.accountId),
    description: round.description ?? round.inviteMessage ?? "", direct: Boolean(round.direct),
    instant: Boolean(round.instant), discovery: round.discovery,
    geometry: round.geometry, customPlaces: round.customPlaces ?? [],
    people: round.members.map(({ id, name, paused, simulated }) => ({ id, name, paused, simulated: Boolean(simulated) })),
    active: active.length,
    swiped: Object.keys(person.votes).length, total: round.order.length,
    next: round.phase === "swipe" && !person.paused
      ? round.order.find((id) => !Object.hasOwn(person.votes, id)) ?? null : null,
    favorite: person.favorite, agreed: person.agreed, proposal: round.proposal,
    matches: round.shortlist.slice(0, 3), notice: round.notice,
    canExtend: !round.extended && available(round).length > 0,
    activity: round.activity ?? [],
    winners: round.winners ?? [],
    clips: (round.clips ?? []).map(({by,...clip}) => ({...clip, mine:by === person.id})),
    messages: (round.messages ?? []).map(({ memberId, ...message }) => ({ ...message, mine: memberId === person.id })),
  };
}
