#!/usr/bin/env python3
"""pp.py <label> <quant> <bin dir> <prompt tokens approx> <flags...>: prompt reading speed, then 48 tokens of code"""
import sys,json,time,subprocess,urllib.request,glob,os
H=os.path.expanduser('~/qwen4-lap'); L,q,b,n,*fl=sys.argv[1:]; n=int(n)
m=glob.glob(f'{H}/models/{q}/*00001*')[0]; log=open(f'{H}/logs/pp-{L}.log','w')
s=subprocess.Popen([f'{H}/llama.cpp/{b}/bin/llama-server','-m',m,'--host','127.0.0.1','--port','8099','-np','1',*fl],stdout=log,stderr=log)
def call(p,k):
    d=json.dumps(dict(messages=[dict(role='user',content=p)],max_tokens=k,temperature=0,cache_prompt=False,chat_template_kwargs=dict(enable_thinking=False))).encode()
    return json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8099/v1/chat/completions',d,{'content-type':'application/json'}),timeout=1500))['timings']
try:
    t0=time.time()
    while 1:
        if s.poll() is not None or time.time()-t0>120: print(L,'FAILED TO START'); sys.exit(1)
        try: urllib.request.urlopen('http://127.0.0.1:8099/health',timeout=2); break
        except Exception: time.sleep(.5)
    call('Say hi.',8)
    src=open(f'{H}/live.py').read()+open(f'{H}/quality.py').read()+open(f'{H}/lap_tune.py').read(); src=(src*40)[:int(n*3.1)]
    t=call('Read this code:\n'+src+'\n\nWrite a Python function that parses an INI file into nested dicts.',48)
    T=max(int(open(x).read()) for x in glob.glob('/sys/class/thermal/thermal_zone*/temp'))/1000
    o=dict(label=L,quant=q,bin=b,flags=' '.join(fl),pn=t['prompt_n'],pp=round(t['prompt_per_second'],1),tg=round(t['predicted_per_second'],2),temp=T,ts=time.strftime('%F %T'))
    open(f'{H}/results/pp.jsonl','a').write(json.dumps(o)+'\n'); print(o,flush=True)
finally:
    s.terminate()
    try: s.wait(15)
    except Exception: s.kill()
