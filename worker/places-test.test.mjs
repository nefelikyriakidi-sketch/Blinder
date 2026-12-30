import test from "node:test";
import assert from "node:assert/strict";
import { placesTest } from "./places-test.mjs";
import { googleCard } from "./places.js";

const origin = "http://127.0.0.1:8134";
const endpoint = origin + "/places-test";
const key = "test-credential-only-00000";
const post = (values, from = origin) => {
  const body = new URLSearchParams(values).toString();
  return new Request(endpoint, {method: "POST", body, headers: {
    origin: from, "content-length": String(body.length), "content-type": "application/x-www-form-urlencoded",
  }});
};

test("local setup, stop and request ceiling", async t => {
  const local = placesTest(origin);
  const calls = t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.headers["X-Goog-Api-Key"], key);
    assert.ok(!url.includes(key));
    assert.equal(opts.redirect, "error");
    assert.doesNotMatch(opts.headers["X-Goog-FieldMask"], /photos|reviews/);
    if (url.endsWith("places:searchNearby")) {
      return Response.json({places:[{id:"abc",businessStatus:"OPERATIONAL"}]});
    }
    assert.ok(url.endsWith("/places/abc"));
    return Response.json({displayName:{text:"Cafe"},photos:[{name:"unused"}]});
  });
  const form = {key, unbilled:"yes"};
  assert.equal((await local.handle(post(form, "https://other.invalid"))).status,403);
  await local.handle(post({key}));
  assert.equal(calls.mock.callCount(),0);
  assert.equal(local.connection,undefined);
  await local.handle(post(form));
  assert.equal(calls.mock.callCount(),1);
  const page = await local.handle(new Request(endpoint));
  assert.equal(page.headers.get("cache-control"), "no-store");
  assert.ok(!(await page.text()).includes(key));
  const card = await googleCard(local.connection, "google:abc");
  assert.equal(card.illustrative,true);
  assert.ok(!JSON.stringify(card).includes(key));
  assert.equal(calls.mock.callCount(),2);
  await local.handle(post({disconnect:"yes"}));
  assert.equal(local.connection,undefined);
  await local.handle(post(form));
  const connection = local.connection;
  const results = await Promise.allSettled(Array.from({length:80}, () => googleCard(connection,"google:abc")));
  assert.equal(results.filter(r => r.status === "rejected" && r.reason.status === 429).length,3);
  assert.equal(calls.mock.callCount(),80);
  assert.equal(local.connection,undefined);
  await local.handle(post(form));
  assert.equal(calls.mock.callCount(),80);
});

test("Google quota or authentication failure never starts a live session", async t => {
  for (const status of [403,429]) {
    const local = placesTest(origin);
    const calls = t.mock.method(globalThis,"fetch",async () => new Response(null,{status}));
    await local.handle(post({key,unbilled:"yes"}));
    assert.equal(local.connection,undefined);
    if (status === 429) await local.handle(post({key,unbilled:"yes"}));
    assert.equal(calls.mock.callCount(),1);
    calls.mock.restore();
  }
});

test("the unbilled card includes match details without another call", async t => {
  const calls = t.mock.method(globalThis,"fetch",async (url,opts)=>{
    const fields = opts.headers["X-Goog-FieldMask"];
    assert.match(fields,/currentOpeningHours.openNow/);
    assert.doesNotMatch(fields,/photos|reviews/);
    return Response.json({displayName:{text:"Cafe"},rating:4.3,userRatingCount:123,
      priceLevel:"PRICE_LEVEL_MODERATE",currentOpeningHours:{openNow:false,weekdayDescriptions:["Monday closed"]},
      websiteUri:"https://example.com/",internationalPhoneNumber:"+30 210 123 4567"});
  });
  const result = await googleCard({key,reserve(){}}, "google:abc");
  assert.equal(calls.mock.callCount(),1);
  assert.equal(result.ratingCount,123);
  assert.equal(result.price,"Moderate");
  assert.equal(result.open,false);
  assert.equal(result.website,"https://example.com/");
  assert.deepEqual(result.hours,["Monday closed"]);
});
