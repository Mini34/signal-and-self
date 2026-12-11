function isGlb(bytes) {
  return bytes.byteLength >= 4 && bytes[0] === 0x67 && bytes[1] === 0x6c
    && bytes[2] === 0x54 && bytes[3] === 0x46;
}

/** Load a model from its adjacent gzip copy, falling back to the original GLB. */
export async function loadWorkshopModel(loader, url) {
  const source = new URL(url, import.meta.url);
  if (typeof DecompressionStream === 'function' && source.origin === globalThis.location?.origin) {
    const compressed = new URL(source);
    compressed.pathname += '.gz';
    try {
      const response = await fetch(compressed);
      if (!response.ok) throw new Error(`Compressed model request failed (${response.status})`);
      const bytes = await response.arrayBuffer();
      let glb;
      if (isGlb(new Uint8Array(bytes))) {
        // Some hosts transparently decode .gz responses despite the file suffix.
        glb = bytes;
      } else {
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        glb = await new Response(stream).arrayBuffer();
      }
      if (!isGlb(new Uint8Array(glb))) throw new Error('Compressed model did not contain a GLB');
      const basePath = new URL('.', source).href;
      return await loader.parseAsync(glb, basePath);
    } catch {
      // Keep the original loader path available for hosts without usable gzip delivery.
    }
  }

  return loader.loadAsync(source.href);
}
