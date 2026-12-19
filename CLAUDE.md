# dongwei.info

This repository is a static GitHub Pages site. Keep the CNAME and .nojekyll files at the root.

Run `node tools/build.mjs --preview` to regenerate Darkroom and the local comparison pages. Serve the repository root over HTTP. The design options are at /variants/. See README.md for the other layouts and the SHARP export workflow.

Edit tools/publications.json, tools/life.json, tools/build.mjs or tools/notes/ for content. HTML in the published directories is generated. Edit assets/site.css, assets/site.js and assets/splats.js directly for styling and interactions.

Life uses numbered WebP files. Only IDs in tools/three-d.json appear in 3D. All other photos go into Photos. Home reuses any matching scenes. The old About URL redirects to Life. Keep private source files and the full 3D album outside the repository. Only selected lossless scene parts and their manifest belong in the Pages build. See README.md for packaging and caching. Run `python3 tools/check_pages.py` after regenerating the default local site.
