import json, urllib.request, os, subprocess, sys
cues = json.load(open('blender/cues_b.json')); DUR = sys.argv[1] if len(sys.argv) > 1 else '30'
man = json.load(urllib.request.urlopen('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'))
ver = next(v for v in man['versions'] if v['id'] == man['latest']['release'])
idx = json.load(urllib.request.urlopen(json.load(urllib.request.urlopen(ver['url']))['assetIndex']['url']))['objects']
os.makedirs('sfx', exist_ok=True); inputs, filters, n = ['-i', 'music.wav'], [], 1
for t, name, vol in cues:
    key = f'minecraft/sounds/{name}.ogg'
    if key not in idx: print('missing', key); continue
    h = idx[key]['hash']; fn = f'sfx/{name.replace("/", "_")}.ogg'
    if not os.path.exists(fn): urllib.request.urlretrieve(f'https://resources.download.minecraft.net/{h[:2]}/{h}', fn)
    inputs += ['-i', fn]; ms = int(t * 1000)
    filters.append(f'[{n}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[s{n}]'); n += 1
filters.insert(0, '[0:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.6[m]')
fc = ';'.join(filters) + ';[m]' + ''.join(f'[s{i}]' for i in range(1, n)) + f'amix=inputs={n}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[out]'
subprocess.run(['ffmpeg', '-y', *inputs, '-filter_complex', fc, '-map', '[out]', '-t', DUR, 'audio.wav'], check=True)
