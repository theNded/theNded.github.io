const $ = (selector, root=document) => root.querySelector(selector);
const all = (selector, root=document) => [...root.querySelectorAll(selector)];
const number = value => String(value).padStart(2,'0');

function themePicker(picker) {
  const root = document.documentElement;
  const trigger = $('summary',picker);
  const choices = all('button',picker);
  const system = $('button[value="system"]',picker);
  function apply(value) {
    const selected = choices.find(button=>button.value===value) || system;
    if (selected===system) delete root.dataset.theme;
    else root.dataset.theme = selected.value;
    for (const button of choices) button.setAttribute('aria-pressed',button===selected);
    trigger.replaceChildren($('svg',selected).cloneNode(true));
    trigger.title = 'Color theme · '+selected.textContent;
    trigger.setAttribute('aria-label',trigger.title);
  }
  function close() {
    picker.open = false;
    trigger.focus({preventScroll:true});
  }
  for (const button of choices) button.onclick = ()=>{
    apply(button.value);
    try {
      if (root.dataset.theme) localStorage.setItem('theme',root.dataset.theme);
      else localStorage.removeItem('theme');
    } catch {} // The current page still works with storage disabled.
    close();
  };
  picker.addEventListener('keydown',event=>{
    if (!picker.open) return;
    if (event.key==='Escape') close();
    if (event.key==='ArrowUp' || event.key==='ArrowDown') {
      event.preventDefault();
      const index = choices.indexOf(document.activeElement);
      const next = event.key==='ArrowDown' ? choices[index+1] || choices[0] : choices[index-1] || choices.at(-1);
      next.focus();
    }
  });
  const dismiss = event=>{ if (picker.open && !picker.contains(event.target)) picker.open = false; };
  document.addEventListener('pointerdown',dismiss);
  document.addEventListener('focusin',dismiss);
  window.addEventListener('blur',()=>{ picker.open = false; });
  window.addEventListener('storage',event=>{
    if (event.key==='theme' || event.key===null) apply(event.newValue);
  });
  apply(root.dataset.theme);
}

function publications(section) {
  const search = $('input[type=search]', section);
  const code = $('#has-code');
  const authors = $('#authors');
  const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
  const rows = all('.row',section).map(el=>({
    el,
    text: normalize(el.id+' '+el.textContent),
    code: all('.resources a', el).length > 1
  }));
  function filter() {
    const terms = normalize(search.value).trim().split(/\s+/);
    let visible = 0;
    for (const item of rows) {
      item.el.hidden = (code.checked && !item.code) || !terms.every(s=>item.text.includes(s));
      if (!item.el.hidden) visible++;
    }
    section.classList.toggle('compact',!authors.checked);
    $('output',section).textContent = visible+' / '+rows.length;
    $('.empty',section).hidden = visible > 0;
  }
  $('.filters',section).hidden = false;
  section.addEventListener('input',filter);
  $('.empty button',section).onclick = () => {
    code.checked = false;
    search.value = '';
    filter();
    search.focus();
  };
  filter();
}

function publicationPreviews(section) {
  const videos = all('.cover video',section);
  const toggle = $('.preview-toggle',section);
  if (!videos.length || !('IntersectionObserver' in window) || !videos[0].canPlayType('video/mp4')) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-data: reduce)');
  const visible = new Set();
  const preferStills = () => reduced.matches || !!navigator.connection?.saveData;
  let paused = preferStills();

  function update() {
    toggle.title = paused ? 'Play publication previews' : 'Pause publication previews';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.classList.toggle('paused',paused);
    for (const video of videos) {
      if (paused || document.hidden || $('#scene')?.open || !visible.has(video)) {
        video.pause();
        continue;
      }
      // Leave just the poster on screen until this preview is in view.
      if (!video.src) video.src = video.dataset.src;
      if (video.paused && !video.error) video.play().catch(error=>{
        if (error.name==='NotAllowedError' && !paused) {
          paused = true;
          update();
        }
      });
    }
  }
  const observer = new IntersectionObserver(entries=>{
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    update();
  });
  for (const video of videos) {
    const poster = $('img',video.parentElement);
    video.onplaying = ()=>{ poster.hidden = true; };
    video.onerror = ()=>{
      video.pause();
      poster.hidden = false;
      toggle.hidden = videos.every(clip=>clip.error);
    };
    observer.observe(video);
  }
  toggle.onclick = ()=>{ paused = !paused; update(); };
  reduced.onchange = ()=>{ paused = preferStills(); update(); };
  document.addEventListener('visibilitychange',update);
  $('#scene')?.addEventListener('toggle',update);
  update();
  toggle.hidden = false;
}

