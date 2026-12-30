import { RoundError, applyAction, areaLabels, createRound, ensurePreviousWinner, member, outingLabels, recordActivity, roomCodePattern, roomTitle, tikTokPost, viewOf } from "../dist/round.js";
import { accountOf, handleAccount, invitedName, prepareRoomInvites, validSavedPlace } from "./profiles.js";
import { nearbyIds, googleCard } from "./places.js";
import { validArea } from "../dist/geography.js";
import { archiveStatements, handleArchive } from "./archive.js";

const ROOM_LIFETIME = 24 * 60 * 60 * 1000;
const MAX_MEMBERS = 12;
const token = () => crypto.randomUUID().replaceAll("-", "");
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");

function json(value, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

function nickname(value) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 24) throw new RoundError("Enter a nickname up to 24 characters.", 400);
  return name;
}

async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return hex(new Uint8Array(digest));
}

async function makeMember(name, accountId) {
  const key = token();
  return { key, person: member(token().slice(0, 12), nickname(name), await hash(key), accountId || undefined) };
}

async function bodyOf(request) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) throw new RoundError("Open Blinder to vote.", 403);
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
    throw new RoundError("Send a JSON request.", 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RoundError("Send an action.", 400);
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > (new URL(request.url).pathname === "/api/account" ? 28000 : 8000)) {
      await reader.cancel();
      throw new RoundError("This request is too large.", 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const value = JSON.parse(text + decoder.decode());
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {
    // Return the same response for malformed and unsupported bodies.
  }
  throw new RoundError("Invalid action.", 400);
}

async function saveNewRoom(db, room, accountId, handles, now, expires, pair) {
  const serialized = JSON.stringify(room);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = hex(crypto.getRandomValues(new Uint8Array(8)));
    const reserve = db.prepare("INSERT INTO room_codes (code) VALUES (?)").bind(code);
    const insert = db.prepare("INSERT INTO rooms (code, expires_at, state) VALUES (?, ?, ?)")
      .bind(code, expires, serialized);
    const invites = await prepareRoomInvites(db, accountId, code, handles, now);
    const archive = archiveStatements(db, room, code, 0, serialized, now);
    try {
      await db.batch([reserve, insert, ...archive, ...invites, ...(pair ? [db.prepare("INSERT INTO direct_rooms(first_id,second_id,code) VALUES(?,?,?)").bind(...pair,code)] : [])]);
      return code;
    } catch (error) {
      if (pair) {
        const existing = await db.prepare("SELECT code FROM direct_rooms WHERE first_id=? AND second_id=?").bind(...pair).first();
        if (existing) return existing.code;
      }
      const reserved = await db.prepare("SELECT code FROM room_codes WHERE code = ?").bind(code).first();
      if (!reserved) throw error;
    }
  }
  throw new RoundError("Could not create a room. Try again.", 503);
}

