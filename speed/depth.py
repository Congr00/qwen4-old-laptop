#!/usr/bin/env python3
"""depth.py <label> <quant> <bin dir> <depths,comma> <flags...>: one growing chat; at each depth read speed of the new part + 80 generated tokens"""
import sys,json,time,subprocess,urllib.request,glob,os
H=os.path.expanduser('~/qwen4-lap'); L,q,b,dep,*fl=sys.argv[1:]
m=glob.glob(f'{H}/models/{q}/*00001*')[0]; log=open(f'{H}/logs/depth-{L}.log','w')
s=subprocess.Popen([f'{H}/llama.cpp/{b}/bin/llama-server','-m',m,'--host','127.0.0.1','--port','8099','-np','1',*fl],stdout=log,stderr=log)
def post(u,d): return json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8099'+u,json.dumps(d).encode(),{'content-type':'application/json'}),timeout=3600))
try:
    while 1:
        if s.poll() is not None: print(L,'EXIT'); sys.exit(1)
        try: urllib.request.urlopen('http://127.0.0.1:8099/health',timeout=2); break
        except Exception: time.sleep(.5)
    src=''.join(open(f).read() for f in sorted(glob.glob(f'{H}/llama.cpp/src/llama-*.cpp')))[:400000]
    tok=post('/tokenize',dict(content=src))['tokens']; ask=post('/tokenize',dict(content='\n```\n<|im_end|>\n<|im_start|>user\nExplain in plain prose what the last function does, then write a unit test for it.<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n',parse_special=True))['tokens']
    ctx=post('/tokenize',dict(content='<|im_start|>user\nCode:\n```\n',parse_special=True))['tokens']; pos=0
    for d in map(int,dep.split(',')):
        k=d-len(ctx)-len(ask); ctx+=tok[pos:pos+k]+ask; pos+=k
        r=post('/completion',dict(prompt=ctx,n_predict=80,temperature=0,cache_prompt=True,return_tokens=True,ignore_eos=True)); t=r['timings']; ctx+=r['tokens']
        a=int(next(x.split()[1] for x in open('/proc/meminfo') if x.startswith('MemAvail')))//1024
        T=max(int(open(x).read()) for x in glob.glob('/sys/class/thermal/thermal_zone*/temp'))/1000
        o=dict(label=L,quant=q,bin=b,flags=' '.join(fl),depth=d,read=t['prompt_n'],pp=round(t['prompt_per_second'],1),tg=round(t['predicted_per_second'],2),acc=t.get('draft_n_accepted'),draft=t.get('draft_n'),temp=T,avail_MB=a,ts=time.strftime('%F %T'),text=r['content'])
        open(f'{H}/results/depth.jsonl','a').write(json.dumps(o)+'\n'); print({k:v for k,v in o.items() if k not in('flags','text')},flush=True)
finally:
    s.terminate()
    try: s.wait(15)
    except Exception: s.kill()
