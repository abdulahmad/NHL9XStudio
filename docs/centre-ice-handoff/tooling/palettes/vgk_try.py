import sys,os; os.environ['JERSEY_CSV']='/workspace/tor-leaf/palettes/colours_pc_matched.csv'
sys.argv=['x','vgk']; sys.path.insert(0,'/workspace/tor-leaf/vgk'); sys.path.insert(0,'/workspace/tor-leaf/shared')
import vgk_run2 as A, vgk_build as B
B.HUE_AA=45
for sc in (0.97,0.96,0.95,0.94):
    B.set_scale(sc)
    try: print(sc,{j:A.build('team',j,'d',lock='team')['a']['unique'] for j in ('alt1','alt2')})
    except Exception as e: print(sc,repr(e)[:150])