async function handleApi(request, db, context, placesKey) {
  if (!db) throw new RoundError("Shared rooms are temporarily unavailable. You can still try the solo demo.", 503);
  const path = new URL(request.url).pathname;
  if (path === "/api/discovery") return json({ live: Boolean(placesKey), test: typeof placesKey === "object" && !!placesKey });
  if (path === "/api/account") return handleAccount(request, db, { bodyOf, hash, json });
  const accountId = accountOf(request);
  if (path === "/api/threads") return handleArchive(request, db, accountId, { bodyOf, json, lifetime: ROOM_LIFETIME });

  if (path === "/api/direct" && request.method === "POST") {
    if (!accountId) throw new RoundError("Sign in to chat.",401);
    const {handle} = await bodyOf(request);
    const other = await db.prepare("SELECT p.account_id AS id,p.handle,p.display_name AS name FROM profiles p JOIN friendships f ON f.first_id=min(?,p.account_id) AND f.second_id=max(?,p.account_id) WHERE f.accepted=1 AND p.handle=?").bind(accountId,accountId,String(handle)).first();
    if (!other) throw new RoundError("Choose an accepted friend.",403);
    const pair = [accountId,other.id].sort();
    const existing = await db.prepare("SELECT code FROM direct_rooms WHERE first_id=? AND second_id=?").bind(...pair).first();
    if (existing) return json(existing);
    const me = await db.prepare("SELECT handle,display_name AS name FROM profiles WHERE account_id=?").bind(accountId).first();
    const room = createRound((await makeMember(me.name || me.handle, accountId)).person,"any","montmartre");
    room.members.push((await makeMember(other.name || other.handle,other.id)).person);
    room.instant = true; room.direct = true; room.created = Date.now(); room.title = me.handle + " & " + other.handle;
    return json({code:await saveNewRoom(db,room,accountId,undefined,room.created,253402300799000,pair)});
  }
  if (path === "/api/rooms" && request.method === "POST") {
    const body = await bodyOf(request);
    const outing = body.outing ?? "any";
    if (typeof outing !== "string" || !Object.hasOwn(outingLabels, outing)) {
      throw new RoundError("Choose a supported outing.", 400);
    }
    const area = body.area ?? "sample";
    if (typeof area !== "string" || !Object.hasOwn(areaLabels, area)) {
      throw new RoundError("Choose a supported area.", 400);
    }
    if (area === "nearby" && !validArea(body.geometry)) throw new RoundError("Confirm the area first.", 400);
    const { key, person } = await makeMember(body.name, accountId);
    const room = createRound(person, outing, area);
    if (body.title) room.title = roomTitle(body.title);
    if (body.geometry !== undefined) {
      if (!validArea(body.geometry) || !["montmartre","nearby"].includes(area)) throw new RoundError("Choose a valid map area.",400);
      room.geometry = body.geometry;
    }
    room.instant = true;
    if (room.geometry) room.discovery = placesKey ? "google" : "demo";
    if (body.places !== undefined && !room.geometry) {
      if (!Array.isArray(body.places) || body.places.length > 12 || !body.places.every(validSavedPlace)) throw new RoundError("Choose up to 12 saved places.",400);
      room.customPlaces = body.places.map((p,i) => ({id:1000+i,name:p.name.trim(),address:p.address.trim()}));
    }
    const now = Date.now();
    const expires = now + ROOM_LIFETIME;
    const code = await saveNewRoom(db, room, accountId, body.invite, now, expires);
    context.waitUntil(db.prepare(`
      DELETE FROM rooms WHERE expires_at < ? AND (
        EXISTS (SELECT 1 FROM room_archives a WHERE a.code = rooms.code)
        OR NOT EXISTS (SELECT 1 FROM json_each(rooms.state, '$.members') m WHERE json_extract(m.value, '$.accountId') IS NOT NULL)
      )
    `).bind(now).run().catch(() => {}));
    return json({ ...(!accountId ? { key } : {}), view: viewOf(room, person, code, 0, expires) }, 201);
  }

  const prefix = "/api/rooms/";
  const code = path.startsWith(prefix) ? path.slice(prefix.length) : "";
  if (!roomCodePattern.test(code) || !["GET", "POST"].includes(request.method)) throw new RoundError("Room not found.", 404);
  const action = request.method === "POST" ? await bodyOf(request) : null;
  const directInvite = action?.type === "accept-invite";
  const joining = directInvite || action?.type === "join";
  const authorization = request.headers.get("Authorization") ?? "";
  const key = authorization.match(/^Bearer ([a-f0-9]{32})$/)?.[1];
  if (!joining && !key && !accountId) throw new RoundError("Join this room to continue.", 401);
  const tokenHash = key ? await hash(key) : null;

  let resolvedId;
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await db.prepare("SELECT revision, state, expires_at FROM rooms WHERE code = ? AND expires_at > ?")
      .bind(code, Date.now()).first();
    if (!row) throw new RoundError("This room is unavailable or has expired.", 404);
    const room = JSON.parse(row.state);
    ensurePreviousWinner(room);
    const roomView = (person, revision = row.revision) => viewOf(room, person, code, revision, row.expires_at);
    const previousActivity = room.activity?.at(-1)?.id;
    const previousPhase = room.phase;
    const removed = action?.type === "remove-member" && room.members.find(m => m.id === action.member);
    let person;
    let guestKey;
    if (joining) {
      const existing = accountId && room.members.find(candidate => candidate.accountId === accountId);
      if (existing) return json({ view: roomView(existing) });
      if ((tokenHash && room.removedKeys?.includes(tokenHash)) || (!directInvite && accountId && room.removedAccounts?.includes(accountId))) throw new RoundError("Ask the host for a new invitation.",403);
      if (room.direct) throw new RoundError("Private conversation.",403);
      if (room.phase !== "lobby") throw new RoundError("The round has already started.");
      if (room.members.length >= MAX_MEMBERS) throw new RoundError("This room is full.");
      const invite = await makeMember(directInvite ? await invitedName(db, accountId, code) : action.name, accountId);
      person = invite.person;
      if (!accountId) guestKey = invite.key;
      if (directInvite && room.removedAccounts) room.removedAccounts=room.removedAccounts.filter(id=>id!==accountId);
      room.members.push(person);
      recordActivity(room, `${person.name} joined the room.`);
    } else {
      const savedGuest = key && room.members.find(candidate => candidate.tokenHash === tokenHash
        && (!candidate.accountId || candidate.accountId === accountId));
      person = room.members.find(candidate => accountId && candidate.accountId === accountId) || savedGuest;
      if (!person) throw new RoundError("Join this room to continue.", 401);
      if (!action) {
        const card = new URL(request.url).searchParams.get("card");
        if (!card) return json({ view: roomView(person) });
        const current = roomView(person);
        if (!card.startsWith("google:") || (card !== current.next && card !== current.proposal)) {
          throw new RoundError("Open the current place in your room.", 403);
        }
        if (!placesKey) throw new RoundError("Google Places is paused. Start a new room with sample places.", 429);
        return json(await googleCard(placesKey, card));
      }
      if (action.type === "link-account") {
        if (!accountId || !key || person.tokenHash !== tokenHash || person.accountId
          || room.members.some(candidate => candidate.accountId === accountId)) {
          throw new RoundError("This participant can’t be linked.", 409);
        }
        person.accountId = accountId;
      } else {
        if (action.type === "settings") {
          if ((!room.direct && room.host !== person.id) || room.phase !== "lobby") throw new RoundError("The host can change the outing before voting.",403);
          if (!Object.hasOwn(outingLabels,action.outing) || !validArea(action.geometry) || !Array.isArray(action.places) || action.places.length>12 || !action.places.every(validSavedPlace)) throw new RoundError("Check the outing settings.",400);
          room.outing=action.outing;room.area="nearby";room.geometry=action.geometry;
          room.instant = true;
          room.discovery = placesKey ? "google" : "demo";
          delete room.placeIds;
          room.customPlaces ??= [];
          for(const p of action.places) if(!room.customPlaces.some(x=>x.name===p.name && x.address===p.address))
            room.customPlaces.push({id:1000+room.customPlaces.length,name:p.name,address:p.address});
        } else {
          if (action.type === "start" && room.direct && !room.geometry) throw new RoundError("Choose where to go first.",400);
          if (action.type === "start" && room.phase === "lobby" && room.members.length >= 2 && room.geometry
            && (person.id === room.host || room.direct) && (placesKey || room.instant)) {
            delete room.placeIds;
            room.discovery = "demo";
            if (placesKey) {
              try {
                room.placeIds = await nearbyIds(placesKey, room.geometry, room.outing);
                room.discovery = "google";
              } catch (error) {
                if (error.status !== 429 || typeof placesKey !== "object") throw error;
              }
            }
            room.instant = true;
          }
          if (action.type === "add-clip" && room.phase === "done" && room.proposal === action.place && !attempt && (room.clips?.length ?? 0) < 3) {
            const link = tikTokPost(action.url);
            if (link && !link.id) {
              // Only resolve one redirect from an allowlisted TikTok share path. Never follow it.
              try {
                const redirect = await fetch(link.url, {redirect:"manual",signal:AbortSignal.timeout(3500)});
                const target = tikTokPost(redirect.headers.get("location"));
                if (target?.id) {
                  action.url = target.handle ? target.url : link.url;
                  if (!target.handle) resolvedId = target.id;
                }
              } catch { /* The original share link can still open on TikTok. */ }
            }
          }
          applyAction(room, person, action, resolvedId);
        }
      }
    }

    const serialized = JSON.stringify(room);
    const nextRevision = row.revision + 1;
    const update = db.prepare("UPDATE rooms SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?")
      .bind(serialized, code, row.revision);
    const archiveNeeded = joining || previousPhase !== room.phase || ["rename", "describe", "settings", "link-account", "message"].includes(action?.type)
      || previousActivity !== room.activity?.at(-1)?.id;
    const archive = archiveNeeded ? archiveStatements(db, room, code, nextRevision, serialized, room.created ?? row.expires_at - ROOM_LIFETIME) : [];
    if (removed?.accountId) {
      for (const [table,column] of [["room_archive_members","account_id"],["room_invites","recipient_id"]]) {
        archive.push(db.prepare("DELETE FROM " + table + " WHERE code=? AND " + column + "=? AND EXISTS (SELECT 1 FROM rooms WHERE code=? AND revision=? AND state=?)")
          .bind(code,removed.accountId,code,nextRevision,serialized));
      }
    }
    const [saved] = archive.length ? await db.batch([update, ...archive]) : [await update.run()];
    if (saved.meta.changes) {
      return json({ ...(guestKey ? { key: guestKey } : {}), view: roomView(person, nextRevision) });
    }
  }

  throw new RoundError("The room is busy. Try again.", 409);
}

