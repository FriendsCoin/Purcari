import type { Material, WebGLRenderer } from 'three';

/**
 * When all of these are ready. three's own `compileAsync` waits for ever, and throws where
 * nobody can catch it, if one of them is thrown away meanwhile, as a change of quality does.
 */
export function built(gl: WebGLRenderer, materials: Set<Material>) {
  const waiting = new Set(materials);
  return new Promise<void>(resolve => {
    const look = () => {
      for (const m of waiting) {
        const { currentProgram } = gl.properties.get(m) as {
          currentProgram?: { isReady(): boolean };
        };
        if (!currentProgram || currentProgram.isReady()) waiting.delete(m);
      }
      if (waiting.size) setTimeout(look, 10);
      else resolve();
    };
    setTimeout(look, 10);
  });
}
