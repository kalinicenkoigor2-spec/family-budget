#!/usr/bin/env python3
"""Normalize ZIP layout to the historical FamilyBudget 1.2.16 release.

Only ZIP metadata is changed: payloads remain compressed exactly as produced by
Android build tools. A fixed ZIP timestamp, file mode and uid/gid avoid host
metadata differences. The Android alignment extra field is the one written by
apksigner in the historical release. No APK signing material is used.
"""
import io, struct, sys, zipfile
from pathlib import Path

src, dst = map(Path, sys.argv[1:])
data = src.read_bytes()
with zipfile.ZipFile(io.BytesIO(data)) as archive:
    out = bytearray()
    offsets = {}
    entries = archive.infolist()
    for i in entries:
        start = i.header_offset
        h = bytearray(data[start:start+30])
        n, e = struct.unpack_from('<HH', h, 26)
        name = data[start+30:start+30+n]
        payload = data[start+30+n+e:start+30+n+e+i.compress_size]
        assert not i.flag_bits & 8, 'Unexpected data descriptor'
        extra = data[start+30+n:start+30+n+e]
        if i.compress_type == zipfile.ZIP_STORED:
            # Alignment block (ID 0xd935), at least six bytes.
            pad = (-(len(out)+30+n+6)) % 4
            extra = struct.pack('<HHH', 0xd935, 2+pad, 4)+b'\0'*pad
        struct.pack_into('<H', h, 28, len(extra))
        offsets[i.filename] = len(out)
        out += h+name+extra+payload
    central_start = len(out)
    cursor = archive.start_dir
    for i in entries:
        h = bytearray(data[cursor:cursor+46])
        assert h[:4] == b'PK\x01\x02'
        n,e,c = struct.unpack_from('<HHH', h, 28)
        name = data[cursor+46:cursor+46+n]
        extra = data[cursor+46+n:cursor+46+n+e]
        comment = data[cursor+46+n+e:cursor+46+n+e+c]
        cursor += 46+n+e+c
        if i.filename == 'classes.dex':
            # The legacy packaging used the conventional user and group 1000.
            extra = bytes.fromhex('5554050003e1da2f6b75780b000104e803000004e8030000')
            struct.pack_into('<H', h, 30, len(extra))
        struct.pack_into('<I', h, 42, offsets[i.filename])
        out += h+name+extra+comment
    central_size=len(out)-central_start
    eocd=bytearray(data[cursor:])
    assert eocd[:4] == b'PK\x05\x06'
    struct.pack_into('<II', eocd, 12, central_size, central_start)
    out += eocd
    dst.write_bytes(out)
with zipfile.ZipFile(dst) as rebuilt, zipfile.ZipFile(src) as original:
    assert rebuilt.testzip() is None
    assert rebuilt.namelist()==original.namelist()
    assert all(rebuilt.read(n)==original.read(n) for n in rebuilt.namelist())
