#!/usr/bin/env python3
"""Делает из фото мультяшные портреты-медальоны для заставки игры.

Запуск: python3 tools/cartoonize.py
Читает references/*.jpg, пишет assets/mir.png и assets/yas.png.

Что делает:
  1. Вырезает голову ребёнка по заданной вручную маске (овал лица + волосы + плечи).
     Всё остальное (другие люди, комната) заменяется мультяшным фоном,
     чтобы в игру не попали посторонние.
  2. Сглаживает кожу и фон с сохранением границ (двусторонний фильтр),
     сводит цвета к небольшой палитре — плоские «мультяшные» заливки.
  3. Обводит черты лица и силуэт тёмной линией.
  4. Вписывает в овальную рамку с прозрачным фоном.
Нужны только Pillow и numpy.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
REF = os.path.join(ROOT, 'references')
OUT = os.path.join(ROOT, 'assets')

# Координаты — в пикселях исходного фото.
PORTRAITS = {
    'mir': {
        'src': 'photo_2026-12-14_14-27-10.jpg',
        'box': (300, 215, 735, 775),          # кадр (лево, верх, право, низ)
        'ellipses': [(519, 500, 150, 172)],   # лицо и уши: центр x, y, радиусы rx, ry
        'polys': [[(430, 640), (605, 640), (735, 775), (300, 775)]],  # шея и плечи
        # области, где берём только тёмные пиксели (волосы)
        'hair_polys': [[(384, 505), (376, 400), (386, 315), (435, 266), (520, 252),
                        (598, 276), (652, 324), (680, 410), (672, 505)]],
        'hair_luma': 115,
        'tone': (0.96, 1.0, 1.03), 'sat': 1.05, 'bright': 1.06, 'flat': 0.45,
        'bg': ((150, 215, 255), (235, 248, 255)),
        'ring': (47, 95, 224),
    },
    'yas': {
        'src': 'photo_2026-12-14_15-57-11.jpg',
        'box': (110, 20, 935, 1060),
        'ellipses': [(503, 660, 247, 342)],
        'polys': [[(275, 880), (760, 880), (935, 1060), (195, 1060)]],
        'hair_polys': [
            [(245, 40), (335, 25), (505, 175), (525, 285), (440, 290), (330, 200)],   # верхний хвостик
            [(110, 265), (250, 245), (345, 330), (330, 440), (205, 425), (115, 330)],  # левый
            [(615, 270), (815, 185), (935, 275), (925, 440), (775, 455), (640, 365)],  # правый
            [(300, 230), (720, 230), (760, 420), (260, 420)],                         # макушка
        ],
        'hair_luma': 120,
        'tone': (1.06, 1.0, 0.93), 'sat': 1.3, 'bright': 1.08, 'flat': 0.35,
        'bg': ((255, 190, 225), (255, 240, 248)),
        'ring': (255, 79, 154),
    },
}

W_OUT, H_OUT = 300, 370      # размер готового медальона
WORK_W = 440                 # ширина рабочего изображения


def bilateral(img, r=4, ss=3.0, sr=22.0):
    h, w, _ = img.shape
    pad = np.pad(img, ((r, r), (r, r), (0, 0)), mode='reflect')
    out = np.zeros_like(img)
    wsum = np.zeros((h, w), dtype=np.float32)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            ws = np.exp(-(dx * dx + dy * dy) / (2 * ss * ss))
            sh = pad[r + dy:r + dy + h, r + dx:r + dx + w]
            diff = ((sh - img) ** 2).sum(axis=2)
            wt = ws * np.exp(-diff / (2 * sr * sr))
            out += wt[..., None] * sh
            wsum += wt
    return out / wsum[..., None]


def build_mask(cfg, size, scale, ox, oy):
    """Маска ребёнка (0..255) в координатах кадра."""
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    tr = lambda p: ((p[0] - ox) * scale, (p[1] - oy) * scale)
    for cx, cy, rx, ry in cfg['ellipses']:
        x, y = tr((cx, cy))
        d.ellipse([x - rx * scale, y - ry * scale, x + rx * scale, y + ry * scale], fill=255)
    for poly in cfg['polys']:
        d.polygon([tr(p) for p in poly], fill=255)
    return m, tr


def make(name, cfg):
    src = Image.open(os.path.join(REF, cfg['src'])).convert('RGB')
    l, t, r, b = cfg['box']
    scale = WORK_W / (r - l)
    crop = src.crop(cfg['box'])
    size = (WORK_W, round((b - t) * scale))
    crop = crop.resize(size, Image.LANCZOS)
    arr = np.asarray(crop).astype(np.float32)

    mask, tr = build_mask(cfg, size, scale, l, t)
    # Волосы (хвостики): берём только тёмные и оранжевые пиксели внутри областей
    if cfg['hair_polys']:
        hp = Image.new('L', size, 0)
        dh = ImageDraw.Draw(hp)
        for poly in cfg['hair_polys']:
            dh.polygon([tr(p) for p in poly], fill=255)
        luma = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        orange = (arr[..., 0] - arr[..., 2] > 60) & (arr[..., 0] > 150) & (arr[..., 1] < 150)
        notblue = np.clip((arr[..., 0] + 25 - arr[..., 2]) / 20, 0, 1)   # синие столы — не волосы
        notred = np.clip((70 - (arr[..., 0] - arr[..., 1])) / 20, 0, 1)   # красные стулья — не волосы
        dark = np.clip((cfg['hair_luma'] - luma) / 35, 0, 1) * notblue * notred
        hair = np.maximum(dark, orange.astype(np.float32))
        # «открытие» убирает одиночные тёмные крапинки фона
        hair_img = Image.fromarray((hair * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
        hair_m = np.minimum(np.asarray(hair_img), np.asarray(hp))
        mask = Image.fromarray(np.maximum(np.asarray(mask), hair_m).astype(np.uint8))
    mask = mask.filter(ImageFilter.GaussianBlur(2.5))
    ma = np.asarray(mask).astype(np.float32)[..., None] / 255

    # мультяшный фон: вертикальный градиент
    c1, c2 = (np.array(c, dtype=np.float32) for c in cfg['bg'])
    ys = np.linspace(0, 1, size[1], dtype=np.float32)[:, None, None]
    bg = c1 * (1 - ys) + c2 * ys
    bg = np.broadcast_to(bg, arr.shape)

    # цветокоррекция, сглаживание и плоские цвета
    arr = np.clip(arr * np.array(cfg['tone'], dtype=np.float32), 0, 255)
    sm = arr
    for sr in (30.0, 26.0, 20.0):
        sm = bilateral(sm, 4, 3.0, sr)
    comp = sm * ma + bg * (1 - ma)
    img = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8))
    img = ImageEnhance.Color(img).enhance(cfg['sat'])
    img = ImageEnhance.Brightness(img).enhance(cfg['bright'])
    img = img.filter(ImageFilter.MedianFilter(5))
    q = img.quantize(colors=18, method=Image.Quantize.MEDIANCUT, kmeans=3, dither=Image.Dither.NONE).convert('RGB')
    q = q.filter(ImageFilter.ModeFilter(7)).filter(ImageFilter.SMOOTH)
    # плоские цвета подмешиваем частично, чтобы кожа не шла пятнами
    smooth = np.asarray(img.filter(ImageFilter.GaussianBlur(1))).astype(np.float32)
    q = Image.fromarray(np.clip(smooth * (1 - cfg['flat']) + np.asarray(q).astype(np.float32) * cfg['flat'], 0, 255).astype(np.uint8))

    # контуры: разность гауссиан (чистые линии по чертам лица) + силуэт по маске
    gray = Image.fromarray(np.clip(sm * ma + bg * (1 - ma), 0, 255).astype(np.uint8)).convert('L')
    g1 = np.asarray(gray.filter(ImageFilter.GaussianBlur(1.4))).astype(np.float32)
    g2 = np.asarray(gray.filter(ImageFilter.GaussianBlur(3.2))).astype(np.float32)
    dog = g1 - g2
    lines = np.clip((-dog - 5.5) / 4.0, 0, 1)
    lines = np.asarray(Image.fromarray((lines * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))).astype(np.float32) / 255
    edge = np.asarray(mask.filter(ImageFilter.FIND_EDGES)).astype(np.float32)
    sil = np.asarray(Image.fromarray(np.clip(edge * 3, 0, 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))).astype(np.float32) / 255
    la = np.maximum(lines, sil)[..., None] * 0.8
    ink = np.array([45, 28, 22], dtype=np.float32)
    out = np.asarray(q).astype(np.float32) * (1 - la) + ink * la
    out = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))

    # вписать в овальный медальон
    out = out.resize((W_OUT, round(size[1] * W_OUT / size[0])), Image.LANCZOS)
    if out.height < H_OUT:
        pad = Image.new('RGB', (W_OUT, H_OUT), cfg['bg'][1])
        pad.paste(out, (0, 0))
        out = pad
    out = out.crop((0, 0, W_OUT, H_OUT))
    medal = Image.new('RGBA', (W_OUT, H_OUT), (0, 0, 0, 0))
    ring = 10
    om = Image.new('L', (W_OUT * 2, H_OUT * 2), 0)
    ImageDraw.Draw(om).ellipse([ring * 2, ring * 2, W_OUT * 2 - ring * 2, H_OUT * 2 - ring * 2], fill=255)
    om = om.resize((W_OUT, H_OUT), Image.LANCZOS)
    rm = Image.new('L', (W_OUT * 2, H_OUT * 2), 0)
    ImageDraw.Draw(rm).ellipse([0, 0, W_OUT * 2 - 1, H_OUT * 2 - 1], fill=255)
    rm = rm.resize((W_OUT, H_OUT), Image.LANCZOS)
    medal.paste(Image.new('RGBA', (W_OUT, H_OUT), cfg['ring'] + (255,)), (0, 0), rm)
    wm = Image.new('L', (W_OUT * 2, H_OUT * 2), 0)
    ImageDraw.Draw(wm).ellipse([ring, ring, W_OUT * 2 - ring, H_OUT * 2 - ring], fill=255)
    wm = wm.resize((W_OUT, H_OUT), Image.LANCZOS)
    medal.paste(Image.new('RGBA', (W_OUT, H_OUT), (255, 255, 255, 255)), (0, 0), wm)
    medal.paste(out.convert('RGBA'), (0, 0), om)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.png')
    medal.save(path, optimize=True)
    print(path, medal.size, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    for n, c in PORTRAITS.items():
        make(n, c)
