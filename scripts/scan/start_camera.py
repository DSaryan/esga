"""Pick a starting view for a splat from a COLMAP images.txt.

Uses the camera nearest the middle of the walk path, looking where it looked,
and the average camera "up" (COLMAP's y axis points down). Prints the fields
for the venue's `scan` entry: camera, target, up.
"""
import math
import sys


def rot(qw, qx, qy, qz):
    return [
        [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)],
        [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)],
        [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)],
    ]


def rt_mul(r, v):  # R^T v
    return [sum(r[i][j] * v[i] for i in range(3)) for j in range(3)]


def main(path):
    rows = [l.split() for l in open(path) if l.strip() and not l.startswith('#')][::2]
    cams = []
    for r in rows:
        qw, qx, qy, qz, tx, ty, tz = map(float, r[1:8])
        R = rot(qw, qx, qy, qz)
        c = [-x for x in rt_mul(R, [tx, ty, tz])]
        cams.append((c, rt_mul(R, [0, 0, 1]), [-x for x in rt_mul(R, [0, 1, 0])]))
    mid = [sum(c[0][i] for c in cams) / len(cams) for i in range(3)]
    spread = sum(math.dist(c[0], mid) for c in cams) / len(cams) or 1.0
    c, f, _ = min(cams, key=lambda k: math.dist(k[0], mid))
    up = [sum(k[2][i] for k in cams) for i in range(3)]
    n = math.hypot(*up) or 1.0
    up = [x / n for x in up]
    target = [c[i] + f[i] * spread for i in range(3)]
    fmt = lambda v: '[' + ', '.join(f'{x:.3f}' for x in v) + ']'
    print(f'camera: {fmt(c)}, target: {fmt(target)}, up: {fmt(up)}')


if __name__ == '__main__':
    main(sys.argv[1])
