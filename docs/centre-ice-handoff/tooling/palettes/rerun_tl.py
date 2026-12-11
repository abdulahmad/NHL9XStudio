"""python3 rerun_tl.py <team> <old|new> : team-lock v2 builds for every jersey with the old (Studio colours.csv) or new (palettes/colours_pc_matched.csv) Genesis jersey palettes; pickles to palettes/tl/<team>_<old|new>.pkl"""
import sys,os,pickle
T,V=sys.argv[1],sys.argv[2]
if V=='new': os.environ['JERSEY_CSV']='/workspace/tor-leaf/palettes/colours_pc_matched.csv'
sys.argv=['x',T]; sys.path.insert(0,'/workspace/tor-leaf/'+T); sys.path.insert(0,'/workspace/tor-leaf/shared')
import importlib; A=importlib.import_module(T+'_run2'); B=importlib.import_module(T+'_build')
JS={'bos':('home','away','alt1'),'nyr':('home','away','alt1','alt2','alt3'),'sj':('home','away','alt1','alt2'),'van':('home','away','alt1','alt2'),'vgk':('home','away','alt1','alt2'),'det':('home','away','alt1','alt2')}[T]
B.HUE_AA=45
if os.environ.get('SCALE_OVERRIDE'): B.set_scale(float(os.environ['SCALE_OVERRIDE']))
out={}
for j in JS:
    try:
        r=A.build('team',j,'d') if T=='det' else A.build('team',j,'d',lock='team')
        out[j]=dict(img=r['out'],tiles=r['a']['unique'],a=r['a'],conf=len(r['conf']),pal=B.cols(B.JER[j]))
    except Exception as e: out[j]=dict(err=repr(e)[:200])
pickle.dump(out,open(f'/workspace/tor-leaf/palettes/tl/{T}_{V}.pkl','wb'))
print(T,V,{j:(o.get('tiles',o.get('err'))) for j,o in out.items()})
