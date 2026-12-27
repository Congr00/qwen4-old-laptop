"""quality.py <quant> <part: qa|code1|code2>  auto-graded, greedy, thinking off, MX250 + MTP config"""
import sys,json,time,subprocess,urllib.request,glob,os,re,signal
signal.signal(signal.SIGTERM,lambda *a:(_ for _ in ()).throw(SystemExit(1)))
IDX=[int(i) for i in sys.argv[3].split(",")] if len(sys.argv)>3 else None; LIM=int(sys.argv[4]) if len(sys.argv)>4 else None
H=os.path.expanduser('~/qwen4-lap'); quant,part=sys.argv[1:3]
S=' Think briefly, then end with one line: ANSWER: <answer>'
QA=[('17*23+144/12?'+S,'403'),('A train leaves at 14:35 and arrives at 17:12. How many minutes is the trip?'+S,'157'),
('How many times does the letter r appear in "strawberry refrigerator"?'+S,str('strawberry refrigerator'.count('r'))),
('Anna is older than Ben. Ben is older than Cleo. Dan is younger than Cleo. Who is second youngest?'+S,'cleo'),
('What does this Python print? print(sum(x*x for x in range(10) if x%3==1))'+S,str(sum(x*x for x in range(10) if x%3==1))),
('W sklepie rower kosztuje 1200 zł. Najpierw obniżono cenę o 20%, potem podniesiono o 10%. Ile kosztuje teraz (sama liczba)?'+S,'1056'),
('Convert the hexadecimal number 0x2F7 to decimal.'+S,str(0x2F7)),
('What is the capital of Australia?'+S,'canberra')]
C1=[('merge_intervals(iv): merge overlapping or touching [start,end] lists, return them sorted','assert merge_intervals([[5,8],[1,3],[2,4],[8,9]])==[[1,4],[5,9]]\nassert merge_intervals([])==[]'),
('roman(n): convert an int 1..3999 to a Roman numeral string','assert [roman(x) for x in (4,9,40,1994,3999)]==["IV","IX","XL","MCMXCIV","MMMCMXCIX"]')]
C2=[('eval_expr(s): evaluate an arithmetic string with + - * / parentheses, unary minus and spaces, without eval/exec/ast; return a float','assert abs(eval_expr("2 + 3*(4-1)/ -3")-(-1))<1e-9\nassert abs(eval_expr("-(2+3)*2")+10)<1e-9\nassert abs(eval_expr("8/2/2")-2)<1e-9'),
('topo(deps): deps maps task -> list of prerequisites; return an order with prerequisites first, include tasks that appear only as prerequisites, raise ValueError on a cycle','o=topo({"a":["b","c"],"b":["c"]}); assert sorted(o)==["a","b","c"] and o.index("c")<o.index("b")<o.index("a")\ntry:\n topo({"x":["y"],"y":["x"]}); assert 0,"no error"\nexcept ValueError: pass')]
def call(q,n):
    b=json.dumps({'messages':[{'role':'user','content':q}],'max_tokens':n,'temperature':0,'cache_prompt':False,'chat_template_kwargs':{'enable_thinking':False}}).encode()
    return json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8099/v1/chat/completions',b,{'Content-Type':'application/json'}),timeout=300))
m=sorted(glob.glob(f'{H}/models/{quant}/*-00001-of-*.gguf'))[0]; log=open(f'{H}/logs/q-{quant}-{part}.log','w')
s=subprocess.Popen([f'{H}/llama.cpp/build-cuda/bin/llama-server','-m',m,'--host','127.0.0.1','--port','8099','-np','1',*'-c 4096 -t 6 -ngl 30 -ncmoe 99 -ub 64 -lm mmap --spec-type draft-mtp --spec-draft-n-max 1'.split()],stdout=log,stderr=log)
def save(name,ok,r):
    t=r['timings']; o=dict(quant=quant,part=part,task=name,ok=ok,n=t['predicted_n'],tg=round(t['predicted_per_second'],2),text=r['choices'][0]['message']['content'])
    open(f'{H}/results/quality.jsonl','a').write(json.dumps(o,ensure_ascii=False)+'\n'); print(f"{quant} {'OK  ' if ok else 'FAIL'} {name[:60]!r} n={o['n']} {o['tg']} t/s",flush=True)
try:
    for _ in range(120):
        if s.poll() is not None: sys.exit('server died')
        try: urllib.request.urlopen('http://127.0.0.1:8099/health',timeout=2); break
        except Exception: time.sleep(.5)
    if part=='qa':
        for q,a in (QA if IDX is None else [QA[i] for i in IDX]):
            r=call(q,LIM or 220); t=r['choices'][0]['message']['content']; x=re.findall(r'ANSWER:\s*(.+)',t); g=re.sub(r'[*,\s$]|\.0+$','',x[-1].lower()) if x else ''
            save(q.replace(S,''),bool(re.search(r'(?<!\d)'+re.escape(a)+r'(?!\d)',g)),r)
    else:
        for d,t in [y for i,y in enumerate(C1 if part=="code1" else C2) if IDX is None or i in IDX]:
            r=call(f'Write a Python function {d}. Reply with one Python code block only, no explanation.',LIM or 600); x=re.findall(r'```(?:python)?\n(.*?)```',r['choices'][0]['message']['content'],re.S)
            p=subprocess.run(['bwrap','--ro-bind','/usr','/usr','--symlink','usr/lib','/lib','--symlink','usr/lib64','/lib64','--symlink','usr/bin','/bin','--proc','/proc','--dev','/dev','--unshare-all','--die-with-parent','timeout','5','python3','-I','-c',(x[0] if x else 'raise SystemExit(9)')+'\n'+t],capture_output=True,text=True)
            save(d,p.returncode==0,r)
            if p.returncode: print('   ',(p.stderr.strip().splitlines() or ['no code / cut off'])[-1][:150])
finally:
    s.terminate()
    try: s.wait(15)
    except Exception: s.kill()
