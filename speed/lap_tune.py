#!/usr/bin/env python3
"""lap_tune.py <label> <quant> [--bin build-cpu] [--reps 2] [--save-text] -- <llama-server flags>
Starts llama-server, runs fixed prompts, appends one JSON line per run to results/tune.jsonl, prints a summary."""
import signal; signal.signal(signal.SIGTERM,lambda *a:(_ for _ in ()).throw(SystemExit(1)))
import sys,json,time,subprocess,urllib.request,glob,os,threading,argparse
H=os.path.expanduser('~/qwen4-lap'); i=sys.argv.index('--'); flags=sys.argv[i+1:]
p=argparse.ArgumentParser(); p.add_argument('label'); p.add_argument('quant'); p.add_argument('--bin',default='build-cpu'); p.add_argument('--reps',type=int,default=2); p.add_argument('--n',type=int,default=200)
a=p.parse_args(sys.argv[1:i])
model=sorted(glob.glob(f'{H}/models/{a.quant}/*-00001-of-*.gguf'))[0]
LONG=''.join(open(f'{H}/llama.cpp/README.md').read())[:6000]
P={'prose':'Write a short essay (about 200 words) on why old laptops are still useful.',
   'code':'Write a Python function that parses an INI file into a nested dict without using configparser. Include comments and a small usage example.',
   'long':LONG+'\n\nSummarise the text above in five bullet points.'}
def rd(f):
    try: return open(f).read().strip()
    except OSError: return ''
def call(prompt,n):
    b=json.dumps({'messages':[{'role':'user','content':prompt}],'max_tokens':n,'temperature':0,'cache_prompt':False,'chat_template_kwargs':{'enable_thinking':False}}).encode()
    r=urllib.request.Request('http://127.0.0.1:8099/v1/chat/completions',b,{'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(r,timeout=1800))
def disk():
    for l in open('/proc/diskstats'):
        f=l.split()
        if f[2]=='nvme0n1': return int(f[5])*512
log=open(f'{H}/logs/srv-{a.label}.log','w')
t0=time.time(); s=subprocess.Popen([f'{H}/llama.cpp/{a.bin}/bin/llama-server','-m',model,'--host','127.0.0.1','--port','8099','-np','1',*flags],stdout=log,stderr=log)
try:
    while True:
        if s.poll() is not None: print(f'{a.label}: SERVER EXIT {s.returncode}'); sys.exit(1)
        if time.time()-t0>1500: print(f'{a.label}: LOAD TIMEOUT'); sys.exit(1)
        try:
            urllib.request.urlopen('http://127.0.0.1:8099/health',timeout=2); break
        except Exception: time.sleep(1)
    load=time.time()-t0; call('Say hi.',16)
    for rep in range(a.reps):
        for k,q in P.items():
            st={'f':[], 't':[], 'w':[]}; stop=[0]
            def mon():
                e0=int(rd('/sys/class/powercap/intel-rapl:0/energy_uj') or 0); t=time.time()
                while not stop[0]:
                    time.sleep(1); st['f'].append(sum(int(rd(x) or 0) for x in glob.glob('/sys/devices/system/cpu/cpu*/cpufreq/scaling_cur_freq'))/12e6)
                    st['t'].append(max(int(rd(x) or 0) for x in glob.glob('/sys/class/thermal/thermal_zone*/temp'))/1000)
            m=threading.Thread(target=mon,daemon=True); m.start(); d0=disk(); r=call(q,a.n); stop[0]=1; m.join()
            tm=r['timings']; txt=r['choices'][0]['message'].get('content') or ''
            o={'label':a.label,'quant':a.quant,'bin':a.bin,'flags':' '.join(flags),'prompt':k,'rep':rep,'tg':round(tm['predicted_per_second'],2),'pp':round(tm['prompt_per_second'],2),'n':tm['predicted_n'],'pn':tm['prompt_n'],
               'draft':tm.get('draft_n'),'acc':tm.get('draft_n_accepted'),'ghz':round(sum(st['f'])/max(1,len(st['f'])),2),'tmax':max(st['t'] or [0]),'disk_MB':round((disk()-d0)/1e6),'load':round(load),
               'rss':rd(f'/proc/{s.pid}/status').split('VmRSS:')[1].split('kB')[0].strip(),'ts':time.strftime('%F %T'),'text':txt}
            open(f'{H}/results/tune.jsonl','a').write(json.dumps(o)+'\n')
            print(f"{a.label:22} {k:5} tg {o['tg']:6} pp {o['pp']:6} n{o['n']} acc {o['acc']}/{o['draft']} {o['ghz']}GHz {o['tmax']:.0f}C disk {o['disk_MB']}MB",flush=True)
finally:
    s.terminate(); 
    try: s.wait(30)
    except Exception: s.kill()
