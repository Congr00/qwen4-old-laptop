// play.js <seed> [maxTurns] [maxMinutes]: Qwen4 plays Hollow Keep (the game it wrote) through llama-server on :8081.
// It gets only what a player sees: the lit and remembered map, visible monsters and items, stats, messages. No path finding, no hidden data.
// It answers with a short remark and 1-6 moves; the moves stop early when something new happens. Log: runs/seed<N>.jsonl
const fs=require("fs"),vm=require("vm"),P=__dirname+"/game/js/";
const N=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==="measureText"?()=>({width:1}):N(),set:()=>true,apply:()=>N()});
const store={},w={addEventListener(){}};
const C={console,Math,JSON,Number,window:w,document:{getElementById:()=>({getContext:()=>N()}),addEventListener(){}},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v}},performance:{now:()=>0},requestAnimationFrame:()=>0,setTimeout:()=>0,Date,Image:class{}};
vm.createContext(C);for(const f of["rng","dungeon","light","monsters","items","draw","game"])vm.runInContext(fs.readFileSync(P+f+".js","utf8"),C,{filename:f});
const G=w.game,seed=+process.argv[2],MT=+(process.argv[3]||500),MM=+(process.argv[4]||60);
// THINK=1: the model thinks before each answer (the server sets the token budget) and the chat keeps the whole game instead of the last four answers. Log: runs/think<N>.jsonl
const THINK=process.env.THINK==='1',NAME=THINK?'think':'seed',chat=[];let bad=0;
const DIR={up:["ArrowUp",0,-1],down:["ArrowDown",0,1],left:["ArrowLeft",-1,0],right:["ArrowRight",1,0]};
// the improved game has healing shrines: they are named in the rules and drawn on the map
const SHR=/shrine/.test(fs.readFileSync(P+"items.js","utf8"));
const SYS=`You play Hollow Keep, a turn-based dungeon game. Goal: go down the stairs from floor 1 to floor 5 and kill the Slime King there. You die at 0 hp.

Map: @ you, # wall, . floor, > stairs down, blank = not seen yet, s slime, b bat, k skeleton, K Slime King, $ gold, ! potion, / sword${SHR?", + healing shrine":""}. Rows go down, columns go right.

Rules: each step is one turn, then every monster acts. Walking into a monster attacks it. A monster next to you (up, down, left, right) hits you. A potion heals 8 hp. A sword gives +2 attack. Walking onto an item picks it up.${SHR?" Walking onto a shrine heals you fully, once; floors 2, 3 and 4 have one each.":""} Slime 6 hp, hits for 2. Bat 3 hp, hits for 1, moves 2 steps. Skeleton 12 hp, hits for 3. Slime King 40 hp, hits for 5 and calls slimes at half health. Stairs appear on the map once you have seen them; explore toward the edges of the known map to find them.

Answer in JSON: "say": what you are doing and why, at most 12 words; "moves": 1 to 6 moves in order, from up, down, left, right, wait, potion.`;
const rel=(p,o)=>{const dx=o.x-p.x,dy=o.y-p.y,a=[];dx&&a.push(Math.abs(dx)+(dx>0?" right":" left"));dy&&a.push(Math.abs(dy)+(dy>0?" down":" up"));return a.join(", ")||"here"};
const vis=(s,o)=>s.visible[o.y][o.x]==="1";
let known={};
function view(s,note){const p=s.player,L={slime:"s",bat:"b",skeleton:"k",king:"K"},I={gold:"$",potion:"!",sword:"/",shrine:"+"};
 const g=s.map.map((r,y)=>[...r].map((c,x)=>s.seen[y][x]==="1"?c:" "));
 for(const i of s.items){const k=s.floor+":"+i.x+","+i.y;if(vis(s,i))known[k]=1;if(known[k])g[i.y][i.x]=I[i.type]}
 const M=s.monsters.filter(m=>vis(s,m));for(const m of M)g[m.y][m.x]=L[m.type];g[p.y][p.x]="@";
 const what=(x,y)=>{const m=M.find(m=>m.x===x&&m.y===y);if(m)return m.type;const c=g[y][x];return{"#":"wall",".":"floor",">":"stairs","$":"gold","!":"potion","/":"sword","+":"shrine"}[c]||"unknown"};
 const it=s.items.filter(i=>known[s.floor+":"+i.x+","+i.y]);let st=null;s.map.forEach((r,y)=>[...r].forEach((c,x)=>{if(c===">"&&s.seen[y][x]==="1")st={x,y}}));
 return `Floor ${s.floor} of 5. Turn ${s.turn}. HP ${p.hp}/${p.maxHp}, attack ${p.attack}, potions ${p.potions}, gold ${p.gold}.\n`+g.map(r=>r.join("")).join("\n")+
 `\nNext to you: up ${what(p.x,p.y-1)}, down ${what(p.x,p.y+1)}, left ${what(p.x-1,p.y)}, right ${what(p.x+1,p.y)}.\nMonsters in sight: ${M.map(m=>`${m.type} (${m.hp} hp) ${rel(p,m)}`).join("; ")||"none"}.\nItems: ${it.map(i=>`${i.type} ${rel(p,i)}`).join("; ")||"none known"}.\nStairs: ${st?rel(p,st):"not found yet"}.\n`+note}