function carousel(figure, scenes) {
  const button = $('.open',figure);
  let poster = $('.photo',button);
  let target = +button.dataset.view, pending;
  const picks = all('[data-pick]',figure);
  const strip = $('.filmstrip',figure);
  function centerPick() {
    const active = picks[+button.dataset.view];
    if (!active || !strip.clientWidth) return;
    strip.scrollLeft = active.offsetLeft + (active.offsetWidth - strip.clientWidth)/2;
  }
  function cancel() {
    if (!pending) return;
    pending.removeAttribute('src');
    pending.removeAttribute('srcset');
    pending = null;
    target = +button.dataset.view;
    button.removeAttribute('aria-busy');
  }
  async function show(idx) {
    const i = (idx + scenes.length) % scenes.length;
    if (i===target) return;
    cancel();
    if (i===+button.dataset.view) return;
    target = i;
    button.setAttribute('aria-busy','true');
    // Keep the visible photo and its crop together until the new pixels are ready.
    const {id,alt,desktop,phone,srcset,spatial} = scenes[i];
    const next = pending = new Image();
    next.className = 'photo';
    next.sizes = poster.sizes;
    next.srcset = srcset;
    next.src = '/assets/life/'+id+'.webp';
    next.style.setProperty('--desktop',desktop);
    next.style.setProperty('--phone',phone);
    next.alt = alt;
    try {
      await next.decode();
    } catch {
      if (pending===next) cancel();
      return;
    }
    if (pending!==next) return;
    pending = null;
    poster.replaceWith(next);
    poster = next;
    button.dataset.view = i;
    button.removeAttribute('aria-busy');
    for (const label of all('[data-spatial]',button)) {
      label.hidden = label.dataset.spatial!==String(spatial);
    }
    $('.counter',figure).textContent = number(i+1)+' / '+number(scenes.length);
    picks.forEach((el,j)=>el.setAttribute('aria-pressed',i===j));
    centerPick();
  }
  if (strip) new ResizeObserver(centerPick).observe(strip);
  button.addEventListener('click',cancel);
  for(const btn of all('[data-step]',figure)) btn.onclick = () => show(target + +btn.dataset.step);
  for(const btn of picks) btn.onclick = () => show(+btn.dataset.pick);
  figure.addEventListener("scene", event => show(event.detail));
  figure.onkeydown = e => {
    if(e.key==='ArrowRight' || e.key==='ArrowLeft') {
      e.preventDefault();
      show(target + (e.key==='ArrowRight'?1:-1));
      if (picks.includes(document.activeElement)) picks[target].focus({preventScroll:true});
    }
  };
}

