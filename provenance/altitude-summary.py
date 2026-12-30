"""Summarise the paired CaltechDATA CSVs. DOI 10.22002/j5ncb-76c22 (CC0).
Use the two sustained +/-5.5 V conditions only. Timing, rejection and
per-animal aggregation below are DroLab choices, not the paper's pipeline.
"""
import csv, hashlib, io, json, zipfile
from pathlib import Path
import numpy as np

def archive(name, digest):
    path = Path(name)
    with path.open('rb') as stream:
        assert hashlib.file_digest(stream, 'md5').hexdigest() == digest
    return zipfile.ZipFile(path)

tables = archive('altitude-connections.zip', '1d77943d8f6124bcdc1b1cc9e0d8154b')
path = 'connectomics/FAFB/DNa10_upstream_annotations_df_with_NT_v783.csv'
rows = csv.DictReader(io.TextIOWrapper(tables.open(path), encoding='utf8'))
inputs = [[r['pre'],r['post'],int(r['weight'])] for r in rows
          if r['pre_cell_type'] in ('LPT27','LPT49') and r['pre_NT']=='acetylcholine']
imaging = archive('altitude-2p.zip','e87f147b85bb860c5a37312ffcf79fc7')
prefix = '2p/DNa10/translation_up_down/1070_'
def load(name, columns):
    with imaging.open(prefix+name+'_combined.csv') as file:
        fields = file.readline().decode().strip().split(',')
        return np.loadtxt(file,delimiter=',',usecols=[fields.index(k) for k in columns])

keys = ['date','trial_num','fly_id']
stim = load('AIMeanFrames',['AuxPhidgAO1','timeVec','L+R_filt']+keys)
brain = load('dFF',['dFF','frameTimes']+keys)
assert np.array_equal(stim[:,3:],brain[:,2:])
cuts = np.flatnonzero(np.any(np.diff(stim[:,3:],axis=0),axis=1))+1
per_fly = {}
for a,b in zip(np.split(stim,cuts),np.split(brain,cuts)):
    voltage, time, wing = a[:,:3].T
    dff,frames = b[:,:2].T
    for sign in [-1,1]:
        high = np.abs(voltage-sign*5.5)<0.15
        edges = np.flatnonzero(np.diff(high.astype(int),prepend=0,append=0))
        for start, end in edges.reshape(-1,2):
            if not 2.6 < time[end-1]-time[start] < 3.2:
                continue
            t = time[start]
            pre = (time>=t-1.1)&(time<t-.1)
            if not pre.any() or np.max(np.abs(voltage[pre]))>.2:
                continue
            def change(times, values):
                baseline = values[(times>=t-1.1)&(times<t-.1)]
                response = values[(times>=t+.5)&(times<t+2.5)]
                if len(baseline)<5 or len(response)<10:
                    return np.nan
                return response.mean()-baseline.mean()
            pair = [change(frames,dff),change(time,wing)]
            if np.isfinite(pair).all():
                per_fly.setdefault(int(a[0,-1]),{-1:[],1:[]})[sign].append(pair)

paired = [d for d in per_fly.values() if d[-1] and d[1]]
print('paired flies',len(paired))
summary = {}
for sign in [-1,1]:
    mean = np.mean([np.mean(d[sign],axis=0) for d in paired],axis=0)
    summary[str(sign)] = dict(dff=round(float(mean[0]),5),wing=round(float(mean[1]),4),
                              epochs=sum(len(d[sign]) for d in paired))
print(summary)
assert len(paired)>1 and len(inputs)==8
Path('altitude.json').write_text(json.dumps(dict(inputs=inputs,flies=len(paired),conditions=summary)))
