import { venueCoordinates, inArea } from "./geography.js";
export const roomCodePattern = /^(?:[a-f0-9]{12}|[a-f0-9]{16})$/;
export const outingLabels = { any: "Anything", coffee: "Coffee", brunch: "Brunch", lunch: "Lunch", dinner: "Dinner", drinks: "Drinks" };
export const areaLabels = { sample: "Sample venues", montmartre: "Montmartre, Paris" };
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
export const deckFor = (outing, area) => (area === "montmartre" ? montmartreDecks : sampleDecks)[outing ?? "any"];
export function roomDeck(round) {
  const builtIn = deckFor(round.outing, round.area);
  const local = round.geometry ? builtIn.filter(id => inArea(round.geometry, venueCoordinates[id])) : builtIn;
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
  for (const person of round.members) person.agreed = false;
  round.proposal = round.shortlist[0] ?? null;
  round.phase = round.proposal === null ? "empty" : "confirm";
  if (round.phase === "confirm") recordActivity(round, "A group pick is ready to confirm.");
}

function settle(round) {
  const active = voters(round);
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

export function applyAction(round, person, action) {
  const host = person.id === round.host || round.direct;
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
    if (action.place !== next || !["like", "pass", "favorite"].includes(action.choice)) {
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
    case "start":
      if (round.phase !== "lobby" || round.members.length < 2) {
        throw new RoundError("Invite at least one friend to start.");
      }
      round.order = shuffle(roomDeck(round)).slice(0, 12);
      if (!round.order.length) throw new RoundError("No places in this area. Add a place or widen the radius.");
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
      round.phase = "swipe";
      round.proposal = null;
      round.shortlist = [];
      round.notice = "";
      for (const voter of round.members) voter.agreed = false;
      break;
    case "restart":
      if (!["done", "empty"].includes(round.phase)) throw new RoundError("This round is still open.");
      Object.assign(round, createRound(round.members[0], round.outing, round.area), {
        members: round.members.map(({ id, name, tokenHash, accountId }) => member(id, name, tokenHash, accountId)),
        title: round.title ?? "",
        activity: round.activity ?? [],
        messages: round.messages ?? [],
        winners: round.winners ?? [],
      });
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
    geometry: round.geometry, customPlaces: round.customPlaces ?? [],
    people: round.members.map(({ id, name, paused }) => ({ id, name, paused })),
    active: active.length,
    swiped: Object.keys(person.votes).length, total: round.order.length,
    next: round.phase === "swipe" && !person.paused
      ? round.order.find((id) => !Object.hasOwn(person.votes, id)) ?? null : null,
    favorite: person.favorite, agreed: person.agreed, proposal: round.proposal,
    matches: round.shortlist.slice(0, 3), notice: round.notice,
    canExtend: !round.extended && available(round).length > 0,
    activity: round.activity ?? [],
    winners: round.winners ?? [],
    messages: (round.messages ?? []).map(({ memberId, ...message }) => ({ ...message, mine: memberId === person.id })),
  };
}
