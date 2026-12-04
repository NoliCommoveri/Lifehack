# Builds Jen's before-and-after page from two side-by-side runs (side-by-side.json + look pictures).
# usage: python3 make.py BEFORE_DIR AFTER_DIR OUT_DIR FIXES_JSON
import json, sys, os, html, re
from PIL import Image

before_dir, after_dir, out, fixes_path = sys.argv[1:5]
before = json.load(open(os.path.join(before_dir, 'side-by-side.json')))
after = json.load(open(os.path.join(after_dir, 'side-by-side.json')))
fixes = json.load(open(fixes_path))  # [{ "match": "regex on step name", "what": "...", "fix": "..." }]
os.makedirs(os.path.join(out, 'img'), exist_ok=True)
A = {s['name']: s for s in after}
esc = html.escape

def jpg(src, name):
    if not src or not os.path.exists(src): return ''
    im = Image.open(src).convert('RGB')
    if im.width > 1110: im = im.resize((1110, round(im.height * 1110 / im.width)))
    if im.height > 5200: im = im.crop((0, 0, im.width, 5200))
    p = os.path.join('img', name + '.jpg'); im.save(os.path.join(out, p), quality=70, optimize=True, progressive=True)
    return p

def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:60]

groups, order = {}, []
for s in before:
    g = s.get('group') or 'Other'
    if g not in groups: groups[g] = []; order.append(g)
    groups[g].append(s)

found = [s for s in before if not s['ok']]
after_ok = sum(1 for s in after if s['ok'])
cards, nav = [], []
n = 0
for g in order:
    steps = groups[g]; bad = [s for s in steps if not s['ok']]
    nav.append(f'<a href="#{slug(g)}">{esc(g)} <b>{len(bad)}</b></a>')
    items = []
    for s in bad:
        n += 1
        a = A.get(s['name'])
        bimg = next((l['image'] for l in s['looks'] if not l['ok'] and l.get('image')), '')
        aimg = next((l['image'] for l in (a or {}).get('looks', []) if l.get('image')), '')
        bl = next((l['look'] for l in s['looks'] if not l['ok'] and l.get('image')), '')
        lines = list(s['behind']) + [x for l in s['looks'] if not l['ok'] for x in l['problems']]
        seen, uniq = set(), []
        for x in lines:
            k = re.sub(r'-?\d+(\.\d+)?', '#', x)
            if k not in seen: seen.add(k); uniq.append(x)
        fx = [f for f in fixes if re.search(f['match'], s['name'])]
        fixtext = ''.join(f'<p class="fix"><b>Fixed:</b> {esc(f["fix"])}</p>' for f in fx)
        looks_bad = [l['look'] for l in s['looks'] if not l['ok']]
        status = '✓ matches now in light and dark, at 300, 360 and 412 px' if a and a['ok'] else '✗ still differs'
        items.append(f'''<article class="step">
  <h3>{esc(s["name"])}</h3>
  <p class="meta">Differed {"everywhere" if len(looks_bad) == len(s["looks"]) else "in " + esc(", ".join(looks_bad))} · <span class="{"ok" if a and a["ok"] else "bad"}">{status}</span></p>
  {fixtext}
  <details><summary>What the check said ({len(uniq)})</summary><ul>{"".join(f"<li>{esc(x)}</li>" for x in uniq[:30])}</ul></details>
  <div class="pair">
    <figure><figcaption>Before ({esc(bl)})</figcaption>{f'<button class="zoom" aria-label="Zoom"><img loading="lazy" src="{jpg(bimg, f"b{n}")}" alt="Before: her phone, the prototype, and the differences in red"></button>' if bimg else '<p class="muted">No picture: the difference was behind the screen only.</p>'}</figure>
    <figure><figcaption>After (dark, 360 px)</figcaption>{f'<button class="zoom" aria-label="Zoom"><img loading="lazy" src="{jpg(aimg, f"a{n}")}" alt="After: her phone and the prototype, the same"></button>' if aimg else ''}</figure>
  </div>
</article>''')
    passed = [s for s in steps if s['ok']]
    cards.append(f'''<section class="group" id="{slug(g)}"><h2>{esc(g)}</h2>
<p class="muted">{len(steps)} steps checked · {len(bad)} differed · {len(passed)} matched from the start</p>
{"".join(items)}
{f'<details class="passed"><summary>Matched from the start ({len(passed)})</summary><ul>{"".join(f"<li>{esc(s["name"])}</li>" for s in passed)}</ul></details>' if passed else ''}
</section>''')

