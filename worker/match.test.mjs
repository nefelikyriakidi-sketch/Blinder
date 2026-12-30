import test from "node:test";
import assert from "node:assert/strict";
import { applyAction, createRound, member, tikTokPost, viewOf } from "../dist/round.js";
import { research, instagramHandle } from "../dist/match.js";
import { venues } from "../dist/venues.js";

test("verified restaurant links and safe fallback across branches", () => {
  for (const venue of venues.slice(30)) {
    const p = research(venue);
    assert.ok(instagramHandle(p.instagram));
    assert.ok(p.posts.every(post => post?.id));
  }
  assert.equal(instagramHandle("https://www.instagram.com/ateno.athens/?x=1"),"ateno.athens");
  assert.equal(instagramHandle("https://www.instagram.com/p/ad123"), null);
  assert.equal(instagramHandle("https://instagram.com.example.org/user"), null);
  const place = {id:"google:one",name:"Ateno",credits:[], website:venues[41].website};
  assert.equal(research(place).booking,undefined);
  assert.equal(research({...place,phone:"+30 210 3223223"}).instagram,"ateno.athens");
  assert.ok(research({...place,phone:"+30 210 3223223"}).booking);
  assert.ok(!research({...place,website:"https://example.org/"}).instagram);
});

test("post links are scoped to a match, validated and removable", () => {
  const host=member("a","Alex"), guest=member("b","Jo"), third=member("c","Nef");
  const room=createRound(host);
  room.members.push(guest,third);
  const url="https://www.tiktok.com/@creator/video/1234567890123456789";
  const add={type:"add-clip",place:37,url:url+"?trace=secret"};
  for (const input of ["https://tiktok.com.example.com/t/aaa123/","http://vm.tiktok.com/aaa123/","javascript:bad","https://vm.tiktok.com/../test"]) {
    assert.equal(tikTokPost(input),null);
  }
  assert.throws(()=>applyAction(room,guest,add));
  room.phase="done";room.proposal=37;
  applyAction(room,guest,add);
  assert.equal(viewOf(room,guest).clips[0].mine,true);
  assert.equal(viewOf(room,host).clips[0].url,url);
  assert.equal(viewOf(room,host).clips[0].by,undefined);
  assert.throws(()=>applyAction(room,guest,add));
  const remove={type:"remove-clip",place:37,url};
  assert.throws(()=>applyAction(room,third,remove));
  applyAction(room,host,remove);
  assert.equal(room.clips.length,0);
  for (const token of ["first1","second2","third3"]) applyAction(room,guest,{...add,url:"https://vm.tiktok.com/"+token});
  assert.throws(()=>applyAction(room,guest,add));
  applyAction(room,host,{type:"restart"});
  assert.equal(viewOf(room,guest).clips.length,0);
});
