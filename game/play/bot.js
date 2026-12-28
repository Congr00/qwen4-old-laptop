// bot.js <game folder> <games> [last]: the simple bot of the stage 10 check, headless. It sees the whole map (the model does not). "last": keeps the shrine until it is hurt or the floor is empty of items.
const fs=require("fs"),vm=require("vm"),P=process.argv[2]+"/js/",NG=+process.argv[3]||300,LAST=process.argv[4]==="last";
const N=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==="measureText"?()=>({width:1}):N(),set:()=>true,apply:()=>N()});
const store={},w={addEventListener(){}};
const C={console,Math,JSON,Number,window:w,document:{getElementById:()=>({getContext:()=>N()}),addEventListener(){}},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v}},performance:{now:()=>0},requestAnimationFrame:()=>0,setTimeout:()=>0,Date,Image:class{}};
vm.createContext(C);for(const f of["rng","dungeon","light","monsters","items","draw","game"])vm.runInContext(fs.readFileSync(P+f+".js","utf8"),C,{filename:f});
const G=w.game;
const dist=(map,x,y)=>{const d=map.map(r=>[...r].map(()=>-1));d[y][x]=0;const q=[[x,y]];for(const[a,b]of q)for(const[i,j]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=a+i,Y=b+j;if(map[Y]&&map[Y][X]&&map[Y][X]!=="#"&&d[Y][X]<0){d[Y][X]=d[b][a]+1;q.push([X,Y])}}return d};
const by=(a,b)=>a[0]-b[0];let won=0,stuck=0,died={},king=0;
for(let i=1;i<=NG;i++){G.start(i*101);let s=G.state(),n=0;
 while(s.screen==="play"&&n++<1500){const q=s.player;let k;const adj=s.monsters.filter(m=>Math.abs(m.x-q.x)+Math.abs(m.y-q.y)===1);
  if(q.hp<=q.maxHp-8&&q.potions&&(q.hp<=8||!adj.length))k="p";else{let g=adj.sort((a,b)=>a.hp-b.hp)[0];
   if(!g){const d=dist(s.map,q.x,q.y);let it=s.items;if(LAST){const o=it.filter(t=>t.type!=="shrine");it=q.hp<=8||!o.length?it:o}
    let c=it.map(o=>[d[o.y][o.x],o]);if(!c.length)s.map.forEach((r,y)=>{const x=r.indexOf(">");if(x>=0)c.push([d[y][x],{x,y}])});if(!c.length)c=s.monsters.map(o=>[d[o.y][o.x],o]);g=c.sort(by)[0]?.[1]}
   if(!g)k=" ";else{const d=dist(s.map,g.x,g.y);k=[["d",1,0],["a",-1,0],["s",0,1],["w",0,-1]].map(([k,x,y])=>[d[q.y+y][q.x+x],k]).filter(a=>a[0]>=0).sort(by)[0][1]}}
  G.press(k);s=G.state()}
 if(s.floor===5)king++;if(s.screen==="won")won++;else if(s.screen==="play")stuck++;else died[s.floor]=(died[s.floor]||0)+1}
console.log(JSON.stringify({game:process.argv[2],games:NG,last:LAST,won,pct:+(100*won/NG).toFixed(1),reachedFloor5:king,died,stuck}));
