import re,sys,json
d=sys.argv[1]; txt=open(d+'/server.log',errors='replace').read()
P=re.findall(r'prompt eval time =\s+([\d.]+) ms /\s+(\d+) tokens',txt); G=re.findall(r'(?<!prompt) eval time =\s+([\d.]+) ms /\s+(\d+) tokens',txt)
pm=sum(float(a) for a,_ in P)/1e3; pt=sum(int(b) for _,b in P); gm=sum(float(a) for a,_ in G)/1e3; gt=sum(int(b) for _,b in G)
n=max([0]+[int(x) for x in re.findall(r'n_tokens = (\d+)',txt)])
tools=[]
for l in open(d+'/stream.jsonl'):
    try:j=json.loads(l)
    except: continue
    if j.get('type')=='assistant':
        for c in j['message']['content']:
            if c['type']=='tool_use': tools.append(c['name']+':'+str(c['input'].get('command') or c['input'].get('file_path'))[:50])
S=[l.split() for l in open(d+'/sys.log')]
print(f"req {len(G)} | read {pt} tok {pm:.0f}s {pt/max(pm,1):.1f} t/s | write {gt} tok {gm:.0f}s {gt/max(gm,1):.2f} t/s | ctx max {n} | {int(S[-1][0])-int(S[0][0])}s, max {max(int(x[1]) for x in S)//1000}C, min RAM {min(int(x[2]) for x in S)//1024} MB, last GHz {float(S[-1][3]):.2f} | tools {len(tools)}, last {tools[-3:]}")
if len(sys.argv)>2:
    for (a,b),(c,e) in zip(P,G): print(f"  read {b:>6} @{int(b)/float(a)*1e3:5.1f}  write {e:>6} @{int(e)/float(c)*1e3:5.2f}")
