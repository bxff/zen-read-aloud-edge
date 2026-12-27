const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const vm = require("node:vm");
const path = require("node:path");
const archive = path.join(__dirname, "../store/dist/read-aloud-companion-1.0.0.zip");
const read = name => execFileSync("python3", ["-c",
  "import sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))",archive,name],{encoding:"utf8"});
const source=read("reader.js");
assert.doesNotMatch(read("toolbar.js"),/Configure speech API/);
assert.doesNotMatch(source,/hostedToolbar/);
const before={data:"skip"}, chosen={data:"Orange"}, after={data:"and green"};
const range={startContainer:{nodeType:1},intersectsNode:n=>n===chosen};
const context={
  browser:{runtime:{onMessage:{addListener(){}}}},
  document:{documentElement:{lang:"en-US"},addEventListener(){},body:{},
    createTreeWalker(){const nodes=[before,chosen,after];return {nextNode:()=>nodes.shift()};}},
  window:{addEventListener(){}},readerText:{},Node:{TEXT_NODE:3},NodeFilter:{SHOW_TEXT:4}
};
vm.runInNewContext(source.replace("return {activate, close, start, prime};",
  "globalThis.testPoint=selectionPoint;globalThis.choose=chooseVoice;return {};"),context);
assert.equal(context.testPoint(range).node,chosen);
assert.equal(context.testPoint({...range,intersectsNode:()=>false}),null);
const text={nodeType:3};
assert.equal(context.testPoint({startContainer:text,startOffset:4}).offset,4);
const voices=["Guy","Aria"].map(name=>({provider:"Edge",lang:"en-US",name:"Microsoft "+name+" Online (Natural)"}));
assert.equal(context.choose(voices),voices[1]);
console.log("Built reader uses the selected element's first word, preserves text offsets and prefers Aria for US English.");
