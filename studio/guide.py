import argparse, copy, difflib, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'scripts', 'live', 'gen', 'index.js')
GUIDE = os.path.join(ROOT, 'scripts', 'lib', 'data', 'guide.json')
GUIDES = os.path.join(ROOT, 'scripts', 'lib', 'data', 'guides')
FALLBACK_ROWS = {'drums': 'drum_default'}
MISSING = object()

def base():
    js = "import(" + json.dumps(INDEX) + ").then((m) => console.log(JSON.stringify(m.BASE)))"
    r = subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True)
    if r.returncode: sys.exit('could not read BASE from ' + INDEX + '\n' + r.stderr.strip())
    return json.loads(r.stdout)

def leaves(tree, prefix=''):
    out = {}
    for k, v in tree.items():
        p = prefix + k
        if isinstance(v, dict) and v: out.update(leaves(v, p + '.'))
        else: out[p] = v
    return out

def dig(tree, path):
    node = tree
    for k in path.split('.'):
        if not isinstance(node, dict) or k not in node: return MISSING
        node = node[k]
    return node

def default_of(tree, path):
    node, parent_key, parent = tree, None, None
    for k in path.split('.'):
        if not isinstance(node, dict): return MISSING
        if k in node: nxt = node[k]
        elif not node: return None
        elif 'default' in node: nxt = node['default']
        elif parent_key in FALLBACK_ROWS and FALLBACK_ROWS[parent_key] in parent: nxt = parent[FALLBACK_ROWS[parent_key]]
        else: return MISSING
        parent, parent_key, node = node, k, nxt
    return node

def kind(v):
    if isinstance(v, bool): return 'bool'
    if isinstance(v, (int, float)): return 'number'
    if isinstance(v, str): return 'text'
    if isinstance(v, list): return 'list'
    if isinstance(v, dict): return 'tree'
    return 'any'

def parse(text):
    try: return json.loads(text)
    except ValueError: pass
    if re.fullmatch(r'[^\[\]{}]*,[^\[\]{}]*', text):
        try: return [json.loads(x) for x in text.split(',') if x.strip()]
        except ValueError: pass
    return text

def nearest(path, known):
    tail = path.split('.')[-1]
    hits = [p for p in known if p.split('.')[-1] == tail]
    hits += [p for p in difflib.get_close_matches(path, known, n=6, cutoff=0.5) if p not in hits]
    hits += [p for p in known if tail in p and p not in hits]
    return hits[:6]

def check(tree, known, path, value):
    d = default_of(tree, path)
    if d is MISSING:
        near = nearest(path, known)
        sys.exit(f"no setting '{path}'. nearest: " + (', '.join(near) if near else 'none; run list'))
    if d is not None and not (isinstance(d, dict) and not d) and kind(d) != kind(value):
        sys.exit(f"'{path}' takes a {kind(d)} (default {json.dumps(d)}), got {json.dumps(value)}")
    if d is None and kind(value) != 'number' and dig(tree, path) is MISSING:
        sys.exit(f"'{path}' is an open row and takes a number, got {json.dumps(value)}")

def put(tree, path, value):
    keys = path.split('.'); node = tree
    for k in keys[:-1]:
        if not isinstance(node.get(k), dict): node[k] = {}
        node = node[k]
    node[keys[-1]] = value

def drop(tree, path):
    keys = path.split('.'); trail = []; node = tree
    for k in keys[:-1]:
        if not isinstance(node.get(k), dict): return False
        trail.append((node, k)); node = node[k]
    if keys[-1] not in node: return False
    del node[keys[-1]]
    for parent, k in reversed(trail):
        if parent[k]: break
        del parent[k]
    return True

def merge(a, b):
    if not isinstance(a, dict) or not isinstance(b, dict): return copy.deepcopy(b)
    out = dict(a)
    for k, v in b.items(): out[k] = merge(a[k], v) if k in a else copy.deepcopy(v)
    return out

def read():
    if not os.path.exists(GUIDE): return {'on': False, 'now': {}}
    g = json.load(open(GUIDE))
    g.setdefault('on', False); g.setdefault('now', {})
    return g

def write(g):
    out = {'on': g.get('on', False), 'now': g.get('now') or {}}
    if g.get('toward'):
        out['toward'] = g['toward']; out['morph'] = {'bars': (g.get('morph') or {}).get('bars', 64)}
    for k, v in g.items():
        if k not in ('on', 'now', 'toward', 'morph'): out[k] = v
    tmp = GUIDE + '.tmp'
    with open(tmp, 'w') as f: f.write(json.dumps(out, indent=2) + '\n')
    os.replace(tmp, GUIDE)

def pairs(tree, known, items):
    out = []
    for item in items:
        if '=' not in item: sys.exit(f"'{item}' is not path=value")
        path, text = item.split('=', 1); path = path.strip(); value = parse(text.strip())
        check(tree, known, path, value); out.append((path, value))
    return out

def say(v):
    return json.dumps(v, separators=(',', ':')) if isinstance(v, (list, dict)) else json.dumps(v)

def guide_file(name):
    if not re.fullmatch(r'[A-Za-z0-9_-]+', name): sys.exit('a guide name is letters, digits, - and _')
    return os.path.join(GUIDES, name + '.yml')

def checked_tree(tree, known, settings):
    for path, value in leaves(settings).items(): check(tree, known, path, value)

