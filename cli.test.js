const {test}=require("node:test");
const assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");

const cli=require.resolve("./cueproof.js");
const clean="00:01.000 --> 00:02.000\nHello\n";
const overlap="00:01.000 --> 00:03.000\nHello\n\n00:02.000 --> 00:04.000\nWorld\n";

// Write the fixtures to a temporary directory, removed when the test ends, and check them in one batch.
function run(t,fixtures,names) {
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),"cueproof-"));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  for(const [name,text] of Object.entries(fixtures)) fs.writeFileSync(path.join(cwd,name),text);
  const {status,stdout,stderr}=spawnSync(process.execPath,[cli,...names],{cwd,encoding:"utf8"});
  const reports=stdout.split("\n").filter(Boolean).map(row=>JSON.parse(row));
  return {status,stdout,stderr,reports};
}
// File, cue count and warning codes for each report.
const summary=reports=>reports.map(r=>[r.file,r.cues,r.issues.map(i=>i.code)]);

test("two clean files exit 0",t=>{
  const r=run(t,{"a.srt":clean,"b.vtt":"WEBVTT\n\n"+clean},["a.srt","b.vtt"]);
  assert.deepEqual(summary(r.reports),[["a.srt",1,[]],["b.vtt",1,[]]]);
  assert.equal(r.stderr,"");
  assert.equal(r.status,0);
});

for(const names of [["clean.srt","overlap.srt"],["overlap.srt","clean.srt"]])
  test("a warning exits 1: "+names.join(", "),t=>{
    const r=run(t,{"clean.srt":clean,"overlap.srt":overlap},names);
    const expected={"clean.srt":["clean.srt",1,[]],"overlap.srt":["overlap.srt",2,["OVERLAP"]]};
    assert.deepEqual(summary(r.reports),names.map(name=>expected[name]));
    assert.equal(r.stderr,"");
    assert.equal(r.status,1);
  });

// The missing file must win over the warning whichever comes first, and later files are still checked.
for(const names of [["missing.srt","overlap.srt"],["overlap.srt","missing.srt"]])
  test("a missing file exits 2 alongside a warning: "+names.join(", "),t=>{
    const r=run(t,{"overlap.srt":overlap},names);
    assert.deepEqual(summary(r.reports),[["overlap.srt",2,["OVERLAP"]]]);
    assert.match(r.stderr,/ENOENT.*missing\.srt/);
    assert.equal(r.status,2);
  });

// Findings report timing and counts only: caption text must never leak into the output.
test("caption text stays out of stdout, stderr and diagnostics",t=>{
  const phrase="zxqv-private-caption-phrase-that-must-not-leak-12345";
  const wide="1\n00:00:01,000 --> 00:00:10,000\n"+phrase+"\n";
  const r=run(t,{"unrelated-name.srt":wide},["unrelated-name.srt"]);
  assert.equal(r.status,1);
  assert.deepEqual(summary(r.reports),[["unrelated-name.srt",1,["WIDTH"]]]);
  assert.deepEqual(r.reports[0].issues,[{line:2,code:"WIDTH",message:phrase.length+" characters on one line (limit 42)"}]);
  assert.ok(!r.stdout.includes(phrase),"stdout must not contain caption text");
  assert.ok(!r.stderr.includes(phrase),"stderr must not contain caption text");
  assert.ok(!r.reports[0].issues[0].message.includes(phrase),"diagnostic must not contain caption text");
});

test("single dash reads clean UTF-8 captions from stdin and exits 0",()=>{
  const {status,stdout,stderr}=spawnSync(process.execPath,[cli,"-"],{input:"WEBVTT\n\n"+clean,encoding:"utf8"});
  const reports=stdout.split("\n").filter(Boolean).map(row=>JSON.parse(row));
  assert.equal(status,0);
  assert.equal(stderr,"");
  assert.deepEqual(summary(reports),[["-",1,[]]]);
});

test("single dash reports overlap from stdin and exits 1",()=>{
  const {status,stdout,stderr}=spawnSync(process.execPath,[cli,"-"],{input:overlap,encoding:"utf8"});
  const reports=stdout.split("\n").filter(Boolean).map(row=>JSON.parse(row));
  assert.equal(status,1);
  assert.equal(stderr,"");
  assert.deepEqual(summary(reports),[["-",2,["OVERLAP"]]]);
});

for(const names of [["-","clean.srt"],["clean.srt","-"]])
  test("mixing dash and file arguments exits 2 with usage: "+names.join(", "),t=>{
    const r=run(t,{"clean.srt":clean},names);
    assert.equal(r.status,2);
    assert.equal(r.stdout,"");
    assert.match(r.stderr,/Usage:/);
  });
