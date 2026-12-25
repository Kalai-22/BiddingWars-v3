const bgRemovedCache = new Map<string, string>();
const pendingBgJobs = new Map<string, Promise<string>>();

export function resolvePlayerPhotoSrc(player: {
  name: string;
  imageFile?: string | null;
}): string {
  const file = player.imageFile?.trim();
  if (file) {
    if (
      file.startsWith("http://") ||
      file.startsWith("https://") ||
      file.startsWith("data:") ||
      file.startsWith("blob:") ||
      file.startsWith("/")
    ) {
      return file;
    }
    return `/Players/${encodeURI(file)}`;
  }
  return `/Players/${encodeURI(player.name)}.png`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const proxiedSrc = /^https?:\/\//i.test(src)
      ? `/api/image-proxy?url=${encodeURIComponent(src)}`
      : src;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = proxiedSrc;
  });
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Automatically removes backgrounds from player photos using same-origin
 * proxying (for external URLs) + multi-cluster border sampling and
 * gradient-aware flood-fill with alpha feathering.
 */
export function removeImageBackground(src: string): Promise<string> {
  if (typeof window === "undefined" || !src) return Promise.resolve(src);
  if (src.startsWith("data:image/svg+xml")) return Promise.resolve(src);

  const cached = bgRemovedCache.get(src);
  if (cached) return Promise.resolve(cached);

  const inflight = pendingBgJobs.get(src);
  if (inflight) return inflight;

  const job = (async () => {
    try {
      const img = await loadImageElement(src);
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      if (!natW || !natH) return src;

      const maxDim = 420;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const w = Math.max(1, Math.round(natW * scale));
      const h = Math.max(1, Math.round(natH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return src;

      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;

      // Sample outer border pixels (top, bottom, left, right)
      const borderIndices: number[] = [];
      for (let x = 0; x < w; x++) {
        borderIndices.push(x);
        borderIndices.push((h - 1) * w + x);
      }
      for (let y = 1; y < h - 1; y++) {
        borderIndices.push(y * w);
        borderIndices.push(y * w + (w - 1));
      }

      let transparentBorderCount = 0;
      const opaqueBorderPixels: [number, number, number][] = [];
      for (const idx of borderIndices) {
        const p = idx * 4;
        if (data[p + 3] < 25) {
          transparentBorderCount++;
        } else {
          opaqueBorderPixels.push([data[p], data[p + 1], data[p + 2]]);
        }
      }

      // Already has transparent background
      if (
        borderIndices.length > 0 &&
        transparentBorderCount / borderIndices.length > 0.25
      ) {
        bgRemovedCache.set(src, src);
        return src;
      }

      if (opaqueBorderPixels.length === 0) {
        bgRemovedCache.set(src, src);
        return src;
      }

      // Build up to 16 distinct background color clusters from the border
      const refs: [number, number, number][] = [];
      const clusterRadius = 26;
      const step = Math.max(1, Math.floor(opaqueBorderPixels.length / 160));
      for (let i = 0; i < opaqueBorderPixels.length && refs.length < 16; i += step) {
        const [r, g, b] = opaqueBorderPixels[i];
        const nearExisting = refs.some(
          ([rr, rg, rb]) => colorDist(r, g, b, rr, rg, rb) < clusterRadius
        );
        if (!nearExisting) {
          refs.push([r, g, b]);
        }
      }

      const hardThresh = 44;
      const softThresh = 72;

      const minBgDist = (r: number, g: number, b: number) => {
        let best = Infinity;
        for (const [rr, rg, rb] of refs) {
          const d = colorDist(r, g, b, rr, rg, rb);
          if (d < best) best = d;
        }
        return best;
      };

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      for (const idx of borderIndices) {
        if (visited[idx]) continue;
        const p = idx * 4;
        if (data[p + 3] < 25 || minBgDist(data[p], data[p + 1], data[p + 2]) <= softThresh) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      }

      while (head < tail) {
        const cur = queue[head++];
        const p = cur * 4;
        const a = data[p + 3];
        const cr = data[p];
        const cg = data[p + 1];
        const cb = data[p + 2];

        if (a > 0) {
          const d = minBgDist(cr, cg, cb);
          if (d <= hardThresh) {
            data[p + 3] = 0;
          } else if (d <= softThresh) {
            const ratio = (d - hardThresh) / (softThresh - hardThresh);
            data[p + 3] = Math.round(a * ratio);
          }
        }

        const cx = cur % w;
        const cy = (cur - cx) / w;
        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx < w - 1 ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy < h - 1 ? cur + w : -1,
        ];
        for (const nb of neighbors) {
          if (nb !== -1 && !visited[nb]) {
            const np = nb * 4;
            if (data[np + 3] < 25) {
              visited[nb] = 1;
              queue[tail++] = nb;
              continue;
            }
            const nr = data[np];
            const ng = data[np + 1];
            const nbCol = data[np + 2];
            const bgD = minBgDist(nr, ng, nbCol);
            const stepD = colorDist(cr, cg, cb, nr, ng, nbCol);
            // Stop at strong silhouette edges while allowing smooth background gradients
            if (bgD <= softThresh && stepD <= 48) {
              visited[nb] = 1;
              queue[tail++] = nb;
            }
          }
        }
      }

      ctx.putImageData(imageData, 0, 0);
      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob((b) => res(b), "image/png")
      );
      if (!blob) return src;

      const outUrl = URL.createObjectURL(blob);
      bgRemovedCache.set(src, outUrl);
      return outUrl;
    } catch {
      return src;
    } finally {
      pendingBgJobs.delete(src);
    }
  })();

  pendingBgJobs.set(src, job);
  return job;
}
