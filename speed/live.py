#!/usr/bin/env python3
"""live.py <label> <quant> <bin> <n> '<conditions: name=shell cmd;; name=shell cmd>' -- <server flags>
One server, many conditions changed while it runs. One greedy code + prose answer per condition."""
import signal; signal.signal(signal.SIGTERM,lambda *a:(_ for _ in ()).throw(SystemExit(1)))
import sys,json,time,subprocess,urllib.request,glob,os,threading
H=os.path.expanduser('~/qwen4-lap'); label,quant,binn,n,conds=sys.argv[1:6]; flags=sys.argv[7:]; n=int(n)
model=sorted(glob.glob(f'{H}/models/{quant}/*-00001-of-*.gguf'))[0]
P={'prose':'Write a short essay (about 200 words) on why old laptops are still useful.',
   'code':'Write a Python function that parses an INI file into a nested dict without using configparser. Include comments and a small usage example.'}
def rd(f):
    try: return open(f).read().strip()
    except OSError: return '0'
def call(q,n):
    b=json.dumps({'messages':[{'role':'user','content':q}],'max_tokens':n,'temperature':0,'cache_prompt':False,'chat_template_kwargs':{'enable_thinking':False}}).encode()
    return json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8099/v1/chat/completions',b,{'Content-Type':'application/json'}),timeout=600))
log=open(f'{H}/logs/live-{label}.log','w'); t0=time.time()
s=subprocess.Popen([f'{H}/llama.cpp/{binn}/bin/llama-server','-m',model,'--host','127.0.0.1','--port','8099','-np','1',*flags],stdout=log,stderr=log)
try:
    while True:
        if s.poll() is not None: print(label,'SERVER EXIT',s.returncode); sys.exit(1)
        if time.time()-t0>240: print(label,'LOAD TIMEOUT'); sys.exit(1)
        try: urllib.request.urlopen('http://127.0.0.1:8099/health',timeout=2); break
        except Exception: time.sleep(.5)
    ld=time.time()-t0; call('Say hi.',24); print(f'[{label}] load {ld:.0f}s',flush=True)
    for c in conds.split(';;'):
        name,_,cmd=c.strip().partition('=')
        if cmd: subprocess.run(cmd,shell=True,env={**os.environ,'SRV':str(s.pid)},stdout=subprocess.DEVNULL)
        time.sleep(1); out=[]
        for k,q in P.items():
            st=[]; stop=[0]
            def mon():
                while not stop[0]:
                    time.sleep(.5); st.append((sum(int(rd(x)) for x in glob.glob('/sys/devices/system/cpu/cpu*/cpufreq/scaling_cur_freq'))/12e6,max(int(rd(x)) for x in glob.glob('/sys/class/thermal/thermal_zone*/temp'))/1000))
            m=threading.Thread(target=mon,daemon=True); m.start()
            e=int(subprocess.run(['sudo','cat','/sys/class/powercap/intel-rapl:0/energy_uj'],capture_output=True,text=True).stdout or 0); t=time.time()
            r=call(q,n); d=time.time()-t; w=(int(subprocess.run(['sudo','cat','/sys/class/powercap/intel-rapl:0/energy_uj'],capture_output=True,text=True).stdout or 0)-e)/1e6/d
            stop[0]=1; m.join(); tm=r['timings']
            o=dict(label=label,cond=name,quant=quant,bin=binn,flags=' '.join(flags),prompt=k,n=tm['predicted_n'],tg=round(tm['predicted_per_second'],2),pp=round(tm['prompt_per_second'],1),draft=tm.get('draft_n'),acc=tm.get('draft_n_accepted'),ghz=round(sum(x[0] for x in st)/len(st),2),tmax=max(x[1] for x in st),watt=round(w,1),ts=time.strftime('%F %T'),text=r['choices'][0]['message'].get('content'))
            open(f'{H}/results/live.jsonl','a').write(json.dumps(o)+'\n'); out.append(f"{k} {o['tg']:5} (pp {o['pp']}, acc {o['acc']}/{o['draft']})")
        print(f"  {name:16} {' | '.join(out)}  {o['ghz']}GHz {o['tmax']:.0f}C {o['watt']}W",flush=True)
finally:
    s.terminate()
    try: s.wait(20)
    except Exception: s.kill()