page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lifehack side by side</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap">
<style>
/* VOICE work: a check report Jen scrolls on her phone
   IDEA a proof sheet: her phone and the plan, laid side by side, red where they differ
   PICTURE the before and after strips themselves
   COLOUR Lifehack's own: warm paper, ink, teal bar, amber for what differed
   TYPE Atkinson Hyperlegible, as in the app
   LAYOUT summary and section links, then one card per step; before and after side by side on wide screens, stacked on a phone */
:root{{color-scheme:light dark;--bg:light-dark(#FBF8F3,#141A1C);--surface:light-dark(#fff,#1E2629);--ink:light-dark(#1F2A2E,#F1EEE8);--muted:light-dark(#4F585C,#B9C0C2);--line:light-dark(#E6DFD3,#2F393C);--accent:light-dark(#1F6F6B,#5FB8B1);--bar:light-dark(#1F6F6B,#17403E);--amber:light-dark(#B8641C,#E39A55);--warn:light-dark(#FDF1E4,#3A2A1A)}}
:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
body{{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 'Atkinson Hyperlegible',system-ui,sans-serif;overflow-x:clip}}
header{{background:var(--bar);color:#fff;padding:28px max(5vw,16px) 24px}}
h1{{font-size:clamp(30px,6vw,44px);line-height:1.05;margin:0 0 10px;text-wrap:balance}}
header p{{margin:0;max-width:62ch;opacity:.92}}
.figs{{display:grid;grid-template-columns:repeat(auto-fit,minmax(9em,1fr));gap:12px;margin-top:20px}}
.figs div{{background:rgba(255,255,255,.12);border-radius:12px;padding:10px 14px}}
.figs b{{display:block;font-size:30px;line-height:1.1}}
nav{{display:flex;gap:8px;overflow-x:auto;padding:12px max(5vw,16px);border-bottom:1px solid var(--line);background:var(--surface)}}
nav a{{flex:none;color:var(--accent);text-decoration:none;font-weight:700;border:2px solid var(--line);border-radius:999px;padding:6px 12px;font-size:15px}}
nav b{{color:var(--amber)}}
main{{padding:8px max(5vw,16px) 48px;max-width:1240px;margin:0 auto}}
h2{{font-size:28px;margin:32px 0 4px}}
.muted{{color:var(--muted);margin:0 0 12px}}
.step{{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:16px;margin:14px 0}}
.step h3{{margin:0 0 4px;font-size:19px}}
.meta{{margin:0 0 8px;color:var(--muted);font-size:15px}}
.ok{{color:var(--accent);font-weight:700}}.bad{{color:var(--amber);font-weight:700}}
.fix{{background:var(--warn);border-radius:10px;padding:8px 12px;margin:8px 0}}
details{{margin:8px 0}}summary{{cursor:pointer;font-weight:700;color:var(--accent);min-height:44px;display:flex;align-items:center}}
details li{{font-size:15px;overflow-wrap:anywhere}}
.pair{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}}
@media(max-width:700px){{.pair{{grid-template-columns:minmax(0,1fr)}}}}
figure{{margin:0}}figcaption{{font-weight:700;font-size:15px;margin-bottom:6px}}
.zoom{{display:block;width:100%;padding:0;border:1px solid var(--line);border-radius:8px;background:#fff;overflow:auto;max-height:80vh;cursor:zoom-in}}
.zoom img{{display:block;width:100%;height:auto}}
.zoom.big{{cursor:zoom-out}}.zoom.big img{{width:300%;max-width:none}}
footer{{padding:24px max(5vw,16px);color:var(--muted);font-size:15px}}
</style></head><body>
<header><h1>The prototype and her phone, side by side</h1>
<p>Every step of the side-by-side check, looked at the way Mom sees it: pictures compared pixel by pixel, and the place, size, colors and fonts of everything shown, in light and dark, at 300, 360 and 412 px. Each step that differed shows its picture before (her phone, the prototype, and the differences in red) and after the fix. Tap a picture to zoom.</p>
<div class="figs"><div><b>{len(before)}</b>steps checked</div><div><b>{len(found)}</b>differed at first</div><div><b>{after_ok} of {len(after)}</b>match now</div><div><b>6</b>looks each (2 themes × 3 widths)</div></div></header>
<nav>{"".join(nav)}</nav>
<main>{"".join(cards)}</main>
<footer>Made by the side-by-side check on Dec 4, 2026, from the same sample data on both. The prototype's yellow "Prototype" line is its own frame and is left out of the pictures.</footer>
<script>{{for(const b of document.querySelectorAll('.zoom'))b.addEventListener('click',()=>b.classList.toggle('big'));}}</script>
</body></html>'''
open(os.path.join(out, 'index.html'), 'w').write(page)
print('steps', len(before), 'differed', len(found), 'after ok', after_ok, 'of', len(after))
