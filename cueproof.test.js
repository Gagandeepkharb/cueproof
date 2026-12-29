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
test("comparison signs count as text",()=>{
  const issues=review("1\n00:00:01,000 --> 00:00:02,000\n2 < 3 and 5 > 4",{width:5}).issues;
  assert.deepEqual(issues.map(x=>x.code),["WIDTH"]);
  assert.match(issues[0].message,/^15 characters/);
});
for(const text of ["<i>Hello</i>","<v Ann>Hello</v>","<c.loud>Hello</c>","He<00:01.500>llo","He<00:00:01.500>llo"])
  test("ignores tags in "+text,()=>assert.deepEqual(codes(cue+text,{width:5}),[]));
test("tag beside a comparison",()=>assert.deepEqual(codes(cue+"2 < <i>3</i>",{width:5}),[]));

for (const text of ["x<y and z>w", "a<b && c>d", "x<y, z>0", "x<b and c>d", "2<x && y>3"]) {
  test("measures compact comparison: " + text, () => {
    const {issues} = review(cue + text, {width:5, speed:5});
    assert.deepEqual(issues.map(x => x.code), ["WIDTH", "SPEED"]);
    assert.equal(issues[0].message, text.length + " characters on one line (limit 5)");
    assert.equal(issues[1].message, text.length + ".0 characters/sec (limit 5)");
  });
}
for (const text of ['<font color="#fff">Hello</font>', "<B>Hello</B>", "<lang en>Hello</lang>", "<i.note>Hello</i>", "<v.reader Ann>Hello</v>"]) {
  test("keeps only visible text: " + text, () => {
    assert.deepEqual(codes(cue + text, {width:5}), []);
    assert.deepEqual(codes(cue + text, {width:4}), ["WIDTH"]);
  });
}
test("compact comparison inside markup", () => {
  assert.deepEqual(codes(cue + "<i>x<y and z>w</i>", {width:10}), ["WIDTH"]);
});

const {spawnSync}=require("node:child_process");
for(const flag of ["--help","-h"]) test("CLI "+flag,()=>{
  const r=spawnSync(process.execPath,[require.resolve("./cueproof.js"),flag],{encoding:"utf8"});
  assert.equal(r.status,0); assert.equal(r.stderr,"");
  assert.match(r.stdout,/Usage: node cueproof\.js file\.srt \[more\.vtt\]/);
  assert.match(r.stdout,/node cueproof\.js intro\.srt trailer\.vtt/);
  assert.match(r.stdout,/0\s+all files are clean/);
  assert.match(r.stdout,/1\s+findings were reported/);
  assert.match(r.stdout,/2\s+usage or file error/);
});
test("CLI no arguments exits 2",()=>{
  const r=spawnSync(process.execPath,[require.resolve("./cueproof.js")],{encoding:"utf8"});
  assert.equal(r.status,2); assert.match(r.stderr,/Usage:/);
});