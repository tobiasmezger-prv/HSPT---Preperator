"""Export or verify the active bank's categorized editorial index."""
import argparse
from collections import Counter
import hashlib
from html import escape
import json
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
CSS = """body{font:17px/1.6 system-ui;background:#f5f6f2;color:#19352f;margin:24px auto;max-width:950px;padding:16px}
article{background:white;padding:24px;margin:24px 0;border-radius:12px}
svg,img{max-width:100%;height:auto}p{white-space:pre-wrap}a{color:#17644d}th,td{padding:4px 12px;text-align:left}"""


def page(title, body):
    return (
        '<!doctype html><html lang="en"><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<title>{escape(title)}</title><style>{CSS}</style>'
        f'<a href="index.html">Question bank index</a><h1>{escape(title)}</h1>{body}</html>\n'
    )


def card(question, classification):
    qid = escape(question['id'])
    parts = [f'<article id="{qid}"><small>{qid} · {escape(classification["category"])}</small>']
    if 'review' in classification:
        parts.append(f'<p><strong>Category review</strong> · {escape(classification["review"])}</p>')
    if question.get('passage'):
        passage = question['passage']
        parts.append(f'<h3>{escape(passage["title"])}</h3><p>{escape(passage["text"])}</p>')
    parts.append(f'<p>{escape(question["stem"])}</p>')
    if question.get('diagram'):
        parts.append(question['diagram']['svg'])
    elif question.get('image'):
        source = question['image']
        parts.append(f'<img loading="lazy" src="{escape(source["dataUrl"])}" alt="{escape(source["alt"])}">')
    choices = ''.join(f'<li>{escape(choice)}</li>' for choice in question['choices'])
    guide = question['guide']
    parts.append(f'<ol type="A">{choices}</ol><details><summary>Answer and explanation</summary>'
                 f'<p>{escape(guide["correctChoiceId"])} · {escape(guide["explanation"])}</p></details></article>')
    return ''.join(parts)


def export(check):
    def read(relative):
        return json.loads((APP / relative).read_text())

    manifest = read('public/content/manifest.json')
    release = manifest['releaseId']
    payload = (APP / 'public' / manifest['bankUrl'].lstrip('/')).read_bytes()
    checksum = hashlib.sha256(payload).hexdigest()
    index = read(f'content/releases/{release}.classification.json')
    bank = json.loads(payload)
    if not (checksum == index['bankChecksum'] == manifest['checksum']
            and release == index['releaseId'] == bank['releaseId'] and index['schemaVersion'] == 1):
        raise SystemExit('Classification index does not match the active bank')
    questions = bank['questions']
    items = index['items']
    taxonomy = read('src/domain/skillCategories.json')
    if set(items) != {q['id'] for q in questions} or len(items) != len(questions):
        raise SystemExit('Classification index must cover each stable ID exactly once')
    counts = Counter()
    flagged = Counter()
    for q in questions:
        entry = items[q['id']]
        category = entry['category']
        if category not in taxonomy[q['section']]:
            raise SystemExit(f'Invalid category for {q["id"]}')
        key = q['section'], category
        counts[key] += 1
        flagged[key] += 'review' in entry
    files = {}
    body = f'<p>Release {escape(release)} · {len(questions):,} questions · {sum(flagged.values())} flagged for category review.</p>'
    markdown = [f'# HSPT category coverage\n\nRelease **{release}** · **{len(questions):,}** questions · '
                f'**{sum(flagged.values())}** flagged for category review.\n',
                '\n[Browse the categorized index](bank-index/index.html).\n',
        f'\n[Classification register](releases/{release}.classification.json) · '
        f'[Bank](../public/{manifest["bankUrl"].lstrip("/")}) · '
        f'[Release receipt](releases/{release}.receipt.json).\n',
                '\n| Section | Category | Count | Flagged |\n|---|---|---:|---:|\n']
    for section, labels in taxonomy.items():
        rows = []
        section_questions = [q for q in questions if q['section'] == section]
        for position, label in enumerate(labels, 1):
            count, pending = counts[section, label], flagged[section, label]
            rows.append(f'<tr><td><a href="{section}.html#category-{position}">{escape(label)}</a></td>'
                        f'<td>{count}</td><td>{pending}</td></tr>')
            markdown.append(f'| {section.title()} | {label} | {count} | {pending} |\n')
        body += (f'<h2><a href="{section}.html">{section.title()} · {len(section_questions)}</a></h2>'
                 '<table><thead><tr><th>Category</th><th>Count</th><th>Flagged</th></tr></thead>'
                 f'<tbody>{"".join(rows)}</tbody></table>')
        cards = []
        for position, label in enumerate(labels, 1):
            cards.append(f'<h2 id="category-{position}">{escape(label)} · {counts[section, label]}</h2>')
            cards.extend(card(q, items[q['id']]) for q in section_questions if items[q['id']]['category'] == label)
        files[f'bank-index/{section}.html'] = page(section.title(), ''.join(cards))
    markdown.append('\n## Items to review\n\n')
    if sum(flagged.values()):
        markdown.append('| Question ID | Proposed category | Review reason |\n|---|---|---|\n')
    else:
        markdown.append('All active questions have an editorial category disposition.\n')
    for q in questions:
        qid, section = q['id'], q['section']
        entry = items[qid]
        if 'review' in entry:
            markdown.append(f'| [{qid}](bank-index/{section}.html#{qid}) | {entry["category"]} | {entry["review"]} |\n')
    files['bank-index/index.html'] = page('HSPT question bank', body)
    files['QUESTION_BANK_INDEX.md'] = ''.join(markdown)
    for relative, output in files.items():
        file = APP / 'content' / relative
        if check:
            if not file.exists() or file.read_text() != output:
                raise SystemExit(f'Stale question bank index: {relative}')
        else:
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(output)
    print(f'{len(questions):,} questions, {len(counts)} populated categories, {sum(flagged.values())} flagged')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Fail if the existing index is stale.')
    export(parser.parse_args().check)