const schema={type:"object",properties:{say:{type:"string",maxLength:110},moves:{type:"array",minItems:1,maxItems:6,items:{enum:["up","down","left","right","wait","potion"]}}},required:["say","moves"]};
(async()=>{fs.mkdirSync(__dirname+"/runs",{recursive:true});const out=__dirname+`/runs/${NAME}${seed}.jsonl`;fs.writeFileSync(out,"");const t0=Date.now();G.start(seed);let hist=[],asks=0,why="limit";
while(true){const s=G.state();if(s.screen!=="play"){why=s.screen;break}if(s.turn>=MT||(Date.now()-t0)/6e4>MM)break;
 const last=hist[hist.length-1];const note=THINK?(last?"Result of your last answer: "+last.replace(/^.*? \| moved/,"moved")+"\n":"")+"New messages: "+(s.log.slice(-3).join(" ")||"-"):(hist.length?"Your last answers:\n"+hist.slice(-4).join("\n")+"\n":"")+"New messages: "+(s.log.slice(-3).join(" ")||"-");const u=view(s,note),t1=Date.now();
 const r=await fetch("http://127.0.0.1:8081/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({messages:THINK?[{role:"system",content:SYS+"\n\nThis chat holds your whole game so far: every map you saw, every answer and its result. Use it."},...chat,{role:"user",content:u}]:[{role:"system",content:SYS},{role:"user",content:u}],temperature:.6,top_p:.95,max_tokens:THINK?1400:160,chat_template_kwargs:{enable_thinking:THINK},response_format:{type:"json_schema",json_schema:{name:"a",schema}}})}).then(r=>r.json());
 let a;const msg=r.choices?r.choices[0].message:{};try{a=JSON.parse(msg.content);bad=0}catch(e){a={say:"(unreadable answer)",moves:["wait"]};if(++bad>=4){why="unreadable: "+JSON.stringify(r).slice(0,300);break}}asks++;chat.push({role:"user",content:u},{role:"assistant",content:JSON.stringify(a)});
 const done=[];let stop="";for(const m of a.moves){const b=G.state(),nb=b.monsters.filter(x=>vis(b,x)).length;if(DIR[m]&&b.map[b.player.y+DIR[m][2]][b.player.x+DIR[m][1]]==="#"){stop=`blocked by a wall going ${m}`;break}
  G.press(m==="wait"?" ":m==="potion"?"p":DIR[m][0]);done.push(m);const n=G.state();if(n.turn===b.turn){stop=m+" did nothing";break}if(n.screen!=="play"||n.floor!==b.floor)break;
  if(n.player.hp<b.player.hp){stop="you were hit";break}if(n.monsters.filter(x=>vis(n,x)).length>nb){stop="a monster came into sight";break}}
 const e=G.state();hist.push(`- ${a.say} | moved: ${done.join(" ")||"nothing"}${stop?" | "+stop:""}`);
 fs.appendFileSync(out,JSON.stringify({ask:asks,turn:s.turn,floor:s.floor,hp:s.player.hp,x:s.player.x,y:s.player.y,say:a.say,planned:a.moves,done,stop,think:msg.reasoning_content,cached:r.timings&&r.timings.cache_n,sec:(Date.now()-t1)/1e3,tm:r.timings&&{pn:r.timings.prompt_n,pps:r.timings.prompt_per_second,gn:r.timings.predicted_n,gps:r.timings.predicted_per_second},view:asks<3?u:undefined})+"\n")}
const e=G.state(),R={seed,...(THINK?{think:true}:{}),end:why,floor:e.floor,turns:e.turn,hp:e.player.hp,gold:e.player.gold,asks,minutes:+((Date.now()-t0)/6e4).toFixed(1)};fs.appendFileSync(out,JSON.stringify({result:R})+"\n");fs.appendFileSync(__dirname+(THINK?"/results-think.jsonl":"/results.jsonl"),JSON.stringify(R)+"\n");console.log(JSON.stringify(R))})();