function sceneViewer(dialog) {
  const canvas = $('canvas',dialog);
  const image = $('.stage img',dialog);
  const message = $('[role=status]',dialog);
  const play = $('.animate',dialog);
  const reset = $('.reset',dialog);
  const modes = all('[data-mode]',dialog);
  let renderer, request, frame, drag, current, mode;
  let x=0, y=0, ready=false, playing=false, started=0, once=false, lastDraw=0;

  function draw(now) {
    frame = 0;
    if (!ready || mode==='photo') return;
    if (playing) {
      // One short loop on open, then sleep until the visitor moves the camera.
      if (now - lastDraw < 30) return invalidate();
      lastDraw = now;
      const t = Math.max(0,now - started) * .001;
      if (once && t >= 2 * Math.PI) {
        animate(false);
        x = y = 0;
      } else {
        x = Math.sin(t) * .78;
        y = Math.sin(t*2) * .24;
        invalidate();
      }
    }
    renderer.draw(x, y, mode==='points');
  }
  function invalidate() {
    if (!frame && dialog.open && ready) frame = requestAnimationFrame(draw);
  }
  function animate(on, singleLoop=false) {
    once = singleLoop;
    playing = on;
    play.setAttribute('aria-pressed',on);
    play.setAttribute('aria-label', on?'Pause camera motion':'Play camera motion');
    if (on) {
      started = performance.now();
      invalidate();
    }
  }
  const launch = $('.enter-3d',dialog);
  const browse = $('.browse',dialog);
  const source = $('.viewer-top a',dialog);
  let sequence = [], index = 0, spatial = false;

  function display(next) {
    mode = next;
    const still = next==='photo';
    if (still) animate(false);
    image.hidden = !still;
    canvas.hidden = still;
    reset.hidden = play.hidden = still;
    $('.modes',dialog).hidden = !ready;
    launch.hidden = ready || !current.asset || !!request;
    for (const btn of modes) btn.setAttribute('aria-pressed',btn.dataset.mode===next);
    $('.hint',dialog).hidden = still;
    source.hidden = !current.asset || (!ready && !request);
    invalidate();
  }
  function fallback(text) {
    ready = false;
    request = null;
    display('photo');
    message.textContent = text;
  }
  async function loadScene() {
    const scene = current;
    if (!scene.asset || request) return;
    spatial = true;
    const {signal} = request = new AbortController();
    message.textContent = 'Loading 3D scene…';
    display('photo');
    try {
      const [{makeRenderer},{loadParts}] = await Promise.all([import('./splats.js'),import('./scene-parts.js')]);
      if (signal.aborted) return;
      renderer ??= makeRenderer(canvas);
      const data = await loadParts(scene.asset,signal,(percent, size) => {
        if (!signal.aborted) message.textContent = 'Loading 3D scene · '+percent+'% of '+size+' MiB';
      });
      if (signal.aborted) return;
      const {count,aspect} = renderer.upload(data);
      canvas.setAttribute('aria-label',scene.alt+' · '+count.toLocaleString()+' Gaussians. Use arrow keys or drag to move.');
      dialog.style.setProperty('--aspect',aspect);
      message.textContent = '';
      ready = true;
      request = null;
      display('splat');
      canvas.focus({preventScroll:true});
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) animate(true,true);
    } catch(error) {
      if (signal.aborted) return;
      console.warn(error);
      fallback('3D unavailable. Showing the original photo.');
    }
  }
  function release() {
    request?.abort();
    request = null;
    animate(false);
    ready = false;
    cancelAnimationFrame(frame);
    frame = 0;
    renderer?.clear();
    drag = null;
  }
  function show(items, position, in3d) {
    release();
    sequence = items;
    index = position;
    current = items[index];
    spatial = in3d;
    x = y = 0;
    $('#scene-label').textContent = number(index+1)+' / '+number(items.length);
    $('.place',dialog).textContent = current.place || '';
    browse.hidden = items.length===1;
    image.alt = current.alt;
    image.src = current.photo;
    dialog.style.setProperty('--aspect',current.aspect);
    if (!dialog.open) dialog.showModal();
    message.textContent = '';
    if (spatial && current.asset) loadScene();
    else display('photo');
  }
  function step(delta) {
    if (sequence.length<2) return;
    const next = (index+delta+sequence.length)%sequence.length;
    $('.gallery')?.dispatchEvent(new CustomEvent('scene',{detail:next}));
    show(sequence,next,spatial);
  }
  launch.onclick = loadScene;
  for (const btn of all('[data-step]',dialog)) btn.onclick = ()=>step(Number(btn.dataset.step));
  for (const btn of modes) btn.onclick = ()=>{
    spatial = btn.dataset.mode!=='photo';
    display(btn.dataset.mode);
  };
  play.onclick = () => animate(!playing);
  reset.onclick = () => {
    animate(false);
    x = y = 0;
    invalidate();
  };
  const limit = n => Math.max(-1,Math.min(1,n));
  canvas.onpointerdown = event => {
    animate(false);
    canvas.setPointerCapture(event.pointerId);
    drag = {x,y,mouseX:event.clientX,mouseY:event.clientY};
  };
  canvas.onpointermove = event => {
    if (!drag) return;
    x = limit(drag.x - (event.clientX-drag.mouseX)*3/canvas.clientWidth);
    y = limit(drag.y - (event.clientY-drag.mouseY)*3/canvas.clientHeight);
    invalidate();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  dialog.onkeydown = event => {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    if (mode==='photo') {
      if (event.key==='ArrowLeft' || event.key==='ArrowRight') {
        event.preventDefault();
        step(event.key==='ArrowLeft'?-1:1);
      }
      return;
    }
    const shift = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if (!shift) return;
    event.preventDefault();
    animate(false);
    x = limit(x+shift[0]*.15);
    y = limit(y+shift[1]*.15);
    invalidate();
  };
  let start;
  image.ontouchstart = e=>{start=e.touches.length===1?e.touches[0]:null};
  image.ontouchend = e=>{
    if (!start || !e.changedTouches.length) return;
    const end = e.changedTouches[0];
    const dx = end.clientX-start.clientX, dy = end.clientY-start.clientY;
    if (Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.5) step(dx<0?1:-1);
    start = null;
  };
  canvas.addEventListener('webglcontextlost', () => {
    request?.abort();
    renderer = null;
    if (dialog.open) fallback('3D paused. Showing the original photo.');
  });
  $('.close',dialog).onclick = () => dialog.close();
  dialog.onclose = () => {
    release();
    image.removeAttribute('src');
    sequence = [];
  };
  window.addEventListener('resize',invalidate);
  return show;
}

