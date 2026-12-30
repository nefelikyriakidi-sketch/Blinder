import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { placesTest } from "./places-test.mjs";

await import("./build.mjs");
const { default: worker } = await import("../dist/server/index.js");
const database = new DatabaseSync(":memory:");
const migrations = new URL("../drizzle/", import.meta.url);
for (const file of (await readdir(migrations)).filter(name => name.endsWith(".sql")).sort()) {
  database.exec(await readFile(new URL(file, migrations), "utf8"));
}

const DB = {
  async batch(statements) {
    database.exec("BEGIN");
    try {
      const results = statements.map(statement => statement.execute());
      database.exec("COMMIT");
      return results;
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  },
  prepare(sql) {
    const statement = database.prepare(sql);
    return { bind: (...params) => {
      const execute = () => ({ meta: statement.run(...params) });
      return {
        first: () => statement.get(...params),
        all: () => ({ results: statement.all(...params) }),
        run: async () => execute(),
        execute,
      };
    } };
  },
};
const port = Number(process.argv[2] ?? 8093);
const base = `http://127.0.0.1:${port}`;
const test = placesTest(base);
createServer(async (incoming, outgoing) => {
  try {
    if (incoming.headers.host !== new URL(base).host || !incoming.url.startsWith("/") || incoming.url.startsWith("//")) {
      outgoing.writeHead(403).end();
      return;
    }
    const method = incoming.method;
    const options = { method, headers: incoming.headers };
    if (!["GET", "HEAD"].includes(method)) Object.assign(options, { body: incoming, duplex: "half" });
    const request = new Request(new URL(incoming.url, base), options);
    const url = new URL(request.url);
    if (url.origin !== base) return outgoing.writeHead(403).end();
    const response = url.pathname === "/places-test"
      ? await test.handle(request)
      : await worker.fetch(request, { DB, LOCAL_PLACES_DEMO: test.connection }, { waitUntil: () => {} });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end("Preview failed");
  }
}).listen(port, "127.0.0.1", () => console.log(`Blinder preview at ${base}`));
