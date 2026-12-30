import { mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const types = {
  "area-map.js":"text/javascript", "geography.js":"text/javascript", "demo-chats.js":"text/javascript", "profile.js":"text/javascript",
  "leaflet.js":"text/javascript", "leaflet.css":"text/css", "LICENSE-leaflet.txt":"text/plain",
  "privacy.html": "text/html; charset=utf-8",
  "index.html": "text/html; charset=utf-8",
  "app.js": "text/javascript; charset=utf-8",
  "round.js": "text/javascript; charset=utf-8",
  "venues.js": "text/javascript; charset=utf-8",
  "match.js": "text/javascript; charset=utf-8",
  "match.css": "text/css; charset=utf-8",
  "social-list.css": "text/css; charset=utf-8",
  "styles.css": "text/css; charset=utf-8",
  "sw.js": "text/javascript; charset=utf-8",
  "manifest.webmanifest": "application/manifest+json",
  "icon-192.png": "image/png",
  "icon-512.png": "image/png",
  "apple-touch-icon.png": "image/png",
  "venue-photos.jpg": "image/jpeg",
  "outing-photos.jpg": "image/jpeg",
};
const assets = {};
for (const [file, type] of Object.entries(types)) {
  const bytes = await readFile(new URL(`dist/${file}`, root));
  assets[`/${file}`] = [type, bytes.toString("base64")];
}

const geography = await readFile(new URL("dist/geography.js",root),"utf8");
const rules = (await readFile(new URL("dist/round.js", root), "utf8")).replace('import { venueCoordinates, inArea } from "./geography.js";', geography);
const places = (await readFile(new URL("worker/places.js", root), "utf8")).replace('import { RoundError } from "../dist/round.js";', "");
const profiles = await readFile(new URL("worker/profiles.js", root), "utf8");
const archive = await readFile(new URL("worker/archive.js", root), "utf8");
const worker = await readFile(new URL("worker/index.js", root), "utf8");
const profileImport = 'import { RoundError, roomCodePattern } from "../dist/round.js";';
const archiveImport = 'import { RoundError, ensurePreviousWinner, roomTitle } from "../dist/round.js";';
const workerImports = 'import { RoundError, applyAction, areaLabels, createRound, ensurePreviousWinner, member, outingLabels, recordActivity, roomCodePattern, roomTitle, tikTokPost, viewOf } from "../dist/round.js";\n'
  + 'import { accountOf, handleAccount, invitedName, prepareRoomInvites, validSavedPlace } from "./profiles.js";\n'
  + 'import { nearbyIds, googleCard } from "./places.js";\n'
  + 'import { validArea } from "../dist/geography.js";\n'
  + 'import { archiveStatements, handleArchive } from "./archive.js";';
if (!worker.startsWith(workerImports) || !profiles.startsWith(profileImport) || !archive.startsWith(archiveImport)) {
  throw new Error("Missing shared module imports in Worker source.");
}
const destination = new URL("dist/server/", root);
await mkdir(destination, { recursive: true });
await writeFile(new URL("index.js", destination),
  `${rules}\n${places}\n${profiles.slice(profileImport.length)}\n${archive.slice(archiveImport.length)}\n${worker.slice(workerImports.length)}\nexport default createWorker(${JSON.stringify(assets)});\n`);
