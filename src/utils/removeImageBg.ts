const bgRemovedCache = new Map<string, string>();
const pendingBgJobs = new Map<string, Promise<string>>();
let customDefaultPhotoMap: Map<string, string> | null = null;

export function refreshCustomDefaultPhotos(): void {
  customDefaultPhotoMap = null;
}

function getCustomDefaultPhotoMap(): Map<string, string> {
  if (customDefaultPhotoMap) return customDefaultPhotoMap;
  const map = new Map<string, string>();
  if (typeof window === "undefined") {
    customDefaultPhotoMap = map;
    return map;
  }
  try {
    const raw = localStorage.getItem("bidding_wars_custom_presets_v1");
    if (raw) {
      const presets = JSON.parse(raw) as Array<{
        name?: string;
        players?: Array<{ name?: string; imageFile?: string | null }>;
      }>;
      if (Array.isArray(presets)) {
        // Put BW Auction 2 Player SET last so its photos take precedence as the default
        const ordered = [...presets].sort((a, b) => {
          const aBw = /bw\s*auction\s*2/i.test(a.name || "") ? 1 : 0;
          const bBw = /bw\s*auction\s*2/i.test(b.name || "") ? 1 : 0;
          return aBw - bBw;
        });
        for (const preset of ordered) {
          for (const p of preset.players || []) {
            if (p?.name && p?.imageFile) {
              map.set(p.name.trim().toLowerCase(), p.imageFile.trim());
            }
          }
        }
      }
    }
  } catch {}
  customDefaultPhotoMap = map;
  return map;
}

export function resolvePlayerPhotoSrc(player: {
  name: string;
  imageFile?: string | null;
}): string {
  const customDefault = getCustomDefaultPhotoMap().get(player.name.trim().toLowerCase());
  const rawFile = player.imageFile?.trim();
  // Prefer BW Auction 2 Player SET photo over old local filename defaults unless user set an explicit http/data URL
  const isExplicitCustomUrl =
    Boolean(rawFile && /^(https?:\/\/|data:|blob:)/i.test(rawFile));
  const file = isExplicitCustomUrl ? rawFile : customDefault || rawFile;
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
 * Safely removes clean/uniform backgrounds from player photos.
 * If an image has a complex/busy background ("hard image") or if flood-fill
 * would bleed into the subject, it automatically aborts and keeps the
 * original photo with its background intact so faces are never erased.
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

      // Find the single dominant background color from top corners + border
      const topCorners: [number, number][] = [
        [0, 0],
        [w - 1, 0],
        [Math.floor(w * 0.15), 0],
        [Math.floor(w * 0.85), 0],
      ];
      let bestColor: [number, number, number] = opaqueBorderPixels[0];
      let bestMatchCount = -1;

      for (const [cx, cy] of topCorners) {
        const cp = (cy * w + cx) * 4;
        if (data[cp + 3] < 25) continue;
        const cand: [number, number, number] = [data[cp], data[cp + 1], data[cp + 2]];
        let matches = 0;
        for (const [br, bg, bb] of opaqueBorderPixels) {
          if (colorDist(br, bg, bb, cand[0], cand[1], cand[2]) <= 34) {
            matches++;
          }
        }
        if (matches > bestMatchCount) {
          bestMatchCount = matches;
          bestColor = cand;
        }
      }

      // If less than 65% of the border shares one uniform background color,
      // it is a complex/busy photo ("hard image") — keep original with background!
      const uniformity = bestMatchCount / opaqueBorderPixels.length;
      if (uniformity < 0.65) {
        bgRemovedCache.set(src, src);
        return src;
      }

      const [bgR, bgG, bgB] = bestColor;
      const hardThresh = 28;
      const softThresh = 46;

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      for (const idx of borderIndices) {
        if (visited[idx]) continue;
        const p = idx * 4;
        if (
          data[p + 3] < 25 ||
          colorDist(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) <= softThresh
        ) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      }

      let removedCount = 0;
      let centerFaceRemoved = 0;
      let centerFaceTotal = 0;
      const fxMin = Math.floor(w * 0.35);
      const fxMax = Math.floor(w * 0.65);
      const fyMin = Math.floor(h * 0.14);
      const fyMax = Math.floor(h * 0.38);
      centerFaceTotal = Math.max(1, (fxMax - fxMin) * (fyMax - fyMin));

      while (head < tail) {
        const cur = queue[head++];
        const p = cur * 4;
        const a = data[p + 3];
        const cr = data[p];
        const cg = data[p + 1];
        const cb = data[p + 2];

        const cx = cur % w;
        const cy = (cur - cx) / w;

        if (a > 0) {
          const d = colorDist(cr, cg, cb, bgR, bgG, bgB);
          if (d <= hardThresh) {
            data[p + 3] = 0;
            removedCount++;
            if (cx >= fxMin && cx < fxMax && cy >= fyMin && cy < fyMax) {
              centerFaceRemoved++;
            }
          } else if (d <= softThresh) {
            const ratio = (d - hardThresh) / (softThresh - hardThresh);
            data[p + 3] = Math.round(a * ratio);
          }
        }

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
            const bgD = colorDist(nr, ng, nbCol, bgR, bgG, bgB);
            const stepD = colorDist(cr, cg, cb, nr, ng, nbCol);
            if (bgD <= softThresh && stepD <= 32) {
              visited[nb] = 1;
              queue[tail++] = nb;
            }
          }
        }
      }

      // Safety guard: if removal bled into >72% of the image or >60% of the center face box,
      // abort and keep the original image with its background intact!
      const totalPixels = w * h;
      if (
        removedCount / totalPixels > 0.72 ||
        centerFaceRemoved / centerFaceTotal > 0.6
      ) {
        bgRemovedCache.set(src, src);
        return src;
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