export function createWorker(assets) {
  const decoded = new Map();
  return {
    async fetch(request, env, context) {
      const { pathname } = new URL(request.url);
      if (pathname.startsWith("/api/")) {
        try {
          return await handleApi(request, env.DB, context, env.LOCAL_PLACES_DEMO ?? env.GOOGLE_PLACES_API_KEY);
        } catch (error) {
          if (error instanceof RoundError) return json({ error: error.message }, error.status);
          return json({ error: "Could not reach the room. Try again." }, 503);
        }
      }

      const path = pathname === "/" ? "/index.html" : pathname;
      const asset = Object.hasOwn(assets, path) ? assets[path] : null;
      if (!asset || !["GET", "HEAD"].includes(request.method)) {
        return new Response("Not found", { status: 404 });
      }
      const [type, bytes] = asset;
      if (request.method === "GET" && !decoded.has(path)) {
        const binary = atob(bytes);
        const buffer = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) buffer[index] = binary.charCodeAt(index);
        decoded.set(path, buffer);
      }
      return new Response(request.method === "HEAD" ? null : decoded.get(path), {
        headers: {
          "Content-Type": type,
          "Cache-Control": "public, max-age=0, must-revalidate",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "strict-origin-when-cross-origin",
        },
      });
    },
  };
}
