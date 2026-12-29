const {test}=require("node:test");
const assert=require("node:assert/strict");
const {review,lineRange}=require("./cueproof");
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
test("jump to the reported timing row without selecting a line ending",()=>{
  const timing="00:03.000 --> 00:02.000";
  for(const eol of ["\n","\r\n","\r"]) {
    const source=["1","00:00.000 --> 00:02.000","Hi 🌱","","2",timing,"Bye"].join(eol);
    const {issues}=review(source);
    assert.deepEqual(issues.map(i=>[i.line,i.code]),[[6,"DURATION"]]);
    assert.equal(source.slice(...lineRange(source,issues[0].line)),timing);
  }
});
test("jump to the final line or empty source",()=>{
  assert.deepEqual(lineRange("one\ntwo",2),[4,7]);
  assert.deepEqual(lineRange("",1),[0,0]);
});
