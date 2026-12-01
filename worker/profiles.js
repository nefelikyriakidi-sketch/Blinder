import { RoundError, roomCodePattern } from "../dist/round.js";

export function accountOf(request) {
  const id = request.headers.get("oai-authenticated-user-id");
  return id && request.headers.get("oai-authenticated-user-email") ? id : null;
}

function handleOf(value) {
  const handle = typeof value === "string" ? value.trim().toLowerCase().replace(/^@/, "") : "";
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
    throw new RoundError("Use 3–20 letters, numbers or underscores for a username.", 400);
  }
  return handle;
}

const pairOf = (first, second) => [first, second].sort();
const profileOf = (db, id) => db.prepare("SELECT handle, display_name AS displayName, photo FROM profiles WHERE account_id = ?").bind(id).first();

export async function invitedName(db, id, code) {
  const profile = id && await db.prepare(`
    SELECT p.handle FROM room_invites i JOIN profiles p ON p.account_id = i.recipient_id
    JOIN friendships f ON f.first_id = min(i.sender_id, i.recipient_id)
      AND f.second_id = max(i.sender_id, i.recipient_id) AND f.accepted = 1
    WHERE i.code = ? AND i.recipient_id = ? AND i.dismissed = 0
  `).bind(code, id).first();
  if (!profile) throw new RoundError("This invitation is no longer available.", 404);
  return profile.handle;
}

export async function prepareRoomInvites(db, id, code, handles, now) {
  if (handles === undefined) return [];
  if (!id) throw new RoundError("Sign in to invite friends.", 401);
  if (!Array.isArray(handles) || handles.length > 11) throw new RoundError("Choose up to 11 friends.", 400);
  return Promise.all([...new Set(handles.map(handleOf))].map(async handle => {
    const other = await contact(db, id, handle);
    const [first, second] = pairOf(id, other);
    const accepted = await db.prepare("SELECT accepted FROM friendships WHERE first_id = ? AND second_id = ?")
      .bind(first, second).first();
    if (!accepted?.accepted) throw new RoundError(`@${handle} needs to accept your friend request first.`, 403);
    return inviteStatement(db, code, id, other, first, second, now);
  }));
}

async function accountView(db, id) {
  if (!id) return { signedIn: false };
  const profile = await profileOf(db, id);
  if (!profile) return { signedIn: true, handle: null };
  const [people, rooms] = await Promise.all([
    db.prepare(`
      SELECT p.handle, p.display_name AS displayName, p.photo, f.accepted, f.requester_id = ? AS sent
      FROM friendships f
      JOIN profiles p ON p.account_id = CASE WHEN f.first_id = ? THEN f.second_id ELSE f.first_id END
      WHERE f.first_id = ? OR f.second_id = ?
      ORDER BY p.handle
    `).bind(id, id, id, id).all(),
    db.prepare(`
      SELECT i.code, p.handle AS sender, i.created_at AS time, json_extract(r.state, '$.title') AS title,
             json_extract(r.state, '$.outing') AS outing,
             coalesce(json_extract(r.state, '$.description'),json_extract(r.state, '$.inviteMessage')) AS description,
             EXISTS (SELECT 1 FROM json_each(r.state, '$.members') m
                     WHERE json_extract(m.value, '$.accountId') = ?) AS joined
      FROM room_invites i
      JOIN profiles p ON p.account_id = i.sender_id
      JOIN rooms r ON r.code = i.code
      JOIN friendships f ON f.first_id = min(i.sender_id, i.recipient_id)
        AND f.second_id = max(i.sender_id, i.recipient_id) AND f.accepted = 1
      WHERE i.recipient_id = ? AND i.dismissed = 0 AND r.expires_at > ?
      AND (json_extract(r.state, '$.phase') = 'lobby' OR EXISTS (
        SELECT 1 FROM json_each(r.state, '$.members') m
        WHERE json_extract(m.value, '$.accountId') = ?))
      ORDER BY i.created_at DESC
      LIMIT 30
    `).bind(id, id, Date.now(), id).all(),
  ]);
  const places = await db.prepare("SELECT id,name,address FROM personal_places WHERE account_id=? ORDER BY name").bind(id).all();
  return { signedIn: true, ...profile, places: places.results, friends: people.results, invites: rooms.results };
}

async function setProfile(db, id, value) {
  const handle = handleOf(value);
  const result = await db.prepare(`
    INSERT INTO profiles (account_id, handle) VALUES (?, ?)
    ON CONFLICT DO NOTHING
  `).bind(id, handle).run();
  if (result.meta.changes) return;
  const profile = await profileOf(db, id);
  if (!profile || profile.handle !== handle) throw new RoundError("That username is already in use.");
}

async function contact(db, id, value) {
  const handle = handleOf(value);
  const found = await db.prepare("SELECT account_id FROM profiles WHERE handle = ?").bind(handle).first();
  if (!found || found.account_id === id) throw new RoundError("Enter your friend’s Blinder username.", 404);
  return found.account_id;
}

