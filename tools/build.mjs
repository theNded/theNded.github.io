// node tools/build.mjs [folio|darkroom|index] [--preview]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const read = path => readFileSync(path,'utf8');
const write = (path,html) => {
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,html.trim().replace(/[ \t]+$/gm,'')+'\n');
};
const styles = ['folio','darkroom','index'];
const args = process.argv.slice(2);
const chosen = args.find(x=>!x.startsWith('--')) || 'darkroom';
if (!styles.includes(chosen)) throw Error('Choose folio, darkroom or index');
// The same static files can optionally be served from a separate CDN.
const sceneBase = process.env.LIFE_SCENE_BASE || '/assets/parts/';
if (process.env.LIFE_SCENE_BASE && (!/^https:\/\//.test(sceneBase) || !sceneBase.endsWith('/') || new URL(sceneBase).href !== sceneBase ||
    new URL(sceneBase).search || new URL(sceneBase).hash || new URL(sceneBase).username || new URL(sceneBase).password)) {
  throw Error('LIFE_SCENE_BASE must be an HTTPS directory URL ending in /');
}
const homeScenes = JSON.parse(read('tools/home-scenes.json'));
const lifePhotos = JSON.parse(read('tools/life.json'));
const selection = JSON.parse(read('tools/three-d.json'));
const selectedIds = new Set(selection);
if (selectedIds.size!==selection.length || selection.length>16 ||
    selection.some(id=>!lifePhotos.some(photo=>photo.id===id)))
  throw Error('Select up to 16 distinct Life photo IDs for 3D');
for (const list of [homeScenes,lifePhotos]) {
  const ids = list.map(photo=>photo.id);
  if (!ids.every(id=>/^\d{3}$/.test(id)) || new Set(ids).size!==ids.length)
    throw Error('Scene IDs must be unique three-digit strings');
}
if (!homeScenes.length) throw Error('Choose a photo for Home');
const position = pair => {
  if (!Array.isArray(pair) || pair.length!==2 || !pair.every(n=>Number.isInteger(n) && n>=0 && n<=100))
    throw Error('Expected a pair of image position percentages');
  return pair.join('% ')+'%';
};
const scenes = homeScenes.map(({id,alt,desktop,phone})=>{
  const photo = lifePhotos.find(p=>p.id===id);
  if (!photo || !alt) throw Error('Check Home photo '+id);
  const {width,height,place} = photo;
  const smallWidth = Math.round(640*width/Math.max(width,height));
  const srcset = `/assets/life/${id}-small.webp ${smallWidth}w, /assets/life/${id}.webp ${width}w`;
  return {id,alt,place,srcset,aspect:width/height,spatial:selectedIds.has(id),
          desktop:position(desktop),phone:position(phone)};
});
const catalog = JSON.parse(read('tools/scene-map.json'));

