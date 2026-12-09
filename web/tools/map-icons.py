#!/usr/bin/env python3
# map-icons - draws the front page's Creative map icons (worker/img/maps/NAME.png, 128 px) from the station .dmm files:
# a top-down plan, floors coloured by department, space left clear, the main station only (shuttles and outposts cropped off).
# Run from anywhere after a map changes: python3 web/tools/map-icons.py (needs Pillow).
import collections, os, re
from PIL import Image, ImageFilter

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
out = os.path.join(root, "web/worker/img/maps")
MAPS = {"box": "BoxStation/BoxStation.dmm", "meta": "MetaStation/MetaStation.dmm", "delta": "Deltastation/DeltaStation2.dmm",
        "pubby": "PubbyStation/PubbyStation.dmm", "omega": "OmegaStation/OmegaStation.dmm", "cere": "Cerestation/cerestation.dmm"}
CMD, ENG, SCI = (60, 100, 170), (200, 160, 50), (140, 90, 180)
AREA = [("/area/maintenance", (70, 70, 74)), ("/area/security", (170, 60, 60)), ("/area/crew_quarters/heads", CMD), ("/area/bridge", CMD),
        ("/area/ai_monitored", CMD), ("/area/engine", ENG), ("/area/engineering", ENG), ("/area/atmos", ENG), ("/area/medical", (80, 170, 180)),
        ("/area/science", SCI), ("/area/toxins", SCI), ("/area/quartermaster", (150, 110, 70)), ("/area/hydroponics", (80, 150, 70)),
        ("/area/crew_quarters", (90, 140, 90)), ("/area/hallway", (175, 175, 180)), ("/area/chapel", (120, 120, 150)), ("/area/library", (120, 120, 150))]

def colour(d):
    if "/turf/closed/mineral" in d or "/turf/open/space" in d: return None
    a = re.search(r"/area/[\w/]+", d); a = a.group(0) if a else ""
    if a.startswith(("/area/space", "/area/mine", "/area/lavaland")) and "/turf/closed" not in d: return None
    if "/turf/closed" in d: return (40, 40, 46, 255)
    if "/obj/structure/window" in d or "/obj/structure/grille" in d: return (120, 170, 210, 255)
    return next((c for p, c in AREA if a.startswith(p)), (130, 130, 136)) + (255,)

for name, rel in MAPS.items():
    t = open(os.path.join(root, "_maps/map_files", rel)).read()
    keys = {m.group(1): colour(m.group(2)) for m in re.finditer(r'^"(\w+)" = \((.*?)\)\n', t, re.S | re.M)}
    cols = re.findall(r'^\((\d+),1,1\) = \{"\n(.*?)\n"\}', t, re.S | re.M)  # tgm format: one block per column, top row first
    W, H = len(cols), len(cols[0][1].split("\n"))
    im = Image.new("RGBA", (W, H))
    for x, body in cols:
        for y, k in enumerate(body.split("\n")):
            if keys.get(k): im.putpixel((int(x) - 1, y), keys[k])
    # keep the biggest blob of the blurred plan: the station itself
    mask = im.split()[3].filter(ImageFilter.BoxBlur(6)).point(lambda v: 255 if v > 90 else 0); px = mask.load()
    seen, best = set(), []
    for sx in range(W):
        for sy in range(H):
            if px[sx, sy] and (sx, sy) not in seen:
                q, pts = collections.deque([(sx, sy)]), []; seen.add((sx, sy))
                while q:
                    x, y = q.popleft(); pts.append((x, y))
                    for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                        if 0 <= n[0] < W and 0 <= n[1] < H and px[n] and n not in seen: seen.add(n); q.append(n)
                if len(pts) > len(best): best = pts
    keep = Image.new("L", (W, H)); [keep.putpixel(p, 255) for p in best]
    im.putalpha(Image.composite(im.split()[3], Image.new("L", (W, H)), keep.filter(ImageFilter.MaxFilter(7))))
    xs, ys = [p[0] for p in best], [p[1] for p in best]
    im = im.crop((min(xs), min(ys), max(xs) + 1, max(ys) + 1))
    s = max(im.size); sq = Image.new("RGBA", (s, s)); sq.paste(im, ((s - im.size[0]) // 2, (s - im.size[1]) // 2))
    sq.resize((128, 128), Image.LANCZOS).quantize(colors=64, method=Image.FASTOCTREE).save(os.path.join(out, name + ".png"), optimize=True)
    print(name)
