# Turns a side-by-side log (and its look/ pictures) into the side-by-side.json shape.
import re, sys, json, os, unicodedata
def slug(s):
    s = unicodedata.normalize('NFKD', s); s = re.sub(r'[^\w]+', '-', s, flags=re.A).strip('-')[:70].lower(); return s
def parse(log, lookdir):
    steps, cur, mode = [], None, None
    for line in open(log, encoding='utf-8'):
        line = line.rstrip('\n')
        m = re.match(r'^([✓✗]) (.*?)  \[behind ([✓✗]) · (.*)\] [✓✗]$', line)
        if m:
            name = m.group(2); looks = []
            for part in m.group(4).split(' · '):
                t, rest = part.split(' ', 1)
                for w, mark in re.findall(r'(\d+(?: printed)?) ([✓✗])', rest): looks.append({'look': f'{t} {w}', 'ok': mark == '✓', 'problems': [], 'image': ''})
            cur = {'name': name, 'ok': m.group(1) == '✓', 'behind': [], 'looks': looks}; steps.append(cur); mode = None
            pics = [f for f in os.listdir(lookdir) if f.startswith(slug(name) + '--')] if os.path.isdir(lookdir) else []
            for l in looks:
                f = f'{slug(name)}--{slug(l["look"])}.png'
                if f in pics: l['image'] = os.path.join(lookdir, f)
            continue
        if not cur: continue
        if line.startswith('  behind the screen:'): mode = 'b'; continue
        if line.startswith('  what she sees'): mode = 'l'; continue
        if line.startswith('    ') or line.startswith('  '):
            txt = line.strip()
            if mode == 'b': cur['behind'].append(txt)
            elif mode == 'l':
                for l in cur['looks']:
                    if not l['ok']: l['problems'].append(txt); break
    return steps
if __name__ == '__main__':
    json.dump(parse(sys.argv[1], sys.argv[2]), open(sys.argv[3], 'w'), indent=1)
