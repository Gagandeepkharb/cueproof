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
test("unexpected timing text points at the timing row and skips only that cue",()=>{
  const bad="\uFEFFWEBVTT\r\n\r\nA\r\n00:01.000 --> 00:02.000 extra\r\nHello";
  const result=review(bad+"\r\n\r\n00:01.500 --> 00:03.000\r\nWorld");
  assert.equal(result.cues,1);
  assert.deepEqual(result.issues.map(({line,code})=>({line,code})),[{line:4,code:"TIMING"}]);
});
test("WebVTT settings also work in pasted cues without a header",()=>{
  for(const settings of [
    "align:start position:20%",
    "line:-1,end\tposition:0.25%,line-left size:100% vertical:rl",
    "region:top-row line:0%,center position:100%,line-right align:right"
  ]) assert.deepEqual(review("00:01.000 --> 00:02.000 "+settings+"\nHi"),{cues:1,issues:[]});
});
test("SRT coordinates need all four fields",()=>{
  const timing="1\n00:00:01,000 --> 00:00:02,000 ";
  const box="X1:100 X2:600 Y1:050 Y2:100";
  assert.deepEqual(review(timing+box+"\nHi"),{cues:1,issues:[]});
  for(const suffix of [box+" extra","X1:1 X2:2 Y1:3","X1:1 X2:2 Y1:3 Y1:4","X1:1 X2:2 Y1:3 Y2:bad"])
    assert.deepEqual(codes(timing+suffix+"\nHi"),["TIMING"],suffix);
});
test("trailing words and malformed cue settings are timing errors",()=>{
  for(const suffix of ["extra","align:start extra","algin:end","align:","align:start align:end",
    "size:120%","line:2,","position:20","position:2%,bad","vertical:up","region:a-->b"])
    assert.deepEqual(codes("00:01.000 --> 00:02.000 "+suffix+"\nHi"),["TIMING"],suffix);
});
