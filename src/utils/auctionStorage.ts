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
  try {
    localStorage.setItem(AUCTIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function deleteStoredAuction(id: string): StoredAuctionRecord[] {
  if (typeof window === "undefined") return [];
  const next = getAllStoredAuctions().filter((a) => a.id !== id);
  try {
    localStorage.setItem(AUCTIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function createAuctionId(): string {
  return `auc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
