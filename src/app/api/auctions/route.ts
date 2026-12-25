import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const KEY = "bidding_wars_auctions_v3";

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return { url: url.replace(/\/+$/, ""), token };
  }
  return null;
}

function getLocalFilePath() {
  if (process.env.VERCEL === "1") {
    return path.join("/tmp", "bidding_wars_auctions.json");
  }
  return path.join(process.cwd(), "data", "auctions.json");
}

function getStorageMode(): "cloud-kv" | "local-file" | "ephemeral" {
  if (getKvConfig()) return "cloud-kv";
  if (process.env.VERCEL === "1") return "ephemeral";
  return "local-file";
}

async function readAll(): Promise<any[]> {
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(`${kv.url}/get/${KEY}`, {
        headers: { Authorization: `Bearer ${kv.token}` },
        cache: "no-store",
      });
      if (!res.ok) return [];
      const data = await res.json();
      if (!data?.result) return [];
      let parsed: any = data.result;
      // Handle single or double-serialized JSON cleanly
      for (let i = 0; i < 2 && typeof parsed === "string"; i++) {
        parsed = JSON.parse(parsed);
      }
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  try {
    const filePath = getLocalFilePath();
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAll(records: any[]): Promise<void> {
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(kv.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kv.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SET", KEY, JSON.stringify(records)]),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Upstash/KV write failed (${res.status}): ${errText}`);
    }
    return;
  }

  const filePath = getLocalFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(records, null, 2), "utf-8");
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const sinceRaw = req.nextUrl.searchParams.get("since");
  const storageMode = getStorageMode();
  const auctions = await readAll();

  if (id) {
    const found = auctions.find((a) => a.id === id);
    if (!found) {
      return NextResponse.json({ auction: null, unchanged: false, storageMode });
    }
    const since = sinceRaw ? Number(sinceRaw) : 0;
    if (since > 0 && (found.updatedAt || 0) <= since) {
      return NextResponse.json({
        unchanged: true,
        updatedAt: found.updatedAt || 0,
        storageMode,
      });
    }
    return NextResponse.json({
      unchanged: false,
      auction: found,
      storageMode,
    });
  }

  auctions.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return NextResponse.json({
    auctions,
    storageMode,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const record = body?.record;
    if (!record || !record.id) {
      return NextResponse.json({ error: "Invalid auction record" }, { status: 400 });
    }

    const current = await readAll();
    const idx = current.findIndex((a) => a.id === record.id);
    let next: any[];
    if (idx >= 0) {
      next = [...current];
      next[idx] = record;
    } else {
      next = [record, ...current];
    }
    next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    await writeAll(next);

    return NextResponse.json({
      auctions: next,
      storageMode: getStorageMode(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save auction";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing auction id" }, { status: 400 });
    }

    const current = await readAll();
    const next = current.filter((a) => a.id !== id);
    await writeAll(next);

    return NextResponse.json({
      auctions: next,
      storageMode: getStorageMode(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete auction";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
