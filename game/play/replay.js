// replay.js <game folder> <log.jsonl> <seed> -> JSON for the film: per answer the floor, turn, hp, wall flag and the squares walked; per floor the map and the answer that first saw each square
const fs=require("fs"),vm=require("vm"),P=process.argv[2]+"/js/",L=fs.readFileSync(process.argv[3],"utf8").trim().split("\n").map(JSON.parse);
const N=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==="measureText"?()=>({width:1}):N(),set:()=>true,apply:()=>N()});
const store={},w={addEventListener(){}};
const C={console,Math,JSON,Number,window:w,document:{getElementById:()=>({getContext:()=>N()}),addEventListener(){}},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v}},performance:{now:()=>0},requestAnimationFrame:()=>0,setTimeout:()=>0,Date,Image:class{}};
vm.createContext(C);for(const f of["rng","dungeon","light","monsters","items","draw","game"])vm.runInContext(fs.readFileSync(P+f+".js","utf8"),C,{filename:f});
const D={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]},seed=+process.argv[4];C.__s=seed;
// monsters move at random, so a game cannot be replayed by its keys: the squares come from the log, the maps from the seed
const F={},A=[],R=L.filter(r=>r.say);let wall=0,odd=0;
const floor=f=>{if(!F[f]){C.__f=f;const b=vm.runInContext("buildFloor(__s,__f)",C),map=(b.map||b.grid||b.tiles).map(r=>typeof r==="string"?r:r.join(""));F[f]={map,first:map.map(r=>[...r].map(()=>-1))}}return F[f]};
const look=(f,x,y,k)=>{const g=floor(f);C.__m=g.map;C.__x=x;C.__y=y;const v=vm.runInContext("computeVisibility(__m,__x,__y,6)",C);g.map.forEach((r,j)=>[...r].forEach((c,i)=>{if(+v[j][i]===1&&g.first[j][i]<0)g.first[j][i]=k}))};
R.forEach((r,k)=>{const n=R[k+1],f=r.floor,g=floor(f);let x=r.x,y=r.y;const p=[[f,x,y]];look(f,x,y,k);
 // a move into a monster is an attack and does not change the square: drop moves from the front until the end fits the next answer's square
 const mv=r.done.filter(m=>D[m]);const go=q=>{let a=r.x,b=r.y,o=[];for(const m of q){const X=a+D[m][0],Y=b+D[m][1];if(g.map[Y][X]==="#")return null;a=X;b=Y;o.push([f,a,b])}return o};
 let best=null;if(n&&n.floor===f){for(let bits=(1<<mv.length)-1;bits>=0;bits--){const o=go(mv.filter((_,i)=>bits>>i&1));if(!o)continue;const e=o.length?o[o.length-1]:[f,r.x,r.y];if(e[1]===n.x&&e[2]===n.y){best=o;break}}if(!best)odd++}else best=go(mv)||[];
 for(const q of best||[]){look(...q,k);p.push(q)}const b=/wall/.test(r.stop)?1:0;wall+=b;A.push({t:r.turn,h:r.hp,w:b,p,s:r.say})});
console.error(JSON.stringify({file:process.argv[3],answers:A.length,wall,odd,floors:Object.keys(F),onFloor:R.every(r=>F[r.floor].map[r.y][r.x]!=="#")}));console.log(JSON.stringify({F,A}));