async function changeFriendship(db, id, other, type) {
  const [first, second] = pairOf(id, other);
  if (type === "add-friend") {
    await db.prepare(`
      INSERT INTO friendships (first_id, second_id, requester_id) VALUES (?, ?, ?)
      ON CONFLICT DO NOTHING
    `).bind(first, second, id).run();
  } else if (type === "accept-friend") {
    const result = await db.prepare(`
      UPDATE friendships SET accepted = 1
      WHERE first_id = ? AND second_id = ? AND requester_id = ? AND accepted = 0
    `).bind(first, second, other).run();
    if (!result.meta.changes) throw new RoundError("This request is no longer waiting.");
  } else {
    await db.prepare("DELETE FROM friendships WHERE first_id = ? AND second_id = ?")
      .bind(first, second).run();
  }
}

async function inviteFriend(db, request, id, other, code, hash) {
  if (typeof code !== "string" || !roomCodePattern.test(code)) throw new RoundError("Select an active room.", 400);
  const hostKey = request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{32})$/)?.[1];
  const row = await db.prepare("SELECT state FROM rooms WHERE code = ? AND expires_at > ?")
    .bind(code, Date.now()).first();
  const room = row ? JSON.parse(row.state) : null;
  const host = room?.members.find(person => person.id === room.host);
  if (!host || !(host.accountId === id || hostKey && host.tokenHash === await hash(hostKey))) {
    throw new RoundError("Only the host can send this invite.", 403);
  }
  if (room.direct) throw new RoundError("This conversation is private.",403);
  if (room.phase !== "lobby") throw new RoundError("Send invites while the room is in the lobby.");

  const [first, second] = pairOf(id, other);
  const accepted = await db.prepare(`
    SELECT accepted FROM friendships WHERE first_id = ? AND second_id = ?
  `).bind(first, second).first();
  if (!accepted?.accepted) throw new RoundError("Your friend needs to accept your request first.", 403);
  if (room.members.some(person => person.accountId === other)) return;
  await inviteStatement(db, code, id, other, first, second, Date.now()).run();
}

function inviteStatement(db, code, id, other, first, second, now) {
  return db.prepare(`
    INSERT INTO room_invites (code, recipient_id, sender_id, created_at)
    SELECT r.code, ?, ?, ? FROM rooms r
    JOIN friendships f ON f.first_id = ? AND f.second_id = ? AND f.accepted = 1
    WHERE r.code = ? AND r.expires_at > ? AND json_extract(r.state, '$.phase') = 'lobby'
    ON CONFLICT DO NOTHING
  `).bind(other, id, now, first, second, code, now);
}

export async function handleAccount(request, db, { bodyOf, hash, json }) {
  const id = accountOf(request);
  if (request.method === "GET") return json(await accountView(db, id));
  if (request.method !== "POST") throw new RoundError("Account action not found.", 404);
  if (!id) throw new RoundError("Sign in to use My friends.", 401);
  const action = await bodyOf(request);
  if (action.type === "profile") {
    await setProfile(db, id, action.handle);
  } else {
    if (!await profileOf(db, id)) throw new RoundError("Choose a Blinder username first.");
    if (["add-friend", "accept-friend", "remove-friend"].includes(action.type)) {
      await changeFriendship(db, id, await contact(db, id, action.handle), action.type);
    } else if (action.type === "appearance") {
      const {displayName,photo} = action;
      if (typeof displayName !== "string" || !displayName.trim() || displayName.length > 24 ||
        typeof photo !== "string" || photo.length > 24000 || (photo && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))) throw new RoundError("Check your name and photo.",400);
      await db.prepare("UPDATE profiles SET display_name=?,photo=? WHERE account_id=?").bind(displayName.trim(),photo,id).run();
    } else if (action.type === "save-place") {
      const p=action.place;
      if (!validSavedPlace(p)) throw new RoundError("Enter a place name and address.",400);
      await db.prepare("INSERT INTO personal_places(account_id,id,name,address) VALUES(?,?,?,?) ON CONFLICT(account_id,id) DO UPDATE SET name=excluded.name,address=excluded.address").bind(id,p.id,p.name.trim(),p.address.trim()).run();
    } else if (action.type === "remove-place") {
      await db.prepare("DELETE FROM personal_places WHERE account_id=? AND id=?").bind(id,String(action.id)).run();
    } else if (action.type === "invite") {
      await inviteFriend(db, request, id, await contact(db, id, action.handle), action.code, hash);
    } else if (action.type === "dismiss-invite") {
      await db.prepare("UPDATE room_invites SET dismissed = 1 WHERE code = ? AND recipient_id = ?")
        .bind(typeof action.code === "string" ? action.code : "", id).run();
    } else {
      throw new RoundError("Unknown account action.", 400);
    }
  }
  return json(await accountView(db, id));
}

export function validSavedPlace(p) {
  return typeof p?.name === "string" && p.name.trim().length > 0 && p.name.length <= 80 && typeof p.address === "string" && p.address.trim().length > 0 && p.address.length <= 160 && typeof p.id === "string" && /^[a-z0-9-]{1,48}$/i.test(p.id);
}