function album(section, show, packs) {
  const controls = $('.album-controls',section);
  const tabs = all('[data-gallery]',controls);
  const panels = all('[data-panel]',section);
  let visible;
  const entries = all('.moment',section).map(link=>{
    const {id,place} = link.dataset;
    const panel = link.closest('[data-panel]');
    const spatial = panel.dataset.panel==='3d';
    const img = $('img',link);
    const item = {
      panel,place,alt:link.getAttribute('aria-label'),
      aspect:Number(img.getAttribute('width')) / Number(img.getAttribute('height')),
      photo:link.href,
      asset:spatial ? packs?.[id] : null
    };
    link.onclick = e=>{
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      show(visible,visible.indexOf(item),spatial);
    };
    return item;
  });
  function switchTo(key) {
    if (!tabs.some(tab=>tab.dataset.gallery===key)) key = tabs[0].dataset.gallery;
    const overview = key==='photos';
    for (const panel of panels) {
      panel.hidden = overview ? panel.dataset.panel==='3d' : panel.dataset.panel!==key;
      $('h2',panel).hidden = !overview;
    }
    for (const tab of tabs) tab.setAttribute('aria-pressed',tab.dataset.gallery===key);
    visible = entries.filter(item=>!item.panel.hidden);
  }
  for (const tab of tabs) tab.onclick = ()=>{
    const key = tab.dataset.gallery;
    switchTo(key);
    if (location.protocol!=='about:') history.replaceState(null,'','#'+key);
  };
  window.addEventListener('hashchange',()=>{
    const key = location.hash.slice(1);
    if (tabs.some(tab=>tab.dataset.gallery===key)) switchTo(key);
  });
  switchTo(location.hash.slice(1));
  controls.hidden = false;
}

if ($('.theme')) themePicker($('.theme'));
if ($('.archive')) publications($('.archive'));
if ($('.selected')) publicationPreviews($('.selected'));
if ($('#scene')) {
  const show = sceneViewer($('#scene'));
  const packs = JSON.parse($('#scene-map')?.textContent || 'null');
  if ($('.life')) {
    album($('.life'),show,packs);
  } else {
    const scenes = JSON.parse($('#scenes').textContent);
    if ($('.gallery')) carousel($('.gallery'),scenes);
    const featured = scenes.map(({id,alt,place,aspect})=>({
      alt, place, aspect, asset:packs[id], photo:'/assets/life/'+id+'.webp'
    }));
    for (const btn of all('[data-view]')) btn.onclick = ()=>{
      const index = +btn.dataset.view;
      show(featured,index,!!featured[index].asset);
    };
  }
}
