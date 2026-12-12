import json, statistics, subprocess, os, sys, hashlib, fcntl
from pathlib import Path

root = Path(__file__).resolve().parent
ref = json.loads((root/'baseline-2710.json').read_text())
for name, digest in ref['fixtures'].items():
    if hashlib.sha256((root/name).read_bytes()).hexdigest() != digest:
        sys.exit('Changed timing fixture: '+name)
rack = Path(sys.argv[1]).resolve()
n = int(sys.argv[2]) if len(sys.argv)>2 else 3
assert n>0
lock = open('/workspace/gate/cost.flock','a')
fcntl.flock(lock,fcntl.LOCK_EX)
costs = []
for i in range(n):
    env = dict(os.environ, RACKFILE=str(rack), CAP=str(root/'fixed-2710.json'), OFF='', WARM='25', SECS='30', LOGS='30', WALL='200')
    log = subprocess.check_output(['taskset','-c','3','node','cost.mjs'], cwd=root, env=env, text=True, timeout=240, stderr=subprocess.STDOUT)
    if 'watchdog restart' in log: sys.exit('Watchdog restart: invalid comparison')
    row = next(json.loads(line) for line in log.splitlines() if line.startswith('{') and '"costMed"' in line)
    print(json.dumps(row),flush=True)
    if row.get('shed') or set(ref['required'])-row['parts'].keys(): sys.exit('Check missing part or shed voice')
    costs.append(row['costMed'])
a,b = ref['median'],statistics.median(costs)
print(f'2710 fixed {a:.2f}% -> {b:.2f}% ({b-a:+.2f} points), worst {max(costs):.2f}%')
