"""Build the Chinese webfont 'InSe Sans SC' (Noto Sans SC 300 / 400 / 500 subset).

Every Chinese character the site can show lives in this family: UI copy in index.html / app.js /
tools/display-strings.txt plus all text in data.json, candidates.json and devices/*.json.
Latin letters and numerals are served by Funnel Display (fonts/funnel-display-*.woff2);
only Chinese (and CJK punctuation) comes from this subset.

usage (run from the repo root after every data.json change):
    pip install fonttools brotli
    python tools/subset-sans.py
    # Optional: --source path/to/NotoSansSC-Variable.ttf (otherwise downloaded to .font-cache/)

The script FAILS if a character is missing from the source font, so a forgotten re-run is caught
instead of silently falling back to the system font.
"""
import argparse, hashlib, json, sys, urllib.request
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SRC_NAME = 'NotoSansSC-VF.ttf'
SRC_URL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf'
TEXT_FILES = [
    'index.html', 'app.js', 'data.json', 'candidates.json', 'reading-copy.html',
    'tools/display-strings.txt', 'devices/index.html', 'devices/devices.js',
    'devices/issue.js', 'devices/weekly.json',
]
PUNCT = '，。、；：？！“”‘’（）《》〈〉【】—…·「」『』～＋－×÷≈≤≥→←↑↓±'


def site_text(repo):
    parts = [PUNCT]
    for name in TEXT_FILES:
        path = repo / name
        if path.exists():
            parts.append(path.read_text(encoding='utf-8', errors='ignore'))
    return {c for c in ''.join(parts) if ord(c) >= 0x2E80}


def source_font(cache, given):
    if given:
        return Path(given)
    path = cache / SRC_NAME
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        print('downloading', SRC_URL)
        urllib.request.urlretrieve(SRC_URL, path)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', default='.')
    ap.add_argument('--out', default='fonts')
    ap.add_argument('--cache', default='.font-cache')
    ap.add_argument('--source', help='Noto Sans SC variable TTF (wght axis)')
    a = ap.parse_args()
    repo = Path(a.repo)
    chars = site_text(repo)
    source = source_font(repo / a.cache, a.source)
    out = repo / a.out
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    for w, sub in ((300, 'Light'), (400, 'Regular'), (500, 'Medium')):
        full = TTFont(source)
        if 'fvar' not in full:
            sys.exit('--source requires a variable font with a wght axis')
        font = instantiateVariableFont(full, {'wght': w}, inplace=True)
        cmap = font.getBestCmap()
        missing = sorted(c for c in chars if ord(c) not in cmap)
        if missing:
            sys.exit('Noto Sans SC lacks: ' + ''.join(missing))
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['kern', 'palt', 'locl']
        opts.hinting = False
        opts.name_IDs = ['*']; opts.name_legacy = True; opts.name_languages = ['*']
        s = subset.Subsetter(opts)
        s.populate(text=''.join(sorted(chars)))
        s.subset(font)
        for rec in font['name'].names:
            try:
                rec.toUnicode()
            except Exception:
                continue
            if rec.nameID in (1, 16): rec.string = 'InSe Sans SC'
            elif rec.nameID in (2, 17): rec.string = sub
            elif rec.nameID == 4: rec.string = 'InSe Sans SC ' + sub
            elif rec.nameID == 6: rec.string = 'InSeSansSC-' + sub
        font.flavor = 'woff2'
        target = out / f'inse-sans-sc-{w}.woff2'
        font.save(target)
        data = target.read_bytes()
        report[str(w)] = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()[:16]}
        print('wrote', target, len(data), 'bytes')
    (out / 'inse-sans-sc.json').write_text(json.dumps({'chars': len(chars), 'files': report}, indent=1), encoding='utf-8')
    print('chars:', len(chars))


if __name__ == '__main__':
    main()
