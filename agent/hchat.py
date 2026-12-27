"""hchat.py <out dir> <budget>: the horse prompt as one plain chat message, no agent, no tools."""
import sys,os,json,time,subprocess,urllib.request,glob,re
H=os.path.expanduser('~/qwen4-lap'); o,b=sys.argv[1:3]; os.makedirs(o)
q=open(f'{H}/agent/H2.prompt').read().strip()
s=subprocess.Popen([f'{H}/run.sh',f'{H}/llama.cpp/build-cpu/bin/llama-server','-m',glob.glob(f'{H}/models/IQ2_XXS/*00001-of*')[0],'--port','8099','-np','1','-c','65536','--jinja','-t','12','--spec-type','draft-mtp','--spec-draft-n-max','1','--cache-ram','0','--ctx-checkpoints','8','--reasoning-budget',b],stdout=open(o+'/server.log','w'),stderr=subprocess.STDOUT)
try:
    for _ in range(180):
        try: urllib.request.urlopen('http://127.0.0.1:8099/health',timeout=2); break
        except Exception: time.sleep(1)
    t=time.time(); r=json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8099/v1/chat/completions',json.dumps({'messages':[{'role':'user','content':q}],'max_tokens':30000}).encode(),{'Content-Type':'application/json'}),timeout=5400))
    json.dump(r,open(o+'/answer.json','w')); x=r['choices'][0]; txt=x['message'].get('content') or ''
    m=re.findall(r'```html\n(.*?)(?:```|\Z)',txt,re.S); open(o+'/index.html','w').write(max(m,key=len) if m else txt)
    print(f"{os.path.basename(o)} seconds={time.time()-t:.0f} tokens={r['usage']['completion_tokens']} {r['timings']['predicted_per_second']:.2f} t/s finish={x['finish_reason']} html={len(m)}",flush=True)
finally:
    subprocess.run(['pkill','-x','llama-server']); s.wait(60)
