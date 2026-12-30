#!/usr/bin/env python3
"""Build the claude.ai copy of Below the Glass · Delvers from the GitHub files.

The GitHub Pages site is this folder as-is (index.html + style.css + data.js +
adapter.js + config.js + app.js). The claude.ai artifact is one self-contained
page: this script inlines style.css, data.js and app.js into dist/claude.html.
adapter.js and config.js are left out there; claude.ai supplies window.claude.

Usage:  python3 build.py        -> writes dist/claude.html
Edit only style.css, data.js and app.js; never hand-edit dist/claude.html.
"""
import pathlib, re, sys

here = pathlib.Path(__file__).resolve().parent
css = (here / 'style.css').read_text(encoding='utf-8')
data = (here / 'data.js').read_text(encoding='utf-8')
app = (here / 'app.js').read_text(encoding='utf-8')

for name, src in (('data.js', data), ('app.js', app)):
    if re.search(r'</script', src, re.I):
        sys.exit(f'{name} contains "</script" and cannot be inlined safely')
data = data.replace('</', '<\\/')

page = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Below the Glass · Delvers</title>
<meta name="claude:search" content="A character builder, party tracker and GM toolkit for a Heart: The City Beneath tabletop campaign. Players fill one of six character slots with rules-aware pickers and tooltips; the GM runs stress, fallout, delves, sessions and a house-rules clock, and sees the party roll-up. Dark red horror styling.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Grenze+Gotisch:wght@600;700&family=Alegreya+Sans:wght@400;500;700&display=swap" rel="stylesheet">
<style>{css}</style></head><body>
<div id="root"></div>
<script>{data}</script>
<script>{app}</script></body></html>'''

out = here / 'dist' / 'claude.html'
out.parent.mkdir(exist_ok=True)
out.write_text(page, encoding='utf-8')
print(f'wrote {out} ({len(page):,} bytes)')