// Embed the versioned URLs with the HTML. A single Pages deployment changes
// the album and its asset references together, with no separate index request.
function sceneMap(album) {
  if (catalog.version!==1 || !catalog.scenes) throw Error('Invalid scene map');
  const files = {};
  for (const photo of (album ? lifePhotos : homeScenes)) {
    if (!selectedIds.has(photo.id)) continue;
    const record = catalog.scenes[photo.id];
    if (!record || !/^[a-f0-9]{64}$/.test(record.sha256) ||
        !Number.isSafeInteger(record.size) || record.size<1 || record.size>128*1024*1024 ||
        !Number.isSafeInteger(record.transfer) || record.transfer<1)
      throw Error('Missing or invalid packed scene '+photo.id);
    const {sha256,size,transfer} = record;
    files[photo.id] = {prefix:sceneBase+'v1/'+sha256+'/',size,transfer};
  }
  return `<script type="application/json" id="scene-map">${JSON.stringify(files)}</script>`;
}
const papers = JSON.parse(read('tools/publications.json'));
const notes = [
  ['graph-matrix','Upon Matrix and Graph Representations of Factor Graphs','October 17, 2021'],
  ['mitsuba','Facilitate Mitsuba2 with Open3D','September 1, 2021']
];
const scholar = 'https://scholar.google.com/citations?user=bIex4IQAAAAJ';
const paperById = id => papers.find(p=>p.id===id);
const featured = ['depthpro2','fastframes','sharp'].map(paperById);
const sharp = paperById('sharp').project;
const icons = {
  out: '<path d="M5 19 19 5M6 5h13v13"/>',
  right: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
  left: '<path d="M21 12H3m7 7-7-7 7-7"/>',
  cube: '<path d="m12 1.8 9 5v10.4l-9 5-9-5V6.8zM3 6.8l9 5 9-5M12 12v10"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  light: '<circle cx="12" cy="12" r="4.2"/><path d="M12 1.5v2.4m0 16.2v2.4M1.5 12h2.4m16.2 0h2.4M4.6 4.6l1.7 1.7m11.4 11.4 1.7 1.7M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7"/>',
  dark: '<path d="M20.8 14.3A9.1 9.1 0 0 1 9.7 3.2a9.1 9.1 0 1 0 11.1 11.1Z"/>',
  system: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  mail: '<rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6 9 7 9-7"/>',
  expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  play: '<path d="M6 3v18l14-9Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8 4v16M16 4v16" stroke-width="3"/>'
};
const icon = k => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6">${icons[k]}</svg>`;
// Apply a saved override before the stylesheet paints. System needs no override.
const themeInit = `<script>
    try {
      const theme = localStorage.getItem('theme');
      if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    } catch {}
  </script>`;
const themePicker = `<details class="theme">
    <summary aria-label="Color theme">${icon('system')}</summary>
    <div class="theme-options" role="group" aria-label="Color theme">
      ${['Light','Dark','System'].map(label=>`<button type="button" value="${label.toLowerCase()}">${icon(label.toLowerCase())}${label}${icon('check')}</button>`).join('\n      ')}
    </div>
  </details>`;
// The standalone SVG adapts to the browser. In the header it inherits the site theme.
const logo = read('assets/mark.svg').replace(/<style>[\s\S]*?<\/style>\s*/, '')
  .replace('<svg ','<svg aria-hidden="true" class="logo" ');
const iconsForTab = `<link rel="icon" type="image/png" sizes="32x32" href="/assets/mark.png">
  <link rel="icon" type="image/svg+xml" sizes="any" href="/assets/mark.svg?v=handwriting">`;
const external = (url,label) => `<a href="${url}">${label} ${icon('out')}</a>`;
const social = `<div class="social">${external(scholar,'Google Scholar')}${external('https://github.com/theNded','GitHub')}<a href="mailto:thended&#64;gmail.com">Email ${icon('mail')}</a></div>`;
const arrows = `<div class="arrows"><button type="button" data-step="-1" aria-label="Previous photo">${icon('left')}</button><button type="button" data-step="1" aria-label="Next photo">${icon('right')}</button></div>`;
const viewLabel = spatial => spatial ? icon('cube')+' View in 3D' : icon('expand')+' View photo';
const photoButton = i => [true,false].map(spatial=>
  `<span class="action" data-spatial="${spatial}"${scenes[i].spatial===spatial?'':' hidden'}>${viewLabel(spatial)}</span>`).join('');
