"""Genera public/builder/*.webp a partir de las imágenes originales de art/.

Uso: uv run --no-project --with pillow --with numpy --with scipy python scripts/build-layers.py

- Limpia la transparencia de base, rellenos y coberturas, aclara el frosting y escala de 1254 a 1000.
- Termina con error si la silueta de una cobertura o un relleno difiere del rol base en más de 1 %.
- Recorta los chorros a 120 x 800 y corta las hojas de toppings en piezas sueltas.
- Escala las mangas pasteleras a 420 x 1008 sin recortar el cuadro: la punta queda siempre en el mismo sitio.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'art'
OUT = ROOT / 'public' / 'builder'
CANVAS = 1000
MAX_SILHOUETTE_DIFF = 0.01
COVERS = [
    'caramelo', 'chocolate', 'manjar', 'crocante-manzana', 'tres-leches', 'arandano',
    'fresa', 'frosting', 'avellana', 'nutella', 'lucuma', 'pistacho',
]
FILLINGS = ['chocolate', 'manjar', 'manzana', 'arandano', 'durazno', 'limon', 'avellana', 'nutella', 'lucuma', 'pistacho']
SHEETS = [
    ('chispas-chocolate', 'chispas-chocolate', 12),
    ('fresas', 'fresa', 5),
    ('pecanas', 'pecana', 12),
    ('arandanos', 'arandano', 10),
    ('durazno', 'durazno', 6),
    ('chispas-colores', 'chispas-colores', 12),
]
PIECE_MAX = 320
BAG_SIZE = (420, 1008)


def load(name):
    return np.array(Image.open(ART / f'{name}.png').convert('RGBA')).astype(float)


def clean_alpha(im):
    """Quita el velo casi transparente y las motas sueltas; el borde conserva su suavidad."""
    im = im.copy()
    a = np.clip((im[..., 3] - 12) * 255 / 243, 0, 255)
    lab, k = nd.label(a > 0)
    if k > 1:
        area = nd.sum(a > 0, lab, range(1, k + 1))
        small = np.isin(lab, [i + 1 for i in range(k) if area[i] < 0.01 * area.max()])
        a[small] = 0
    im[..., 3] = a
    return im


def lighten_frosting(im, base):
    rgb = im[..., :3]
    d = np.abs(rgb - base[..., :3]).sum(2)
    lum = rgb.mean(2)
    m = np.clip((d - 45) / 70, 0, 1) * np.clip((lum - 135) / 50, 0, 1)
    m = np.array(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(2))).astype(float)[..., None] / 255
    tone = np.clip(lum[..., None] * 1.10 + 6, 0, 255) * np.array([1.03, 1.0, .93])
    im[..., :3] = rgb * (1 - m * .78) + np.clip(tone, 0, 255) * m * .78
    return im


def save_webp(arr, path, quality=90):
    Image.fromarray(np.clip(arr, 0, 255).astype('uint8')).save(path, quality=quality, method=6)


def to_canvas(arr):
    return np.array(Image.fromarray(np.clip(arr, 0, 255).astype('uint8')).resize((CANVAS, CANVAS), Image.LANCZOS))


def build_covers():
    base_raw = load('base')
    base = clean_alpha(base_raw)
    base_mask = base[..., 3] >= 128
    ok = True
    save_webp(to_canvas(base), OUT / 'base.webp', 90)
    for n in COVERS:
        im = clean_alpha(load(n))
        diff = (im[..., 3] >= 128) != base_mask
        ratio = diff.sum() / base_mask.sum()
        print(f'{n}: silueta difiere {ratio:.2%}')
        if ratio > MAX_SILHOUETTE_DIFF:
            print(f'ERROR: la silueta de {n} difiere más de {MAX_SILHOUETTE_DIFF:.0%} del rol base', file=sys.stderr)
            ok = False
        if n == 'frosting':
            im = lighten_frosting(im, base_raw)
        save_webp(to_canvas(im), OUT / f'{n}.webp', 90)
    # Cada relleno tiene la espiral sola (fill-) y la espiral con el copito de la manga encima (inyectado-).
    for n in [f'{kind}-{f}' for f in FILLINGS for kind in ('fill', 'inyectado')]:
        im = clean_alpha(load(n))
        diff = (im[..., 3] >= 128) != base_mask
        ratio = diff.sum() / base_mask.sum()
        print(f'{n}: silueta difiere {ratio:.2%}')
        if ratio > MAX_SILHOUETTE_DIFF:
            print(f'ERROR: la silueta de {n} difiere más de {MAX_SILHOUETTE_DIFF:.0%} del rol base', file=sys.stderr)
            ok = False
        save_webp(to_canvas(im), OUT / f'{n}.webp', 90)
    return ok


def build_bags():
    """La manga conserva el cuadro completo (809 x 1942): la escena ubica la punta con coordenadas fijas."""
    for n in FILLINGS:
        im = Image.open(ART / f'manga-{n}.png').convert('RGBA')
        out = im.resize(BAG_SIZE, Image.LANCZOS)
        out.save(OUT / f'manga-{n}.webp', quality=88, method=6)
        a = np.array(out.getchannel('A'))
        ys, xs = np.where(a > 128)
        tip = xs[ys >= ys.max() - 4].mean()
        print(f'manga-{n}: {im.width}x{im.height} -> {out.width}x{out.height}, punta en ({tip:.1f}, {ys.max()})')


def build_streams():
    for n in COVERS:
        im = Image.open(ART / f'stream-{n}.png').convert('RGBA')
        a = np.array(im.getchannel('A'))
        cols = np.where((a > 40).any(0))[0]
        pad = 8
        x0, x1 = max(cols[0] - pad, 0), min(cols[-1] + 1 + pad, im.width)
        c = im.crop((x0, 0, x1, im.height))
        s = min(120 / c.width, 800 / c.height)
        c = c.resize((max(1, round(c.width * s)), max(1, round(c.height * s))), Image.LANCZOS)
        out = Image.new('RGBA', (120, 800))
        out.paste(c, ((120 - c.width) // 2, 0))
        out.save(OUT / f'{n}-stream.webp', quality=88, method=6)
        print(f'{n}-stream: {c.width}x{c.height} dentro de 120x800')


def cut_sheet(sheet, name, n):
    im = Image.open(ART / f'{sheet}.png').convert('RGBA')
    a = np.array(im.getchannel('A'))
    lab, k = nd.label(a > 40)
    area = nd.sum(a > 40, lab, range(1, k + 1))
    keep = [i + 1 for i in np.argsort(-area)[:n] if area[i] > 400]
    if len(keep) != n:
        raise SystemExit(f'ERROR: {sheet} tiene {len(keep)} piezas, se esperaban {n}')
    for j, i in enumerate(sorted(keep, key=lambda i: -area[i - 1])):
        m = nd.binary_dilation(lab == i, iterations=2)
        y, x = np.where(m)
        t = np.array(im)
        t[..., 3] = np.where(m, np.clip((t[..., 3].astype(float) - 30) * 255 / 225, 0, 255), 0)
        c = Image.fromarray(t).crop((x.min(), y.min(), x.max() + 1, y.max() + 1))
        s = max(c.size)
        q = Image.new('RGBA', (s, s))
        q.paste(c, ((s - c.width) // 2, (s - c.height) // 2))
        q.thumbnail((PIECE_MAX, PIECE_MAX), Image.LANCZOS)
        q.save(OUT / f'{name}-{j + 1}.webp', quality=88, method=6)
        print(f'{name}-{j + 1}: {q.width}px (origen {s}px)')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ok = build_covers()
    build_streams()
    build_bags()
    for sheet, name, n in SHEETS:
        cut_sheet(sheet, name, n)
    sys.exit(0 if ok else 1)


main()
