import { RoundError, ensurePreviousWinner, roomTitle } from "../dist/round.js";

export function archiveStatements(db, room, code, revision, state, created) {
  if (!room.members.some(person => person.accountId) && !room.removedAccounts?.length) return [];
  const guard = "r.code = ? AND r.revision = ? AND r.state = ?";
  return [
    db.prepare(`
      INSERT INTO room_archives (code, title, outing, area, creator, people, created_at, expires_at, updated_at, winners, activity, custom_places, description, geometry)
      SELECT r.code, coalesce(json_extract(r.state, '$.title'), ''),
             coalesce(json_extract(r.state, '$.outing'), 'any'), coalesce(json_extract(r.state, '$.area'), 'sample'),
             json_extract(r.state, '$.members[0].name'),
             (SELECT json_group_array(json_extract(p.value, '$.name')) FROM json_each(r.state, '$.members') p),
             ?, r.expires_at, ?,
             ?,
             coalesce(json_extract(r.state, '$.activity'), '[]'), coalesce(json_extract(r.state,'$.customPlaces'),'[]'), coalesce(json_extract(r.state,'$.description'),json_extract(r.state,'$.inviteMessage'),''), json_extract(r.state,'$.geometry')
      FROM rooms r WHERE ${guard}
      ON CONFLICT (code) DO UPDATE SET title = excluded.title, outing=excluded.outing, area=excluded.area, people = excluded.people, updated_at = excluded.updated_at,
        winners = excluded.winners, activity = excluded.activity, description=excluded.description, custom_places=excluded.custom_places, geometry=excluded.geometry
    `).bind(created, Date.now(), JSON.stringify(room.winners ?? []), code, revision, state),
    db.prepare(`
      INSERT INTO room_archive_members (code, account_id)
      SELECT r.code, json_extract(m.value, '$.accountId') FROM rooms r
      JOIN json_each(r.state, '$.members') m
      WHERE ${guard} AND json_extract(m.value, '$.accountId') IS NOT NULL
      ON CONFLICT DO NOTHING
    `).bind(code, revision, state),
    db.prepare(`
      INSERT INTO room_archive_messages (code, id, sender, text, time)
      SELECT r.code, json_extract(m.value, '$.id'), json_extract(m.value, '$.sender'),
             json_extract(m.value, '$.text'), json_extract(m.value, '$.time')
      FROM rooms r JOIN json_each(r.state, '$.messages') m WHERE ${guard}
      ON CONFLICT DO NOTHING
    `).bind(code, revision, state),
  ];
}

async function saveExistingRooms(db, id, lifetime) {
  const { results } = await db.prepare(`
    SELECT r.code, r.revision, r.state, r.expires_at FROM rooms r
    WHERE NOT EXISTS (SELECT 1 FROM room_archives a WHERE a.code = r.code)
    AND EXISTS (SELECT 1 FROM json_each(r.state, '$.members') m WHERE json_extract(m.value, '$.accountId') = ?)
    ORDER BY r.expires_at DESC LIMIT 10
  `).bind(id).all();
  for (const row of results) {
    const room = JSON.parse(row.state);
    ensurePreviousWinner(room);
    await db.batch(archiveStatements(db, room, row.code, row.revision, row.state, row.expires_at - lifetime));
  }
}

export async function handleArchive(request, db, id, { bodyOf, json, lifetime }) {
  if (!id) throw new RoundError("Sign in to see your saved rooms.", 401);
  const url = new URL(request.url);
  const code = url.searchParams.get("room");
  if (request.method === "POST") {
    const body = await bodyOf(request);
    if (code) {
      const title = roomTitle(body.title);
      const now = Date.now();
      const saved = await db.prepare(`
        UPDATE room_archives SET title = ?, updated_at = ?
        WHERE code = ? AND expires_at <= ? AND EXISTS (
          SELECT 1 FROM room_archive_members m WHERE m.code = room_archives.code AND m.account_id = ?
        )
      `).bind(title, now, code, now, id).run();
      if (!saved.meta.changes) throw new RoundError("Open the live room to rename it.", 404);
      return json({ title });
    }
    const { through } = body;
    if (!Number.isSafeInteger(through) || through < 0 || through > Date.now()) {
      throw new RoundError("Invalid notification time.", 400);
    }
    await db.prepare(`
      INSERT INTO notification_reads (account_id, seen_at) VALUES (?, ?)
      ON CONFLICT (account_id) DO UPDATE SET seen_at = max(seen_at, excluded.seen_at)
    `).bind(id, through).run();
    return json({ seenAt: through });
  }

  if (request.method !== "GET") throw new RoundError("Room not found.", 404);
  if (code) {
    const room = await db.prepare(`
      SELECT a.code, a.title, a.outing, a.area, a.creator, a.people, a.created_at AS created, a.expires_at AS expires, a.custom_places AS customPlaces, a.description, a.geometry, a.winners
      FROM room_archives a JOIN room_archive_members m ON a.code = m.code
      WHERE a.code = ? AND m.account_id = ?
    `).bind(code, id).first();
    if (!room) throw new RoundError("Room not found.", 404);
    const messages = await db.prepare(`
      SELECT sender, text, time FROM room_archive_messages WHERE code = ? ORDER BY id
    `).bind(code).all();
    return json({ ...room, geometry: JSON.parse(room.geometry), customPlaces: JSON.parse(room.customPlaces), people: JSON.parse(room.people), winners: JSON.parse(room.winners), messages: messages.results });
  }

  await saveExistingRooms(db, id, lifetime);
  const checkedAt = Date.now();
  const [threads, updates, seen] = await Promise.all([
    db.prepare(`
      SELECT a.code, a.title, a.outing, a.area, a.created_at AS created, a.expires_at AS expires,
             a.updated_at AS updated, json_extract(a.geometry,'$.label') AS areaLabel,
             (SELECT text FROM room_archive_messages WHERE code=a.code ORDER BY id DESC LIMIT 1) AS preview,
             (SELECT sender FROM room_archive_messages WHERE code=a.code ORDER BY id DESC LIMIT 1) AS lastSender,
             json_extract(a.winners, '$[#-1].place') AS winner
      FROM room_archives a JOIN room_archive_members m ON a.code = m.code
      WHERE m.account_id = ? ORDER BY a.updated_at DESC
    `).bind(id).all(),
    db.prepare(`
      SELECT a.code, a.title, json_extract(e.value, '$.text') AS text,
             json_extract(e.value, '$.time') AS time
      FROM room_archives a JOIN room_archive_members m ON a.code = m.code
      JOIN json_each(a.activity) e WHERE m.account_id = ? AND a.expires_at > ?
      ORDER BY time DESC LIMIT 50
    `).bind(id, checkedAt).all(),
    db.prepare("SELECT seen_at FROM notification_reads WHERE account_id = ?").bind(id).first(),
  ]);
  return json({ chats: threads.results, updates: updates.results, seenAt: seen?.seen_at ?? 0, checkedAt });
}
