#!/usr/bin/env node
// shot <out.png> [--js "code run in the page"] [--keys "Enter,ArrowRight,d"] [--wait ms]: opens /work/index.html, saves the canvas
const path=require("path"),{chromium}=require("/opt/tools/node_modules/playwright-core"),a=process.argv.slice(2),o=(n,d)=>{const i=a.indexOf(n);return i<0?d:a[i+1]};
if(!a.length||a[0].startsWith("-")){console.log('usage: shot out.png [--js "game.start(3)"] [--keys "ArrowRight,ArrowRight"] [--wait 300]');process.exit(2)}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||"/usr/bin/chromium",args:["--no-sandbox"]}),p=await b.newPage({viewport:{width:800,height:600}}),e=[];p.on("pageerror",x=>e.push(String(x)));p.on("console",m=>e.push(m.type()+": "+m.text()));
await p.goto("file://"+path.resolve(process.env.GAME_DIR||"/work","index.html"));await p.waitForTimeout(200);if(o("--js"))await p.evaluate(o("--js"));for(const k of(o("--keys","")||"").split(",").filter(Boolean))await p.keyboard.press(k);await p.waitForTimeout(Number(o("--wait",300)));
await p.locator("#game").screenshot({path:a[0]});await b.close();console.log("saved "+a[0]+(e.length?"\npage messages:\n"+e.slice(0,15).join("\n"):", no page errors"))})().catch(e=>{console.error("shot failed: "+e.message.split("\n")[0]);process.exit(1)});