const number = n=>String(n).padStart(2,'0');
const image = (i,sizes) => {
  const {id,alt,desktop,phone,srcset} = scenes[i];
  return `<img class="photo" src="/assets/life/${id}.webp" srcset="${srcset}" sizes="${sizes}" style="--desktop:${desktop};--phone:${phone}" alt="${alt}" ${i?'loading="lazy"':'fetchpriority="high"'}>`;
};
const carousel = (i, darkroom) => `<figure class="gallery">
  <button class="open" data-view="${i}">${image(i,darkroom?'100vw':'(max-width: 800px) 94vw, 52vw')}${photoButton(i)}</button>
  <figcaption${scenes.length===1?' hidden':''}>
    <span class="counter" aria-live="polite">${number(i+1)} / ${number(scenes.length)}</span>
    ${darkroom ? `<span class="filmstrip">${scenes.map(({id,alt,desktop},j)=>`<button data-pick="${j}" aria-label="${alt}" aria-pressed="${j===i}"><img alt="" style="object-position:${desktop}" src="/assets/scenes/${id}-thumb.webp" loading="lazy" fetchpriority="low"></button>`).join('')}</span>`:''}
    ${arrows}
  </figcaption>
</figure>`;
const sceneGrid = `<section class="scene-grid">
  <div class="section-head"><h2>Everyday life</h2>${scenes.some(s=>s.spatial)?external(sharp,'Made with SHARP'):''}</div>
  <div class="triptych">${scenes.map(({alt,spatial},i)=>`<button data-view="${i}" aria-label="${spatial?'View in 3D':'View photo'}. ${alt}">
    ${image(i,'(max-width: 800px) 32vw, 23vw')}<span>${viewLabel(spatial)}</span></button>`).join('')}</div>
</section>`;
const dialog = `<dialog id="scene" class="album-view" aria-labelledby="scene-label">
  <div class="viewer">
    <div class="viewer-top"><strong id="scene-label"></strong><span class="place"></span><a href="${sharp}">SHARP ${icon('out')}</a>
      <div class="browse">${arrows}</div><button class="close" aria-label="Close viewer" autofocus>${icon('close')}</button></div>
    <div class="stage">
      <img alt=""><canvas tabindex="0" aria-label="Drag to change viewpoint or use the arrow keys"></canvas>
      <span role="status"></span>
    </div>
    <div class="viewer-tools">
      <button class="enter-3d" hidden>${icon('cube')} View in 3D</button>
      <div class="modes" role="group" aria-label="Display mode">
        <button data-mode="splat">3D</button><button data-mode="points">Points</button><button data-mode="photo">Photo</button>
      </div>
      <span class="hint">Drag or use the arrow keys to move</span>
      <button class="animate" aria-label="Play camera motion">${icon('play')}${icon('pause')}</button>
      <button class="reset" aria-label="Reset camera">${icon('reset')}</button>
    </div>
  </div>
</dialog>`;

// Balance row widths at build time so both portrait and landscape frames stay intact.
function photoGrid({key,label,photos}) {
  const ratios = photos.map(photo=>photo.width/photo.height);
  const total = ratios.reduce((sum,value)=>sum+value,0);
  // A target row height of 20% of the gallery width fits five square images.
  const rowCount = key==='3d' ? Math.min(3,Math.ceil(photos.length/5)) : Math.max(1,Math.round(total/5));
  const rows = [[]];
  let widthSoFar = 0;
  photos.forEach(({id,width,height,place=''},index)=>{
    const ratio = ratios[index];
    if (rows.length<rowCount && widthSoFar+ratio/2 > total*rows.length/rowCount) rows.push([]);
    widthSoFar += ratio;
    const name = (key==='3d'?'3D view ':label+', photo ')+(index+1)+(place?', '+place:'');
    rows.at(-1).push(`<a class="moment" href="/assets/life/${id}.webp" aria-label="${name}" data-id="${id}" data-place="${place}" style="--ratio:${ratio.toFixed(5)}">
        <img alt="" width="${width}" height="${height}" src="/assets/life/${id}-small.webp" loading="lazy" decoding="async"></a>`);
  });
  return `<div class="album">${rows.map(row=>`<div class="photo-row">${row.join('\n')}</div>`).join('\n')}</div>`;
}

