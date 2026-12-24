"""Builds static GitHub Pages bundle in docs/index.html from GAS HTML templates."""
import os
import re

ROOT = os.path.dirname(os.path.abspath(__file__))
DOCS_DIR = os.path.join(ROOT, 'docs')


def read_text(name):
    with open(os.path.join(ROOT, name), 'r', encoding='utf-8') as f:
        return f.read()


def main():
    os.makedirs(DOCS_DIR, exist_ok=True)
    html = read_text('Index.html')

    # Inject config.js right before </head> so SMARTDASH_API_URL loads first
    html = html.replace('</head>', '  <script src="config.js"></script>\n</head>', 1)

    def repl(match):
        inc_name = match.group(1).strip()
        return read_text(inc_name + '.html')

    bundled = re.sub(r'<\?!=\s*include\([\'"]([^\'"]+)[\'"]\);\s*\?>', repl, html)

    out_path = os.path.join(DOCS_DIR, 'index.html')
    with open(out_path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(bundled)

    print(f'Built {out_path} ({os.path.getsize(out_path):,} bytes)')


if __name__ == '__main__':
    main()
