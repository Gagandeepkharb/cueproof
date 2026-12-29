const {test}=require("node:test");
const assert=require("node:assert/strict");
const {review}=require("./cueproof");
const cue="00:01.000 --> 00:02.000\n";
const codes=(s,o)=>review(s,o).issues.map(x=>x.code);
for(const [name,text,expected] of [
  ["SRT with BOM","\uFEFF1\r\n00:00:01,000 --> 00:00:03,000\r\nHi",[]],
  ["VTT metadata","WEBVTT\n\nNOTE example\n\nA\n00:00.000 --> 00:01.000 align:start\n<i>Hi</i>",[]],
  ["invalid minute","61:01.000 --> 62:01.000\nx",["TIMING"]],
  ["reverse duration","00:02.000 --> 00:01.000\nx",["DURATION"]],
  ["multiple lines",cue+"one\ntwo\nthree",["LINES"]],
  ["long text",cue+"x".repeat(43),["WIDTH","SPEED"]],
  ["empty",cue,["EMPTY"]],
  ["boundary",cue+"a\n\n00:02.000 --> 00:03.000\nb",[]],
  ["nested overlap","00:00.000 --> 00:09.000\na\n\n"+cue+"b\n\n00:03.000 --> 00:04.000\nc",["OVERLAP","OVERLAP"]],
  ["order",cue+"a\n\n00:00.000 --> 00:01.000\nb",["ORDER"]]
]) test(name,()=>assert.deepEqual(codes(text),expected));
test("source lines",()=>assert.equal(review(cue+"a\n  \n\n2\n"+cue+"b").issues[0].line,6));
test("custom limits",()=>assert.deepEqual(codes(cue+"😀a",{width:1}),["WIDTH"]));
test("invalid limits",()=>assert.throws(()=>review("",{speed:0}),RangeError));

const {spawnSync}=require("node:child_process");
for(const flag of ["--help","-h"]) test("CLI "+flag,()=>{
  const r=spawnSync(process.execPath,["cueproof.js",flag],{encoding:"utf8"});
  assert.equal(r.status,0); assert.equal(r.stderr,"");
  assert.match(r.stdout,/Usage: node cueproof\.js file\.srt \[more\.vtt\]/);
  assert.match(r.stdout,/node cueproof\.js intro\.srt trailer\.vtt/);
  assert.match(r.stdout,/0\s+all files are clean/);
  assert.match(r.stdout,/1\s+findings were reported/);
  assert.match(r.stdout,/2\s+usage or file error/);
});
test("CLI no arguments exits 2",()=>{
  const r=spawnSync(process.execPath,["cueproof.js"],{encoding:"utf8"});
  assert.equal(r.status,2); assert.match(r.stderr,/Usage:/);
});