// Full-size photos are ordinary links so the album also works without JavaScript.
function life(style) {
  const spatial = {key:'3d',label:'3D',photos:lifePhotos.filter(p=>selectedIds.has(p.id))};
  const stills = lifePhotos.filter(p=>!selectedIds.has(p.id));
  const categories = [
    ['cats','Cats','cats'], ['stuffed-animals','Stuffed animals','toys'], ['places','Places','places']
  ].map(([key,label,group])=>({key,label,photos:stills.filter(p=>p.group===group)}))
    .filter(category=>category.photos.length);
  if (categories.flatMap(category=>category.photos).length!==stills.length)
    throw Error('Every Life photo must belong to a known category');

  const galleries = [spatial,...categories].filter(g=>g.photos.length);
  const buttons = galleries.map(({key,label,photos},i)=>
    `<button type="button" data-gallery="${key}" aria-controls="album-${key}" aria-pressed="${i===0}">${key==='3d'?icon('cube'):''}${label} <span>${photos.length}</span></button>`).join('');
  const panel = gallery =>
    `<section id="album-${gallery.key}" data-panel="${gallery.key}" aria-label="${gallery.label}">
      <h2>${gallery.label}</h2>
      ${photoGrid(gallery)}
    </section>`;
  return `<section class="life" aria-labelledby="life-title">
    <h1 id="life-title">Life</h1>
    <p class="life-intro">I'm from <a href="https://www.google.com/maps/place/Huzhou,+Zhejiang,+China/">Huzhou (湖州)</a>, a small city near Shanghai. I live with my wife, our cats Kiki and Kafka, and a lot of stuffed animals. I take photos to remember everyday life.</p>
    <div class="album-controls" role="group" aria-label="Gallery" hidden>
      ${buttons}
      ${categories.length>1?'<button type="button" data-gallery="photos" aria-controls="album-photos" aria-pressed="false">All photos</button>':''}
    </div>
    ${spatial.photos.length?panel(spatial):''}
    <div id="album-photos">${categories.map(panel).join('\n')}</div>
    ${personal(style)}
  </section>`;
}

function links(p) {
  return `<div class="resources">${external(p.paper,'Paper')}${p.code?external(p.code,'Code'):''}</div>`;
}
const year = p => p.venue.match(/\d{4}/)[0];
function row(p) {
  const venue = p.venue.replace(' '+year(p),'');
  const extras = [p.preprocess && external(p.preprocess,'Preprocessing code'),p.tutorial && external(p.tutorial,'Tutorial')].filter(Boolean).join('');
  return `<article class="row" id="${p.id}">
    <div class="venue"><time>${year(p)}</time> ${venue}</div>
    <div class="citation">
      <h3><a href="${p.project || p.paper}">${p.title}</a></h3>
      <div class="authors">${p.authors.replace('Wei Dong','<strong>Wei Dong</strong>')}${extras}</div>
    </div>${links(p)}
  </article>`;
}
function archive(heading='h1') {
  return `<section class="archive">
    <div class="section-head"><${heading}>Publications</${heading}></div>
    <div class="filters" hidden>
      <label class="search">${icon('search')}<input type="search" placeholder="Search by title, author, venue or year" aria-label="Search publications"></label>
      <label><input type="checkbox" id="has-code"> With code</label>
      <label><input type="checkbox" id="authors"> Show authors</label>
      <output aria-live="polite"></output>
    </div>
    <div class="papers">${papers.map(row).join('\n')}</div>
    <div class="empty" hidden>No matching publications. <button>Clear filters</button></div>
  </section>`;
}
function selected(root) {
  return `<section class="selected" id="selected-publications">
    <div class="section-head">
      <div class="preview-heading">
        <h2>Selected publications</h2>
        <button type="button" class="preview-toggle" hidden>${icon('pause')}${icon('play')}</button>
      </div>
      <a href="${root}publication/" aria-label="All publications"><span>All<span> publications</span></span> ${icon('right')}</a></div>
    <div class="tiles">${featured.map(item=>`
      <article class="tile">
        <a class="cover" href="${item.project||item.paper}" aria-hidden="true" tabindex="-1">
          <video muted loop playsinline preload="none" data-src="/assets/thumbs/${item.id}.mp4"></video>
          <img src="/assets/thumbs/${item.id}.webp" alt="">
        </a>
        <div class="details">
          <div class="venue">${item.venue}</div>
          <h3><a href="${item.project||item.paper}">${item.title}</a></h3>
          ${links(item)}
        </div>
      </article>`).join('')}</div>
  </section>`;
}

