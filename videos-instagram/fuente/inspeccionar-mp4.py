import sys
from pathlib import Path
import struct

def boxes(data, start=0, end=None):
    end = len(data) if end is None else end
    i = start
    while i + 8 <= end:
        size = int.from_bytes(data[i:i+4], 'big')
        typ = data[i+4:i+8].decode('latin1')
        head = 8
        if size == 1:
            size = int.from_bytes(data[i+8:i+16], 'big')
            head = 16
        elif size == 0:
            size = end - i
        if size < head or i + size > end:
            break
        yield i, size, typ, head
        i += size

def find(data, start, end, names, depth=0, out=None):
    if out is None: out = []
    for i, size, typ, head in boxes(data, start, end):
        if typ in names:
            out.append((i, size, typ, head))
        if typ in ('moov','trak','mdia','minf','stbl','edts','udta','mvex','moof','traf'):
            find(data, i+head, i+size, names, depth+1, out)
    return out

def duration(path):
    data = Path(path).read_bytes()
    print('\nFILE', path, 'bytes', len(data))
    # top-level
    for i,size,typ,head in boxes(data):
        print('top', typ, 'at', i, 'size', size)
    for i,size,typ,head in find(data, 0, len(data), {'mvhd'}):
        c = data[i+head:i+size]
        ver = c[0]
        if ver == 0:
            ts = int.from_bytes(c[12:16],'big'); d = int.from_bytes(c[16:20],'big')
        else:
            ts = int.from_bytes(c[20:24],'big'); d = int.from_bytes(c[24:32],'big')
        print('mvhd version',ver,'timescale',ts,'duration',d,'seconds', d/ts if ts else None)
    for i,size,typ,head in find(data, 0, len(data), {'mdhd'}):
        c = data[i+head:i+size]
        ver = c[0]
        if ver == 0:
            ts = int.from_bytes(c[12:16],'big'); d = int.from_bytes(c[16:20],'big')
        else:
            ts = int.from_bytes(c[20:24],'big'); d = int.from_bytes(c[24:32],'big')
        print('mdhd version',ver,'timescale',ts,'duration',d,'seconds', d/ts if ts else None)
    for i,size,typ,head in find(data, 0, len(data), {'hdlr','stsd','stts','tfdt'}):
        c = data[i+head:i+size]
        if typ == 'hdlr':
            print('hdlr', c[8:12])
        elif typ == 'stsd':
            n = int.from_bytes(c[4:8],'big')
            if n:
                print('stsd entries', n, 'first codec', c[12:16])
        elif typ == 'tfdt':
            ver = c[0]
            t = int.from_bytes(c[4:8],'big') if ver == 0 else int.from_bytes(c[4:12],'big')
            print('tfdt baseMediaDecodeTime', t)

if __name__ == '__main__':
    for p in sys.argv[1:]:
        duration(p)
