import json, os, shutil
out = {}
for n in ['lobby','auditorium','hall','lounge','resource','helpdesk','booth']:
    out[n] = json.load(open(f'out/{n}.json'))
json.dump(out, open('../../src/lib/sceneMeta.json','w'), indent=1)
os.makedirs('../../public/demo/scenes', exist_ok=True)
for n in out:
    src = f'out/{n}.jpg'
    if os.path.exists(src):
        shutil.copy(src, f'../../public/demo/scenes/{n}.jpg')
print({k: list(v['screens'].keys()) + list(v['anchors'].keys()) + list(v['areas'].keys()) for k, v in out.items()})