const current = `I'm a researcher at Apple with <a href="http://www.stephanrichter.org/">Stephan Richter</a> and <a href="https://vladlen.info">Vladlen Koltun</a>.`;
const education = `In the summer of 2023, I received my PhD in Robotics at Robotics Institute, CMU, advised by <a href="https://www.cs.cmu.edu/~kaess/">Michael Kaess</a>. Before that, I obtained my Master's and Bachelor's degrees from Peking University, advised by <a href="https://www.cis.pku.edu.cn/info/1177/1379.htm">Hongbin Zha</a>.`;
const research = 'I work on realistic 3D reconstruction and view synthesis.';
const goal = "My goal is to reproduce the physical world in the cyber space, and make it accessible to everyone. We can live and relive the past, present, and future lives, ours and others'.";
const news = `<section class="news"><h2>News</h2>
  <p><time>2026</time><span>We released <a href="${paperById('fastframes').project}">FastFrames</a> and <a href="${paperById('depthpro2').project}">Depth Pro 2</a>.</span></p>
  <p><time>2026</time><span><a href="${sharp}">SHARP</a> was accepted to ICLR 2026.</span></p>
  <p><time>2025</time><span><a href="https://support.apple.com/guide/apple-vision-pro/create-a-spatial-photo-view-scene-tan1be9a3a0b/visionos/">Spatial Scenes</a> was featured at WWDC and shipped to iOS, iPadOS and visionOS 26.</span></p>
  <p><time>2023</time><span>I received my PhD in Robotics from RI, CMU and joined Apple.</span></p>
</section>`;

function intro(style, heading='h1') {
  if(style==='index') return `${logo}<${heading}>Wei Dong <span lang="zh">董未</span></${heading}>
    <p>${current}</p><p>${research}</p>`;
  if(style==='darkroom') return `<div class="home-text">
    <section><h2>Research</h2>
      <p>${current} ${research}</p>
      <p>${education}</p>
    </section>
    ${news}
  </div>`;
  return `<div class="intro">
    <h1>Wei Dong</h1>
    <p>${current}</p><p>${research}</p>
  </div>`;
}
const personal = style => `<div class="life-notes">
  <div>
    <section>
      <h2>In my free time</h2>
      <p>I play the piano. I'm very slowly working through Bach’s <a href="https://en.wikipedia.org/wiki/Goldberg_Variations">Goldberg Variations</a>.</p>
      <p>I play video games, especially games by <a href="https://www.fromsoftware.jp/ww/">FromSoftware</a> and <a href="https://www.teamcherry.com.au">Team Cherry</a>. I also read and write fiction, watch movies and anime, run, swim, and bike.</p>
      <p>I try to learn new languages. <span lang="de">Ich kann ein bisschen Deutsch.</span> <span lang="ko">한국어 조금 해요.</span> <span lang="ja">私は日本語食べません。</span></p>
    </section>
    ${style==='darkroom'?'':news}
  </div>
  <section>
    <h2>Research and collaborations</h2>
    ${style==='darkroom'?'':'<p>'+education+'</p>'}
    <p>${goal}</p>
    <ul>
      <li><time>2022</time><span>NVIDIA with <a href="https://chrischoy.github.io/">Chris Choy</a> and <a href="http://tensorlab.cms.caltech.edu/users/anima/">Anima Anandkumar</a></span></li>
      <li><time>2019–2021</time><span>Intel Labs with <a href="https://vladlen.info">Vladlen Koltun</a></span></li>
      <li><time>2019, 2021</time><span>CV Labs, POSTECH with <a href="https://jaesik.info">Jaesik Park</a>, remotely</span></li>
      <li><time>2017</time><span>CVG Group, ETH Zurich with <a href="https://people.inf.ethz.ch/pomarc/">Marc Pollefeys</a></span></li>
    </ul>
  </section>
</div>`;

