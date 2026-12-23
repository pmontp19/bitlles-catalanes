"""Textures de la pista de Vilanova a partir de les fotos del camp (IMG_1435…1448, 2000 px de costat llarg).

    pip install numpy pillow scipy opencv-python-headless
    python scripts/vilanova_fotos.py <carpeta amb 1437.jpg, 1440.jpg, 1444.jpg, 1445.jpg, 1446.jpg, 1448.jpg>

Les fotos originals no es distribueixen: només en surten retalls sense persones, matrícules ni metadades.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage as nd

FOTOS = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[1] / 'public/realisme/vilanova'
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(1446)


def foto(n):
    return cv2.imread(str(FOTOS / f'{n}.jpg')).astype(np.float32) / 255


def desa(nom, img, q=86):
    img = np.clip(img * 255 + .5, 0, 255).astype(np.uint8)
    op = [cv2.IMWRITE_WEBP_QUALITY, q] if nom.endswith('webp') else [cv2.IMWRITE_JPEG_QUALITY, q]
    cv2.imwrite(str(OUT / nom), img, op)
    print(nom, img.shape, (OUT / nom).stat().st_size // 1024, 'KB')


def rectifica(img, quad, w, h):
    """`quad`: cantonades a la foto (dalt-esquerra, dalt-dreta, baix-dreta, baix-esquerra)."""
    m = cv2.getPerspectiveTransform(np.float32(quad), np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    return cv2.warpPerspective(img, m, (w, h), flags=cv2.INTER_AREA if w < 600 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def aplana(img, sigma, forca=1.):
    """Treu la llum de la foto (ombres i degradats) i conserva el gra."""
    baix = cv2.GaussianBlur(img, (0, 0), sigma)
    return img * (baix.mean((0, 1)) / np.maximum(baix, .02)) ** forca


def encoixina(src, bons, W, H, p, s):
    """Quilting: pedaços de `src` cosits pel camí de menys diferència. El resultat es repeteix sense junta."""
    ok = nd.minimum_filter(bons.astype(np.uint8), size=p, origin=-(p // 2))[:-p, :-p]
    ys, xs = np.nonzero(ok)
    out = np.zeros((H, W, 3), np.float32)
    ple = np.zeros((H, W), bool)
    pas = p - s
    nx, ny = W // pas, H // pas
    for j in range(ny):
        for i in range(nx):
            yy = (np.arange(p) + round(j * H / ny)) % H
            xx = (np.arange(p) + round(i * W / nx)) % W
            vell, hi = out[np.ix_(yy, xx)], ple[np.ix_(yy, xx)]
            millor, cost = None, 1e9
            for k in rng.integers(len(ys), size=60):
                c = src[ys[k]:ys[k] + p, xs[k]:xs[k] + p]
                e = (((c - vell) ** 2).sum(2) * hi).sum()
                if e < cost:
                    millor, cost = c, e
            # Pes per distància a la zona buida, trencat pel mateix error: la junta segueix el gra.
            if hi.any():
                k = np.minimum(np.arange(p), p - 1 - np.arange(p))
                vora = np.minimum(k[:, None], k[None]).astype(np.float32)
                e = cv2.GaussianBlur(((millor - vell) ** 2).sum(2), (0, 0), 1.5)
                llindar = s * .5 + (nd.gaussian_filter(rng.standard_normal((p, p)), 3) * s * 1.1) + (e / (e.mean() + 1e-6) - 1) * 2
                a = np.where(hi, np.clip((vora - llindar) / 2.5 + .5, 0, 1), 1.)[..., None]
            else:
                a = 1.
            out[np.ix_(yy, xx)] = vell * (1 - a) + millor * a
            ple[np.ix_(yy, xx)] = True
    return out


def normal(alt, forca):
    dx = (np.roll(alt, 1, 1) - np.roll(alt, -1, 1)) * forca
    dy = (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * forca  # Y amunt, com vol three.
    n = np.dstack([np.ones_like(alt), dy, dx])  # BGR
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


def fbm(n, cel, oct):
    out = np.zeros((n, n), np.float32)
    pes = .5
    for _ in range(oct):
        g = np.pad(rng.random((cel, cel)).astype(np.float32), 2, mode='wrap')
        k = n / cel
        coords = np.meshgrid(np.arange(n) / k + 2, np.arange(n) / k + 2, indexing='ij')
        out += pes * nd.map_coordinates(g, coords, order=3, mode='wrap')
        cel, pes = cel * 2, pes / 2
    return out


def saulo():
    img = foto(1444)
    h, w = img.shape[:2]
    # La barra i el cordill són perpendiculars: d'aquí surt la inclinació de la càmera.
    f, cx, cy = 1.0 * h * .72, w / 2, h / 2
    a, b, c, d = (405, 945), (1200, 1255), (20, 1250), (760, 670)

    def terra(p, t):
        x, y = (p[0] - cx) / f, (p[1] - cy) / f
        z = np.cos(t) - y * np.sin(t)       # endavant
        avall = np.sin(t) + y * np.cos(t)
        return np.array([x / avall, z / avall])

    def angle(t):
        u, v = terra(b, t) - terra(a, t), terra(d, t) - terra(c, t)
        return abs(u @ v / np.linalg.norm(u) / np.linalg.norm(v))
    t = min(np.linspace(.5, 1.45, 400), key=angle)
    barra = np.linalg.norm(terra(b, t) - terra(a, t))
    print('inclinació', np.degrees(t), 'barra', barra, 'cos', angle(t))
    mm = .84 / barra / .001  # mil·límetres per unitat de terra (barra de 84 cm)
    pts = np.float32([[0, 600], [w, 600], [w, h - 10], [0, h - 10]])
    g = np.float32([terra(p, t) * mm for p in pts])
    x0, x1, z0, z1 = g[:, 0].min(), g[:, 0].max(), g[:, 1].min(), g[:, 1].max()
    dst = np.float32([[p[0] - x0, z1 - p[1]] for p in g])
    m = cv2.getPerspectiveTransform(pts, dst)
    W, H = int(x1 - x0), int(z1 - z0)
    pla = cv2.warpPerspective(img, m, (W, H), flags=cv2.INTER_CUBIC)
    mask = np.zeros((h, w), np.uint8)
    cv2.fillConvexPoly(mask, np.int32([[0, 1420], [1000, 1420], [1500, 1470], [1500, h - 12], [0, h - 12]]), 1)
    cv2.fillConvexPoly(mask, np.int32([[900, 640], [1500, 640], [1500, 900], [1250, 1150], [1000, 1050]]), 1)
    # Sense les herbes: excés de verd.
    verd = cv2.GaussianBlur(img, (0, 0), 3)
    herba = (2 * verd[..., 1] - verd[..., 2] - verd[..., 0] > .085).astype(np.uint8)
    mask[cv2.dilate(herba, np.ones((13, 13))) > 0] = 0
    bons = cv2.warpPerspective(mask, m, (W, H), flags=cv2.INTER_NEAREST) > 0
    print('pla', W, H, 'útil', bons.mean())
    net = aplana(pla, 42, .92)
    tile = encoixina(net, bons, 2048, 2048, 300, 70)
    tile = aplana(np.pad(tile, ((200, 200), (200, 200), (0, 0)), mode='wrap'), 60, .8)[200:-200, 200:-200]
    lum = tile @ np.float32([.114, .587, .299])
    alt = lum - nd.gaussian_filter(lum, 14, mode='wrap')
    alt = nd.gaussian_filter(alt, .7, mode='wrap')
    # Albedo: aixequem les ombres entre grans (les fa el relleu) i portem la mitjana al color del sauló sec.
    to = np.float32([.455, .575, .655])
    alb = tile / tile.mean((0, 1))
    alb = np.clip(1 + (alb - 1) * .62, .25, 1.75) * to
    desa('saulo.jpg', alb, 82)
    desa('saulo-normal.jpg', cv2.resize(normal(alt, 5.2), (2048, 2048)), 84)
    s = alt.std()
    ao = np.clip(.86 + alt / s * .12, .35, 1)
    rug = np.clip(.93 - alt / s * .03, .6, 1)
    desa('saulo-arm.jpg', cv2.resize(np.dstack([np.zeros_like(ao), rug, ao]), (1024, 1024), interpolation=cv2.INTER_AREA), 80)

    # Barra de formigó blanc picat.
    b0 = rectifica(img, [(432, 922), (1185, 1212), (1172, 1262), (398, 962)], 1024, 72)
    b0 = aplana(b0[14:-14, 20:-20], 24, 1)
    bona = np.ones(b0.shape[:2], bool)
    bona[:, 300:470] = False
    t2 = encoixina(b0, bona, 512, 128, 40, 12)
    desa('barra.jpg', np.clip(t2 / t2.mean((0, 1)) * np.float32([.74, .78, .8]), 0, 1), 86)


def trepig():
    """Relleu de sorra remoguda (IMG_1438): puntades, arrossegades i soles. RG = pendent, B = fons."""
    n = 1024
    a = (fbm(n, 5, 6) - .5) * .5 + (fbm(n, 26, 4) - .5) * .22
    Y, X = np.mgrid[0:n, 0:n].astype(np.float32)
    onda = fbm(n, 9, 4) - .5
    for _ in range(170):
        cx, cy, ang = rng.random() * n, rng.random() * n, rng.normal(0, .55) + (rng.random() < .2) * 1.5
        dx, dy = (X - cx + n / 2) % n - n / 2, (Y - cy + n / 2) % n - n / 2
        u, v = dx * np.cos(ang) + dy * np.sin(ang), -dx * np.sin(ang) + dy * np.cos(ang)
        llarg, ample = rng.uniform(12, 46) * rng.uniform(.5, 1), rng.uniform(4, 11)
        v = v + (u / llarg) ** 2 * ample * rng.uniform(-1.4, 1.4) + 42 * onda
        cos_ = np.exp(-(u / llarg) ** 4)
        f = rng.uniform(.05, .24)
        # Vall amb un cavalló de sorra a la banda on ha empès el peu.
        a -= f * cos_ * np.exp(-(v / ample) ** 2)
        a += f * .75 * cos_ * np.exp(-((v - ample * 1.5) / (ample * .9)) ** 2)
    for _ in range(16):  # Soles de sabata
        cx, cy, ang = rng.random() * n, rng.random() * n, rng.random() * 6.28
        dx, dy = (X - cx + n / 2) % n - n / 2, (Y - cy + n / 2) % n - n / 2
        u, v = dx * np.cos(ang) + dy * np.sin(ang), -dx * np.sin(ang) + dy * np.cos(ang)
        dins = 1 / (1 + np.exp((np.sqrt((u / 58) ** 2 + (v / (20 + 5 * np.sin(u * .045))) ** 2) - 1) * 14))
        a += dins * (-.05 + .035 * np.sin((u + v * v * .02) * .75))
    a += nd.gaussian_filter(rng.standard_normal((n, n)), 1.6, mode='wrap') * .09
    nrm = normal(a, 9)
    baix = np.clip(.5 + (a - nd.gaussian_filter(a, 26, mode='wrap')) * 1.6, 0, 1)
    desa('trepig.jpg', np.dstack([baix, nrm[..., 1], nrm[..., 2]]), 86)


def retols():
    p = rectifica(foto(1440), [(399, 553), (1196, 597), (1211, 1483), (404, 1480)], 512, 576)
    # La foto el té a l'ombra: neutralitzem el blau i estirem el blanc.
    fons = np.median(p[150:180, 60:450].reshape(-1, 3), 0)
    p = np.clip((p - .035) / (fons - .035) * .86, 0, 1)
    desa('plafo.webp', p, 88)
    # La pancarta fa panxa: la tallem en trams segons la vora de dalt i la de baix.
    img = foto(1445)
    dalt = [(795, 709), (875, 712), (985, 718), (1050, 726), (1118, 729), (1187, 735), (1255, 738), (1334, 741)]
    baix = [(803, 747), (875, 750), (985, 757), (1050, 762), (1118, 767), (1187, 773), (1255, 778), (1334, 784)]
    trams = []
    for i in range(7):
        w = round((dalt[i + 1][0] - dalt[i][0]) * 1.9)
        trams.append(rectifica(img, [(dalt[i][0], dalt[i][1] + 1), (dalt[i + 1][0], dalt[i + 1][1] + 1), baix[i + 1], baix[i]], w, 82))
    b = np.hstack(trams)
    b = cv2.resize(b, (1024, 96), interpolation=cv2.INTER_CUBIC)
    blanc = np.median(b[10:20, 420:560].reshape(-1, 3), 0)
    b = np.clip((b - .09) / (blanc - .09) * .84, 0, 1)
    desa('pancarta.webp', b, 88)


def plaques():
    """Plaques 1–16 amb xifres de plantilla, com les de la tanca (IMG_1436). Quadrícula de 4 × 4."""
    from PIL import Image, ImageDraw, ImageFont
    lletra = ImageFont.truetype('/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf', 232)
    full = np.zeros((1024, 1024, 3), np.float32)
    for k in range(16):
        t = str(k + 1)
        im = Image.new('L', (256, 256), 0)
        d = ImageDraw.Draw(im)
        x = 128 - (len(t) * 62 + (len(t) - 1) * 14) / 2
        for c in t:
            q = d.textbbox((0, 0), c, font=lletra)
            d.text((x + 31 - (q[0] + q[2]) / 2, 134 - (q[1] + q[3]) / 2), c, font=lletra, fill=255)
            # Ponts de la plantilla.
            if c in '02356890':
                d.rectangle([x + 27, 30, x + 35, 78], fill=0)
                d.rectangle([x + 27, 190, x + 35, 240], fill=0)
            elif c == '4':
                d.rectangle([x, 158, x + 40, 165], fill=0)
            x += 76
        tinta = np.asarray(im, np.float32) / 255
        gastat = fbm(256, 24, 3) * .7 + fbm(256, 4, 3) * .5
        tinta *= np.clip((gastat - .33) * 9, .12, 1)
        brut = fbm(256, 3, 5)[..., None]
        fons = np.float32([.80, .82, .82]) * (.90 + .16 * brut)
        full[k // 4 * 256:k // 4 * 256 + 256, k % 4 * 256:k % 4 * 256 + 256] = fons * (1 - tinta[..., None]) + np.float32([.13, .19, .10]) * tinta[..., None]
    desa('plaques.webp', full, 84)


def taulons():
    img = foto(1448)
    t = rectifica(img, [(10, 838), (575, 850), (572, 1062), (10, 1022)], 1024, 512)
    t = aplana(t, 110, .9)
    t = np.clip(t / t.mean((0, 1)) * np.float32([.24, .40, .60]), 0, 1)
    k = 90  # Junta horitzontal fosa
    rampa = np.linspace(0, 1, k)[None, :, None]
    t[:, :k] = t[:, :k] * rampa + t[:, -k:] * (1 - rampa)
    desa('taulons.jpg', cv2.resize(t[:, :-k], (1024, 512)), 82)


def retall(n, x0, y0, x1, y1, W, nom, esvaeix=.0, cupula=False):
    """Arbres retallats del cel. L'alfa surt de la barreja amb el blau i el color queda net de cel."""
    img = foto(n)[y0:y1, x0:x1]
    h, w = img.shape[:2]
    b, g, r = img[..., 0], img[..., 1], img[..., 2]
    ple = (b > r + .16) & (b > .55)
    cel = np.zeros_like(img)
    for c in range(3):  # El cel varia amb l'alçada: recta per files.
        ys = np.nonzero(ple)[0]
        k = np.polyfit(ys, img[..., c][ple], 1)
        cel[..., c] = np.polyval(k, np.clip(np.arange(h), ys.min(), ys.max()))[:, None]
    # Projecció del color entre el cel i el que hauria de ser fulla fosca o branca clara.
    blau, blau_cel = b - r, cel[..., 0] - cel[..., 2]
    a = 1 - np.clip((blau + .10) / (blau_cel * .74 + .10), 0, 1)
    a = np.clip(a * 1.7, 0, 1)
    # Una ombra blavosa sense cel a prop és fulla fosca, no pas cel.
    a = np.where(b < .22, 1, a)
    a = np.where(nd.maximum_filter(b, 5) < .42, 1, a)
    a[np.nonzero(ple)[0].max():] = 1
    col = (img - (1 - a[..., None]) * cel) / np.maximum(a[..., None], .12)
    col = np.clip(col, 0, 1)
    col[..., 0] = np.minimum(col[..., 0], col[..., 1:].mean(2) * .86)  # Cap fulla no és blava.
    vora = np.ones(w, np.float32)
    if esvaeix:
        k = int(w * esvaeix)
        vora[:k] = np.linspace(0, 1, k)
        vora[-k:] = np.linspace(1, 0, k)
        soroll = nd.zoom(rng.random((h // 9 + 2, w // 9 + 2)), 9, order=1)[:h, :w]
        # Més estret a dalt que a baix, amb brots.
        s2 = nd.zoom(rng.random((h // 40 + 2, w // 40 + 2)), 40, order=1)[:h, :w]
        puja = np.linspace(.42, 0, h)[:, None]
        a = a * np.clip((vora[None] * 1.6 - soroll * .35 - s2 * .55 - puja) * 5, 0, 1)
    if cupula:  # La foto talla la capçada per dalt: l'arrodonim amb un perfil de brots.
        x = np.linspace(-1, 1, w)
        sil = h * (.02 + .30 * np.abs(x - .25) ** 2.2) + 26 * nd.gaussian_filter1d(rng.standard_normal(w), 7) * 1.6 + 10 * nd.gaussian_filter1d(rng.standard_normal(w), 2) + 14
        soroll = nd.gaussian_filter(rng.standard_normal((h, w)), 1.6) * 16
        a = a * np.clip((np.arange(h)[:, None] - sil[None] + soroll) / 2 + .5, 0, 1)
    # Una sola capçada: sense trossos solts ni forats, on el retall només deixava taques de cel.
    marge = np.pad(nd.gaussian_filter(a, .7) > .62, ((0, 1), (0, 0)), constant_values=True)
    ple = nd.binary_fill_holes(nd.binary_opening(marge, iterations=2))[:-1]
    ple[:4] = ple[:, :3] = ple[:, -3:] = False
    et, n_et = nd.label(ple)
    ple = et == 1 + np.argmax(nd.sum(ple, et, range(1, n_et + 1)))
    # Color fiable: cap endins i sense blau. A la resta hi reflectim les fulles del costat, que són nítides.
    ferm = nd.binary_erosion(ple, iterations=2) & (nd.minimum_filter(a, 3) > .97) & (nd.gaussian_filter(blau, 1.2) < .02)
    ferm = nd.binary_opening(ferm, iterations=2)
    yy, xx = np.mgrid[:h, :w]
    ny, nx = nd.distance_transform_edt(~ferm, return_distances=False, return_indices=True)
    ry, rx = np.clip(2 * ny - yy, 0, h - 1), np.clip(2 * nx - xx, 0, w - 1)
    col = col[ny[ry, rx], nx[ry, rx]]
    # Vora de fulles: la distància al contorn, trencada per la llum de les fulles i brots de dues mides.
    dist = nd.distance_transform_edt(ple) - nd.distance_transform_edt(~ple)
    llum = col.mean(2)
    fulla = llum - nd.gaussian_filter(llum, 3)
    brots = sum(k * z / z.std() for k, z in ((1.5, nd.gaussian_filter(rng.standard_normal((h, w)), .8)), (1.6, nd.gaussian_filter(rng.standard_normal((h, w)), 2.4))))
    dist = dist - 2 + brots + 1.2 * fulla / fulla.std()
    a = np.clip(dist / 1.4 + .5, 0, 1)
    et, n_et = nd.label(a > .3)
    a = a * (et == 1 + np.argmax(nd.sum(a, et, range(1, n_et + 1))))
    a[:2] = 0
    a[:, :2] = a[:, -2:] = 0
    H = round(W * h / w)
    rgba = np.dstack([col, a])
    rgba = cv2.resize(rgba.astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
    nitid = cv2.GaussianBlur(rgba, (0, 0), 1.6)
    rgba[..., :3] = rgba[..., :3] + (rgba[..., :3] - nitid[..., :3]) * .55
    rgba[..., 3] = np.clip((rgba[..., 3] - .5) * 1.25 + .5, 0, 1)
    desa(nom, rgba, 84)


def bardissa():
    img = foto(1445)
    trossos = [(922, 505, 1040, 655), (1180, 520, 1375, 655), (1425, 540, 1570, 660)]
    h = 135
    src = np.hstack([aplana(img[y0:y0 + h, x0:x1], 40, .55) for x0, y0, x1, _ in trossos])
    bons = np.ones(src.shape[:2], bool)
    x = 0
    for x0, _, x1, _ in trossos:
        x += x1 - x0
        if x < src.shape[1]:
            bons[:, x - 1:x + 1] = False
    src = cv2.resize(src, None, fx=1.7, fy=1.7, interpolation=cv2.INTER_CUBIC)
    bons = cv2.resize(bons.astype(np.uint8), (src.shape[1], src.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
    t = encoixina(src, bons, 1024, 256, 92, 26)
    n = cv2.GaussianBlur(t, (0, 0), 1.5)
    desa('bardissa.jpg', t + (t - n) * .6, 84)


if __name__ == '__main__':
    nomes = sys.argv[2:]
    feines = {
        'saulo': saulo, 'trepig': trepig, 'retols': retols, 'plaques': plaques, 'taulons': taulons, 'bardissa': bardissa,
        'arbres': lambda: (
            retall(1437, 607, 118, 850, 458, 768, 'pins.webp', .2),
            retall(1446, 52, 482, 553, 786, 1024, 'arbreda.webp', .05),
            retall(1445, 1606, 264, 1905, 535, 768, 'alzines.webp', .16, True)),
    }
    for nom, f in feines.items():
        if not nomes or nom in nomes:
            f()
