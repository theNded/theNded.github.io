"""Check the working tree intended for GitHub Pages. Does not stage or upload files."""
import json
from pathlib import Path
import subprocess

from pack_scenes import PART, ROOT


def read(file):
    return json.loads((ROOT / 'tools' / file).read_text())


def main():
    names = subprocess.check_output(
        ['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], cwd=ROOT
    ).decode().split('\0')
    # Include publishable new files, skip removed files, and count shared scenes once.
    sizes = {name: (ROOT / name).stat().st_size for name in set(names)
             if name and (ROOT / name).is_file()}
    errors = []
    required = {'CNAME', '.nojekyll', 'index.html', 'life/index.html', 'about/index.html',
                'assets/mark.svg', 'assets/mark.png',
                'assets/scene-parts.js', 'assets/splats.js', 'assets/site.js', 'assets/site.css'}
    album = read('life.json')
    home = read('home-scenes.json')
    rotation = [p['id'] for p in home]
    if not rotation or len(set(rotation)) != len(rotation) or not set(rotation) <= {p['id'] for p in album}:
        errors.append('Invalid Home rotation')
    required.update(f'assets/scenes/{key}-thumb.webp' for key in rotation)
    stills = {f"assets/life/{photo['id']}{suffix}.webp"
              for photo in album for suffix in ('', '-small')}
    required.update(stills)
    selected = read('three-d.json')
    ids = set(selected)
    if len(ids) > 16 or len(ids) != len(selected) or not ids <= {p['id'] for p in album}:
        errors.append('Invalid 3D selection')
    catalog = read('scene-map.json')['scenes']
    if ids != set(catalog):
        errors.append('Scene map and selected photos differ. Check ' + ', '.join(sorted(ids ^ set(catalog))))
    parts = set()
    for key in ids & set(catalog):
        record = catalog[key]
        files = {f"assets/parts/v1/{record['sha256']}/{n}.bin"
                 for n in range((record['size'] + PART - 1) // PART)}
        if sum(sizes.get(f, 0) for f in files) != record['transfer']:
            errors.append(f'Check the packed size for scene {key}')
        parts.update(files)
    required.update(parts)
    errors.extend('Missing file ' + f for f in sorted(required - sizes.keys()))
    for name in sizes:
        if name.lower().endswith('.ply') or (name.startswith(('assets/parts/', 'assets/life/', 'assets/scenes/'))
                                            and name not in required):
            errors.append('Unexpected asset ' + name)
    total = sum(sizes.values())
    limit = 1_000_000_000
    print(f'{len(album)} total, {len(album)-len(ids)} plain photos, {len(ids)} scenes, {len(parts)} parts')
    print(f'{len(rotation)} on Home, {len(ids.intersection(rotation))} with 3D')
    print(f'{total:,} bytes in the working tree, {limit-total:,} bytes remaining under 1 GB')
    if total > limit:
        errors.append('The working tree exceeds the GitHub Pages size limit.')
    if errors:
        raise SystemExit('\n'.join(errors))


if __name__ == '__main__':
    main()
