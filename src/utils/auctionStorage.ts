import { AuctionState } from "@/hooks/useAuction";

export type AuctionFormatLabel = "mega" | "mini" | "custom";

export interface StoredAuctionRecord {
  id: string;
  title: string;
  format: AuctionFormatLabel;
  status: "live" | "completed";
  createdAt: number;
  updatedAt: number;
  state: AuctionState;
}

const AUCTIONS_STORAGE_KEY = "bidding_wars_auctions_v1";

export function getAllStoredAuctions(): StoredAuctionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(AUCTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

function saveLocalAuctions(list: StoredAuctionRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AUCTIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

export function getLiveStoredAuctions(): StoredAuctionRecord[] {
  return getAllStoredAuctions().filter((a) => a.status === "live" && a.state?.phase !== "finished");
}

export function getCompletedStoredAuctions(): StoredAuctionRecord[] {
  return getAllStoredAuctions().filter(
    (a) => a.status === "completed" || a.state?.phase === "finished"
  );
}

export function upsertStoredAuction(record: StoredAuctionRecord): StoredAuctionRecord[] {
  if (typeof window === "undefined") return [];
  const all = getAllStoredAuctions();
  const idx = all.findIndex((a) => a.id === record.id);
  let next: StoredAuctionRecord[];
  if (idx >= 0) {
    next = [...all];
    next[idx] = record;
  } else {
    next = [record, ...all];
  }
  next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  saveLocalAuctions(next);
  return next;
}

export function deleteStoredAuction(id: string): StoredAuctionRecord[] {
  if (typeof window === "undefined") return [];
  const next = getAllStoredAuctions().filter((a) => a.id !== id);
  saveLocalAuctions(next);
  return next;
}

export async function syncUpsertAuction(record: StoredAuctionRecord): Promise<void> {
  upsertStoredAuction(record);
  try {
    await fetch("/api/auctions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ record }),
    });
  } catch {}
}

export async function syncDeleteAuction(id: string): Promise<void> {
  deleteStoredAuction(id);
  try {
    await fetch(`/api/auctions?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  } catch {}
}

export async function fetchSyncedAuctions(readOnly = false): Promise<{
  auctions: StoredAuctionRecord[];
  storageMode: string;
}> {
  const local = getAllStoredAuctions();
  try {
    const res = await fetch("/api/auctions", { cache: "no-store" });
    if (!res.ok) {
      return { auctions: local, storageMode: "local-only" };
    }
    const data = await res.json();
    const remote: StoredAuctionRecord[] = Array.isArray(data?.auctions) ? data.auctions : [];
    const storageMode: string = data?.storageMode || "local-file";

    if (readOnly) {
      saveLocalAuctions(remote);
      return { auctions: remote, storageMode };
    }

    // Merge remote & local by id, keeping the most recently updated copy
    const mergedMap = new Map<string, StoredAuctionRecord>();
    for (const r of remote) mergedMap.set(r.id, r);
    for (const l of local) {
      const existing = mergedMap.get(l.id);
      if (existing && (l.updatedAt || 0) > (existing.updatedAt || 0)) {
        mergedMap.set(l.id, l);
        syncUpsertAuction(l).catch(() => {});
      }
    }

    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );
    saveLocalAuctions(merged);
    return { auctions: merged, storageMode };
  } catch {
    return { auctions: local, storageMode: "local-only" };
  }
}

export async function fetchSingleAuctionIfChanged(
  id: string,
  sinceUpdatedAt: number
): Promise<{
  unchanged: boolean;
  auction?: StoredAuctionRecord | null;
  storageMode: string;
}> {
  try {
    const res = await fetch(
      `/api/auctions?id=${encodeURIComponent(id)}&since=${sinceUpdatedAt}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      return { unchanged: true, storageMode: "local-only" };
    }
    const data = await res.json();
    if (data?.unchanged) {
      return { unchanged: true, storageMode: data?.storageMode || "cloud-kv" };
    }
    return {
      unchanged: false,
      auction: data?.auction ?? null,
      storageMode: data?.storageMode || "cloud-kv",
    };
  } catch {
    return { unchanged: true, storageMode: "local-only" };
  }
}

export function createAuctionId(): string {
  return `auc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
