// Inverse of tools/pack_scenes.py. Once gzip is decoded, this restores
// the original byte order, including the PLY header and camera metadata.
const PART = 8 * 1024 * 1024;
const STRIDE = 56;

function restore(input, output) {
  if (input.length !== output.length) throw Error('Incomplete scene part');
  let pos = 0;
  for (let i=0; i<STRIDE; ++i) {
    for (let j=i; j<output.length; j+=STRIDE) output[j] = input[pos++];
  }
}

export async function loadParts(asset, signal, progress) {
  const bytes = new Uint8Array(asset.size);
  const count = Math.ceil(asset.size / PART);
  const batch = new AbortController();
  const cancel = ()=>batch.abort();
  signal.throwIfAborted();
  signal.addEventListener('abort',cancel,{once:true});
  let cursor = 0, done = 0;
  async function pull() {
    while (cursor < count) {
      const part = cursor++;
      const response = await fetch(asset.prefix+part+'.bin', {
        signal:batch.signal, cache:'force-cache', credentials:'omit'
      });
      if (!response.ok) throw Error('Scene part request failed');
      // Pages serves the gzipped bytes as static files. A CDN can also
      // send Content-Encoding: gzip, in which case fetch already decoded it.
      let data = new Uint8Array(await response.arrayBuffer());
      if (data.length !== Math.min(PART,asset.size-part*PART) && data[0]===31 && data[1]===139) {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
        data = new Uint8Array(await new Response(stream).arrayBuffer());
      }
      batch.signal.throwIfAborted();
      restore(data, bytes.subarray(part*PART,(part+1)*PART));
      progress(Math.floor(++done * 100 / count), Math.ceil(asset.transfer / 1048576));
    }
  }
  try {
    await Promise.all([pull(),pull(),pull()]);
    return bytes.buffer;
  } finally {
    signal.removeEventListener('abort',cancel);
    cancel();
  }
}
