# Draws Spider's toolbar icon (orange tile, white spider) as PNGs. Stdlib only.
import math, struct, zlib, sys, os

def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))

LEGS = []
for side in (-1, 1):
    for (a1, a2, r1, r2) in ((-60, -100, .30, .44), (-20, -40, .32, .46), (20, 40, .32, .46), (60, 100, .30, .44)):
        x0, y0 = .5, .53
        k1 = (x0 + side * r1 * math.cos(math.radians(a1)) * .9, y0 + r1 * math.sin(math.radians(a1)) * .9)
        k2 = (k1[0] + side * .13 * math.cos(math.radians(a2)) * -1 * -1, k1[1] + .17 * math.sin(math.radians(a2)) * .9 + .05)
        LEGS.append(((x0, y0), k1)); LEGS.append((k1, k2))

def pixel(x, y):
    # rounded orange tile
    r = .2
    cx, cy = min(max(x, r), 1 - r), min(max(y, r), 1 - r)
    if math.hypot(x - cx, y - cy) > r:
        return (0, 0, 0, 0)
    white = False
    if math.hypot((x - .5) / .17, (y - .58) / .2) <= 1: white = True        # abdomen
    if math.hypot(x - .5, y - .36) <= .1: white = True                       # head
    for (a, b) in LEGS:
        if seg_dist(x, y, a[0], a[1], b[0], b[1]) <= .035: white = True
    return (255, 255, 255, 255) if white else (232, 89, 12, 255)

def png(size, path):
    ss = 4
    rows = []
    for j in range(size):
        row = bytearray([0])
        for i in range(size):
            acc = [0, 0, 0, 0]
            for sj in range(ss):
                for si in range(ss):
                    p = pixel((i + (si + .5) / ss) / size, (j + (sj + .5) / ss) / size)
                    for k in range(4): acc[k] += p[k]
            row += bytes(int(v / (ss * ss)) for v in acc)
        rows.append(bytes(row))
    raw = b"".join(rows)
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) + \
        chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    open(path, "wb").write(data)

out = sys.argv[1]
for s in (16, 32, 48, 128):
    png(s, os.path.join(out, "%d.png" % s))
print("icons ok")
