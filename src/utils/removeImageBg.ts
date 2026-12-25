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
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = src;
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
 * Automatically removes uniform/studio backgrounds from player photos using
 * edge-connected flood-fill with anti-aliased alpha feathering.
 * Skips images that already have transparent borders, and falls back
 * gracefully to the original src if CORS prevents pixel access.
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

      // Sample outer border pixels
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
      const opaqueSamples: [number, number, number][] = [];
      for (const idx of borderIndices) {
        const p = idx * 4;
        if (data[p + 3] < 25) {
          transparentBorderCount++;
        } else {
          opaqueSamples.push([data[p], data[p + 1], data[p + 2]]);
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

      if (opaqueSamples.length === 0) {
        bgRemovedCache.set(src, src);
        return src;
      }

      // Compute median-like reference background color from 4 corners + border samples
      const cornerCoords = [
        [0, 0],
        [w - 1, 0],
        [0, h - 1],
        [w - 1, h - 1],
      ];
      const refs: [number, number, number][] = [];
      for (const [cx, cy] of cornerCoords) {
        const p = (cy * w + cx) * 4;
        if (data[p + 3] >= 25) {
          refs.push([data[p], data[p + 1], data[p + 2]]);
        }
      }
      if (refs.length === 0) {
        refs.push(opaqueSamples[0]);
      }

      const hardThresh = 38;
      const softThresh = 64;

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
        if (a > 0) {
          const d = minBgDist(data[p], data[p + 1], data[p + 2]);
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
            if (
              data[np + 3] < 25 ||
              minBgDist(data[np], data[np + 1], data[np + 2]) <= softThresh
            ) {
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
