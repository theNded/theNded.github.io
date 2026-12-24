# Wei Dong · dongwei.info

A static personal site with an in-browser 3D Gaussian viewer. GitHub Pages can serve the branch root directly. The generated HTML, .nojekyll and CNAME belong in the published branch. No theme, server process or package install is needed for hosting.

## Local review

Run from the repository root with Node.js and Python 3.

```sh
node tools/build.mjs --preview
python3 tools/check_pages.py
python3 -m http.server 8765 --bind 127.0.0.1
```

Open [the comparison](http://127.0.0.1:8765/variants/) to switch between Folio, Darkroom and Index at desktop or phone width. The comparison pages in variants/ are ignored by Git.

## Select a design

Generate the site at the root with one of these commands. The default is Darkroom. Add --preview to also refresh the three local variants.

```sh
node tools/build.mjs folio
node tools/build.mjs darkroom
node tools/build.mjs index
```

Review [the root](http://127.0.0.1:8765/) and include the generated files when committing the design. The origin is the domain root, so use HTTP instead of opening index.html as a local file.

## Color themes

In Darkroom, the icon beside Life opens the color theme menu. System follows the device appearance and responds to changes while the page is open. Light and Dark override it for this browser across pages and tabs. Choosing System clears the saved preference. The controls over the homepage photograph stay light for contrast.

The palettes in `assets/site.css` use CSS `light-dark()`. Browsers without support retain the original dark design. The small script in `tools/build.mjs` restores the preference before the page paints. Rebuild the static pages after changing the header.

## Edit content

- Publications live in tools/publications.json, newest first. The archive is a static snapshot of [Google Scholar](https://scholar.google.com/citations?user=bIex4IQAAAAJ) with patents excluded, plus the CMU thesis. Each Scholar entry keeps its citation ID for future updates. The featured list in tools/build.mjs controls the homepage selections. The id is also the stable anchor and legacy URL slug. Titles link to the project when available. The archive links to the paper and any public code. The author toggle exposes credits and additional resources.
- Biography, navigation and the browser title live in tools/build.mjs. The two original notes are HTML fragments under tools/notes/. Only the factor graph note loads MathJax from a CDN.
- The order in `tools/home-scenes.json` sets the Home rotation. The first photo opens the page. Each entry references a Life photo ID and includes alt text and two independent framing positions. `desktop` and `phone` each hold horizontal and vertical percentages for CSS `object-position`. The phone position applies at 800 pixels and below.
- Styling and interactions live in assets/site.css and assets/site.js. The WebGL 2 renderer in assets/splats.js loads on demand. The home and publication pages use locally hosted fonts.

### Publication previews

For each featured paper, put a silent H.264 loop and its first frame in `assets/thumbs/ID.mp4` and `assets/thumbs/ID.webp`. Keep the same aspect ratio for the video and its poster. Each 3:2 card fits the full frame without cropping. Only visible previews load video. Readers who prefer reduced motion or data saving see the poster until they press play.

- [Depth Pro 2](https://apple-aiml-research.github.io/ml-depth-pro-2/) pairs Vladlen Koltun’s [plaza footage](https://apple-aiml-research.github.io/ml-depth-pro-2/assets/videos/clips/birds_plaza/source.mp4?v=515a763c) with the corresponding [depth prediction](https://apple-aiml-research.github.io/ml-depth-pro-2/assets/videos/clips/birds_plaza/ours.mp4?v=515a763c).
- [FastFrames](https://apple-aiml-research.github.io/ml-fastframes/#interactive-demo) shows the right side of the RealWonder lantern drag at 1m23s in the interactive demo.
- [SHARP](https://apple.github.io/ml-sharp/) uses a camera loop rendered from Life scene 010 with the site’s Gaussian viewer. The preview needs no WebGL or scene downloads.

## Life and hosting

Home keeps the research introduction, education and news in Darkroom. The [Life page](http://127.0.0.1:8765/life/) has the personal introduction, photos, hobbies and past collaborations. The former /about/ address redirects to /life/.

The default site fits on GitHub Pages with the existing CNAME. Life contains 79 plain photos and 15 interactive 3D scenes. With 16 reconstructions the site is about 935 MB. The [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) are 1 GB per published site and a soft bandwidth limit of 100 GB per month. One new 3D view averages 49 MB, so 2,000 uncached views approach the monthly allowance before counting other traffic.

- Each photo appears once. Opening a tile in [3D](http://127.0.0.1:8765/life/#3d) loads the scene on demand. [Photos](http://127.0.0.1:8765/life/#photos) only loads WebP images. The stills are grouped into [Cats](http://127.0.0.1:8765/life/#cats), [Stuffed animals](http://127.0.0.1:8765/life/#stuffed-animals) and [Places](http://127.0.0.1:8765/life/#places). Previous and next stay within the active gallery. The 3D gallery uses up to three rows on wide screens. Narrow screens reflow the images.
- Home and Life share the same content-addressed URLs. Each scene is stored in eight pieces of roughly 6 MB each under `assets/parts/v1/<sha256>/`. The viewer asks the browser to reuse cached pieces, fetches at most three at a time, and cancels pending requests when the viewer closes or changes scenes. A browser may evict its cache at any time.
- The packer rearranges bytes and applies gzip. The viewer reverses both steps to restore the original sorted PLY byte for byte. The SHA-256 in the URL covers the complete sorted PLY. Changes to the underlying file get a new URL. Keep existing part URLs immutable.
- `python3 tools/check_pages.py` checks the local Pages file set, including new files that Git would pick up, and counts against a conservative 1,000,000,000-byte ceiling. Check the Git changes before committing. Keep the full album, original filenames, picker and raw PLYs outside the published tree.

### Change the selection

1. Edit `tools/life.json` in display order. Each entry has a three-digit ID, year, group, dimensions and optional location. Include only the corresponding metadata-free `assets/life/NNN.webp` and `NNN-small.webp` files. List up to 16 of these IDs as strings in `tools/three-d.json`. Every other ID goes to Photos. Home keeps its posters from `tools/home-scenes.json` and offers 3D only for IDs in the selection.
2. Prepare the depth-sorted PLY files in a private folder with matching IDs. Pack the selected scenes into a **fresh directory outside the repository**. The packer checks the decoded bytes against each input.
3. Replace the generated `assets/parts/v1/` directory with the staged `objects/v1/` directory and copy the staged `scene-map.json` to `tools/scene-map.json`. Retire unused parts and stills from the working tree. Preserve a private copy of the source files.
4. Run the build and size check above. The generated HTML embeds the scene URLs. A visitor does not need to download a separate manifest.

```sh
python3 tools/pack_scenes.py /path/to/Life-3D /path/to/fresh-staging
```

For a larger album or frequent rotation, the same objects can be served by a separate HTTPS host. This also avoids growing Git history with each replacement. Allow cross-origin GETs from the site, serve the binary parts as `application/octet-stream` with `Cache-Control: public, max-age=31536000, immutable`, and place the `v1/` tree under the chosen URL. Set `LIFE_SCENE_BASE` to that directory with a trailing slash when building. Test the hosted files before omitting the local parts from the Pages deployment. The local size checker assumes the default self-contained layout.

```sh
LIFE_SCENE_BASE=https://assets.example.org/life/ node tools/build.mjs darkroom
```

## Prepare a SHARP scene

The examples use [Apple SHARP](https://github.com/apple/ml-sharp) for single-image research reconstructions. Run inference offline in an environment with SHARP, NumPy and plyfile installed. Use an input photo outside the repository and review it for people, private details and permission to publish. Keep the model and camera originals outside the site. The viewer loads a depth-sorted copy of the full PLY on request.

```sh
sharp predict -i /path/to/example.jpg -o /tmp/scenes
python3 tools/prepare_scene.py /tmp/scenes/example.ply /path/to/Life-3D/084.ply
```

Home reuses the Life photos and any matching 3D files. For each new Home photo, create a small thumbnail for the filmstrip with `cwebp -metadata none -resize 160 0 -q 80 assets/life/NNN.webp -o assets/scenes/NNN-thumb.webp`. Remove unused thumbnails and rebuild. Changing an existing photo’s framing or order needs only the JSON edit and rebuild.

The preparation script preserves all 14 original float32 properties per Gaussian and checks the saved records byte by byte. Each current scene contains 1,179,648 Gaussians (about 63 MiB). The viewer keeps every Gaussian at its original scale and precision.

The camera moves parallel to the image plane, which preserves the depth order at every viewpoint. The viewer uploads the sorted vertex data directly and renders the projected anisotropic Gaussians with their original scales. It composites in linear light on devices with half-float framebuffer support and uses sRGB blending otherwise. The browser requests PLY data only when a visitor chooses 3D. An initial six-second loop stops automatically and respects reduced motion.

Drag or use the arrow keys for nearby views. The viewer can also display the Gaussian centers and original photograph. Some disocclusions remain at larger camera offsets. The photograph stays available without WebGL 2.
