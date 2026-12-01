"""Build the Chinese display-font subset (Noto Sans SC 300 / 400 -> 'InSe Display SC').

Only HEADLINE text uses this webfont (hero, page / section titles, paper and issue titles,
menu items). Body text uses the system Chinese font stack, so the file stays ~35 KB per weight.

usage (run from the repo root after every data.json change):
    pip install fonttools brotli
    python tools/subset-cjk.py --data data.json --strings tools/display-strings.txt --out fonts
    # Optional: --source C:/Windows/Fonts/NotoSansSC-VF.ttf

The two full source fonts (~8 MB each, SIL OFL 1.1) are downloaded once into .font-cache/
(add .font-cache/ to .gitignore). The script FAILS if any headline character is missing,
so a forgotten re-run is caught by CI / verify instead of silently falling back.
"""
import argparse, hashlib, json, sys, urllib.request
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SRC = {
    300: ('NotoSansSC-Light.otf', 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/SubsetOTF/SC/NotoSansSC-Light.otf'),
    400: ('NotoSansSC-Regular.otf', 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/SubsetOTF/SC/NotoSansSC-Regular.otf'),
}
PUNCT = '，。、；：？！“”‘’（）《》〈〉【】—…·「」'


def headline_text(data_path, strings_path):
    d = json.loads(Path(data_path).read_text(encoding='utf-8'))
    parts = [Path(strings_path).read_text(encoding='utf-8')]
    for p in d.get('papers', []):
        parts += [p.get('titleZh') or '', p.get('shortTitle') or '']
    for i in d.get('issues', []):
        parts += [i.get('title') or '']
    text = ''.join(parts)
    return {c for c in text if ord(c) >= 0x2E80} | set(PUNCT)


def source_font(cache, weight):
    name, url = SRC[weight]
    path = cache / name
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        print('downloading', url)
        urllib.request.urlretrieve(url, path)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default='data.json')
    ap.add_argument('--strings', default='tools/display-strings.txt')
    ap.add_argument('--out', default='fonts')
    ap.add_argument('--cache', default='.font-cache')
    ap.add_argument('--source', type=Path, help='Existing Noto Sans SC variable font')
    a = ap.parse_args()
    chars = headline_text(a.data, a.strings)
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    report = {}
    for w in (300, 400):
        if a.source:
            full = TTFont(a.source)
            if 'fvar' not in full:
                sys.exit('--source requires a variable font with a weight axis')
            font = instantiateVariableFont(full, {'wght': w}, inplace=True)
        else:
            font = TTFont(source_font(Path(a.cache), w))
        cmap = font.getBestCmap()
        missing = sorted(c for c in chars if ord(c) not in cmap)
        if missing:
            sys.exit(f'Noto Sans SC lacks: {"".join(missing)}')
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['kern', 'palt', 'locl']
        opts.hinting = False
        s = subset.Subsetter(opts)
        s.populate(text=''.join(sorted(chars)))
        s.subset(font)
        subfamily = 'Light' if w == 300 else 'Regular'
        renamed = {1: 'InSe Display SC', 2: subfamily, 4: 'InSe Display SC ' + subfamily,
                   6: 'InSeDisplaySC-' + subfamily, 16: 'InSe Display SC', 17: subfamily}
        for name_id, value in renamed.items():
            for name in font['name'].names:
                if name.nameID == name_id:
                    name.string = value
        font.flavor = 'woff2'
        target = out / f'inse-display-sc-{w}.woff2'
        font.save(target)
        blob = target.read_bytes()
        report[w] = {'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest()[:16]}
    (out / 'inse-display-sc.json').write_text(json.dumps({'chars': len(chars), 'files': report}, indent=1), encoding='utf-8')
    print('headline chars', len(chars), report)


if __name__ == '__main__':
    main()