const siteName = "Wei's homepage";
function build(style,root) {
  const indexed = style==='index';
  const darkroom = style==='darkroom';
  const pages = [['','Home'],['publication/','Publications'],['blog/','Notes'],['life/','Life']];
  function page(path,title,main,{viewer=false,math=false}={}) {
    const home = path==='';
    const nav = pages.map(([href,label])=>`<a href="${root}${href}"${href===path || (href==='blog/' && path.startsWith(href))?' aria-current="page"':''}>${label}</a>`).join('');
    const branding = indexed ? `<div class="identity">${intro(style,home?'h1':'div')}</div>` :
      `<a href="${root}" class="brand" aria-label="Wei Dong, home">${logo}${darkroom ? (home?'<h1>Wei Dong</h1>':'<b>Wei Dong</b>') : ''}<span lang="zh">董未</span></a>`;
    const header = `<header>${branding}<nav>${nav}</nav>${darkroom?themePicker:''}</header>`;
    write('.'+root+path+'index.html',`<!doctype html>
<html lang="en" data-design="${style}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${home?siteName:title+' — '+siteName}</title>
  <meta name="description" content="${siteName}">
  <link rel="canonical" href="https://${read('CNAME').trim()}/${path}">
  ${iconsForTab}${darkroom?'\n  '+themeInit:''}
  <link rel="stylesheet" href="/assets/site.css">
  <script src="/assets/site.js" type="module"></script>
  ${math?'<script defer src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script>':''}
</head>
<body class="${home?'home':'interior'}">
<a class="skip" href="#main">Skip to content</a>
<div class="wrap" id="top">
  ${header}
  <main id="main">${main}</main>
  <footer><span>© Wei Dong</span>${social}<a href="#top" class="up">Back to top ↑</a></footer>
</div>
${home?`<script type="application/json" id="scenes">${JSON.stringify(scenes)}</script>`:''}
${viewer?dialog+sceneMap(path==='life/'):''}
</body>
</html>`);
  }
  const home = indexed ? sceneGrid + archive('h2') :
    (darkroom ? `<div class="hero">${carousel(0,true)}</div>${intro(style)}` :
            `<section class="hero">${intro(style)}${carousel(0,false)}</section>`) + selected(root);
  page('','Wei Dong',home,{viewer:true});
  page('publication/','Publications',archive());
  page('life/','Life',life(style),{viewer:true});
  write('.'+root+'about/index.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Life — ${siteName}</title>
${iconsForTab}
<link rel="canonical" href="https://${read('CNAME').trim()}/life/">
<meta http-equiv="refresh" content="0;url=${root}life/">
<a href="${root}life/">Life</a></html>`);
  page('blog/','Notes',`<section class="notes"><h1>Notes</h1>${notes.map(([id,title,date])=>
    `<a class="essay" href="${root}blog/${id}/"><time>${date}</time><h2>${title}</h2>${icon('right')}</a>`).join('')}</section>`);
  for (const [id,title,date] of notes) {
    page('blog/'+id+'/',title,`<article class="note"><a href="${root}blog/">← Notes</a><h1>${title}</h1><time>${date}</time>\n${read('tools/notes/'+id+'.html')}</article>`,{math:id==='graph-matrix'});
  }
}
build(chosen,'/');
if (args.includes('--preview')) {
  write('variants/index.html',read('tools/compare.html'));
  for (const style of styles) build(style,'/variants/'+style+'/');
}
// The old post URLs still resolve, now directly to the corresponding citation.
for (const {id,title} of papers) {
  const route = '/publication/#'+id;
  write('publication/'+id+'/index.html',`<!doctype html>
<html lang="en"><meta charset="utf-8">${iconsForTab}<title>${title}</title>
<link rel="canonical" href="https://${read('CNAME').trim()}${route}">
<meta http-equiv="refresh" content="0;url=${route}">
<a href="${route}">${title}</a></html>`);
}
