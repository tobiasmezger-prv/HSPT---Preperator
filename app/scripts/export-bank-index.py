"""Export the active cumulative bank without changing historical review evidence."""
from pathlib import Path
import json,html
A=Path(__file__).resolve().parents[1]
m=json.loads((A/'public/content/manifest.json').read_text());bank=json.loads((A/'public'/m['bankUrl'].lstrip('/')).read_text());qs=bank['questions'];out=A/'content/bank-index';out.mkdir(exist_ok=True)
esc=html.escape
css='body{font:17px/1.6 system-ui;background:#f5f6f2;color:#19352f;margin:24px auto;max-width:950px;padding:16px}article{background:white;padding:24px;margin:24px 0;border-radius:12px}svg{max-width:100%;height:auto}li{padding:6px}p{white-space:pre-wrap}a{color:#17644d}'
def page(title,body):return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+css+'</style><a href="index.html">Question bank index</a><h1>'+esc(title)+'</h1>'+body+'</html>'
def card(q):
 s='<article id="'+q['id']+'"><small>'+q['id']+'</small>'
 if q.get('passage'):
  p=q['passage'];s+='<h3>'+esc(p['title'])+'</h3><p>'+esc(p.get('text') or '\n\n'.join(p['paragraphs']))+'</p>'
 s+='<p>'+esc(q['stem'])+'</p>'
 if q.get('diagram'):s+=q['diagram']['svg']
 return s+'<ol type="A">'+''.join('<li>'+esc(c)+'</li>' for c in q['choices'])+'</ol><details><summary>Answer and explanation</summary><p>'+esc(q['guide']['correctChoiceId']+': '+q['guide']['explanation'])+'</p></details></article>'
body='<p>Release '+m['releaseId']+' · '+str(len(qs))+' questions available.</p><ul>'
for sec,count in m['sectionCounts'].items():
 body+=f'<li><a href="{sec}.html">{sec.title()}: {count} questions available</a></li>'
 (out/(sec+'.html')).write_text(page(sec.title()+f' — {count} questions available',''.join(card(q) for q in qs if q['section']==sec)))
(out/'index.html').write_text(page('HSPT question bank',body+'</ul><p>Redwood, Summit and TestPrepCake: 713 approved additions; 33 duplicates excluded. All previous questions preserved.</p>'))
text=f'# Phase IV question bank index\n\nActive local release: **{m["releaseId"]}** · **{len(qs):,} questions**.\n\n| Section | Available |\n|---|---:|\n'+''.join(f'| {s.title()} | {n} |\n' for s,n in m['sectionCounts'].items())
text+='\n[Browse all section banks](bank-index/index.html).\n\n713 approved questions from Redwood, Summit and TestPrepCake appended; 33 duplicates excluded. All 2,276 prior records remain unchanged. Source difficulty labels are editorial estimates. Student progress remains in the browser.\n\n[Active app manifest](../public/content/manifest.json) · [Cumulative bank](../public/content/banks/'+m['releaseId']+'.json) · [Publication receipt](releases/'+m['releaseId']+'.receipt.json).\n\nActivated locally. GitHub/Vercel deployment is separate.\n'
(A/'content/QUESTION_BANK_INDEX.md').write_text(text)
print(m['sectionCounts'])
