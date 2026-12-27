"""dory.py <gguf> <loops|qwen> <speed|qa|code> [repeats]: Dory2.0 on the CPU, 12 threads. speed: thinking off, 120 tokens. qa/code: thinking on, NVIDIA's sampling."""
import sys,json,time,subprocess,urllib.request,os,re,signal
signal.signal(signal.SIGTERM,lambda *a:(_ for _ in ()).throw(SystemExit(1)))
H=os.path.expanduser('~/qwen4-lap'); gguf,K,mode=sys.argv[1:4]; R=int(sys.argv[4]) if len(sys.argv)>4 else 1
src=open(f'{H}/quality.py').read(); ns={}; exec(src[src.index("S=' Think"):src.index('def call')],ns)
P={'prose':'Write a short essay (about 200 words) on why old laptops are still useful.','code':'Write a Python function that parses an INI file into a nested dict without using configparser. Include comments and a small usage example.'}
def call(q,n,think,seed=1):
    b=dict(messages=[{'role':'user','content':q}],max_tokens=n,cache_prompt=False,seed=seed,chat_template_kwargs={'enable_thinking':think},**({'temperature':1.0,'top_p':0.95} if think else {'temperature':0}))
    return json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8099/v1/chat/completions',json.dumps(b).encode(),{'Content-Type':'application/json'}),timeout=1800))
log=open(f'{H}/logs/dory-{K}-{mode}.log','w')
B,X=('llama.cpp',['--spec-type','draft-mtp','--spec-draft-n-max','1']) if K=='qwen' else ('llama.cpp-dory',['--override-kv',f'dory2.num_loops=int:{K},dory2.recurrent_kv_cache_mode=str:per_loop'])
s=subprocess.Popen([f'{H}/{B}/build-cpu/bin/llama-server','-m',gguf,'--host','127.0.0.1','--port','8099','-np','1','-c','16384','-t','12','--jinja','--cache-ram','0',*X],stdout=log,stderr=log)
def save(name,ok,r):
    t=r['timings']; m=r['choices'][0]['message']; o=dict(model=os.path.basename(gguf),loops=0 if K=='qwen' else int(K),mode=mode,task=name,ok=ok,n=t['predicted_n'],tg=round(t['predicted_per_second'],2),pp=round(t['prompt_per_second'],1),sec=round((t['predicted_ms']+t['prompt_ms'])/1000),fin=r['choices'][0]['finish_reason'],ts=time.strftime('%F %T'),text=m.get('content'))
    open(f'{H}/results/dory.jsonl','a').write(json.dumps(o,ensure_ascii=False)+'\n'); print(f"K={K} {mode} {ok} n={o['n']} {o['tg']} t/s pp {o['pp']} {o['sec']}s {o['fin']} {name[:45]!r}",flush=True)
try:
    for _ in range(240):
        if s.poll() is not None: sys.exit('server died')
        try: urllib.request.urlopen('http://127.0.0.1:8099/health',timeout=2); break
        except Exception: time.sleep(.5)
    call('Say hi.',16,False)
    for i in range(R):
        if mode=='speed':
            for k,q in P.items(): save(k,None,call(q,120,False))
        elif mode=='qa':
            for q,a in ns['QA']:
                r=call(q,4000,True,i+1); x=re.findall(r'ANSWER:\s*(.+)',r['choices'][0]['message'].get('content') or ''); g=re.sub(r'[*,\s$]|\.0+$','',x[-1].lower()) if x else ''
                save(q.replace(ns['S'],''),bool(re.search(r'(?<!\d)'+re.escape(a)+r'(?!\d)',g)),r)
        else:
            for d,t in ns['C1']+ns['C2']:
                r=call(f'Write a Python function {d}. Reply with one Python code block only, no explanation.',6000,True,i+1); x=re.findall(r'```(?:python)?\n(.*?)```',r['choices'][0]['message'].get('content') or '',re.S)
                p=subprocess.run(['bwrap','--ro-bind','/usr','/usr','--symlink','usr/lib','/lib','--symlink','usr/lib64','/lib64','--symlink','usr/bin','/bin','--proc','/proc','--dev','/dev','--unshare-all','--die-with-parent','timeout','5','python3','-I','-c',(x[0] if x else 'raise SystemExit(9)')+'\n'+t],capture_output=True,text=True); save(d,p.returncode==0,r)
finally:
    s.terminate()
    try: s.wait(15)
    except Exception: s.kill()