def cmd_set(a, tree, known):
    g = read()
    for path, value in pairs(tree, known, a.items):
        put(g['now'], path, value); print(f"now {path} = {say(value)}  (default {say(default_of(tree, path))})")
    write(g)

def cmd_toward(a, tree, known):
    g = read(); g['toward'] = g.get('toward') or {}
    for path, value in pairs(tree, known, a.items):
        put(g['toward'], path, value); print(f"toward {path} = {say(value)} over {a.bars} bars  (now {say(dig(merge(tree, g['now']), path))})")
    g['morph'] = {'bars': a.bars}; write(g)

def cmd_unset(a, tree, known):
    g = read()
    for path in a.paths:
        hit = [name for name in ('now', 'toward') if drop(g.get(name) or {}, path)]
        print(f"{path}: " + ('cleared from ' + ' and '.join(hit) if hit else 'was not set'))
    write(g)

def cmd_land(a, tree, known):
    g = read()
    if not g.get('toward'): sys.exit('no toward to land')
    g['now'] = merge(g['now'], g['toward']); g.pop('toward'); g.pop('morph', None); write(g); print('toward is now the standing guide')

def cmd_show(a, tree, known):
    g = read(); now = merge(tree, g['now']); flat = leaves(now); toward = leaves(g.get('toward') or {}); mine = leaves(g['now'])
    morph = g.get('morph') or {}
    print(f"on {say(g['on'])} | {len(mine)} set | {len(toward)} toward" + (f" over {morph.get('bars', 64)} bars" if toward else ''))
    for path in sorted(set(flat) | set(toward), key=lambda p: (p not in mine and p not in toward, p)):
        if a.prefix and not path.startswith(a.prefix): continue
        if a.changed and path not in mine and path not in toward: continue
        value = flat.get(path, default_of(tree, path)); d = default_of(tree, path)
        mark = '*' if path in mine else ' '
        tail = f"  -> {say(toward[path])}" if path in toward else ''
        print(f"{mark} {path} = {say(value)}  (default {say(d)}){tail}")

def cmd_list(a, tree, known):
    for path in sorted(known):
        if a.prefix and not path.startswith(a.prefix): continue
        print(f"{path} = {say(known[path])}")

def cmd_reset(a, tree, known):
    g = read(); g['now'] = {}; g.pop('toward', None); g.pop('morph', None); write(g); print(f"guide cleared, on stays {say(g['on'])}")

def cmd_save(a, tree, known):
    import yaml
    g = read(); os.makedirs(GUIDES, exist_ok=True)
    with open(guide_file(a.name), 'w') as f: yaml.safe_dump(g['now'], f, default_flow_style=None, sort_keys=False, width=200)
    print(f"saved {len(leaves(g['now']))} settings to {os.path.relpath(guide_file(a.name), ROOT)}")

def cmd_load(a, tree, known):
    import yaml
    p = guide_file(a.name)
    if not os.path.exists(p):
        have = sorted(f[:-4] for f in os.listdir(GUIDES) if f.endswith('.yml')) if os.path.isdir(GUIDES) else []
        sys.exit(f"no guide '{a.name}'. saved: " + (', '.join(have) or 'none'))
    d = yaml.safe_load(open(p)) or {}; settings = d.get('now', d) if isinstance(d.get('now', None), dict) else d
    checked_tree(tree, known, settings); g = read()
    if a.toward:
        g['toward'] = settings; g['morph'] = {'bars': a.bars}; print(f"morphing toward {a.name} ({len(leaves(settings))} settings) over {a.bars} bars")
    else:
        g['now'] = settings; g.pop('toward', None); g.pop('morph', None); print(f"now is {a.name} ({len(leaves(settings))} settings)")
    write(g)

def cmd_guides(a, tree, known):
    for f in sorted(os.listdir(GUIDES)) if os.path.isdir(GUIDES) else []:
        if f.endswith('.yml'): print(f[:-4])

def main():
    ap = argparse.ArgumentParser(description='steer the endless set: edits scripts/lib/data/guide.json, never flips on')
    sub = ap.add_subparsers(dest='cmd', required=True)
    p = sub.add_parser('set'); p.add_argument('items', nargs='+'); p.set_defaults(run=cmd_set)
    p = sub.add_parser('toward'); p.add_argument('items', nargs='+'); p.add_argument('--bars', type=int, default=64); p.set_defaults(run=cmd_toward)
    p = sub.add_parser('unset'); p.add_argument('paths', nargs='+'); p.set_defaults(run=cmd_unset)
    p = sub.add_parser('land'); p.set_defaults(run=cmd_land)
    p = sub.add_parser('show'); p.add_argument('prefix', nargs='?'); p.add_argument('--changed', action='store_true'); p.set_defaults(run=cmd_show)
    p = sub.add_parser('list'); p.add_argument('prefix', nargs='?'); p.set_defaults(run=cmd_list)
    p = sub.add_parser('reset'); p.set_defaults(run=cmd_reset)
    p = sub.add_parser('save'); p.add_argument('name'); p.set_defaults(run=cmd_save)
    p = sub.add_parser('load'); p.add_argument('name'); p.add_argument('--toward', action='store_true'); p.add_argument('--bars', type=int, default=64); p.set_defaults(run=cmd_load)
    p = sub.add_parser('guides'); p.set_defaults(run=cmd_guides)
    a = ap.parse_args(); tree = base(); a.run(a, tree, leaves(tree))

if __name__ == '__main__': main()
