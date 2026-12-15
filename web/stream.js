/* Two district slots, one active and one speculative. No dependencies. */
(function (root) {
  'use strict';

  // This pure function also runs in a worker. Each district uses a different
  // facade pattern. The same seed always produces the same 2 MiB RGBA atlas.
  function bake(id) {
    const w = 1024, h = 512;
    const pixels = new Uint8ClampedArray(w * h * 4);
    let seed = (id + 5) * 7319;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const cols = [64, 32, 128][id], rows = 64, cw = w / cols, ch = h / rows;
    for (let j = 0; j < rows; j++) {
      const floor = random();
      for (let i = 0; i < cols; i++) {
        const lamp = random() < (0.18 + floor * 0.38) ? 130 + random() * 125 : 30 + 28 * random();
        for (let dy = 0; dy < ch; dy++) {
          let k = 4 * ((j * ch + dy) * w + i * cw);
          for (let dx = 0; dx < cw; dx++) {
            const mullion = dx < 2 || dy < 2 || (id === 1 && dx === 16);
            const value = (mullion ? 15 : lamp * (1 - dy * 0.022)) + 7 * random();
            pixels[k++] = value; pixels[k++] = value; pixels[k++] = value; pixels[k++] = 255;
          }
        }
      }
    }
    return pixels;
  }

  function textureLoader() {
    let worker;
    const waiting = new Map();
    let ticket = 0;
    function finish(task, pixels) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        canvas.getContext('2d').putImageData(new ImageData(pixels, 1024, 512), 0, 0);
        task.resolve(canvas);
      } catch (error) { task.reject(error); }
    }
    function fallback(task) {
      try { finish(task, bake(task.id)); } catch (error) { task.reject(error); }
    }
    try {
      const source = bake.toString() + '\nonmessage = ({data}) => { const pixels = bake(data.id); postMessage({key:data.key, pixels}, [pixels.buffer]); };';
      const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
      try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
      worker.onmessage = ({data}) => {
        const task = waiting.get(data.key);
        waiting.delete(data.key);
        if (task) finish(task, data.pixels);
      };
      worker.onerror = () => {
        worker.terminate();
        worker = null;
        waiting.forEach(fallback);
        waiting.clear();
      };
    } catch (_) { worker = null; }
    return {
      get background() { return !!worker; },
      load: id => new Promise((resolve, reject) => {
        const task = {id, resolve, reject};
        if (!worker) return fallback(task);
        const key = ++ticket;
        waiting.set(key, task);
        worker.postMessage({id, key});
      }),
      close() {
        if (worker) worker.terminate();
        waiting.forEach(task => task.reject(new Error('Texture loader closed')));
        waiting.clear();
      }
    };
  }

  class DistrictCache {
    constructor(load) {
      this.load = load;
      this.slots = new Map();
      this.active = null;
      this.evicted = 0;
      this.peak = 0;
      this.loads = 0;
    }
    ready(id) { return !!this.slots.get(id)?.value; }
    request(id, speculative = false) {
      const existing = this.slots.get(id);
      if (existing) return existing.pending;
      if (this.slots.size === 2) {
        // Never evict the visible scene. A wrong prefetch may still need to
        // finish in the worker, but its response cannot overwrite the new slot.
        const spare = [...this.slots.keys()].find(lane => lane !== this.active);
        if (this.slots.get(spare).speculative) this.evicted++;
        this.slots.delete(spare);
      }
      const slot = {speculative, value:null};
      this.slots.set(id, slot);
      this.peak = Math.max(this.peak, this.slots.size);
      this.loads++;
      slot.pending = Promise.resolve().then(() => this.load(id)).then(
        value => { slot.value = value; return value; },
        error => {
          if (this.slots.get(id) === slot) this.slots.delete(id);
          throw error;
        }
      );
      return slot.pending;
    }
    async enter(id) {
      const value = await this.request(id);
      const slot = this.slots.get(id);
      if (!slot || slot.value !== value) throw new Error('District changed during entry');
      slot.speculative = false;
      this.active = id;
      return value;
    }
    unused() {
      return this.evicted + [...this.slots.values()].filter(s => s.speculative).length;
    }
  }

  const api = {DistrictCache, textureLoader, bake};
  if (root) root.DistrictStream = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? null : window);
