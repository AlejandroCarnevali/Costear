import sys
from pathlib import Path

def boxes(data, start=0, end=None):
    end = len(data) if end is None else end
    i = start
    while i + 8 <= end:
        size = int.from_bytes(data[i:i+4], 'big')
        typ = data[i+4:i+8].decode('latin1')
        head = 8
        if size == 1:
            size = int.from_bytes(data[i+8:i+16], 'big'); head = 16
        elif size == 0:
            size = end - i
        if size < head or i + size > end:
            break
        yield i, size, typ, head
        i += size

def hijos(data, start, end, typ):
    out = []
    for i, size, t, h in boxes(data, start, end):
        if t == typ:
            out.append((i, size, h))
    return out

def analizar(path):
    data = Path(path).read_bytes()
    print('FILE', path)
    print('bytes', len(data))
    # moof > traf > {tfhd, trun}
    for mi, ms, mh in hijos(data, 0, len(data), 'moof'):
        print('moof', mi, 'size', ms)
        for ti, ts, th in hijos(data, mi+mh, mi+ms, 'traf'):
            track = None; samples = 0; duration = None
            for bi, bs, typ, bh in boxes(data, ti+th, ti+ts):
                if bi + bs > ti + ts: break
                c = data[bi+bh:bi+bs]
                if typ == 'tfhd':
                    flags = int.from_bytes(c[0:4], 'big') & 0xffffff
                    track = int.from_bytes(c[4:8], 'big')
                elif typ == 'trun':
                    flags = int.from_bytes(c[0:4], 'big') & 0xffffff
                    samples = int.from_bytes(c[4:8], 'big')
                    # parse per-sample durations if flag 0x100
                    off = 8
                    if flags & 0x1:
                        off += 4
                    if flags & 0x4:
                        off += 4
                    if flags & 0x100:
                        # sample durations and sizes maybe
                        total = 0
                        for k in range(samples):
                            dur = int.from_bytes(c[off:off+4], 'big'); off += 4
                            if flags & 0x200: off += 4
                            if flags & 0x400: off += 4
                            if flags & 0x800: off += 4
                            total += dur
                        duration = total
                if typ == 'trun':
                    print('  traf track', track, 'samples', samples, 'duration', duration, 'flags', hex(flags))
    # count top-level moof only enough
if __name__ == '__main__':
    for p in sys.argv[1:]:
        analizar(p)
