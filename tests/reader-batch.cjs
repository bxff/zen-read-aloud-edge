const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../extension/reader.js"),"utf8");
// Exercise the actual controller through its port and toolbar, with a simple
// stand-in for the PDF range painter to inspect its block/offset arguments.
async function run({batchText, blocks, location=[0,0], firstOnly=false}) {
  const cmds=[], paints=[];
  let boundary, options;
  const port={postMessage:m=>{if(m.type==="speak")cmds.push(m);},disconnect(){},onMessage:{addListener:f=>boundary=f},onDisconnect:{addListener(){}}};
  const context={
    pdfView:{point:()=>null,model:()=>({blocks,location}),paint:(b,start,end)=>paints.push({block:b.id,text:b.text.slice(start,end)}),clear(){}},
    readerToolbar(o){options=o;return{setState(){},message(){},remove(){},setVoices(){}};},
    readerSpeed:{nearest:()=>1},
    readerText:{words:b=>[...b.text.matchAll(/\S+/gu)].map(w=>({start:w.index,end:w.index+w[0].length}))},
    browser:{runtime:{connect:()=>port},storage:{local:{get:async()=>({voice:"remote/test/aria"})}}},
    document:{documentElement:{lang:"en"},addEventListener(){}},
    window:{addEventListener(){}},navigator:{language:"en"},setTimeout:()=>0,clearTimeout(){},
    CSS:{highlights:new Map()}
  };
  vm.createContext(context);
  vm.runInContext(source+";globalThis.controller=readerController",context);
  await context.controller.start();
  boundary({kind:"voices",voices:[{id:"remote/test/aria",name:"Aria",lang:"en",local:false,batchText}]});
  let n=0;
  while(n<cmds.length){
    assert.ok(n<100,"no infinite request loop");
    const m=cmds[n++];
    assert.ok(m.text.length<=900);
    boundary({kind:"start",id:m.id});
    for(const word of m.text.matchAll(/\S+/gu)){
      boundary({kind:"boundary",id:m.id,offset:word.index,length:word[0].length,boundary:"word"});
      assert.equal(paints.at(-1).text,word[0],"highlight maps to the original text");
    }
    if(firstOnly)break;
    boundary({kind:"end",id:m.id});
  }
  const output={texts:cmds.map(m=>m.text),paints,n,options};
  context.controller.close();
  return output;
}
(async()=>{
  const blocks=["  Headline","A single cell"," ","Unicode 🐈 café","🧪 ".repeat(400),"Final words"].map((text,id)=>({text,id}));
  const normalize=t=>t.replace(/\s+/gu," ").trim();
  const before=await run({batchText:false,blocks});
  const after=await run({batchText:true,blocks});
  assert.equal(normalize(after.texts.join(" ")),normalize(blocks.map(b=>b.text).join(" ")));
  assert.deepEqual(after.paints,before.paints);
  assert.ok(after.n<before.n,"online native batching reduces requests");
  const seek=await run({batchText:true,blocks,location:[1,2]});
  assert.equal(seek.paints[0].block,1);
  assert.equal(seek.paints[0].text,"single");
  assert.equal(normalize(seek.texts.join(" ")),normalize(blocks[1].text.slice(2)+" "+blocks.slice(2).map(b=>b.text).join(" ")));
  console.log("Reader batching: same content and block highlights, Unicode, 900-unit limit, blank blocks, starting at a selected word.");
})().catch(e=>{console.error(e);process.exitCode=1;});
