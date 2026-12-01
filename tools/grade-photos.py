"""Grade source photos into the InSe monochrome photo set.

usage: python tools/grade-photos.py <folder-with-original-jpgs>
Output: assets/photos/<name>-<w>.avif / .webp + assets/photos/photos.json

Grade = grayscale -> 0.4% auto-levels -> per-photo gamma -> soft S-curve
        -> remap to [#0F0F10 .. #F2F2F0] so the photo edge melts into the dark tile colour.
No colour, no vignette, no grain, no blur. Red never appears inside a photo.
"""
import json, math, sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'photos'
WIDTHS = [640, 1280, 1920]
BLACK, WHITE = 0x0F, 0xF2          # tile #0F0F10 ... paper #F2F2F0

# name: (crop box as fractions l,t,r,b of the original, gamma, S-curve strength, focal x%, y%, alt)
PHOTOS = {
  'space-orbit':      ((0, .06, 1, .94), 1.10, .35, 50, 50, '国际空间站在地球轨道上运行，背景为地球边缘'),
  'space-station':    ((.08, .05, .92, .95), 1.00, .25, 50, 50, '黑色背景中的国际空间站结构'),
  'growth-furnace':   ((0, 0, 1, 1), 1.35, .45, 50, 45, '高温炉腔中发光的金属棒'),
  'growth-wafer':     ((0, .28, 1, .72), 1.25, .40, 50, 50, '近摄的半导体晶圆表面，芯片阵列呈规则网格'),
  'epitaxy-chamber':  ((0, 0, 1, 1), 1.30, .40, 35, 50, '不锈钢真空腔体与管路组成的大型实验装置'),
  'crystal-specimen': ((.06, .04, .94, .96), 1.05, .35, 50, 55, '黑色背景上的金属光泽晶体矿物样本'),
  'defect-microscope':((0, 0, 1, 1), 1.10, .35, 40, 45, '显微镜物镜与载物台特写'),
  'optics-laser':     ((0, 0, 1, 1), 0.90, .30, 60, 50, '黑暗中平行传播的激光光束'),
}

def curve(gamma, k):
    lut = []
    for i in range(256):
        x = (i / 255) ** gamma
        s = 1 / (1 + math.exp(-12 * (x - .5)))           # logistic S
        s0, s1 = 1 / (1 + math.exp(6)), 1 / (1 + math.exp(-6))
        s = (s - s0) / (s1 - s0)
        y = x * (1 - k) + s * k
        lut.append(round(BLACK + (WHITE - BLACK) * min(1, max(0, y))))
    return lut

def dotmap(img, cols=32):
    """4-bit luminance grid used as an instant dot-matrix placeholder (one hex digit per cell)."""
    rows = max(1, round(cols * img.height / img.width))
    small = img.resize((cols, rows), Image.BOX)
    return {'cols': cols, 'rows': rows, 'data': ''.join('%x' % (v >> 4) for v in small.getdata())}

def main(src):
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, (box, gamma, k, fx, fy, alt) in PHOTOS.items():
        im = Image.open(Path(src) / f'{name}.jpg').convert('RGB')
        W, H = im.size
        im = im.crop((round(box[0] * W), round(box[1] * H), round(box[2] * W), round(box[3] * H)))
        g = ImageOps.autocontrast(ImageOps.grayscale(im), cutoff=(.4, .4))
        g = g.point(curve(gamma, k))
        files = {}
        for w in WIDTHS:
            if w > g.width: continue
            r = g.resize((w, round(g.height * w / g.width)), Image.LANCZOS)
            for fmt, opts in (('avif', {'quality': 52, 'speed': 4}), ('webp', {'quality': 74, 'method': 6})):
                p = OUT / f'{name}-{w}.{fmt}'
                r.save(p, fmt.upper(), **opts)
                files[f'{w}.{fmt}'] = p.stat().st_size
        manifest[name] = {'w': g.width, 'h': g.height, 'focal': [fx, fy], 'alt': alt,
                          'widths': [w for w in WIDTHS if w <= g.width], 'bytes': files, 'dots': dotmap(g)}
        print(name, g.size, {k2: v for k2, v in files.items()})
    (OUT / 'photos.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
    (OUT / 'photos.js').write_text('window.INSE_PHOTOS = ' + json.dumps(
        manifest, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')

if __name__ == '__main__':
    main(sys.argv[1])
