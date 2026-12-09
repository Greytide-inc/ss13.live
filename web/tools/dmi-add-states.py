#!/usr/bin/env python3
# dmi-add-states.py - Adds one-frame, one-dir states to a .dmi (BYOND sprite sheet), growing the sheet by rows, and writes the Description as zTXt as BYOND does.
# Usage (from the repo root): python3 web/tools/dmi-add-states.py icons/mob/screen_ghost.dmi state1=pic1.png [state2=pic2.png ...]
# Each picture must be one frame (the sheet's width x height). A state that already exists is replaced in place.
import struct, sys, zlib, io
from PIL import Image, PngImagePlugin

def read_desc(path):
	d = open(path, 'rb').read(); i = 8
	while i < len(d):
		n, = struct.unpack('>I', d[i:i + 4]); t = d[i + 4:i + 8]
		if t == b'zTXt':
			c = d[i + 8:i + 8 + n]; k = c.index(b'\0')
			if c[:k] == b'Description': return zlib.decompress(c[k + 2:]).decode()
		i += 12 + n
	raise SystemExit(f'{path}: no zTXt Description')

def parse(desc):
	head, states, cur = [], [], None
	for line in desc.splitlines():
		if line.startswith('state = '): cur = [line]; states.append(cur)
		elif line.startswith('# END'): cur = None
		elif cur is not None: (cur.append(line) if line.strip() else None)
		elif not line.startswith('# BEGIN') and line.strip(): head.append(line)
	return head, states

def frames_of(st):
	v = {l.strip().split(' = ')[0]: l.strip().split(' = ')[1] for l in st[1:] if ' = ' in l}
	return int(v.get('dirs', 1)) * int(v.get('frames', 1))

path, pairs = sys.argv[1], [a.split('=', 1) for a in sys.argv[2:]]
head, states = parse(read_desc(path))
W = int([l for l in head if 'width' in l][0].split('=')[1]); H = int([l for l in head if 'height' in l][0].split('=')[1])
sheet = Image.open(path).convert('RGBA'); cols = sheet.width // W
frames = []
for idx in range(sum(frames_of(s) for s in states)):
	x, y = idx % cols * W, idx // cols * H
	frames.append(sheet.crop((x, y, x + W, y + H)))
for name, pic in pairs:
	im = Image.open(pic).convert('RGBA')
	assert im.size == (W, H), f'{pic} is {im.size}, not {(W, H)}'
	at, start = None, 0
	for s in states:
		if s[0] == f'state = "{name}"': at = start; assert frames_of(s) == 1, f'{name} has more than one frame'
		start += frames_of(s)
	if at is None: states.append([f'state = "{name}"', '\tdirs = 1', '\tframes = 1']); frames.append(im)
	else: frames[at] = im
rows = -(-len(frames) // cols)
out = Image.new('RGBA', (cols * W, rows * H), (0, 0, 0, 0))
for idx, fr in enumerate(frames): out.paste(fr, (idx % cols * W, idx // cols * H))
desc = '# BEGIN DMI\n' + '\n'.join(head) + '\n' + '\n'.join('\n'.join(s) for s in states) + '\n# END DMI\n'
buf = io.BytesIO(); out.save(buf, 'PNG'); png = buf.getvalue()
chunk = b'Description\0\0' + zlib.compress(desc.encode())
z = struct.pack('>I', len(chunk)) + b'zTXt' + chunk + struct.pack('>I', zlib.crc32(b'zTXt' + chunk) & 0xffffffff)
end = 8 + 12 + struct.unpack('>I', png[8:12])[0]  # after IHDR
open(path, 'wb').write(png[:end] + z + png[end:])
print(f'{path}: {len(states)} states, {len(frames)} frames, sheet {out.width}x{out.height}')
