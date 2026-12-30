// Dev-server only. Never include the setup form or its handlers in the public Worker.
import { athensArea } from "../dist/geography.js";
import { nearbyIds } from "./places.js";
import { RoundError } from "../dist/round.js";

const limit = 80;
export function placesTest(base) {
  let remaining = limit;
  let active;
  let message = "";
  let busy = false;

  function session(key) {
    return {
      key,
      reserve() {
        if (remaining <= 0) throw new RoundError("Test limit reached.", 429);
        remaining--;
        if (!remaining) active = undefined;
      },
      pause() {
        remaining = 0;
        active = undefined;
      },
    };
  }

  function setup() {
    const controls = active ? `
      <p>Use <strong>Create room</strong> and add Alex or Jo under Invite friends. Start swiping to search in your chosen area.</p>
      <a class="primary" href="/">Open Blinder</a>
      <form method="post" action="/places-test"><button class="secondary" name="disconnect" value="yes">Disconnect and forget key</button></form>
    ` : remaining ? `
      <p>Use a personal Google account. Accept the demo terms only if you agree. Stop if Google asks for a payment method or an upgrade.</p>
      <a class="secondary" href="https://console.cloud.google.com/google/maps-hosted/tos" target="_blank" rel="noopener noreferrer">Get a Maps Demo Key ↗</a>
      <form method="post" action="/places-test" autocomplete="off">
        <label for="key">Maps Demo Key</label>
        <input id="key" name="key" type="password" placeholder="Paste your unbilled demo key" autocomplete="off" required maxlength="256" spellcheck="false">
        <label class="check"><input type="checkbox" name="unbilled" value="yes" required>I’m using a Maps Demo Key with no billing account attached.</label>
        <button class="primary">Test Athens</button>
      </form>
      <small>Blinder can’t verify billing. This sends one search to Google. The local server keeps your key in memory until you disconnect or stop it.</small>
    ` : `<p>Google searches are paused. You can still try the sample places.</p><a class="primary" href="/">Open Blinder</a>`;
    return `<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Blinder · Test Google Places</title><link rel="stylesheet" href="/styles.css">
      <style>form{display:grid;gap:.8rem} .check{display:flex;align-items:start;gap:.6rem;font-weight:500} .check input{min-height:0;width:1.2rem;height:1.2rem;flex:none;margin:.1rem 0} .panel{margin-top:1rem} small{color:var(--muted)} [role=status]{color:var(--brand);font-weight:700}</style>
      <main class="app"><a href="/" class="wordmark"><span class="logo">b.</span> blinder</a>
      <section class="panel"><h1>Test Google Places</h1>
      <p>Real places, sample photos. Only on this Mac.</p>
      ${message ? '<p role="status">'+message+'</p>' : ''}
      ${controls}<small>${remaining} of ${limit} local requests left this session. Google’s daily limit also applies.</small></section></main></html>`;
  }

  async function handle(request) {
    const headers = { "Cache-Control":"no-store", "Content-Type":"text/html; charset=utf-8",
      "Content-Security-Policy":"default-src 'none'; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      "X-Content-Type-Options":"nosniff", "Referrer-Policy":"same-origin" };
    if (request.method === "GET") return new Response(setup(), {headers});
    if (request.method !== "POST" || request.headers.get("origin") !== base ||
        request.headers.get("content-type") !== "application/x-www-form-urlencoded" ||
        !/^\d{1,4}$/.test(request.headers.get("content-length") || "") || busy) {
      return new Response(null, {status:403});
    }
    busy = true;
    try {
      const data = await request.formData();
      if (data.get("disconnect") === "yes") {
        active = undefined;
        message = "Disconnected. The local server has forgotten your key.";
      } else if (!active && remaining) {
        const key = data.get("key")?.trim();
        if (data.get("unbilled") !== "yes" || !key || !/^[a-zA-Z0-9_-]{20,256}$/.test(key)) {
          message = "Check your Maps Demo Key and confirm that billing is off.";
        } else {
          const candidate = session(key);
          const ids = await nearbyIds(candidate, athensArea, "any");
          if (remaining) {
            active = candidate;
            message = "Connected. Google Maps found " + ids.length + " places for your Athens test.";
          }
        }
      }
    } catch (error) {
      message = error.status === 429 ? "The test limit has been reached." :
        "Couldn’t connect. Check your internet connection and your unbilled Demo Key. Leave billing off.";
    } finally { busy = false; }
    return new Response(null, {status:303,headers:{ Location:"/places-test", "Cache-Control":"no-store" }});
  }
  return { handle, get connection() { return active; } };
}
