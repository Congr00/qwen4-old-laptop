import json,urllib.request as u,subprocess,os,hashlib
R='https://ghcr.io/v2/ggml-org/llama.cpp/'; D=os.path.expanduser('~/qwen4-lap/cuda12'); os.makedirs(D+'/root',exist_ok=True); os.makedirs(D+'/blobs',exist_ok=True)
tok=lambda: json.load(u.urlopen('https://ghcr.io/token?scope=repository:ggml-org/llama.cpp:pull'))['token']
A='application/vnd.oci.image.index.v1+json,application/vnd.oci.image.manifest.v1+json,application/vnd.docker.distribution.manifest.v2+json,application/vnd.docker.distribution.manifest.list.v2+json'
g=lambda p: json.load(u.urlopen(u.Request(R+p,headers={'Authorization':'Bearer '+tok(),'Accept':A})))
m=g('manifests/server-cuda12'); d=[x['digest'] for x in m['manifests'] if x['platform']['architecture']=='amd64'][0]; L=g('manifests/'+d)['layers']
print('layers MB',[l['size']//10**6 for l in L],flush=True)
for l in L:
    f=f"{D}/blobs/{l['digest'][7:23]}"
    if not (os.path.exists(f) and os.path.getsize(f)==l['size']):
        subprocess.run(['curl','-sfL','--retry','10','-C','-','-o',f,'-H','Authorization: Bearer '+tok(),R+'blobs/'+l['digest']],check=True)
    h=hashlib.sha256()
    with open(f,'rb') as fh:
        for b in iter(lambda: fh.read(1<<22),b''): h.update(b)
    assert h.hexdigest()==l['digest'][7:], f
    subprocess.run(['tar','-xf',f,'-C',D+'/root','--no-same-owner','--exclude=dev/*'],check=True); print('ok',f,flush=True)
print('IMAGE_DONE',flush=True)
