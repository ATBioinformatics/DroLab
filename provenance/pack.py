import sys,json,csv,gzip,re,numpy as np
sys.path.insert(0,'libs')
import duckdb
ids=[int(r[0]) for r in list(csv.reader(open('up-2025_Completeness_783.csv')))[1:]]
idx={v:i for i,v in enumerate(ids)}
a=duckdb.sql("select * from '2025_Connectivity_783.parquet' order by Presynaptic_Index,Postsynaptic_Index").fetchnumpy()
pre=a['Presynaptic_Index'];post=a['Postsynaptic_Index']
assert (np.array(ids)[pre]==a['Presynaptic_ID']).all() and (np.array(ids)[post]==a['Postsynaptic_ID']).all()
ptr=np.cumsum(np.r_[0,np.bincount(pre,minlength=len(ids))]).astype('<u4')
w=a['Excitatory x Connectivity']
print(w.min(),w.max(),ptr[-1])
with gzip.open('edges.gz','wb',compresslevel=2) as f:f.write(ptr.tobytes()+((w.astype('<i4')<<18)|post.astype('<i4')).tobytes())
def read(n):return {int(r[0]):r[1:] for r in list(csv.reader(gzip.open(n+'.gz','rt',encoding='utf8')))[1:]}
typ=read('consolidated_cell_types');pos=read('coordinates');cl=read('classification')
nb=''.join(''.join(c['source']) for c in json.load(open('up-example.ipynb',encoding='utf8'))['cells'])
for name in ['sugar','bitter']:
 g=re.findall(r'\d{18}',re.search(name+r'_GRNs = \[(.*?)\]',nb,re.S)[1]);print(name,len(g),sum(int(i) in idx for i in g))
 for i in g:typ[int(i)]=[name+' GRN']
for i,t in re.findall(r'MN9_(left|right) = (\d+)',nb):typ[int(t)]=['MN9']
rows=[[str(i),typ.get(i,[''])[0] or cl[i][2],cl[i][5],*[round(int(x)/1000,2) for x in pos[i][0].strip('[]').split()]] for i in ids]
print(len(rows),rows[0])
gzip.open('cells.gz','wb').write(json.dumps(rows,separators=(',',':')).encode())
