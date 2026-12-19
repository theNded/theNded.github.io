"""Prepare immutable, lossless HTTP assets for the static Life viewer. No uploads."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PART = 8 * 1024 * 1024
STRIDE = 56  # Fourteen float32 fields in the SHARP vertex record.


def shuffle(data):
    # Group corresponding bytes of adjacent records. The fixed alignment of
    # the PLY header is immaterial. A short last row is preserved as well.
    return b''.join(data[i::STRIDE] for i in range(STRIDE))


def unshuffle(data):
    decoded = bytearray(len(data))
    offset = 0
    for i in range(STRIDE):
        count = (len(data) - i + STRIDE - 1) // STRIDE
        decoded[i::STRIDE] = data[offset:offset + count]
        offset += count
    return decoded


def pack(path, output):
    raw = path.read_bytes()
    header, sep, _ = raw[:2048].partition(b'end_header\n')
    if (not sep or b'format binary_little_endian' not in header
            or b'element vertex 1179648\n' not in header
            or len(raw) < len(header) + len(sep) + 1179648 * STRIDE + 108):
        raise ValueError(f'Incomplete or incompatible SHARP scene {path}')
    digest = hashlib.sha256(raw).hexdigest()
    folder = output / 'objects' / 'v1' / digest
    folder.mkdir(parents=True, exist_ok=True)
    total = 0
    for i, start in enumerate(range(0, len(raw), PART)):
        part = raw[start:start + PART]
        file = folder / f'{i}.bin'
        if file.exists():
            data = file.read_bytes()
        else:
            data = gzip.compress(shuffle(part), compresslevel=6, mtime=0)
            tmp = file.with_suffix('.tmp')
            tmp.write_bytes(data)
            tmp.replace(file)
        if unshuffle(gzip.decompress(data)) != part:
            raise ValueError(f'Verification failed for {file}')
        total += len(data)
    print(f'{path.stem}  {len(raw)} -> {total} bytes verified', flush=True)
    return path.stem, dict(sha256=digest, size=len(raw), transfer=total)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Folder of depth-sorted, numbered SHARP PLYs')
    parser.add_argument('output', type=Path, help='Staging directory outside the Pages repository')
    parser.add_argument('--jobs', type=int, default=3)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(ROOT):
        parser.error('Use a destination outside the Pages repository')
    ids = json.loads((ROOT / 'tools/three-d.json').read_text())
    available = {p['id'] for p in json.loads((ROOT / 'tools/life.json').read_text())}
    if (len(ids) > 16 or len(set(ids)) != len(ids) or not set(ids) <= available
            or not all(len(key) == 3 and key.isdigit() for key in ids)):
        parser.error('Select up to 16 distinct three-digit IDs from Life')
    paths = [args.source / (key + '.ply') for key in ids]
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        catalog = dict(pool.map(lambda p: pack(p, args.output), paths))
    manifest = args.output / 'scene-map.json'
    tmp = manifest.with_suffix('.tmp')
    tmp.write_text(json.dumps({'version': 1, 'scenes': catalog}, indent=2, sort_keys=True) + '\n')
    tmp.replace(manifest)
    print(len(catalog), 'scenes', sum(x['transfer'] for x in catalog.values()), 'bytes')


if __name__ == '__main__':
    main()
