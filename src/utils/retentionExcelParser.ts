import * as XLSX from "xlsx";
import { ALL_TEAMS_TEMPLATE } from "@/data/teams";
import { AuctionPlayer } from "@/data/players";

export interface ParsedRetentionRow {
  playerName: string;
  teamId: string;
  amountLakhs: number;
}

export interface AmbiguousRetentionItem {
  id: string;
  entry: ParsedRetentionRow;
  candidates: AuctionPlayer[];
  selectedPlayerName: string; // "" means create new player, or canonical player name
}

export function findRetentionNameMatches(
  rawName: string,
  allPlayers: AuctionPlayer[]
): { exactMatch?: AuctionPlayer; candidates: AuctionPlayer[] } {
  const trimmed = rawName.trim();
  const lower = trimmed.toLowerCase();
  if (!lower) return { candidates: [] };

  // 1. Exact case-insensitive match
  const exactMatches = allPlayers.filter((p) => p.name.trim().toLowerCase() === lower);
  if (exactMatches.length === 1) {
    return { exactMatch: exactMatches[0], candidates: [] };
  }
  if (exactMatches.length > 1) {
    return { candidates: exactMatches };
  }

  // 2. Smart token & initial matching
  const rawParts = trimmed.replace(/\./g, " ").split(/\s+/).filter(Boolean);
  const significantTokens = rawParts.map((t) => t.toLowerCase()).filter((t) => t.length > 1);
  const firstInitial = rawParts[0]?.[0]?.toLowerCase() || "";
  const lastToken = rawParts[rawParts.length - 1]?.toLowerCase() || "";

  const candidatesSet = new Set<AuctionPlayer>();

  for (const p of allPlayers) {
    const pParts = p.name.trim().replace(/\./g, " ").split(/\s+/).filter(Boolean);
    const pTokens = pParts.map((t) => t.toLowerCase()).filter((t) => t.length > 1);
    const pFirstInitial = pParts[0]?.[0]?.toLowerCase() || "";
    const pLastToken = pParts[pParts.length - 1]?.toLowerCase() || "";

    // Token subset match (e.g. "R. Sai Kishore" <-> "Sai Kishore", "Gurnoor Brar" <-> "Gurnoor Singh Brar")
    if (significantTokens.length > 0 && pTokens.length > 0) {
      const allTargetInP = significantTokens.every((t) => pTokens.includes(t));
      const allPInTarget = pTokens.every((t) => significantTokens.includes(t));
      if (allTargetInP || allPInTarget) {
        candidatesSet.add(p);
        continue;
      }
    }

    // Initial + Last Name match (e.g. "A. Sharma" -> "Abhishek Sharma", "Ashutosh Sharma")
    if (
      rawParts.length >= 2 &&
      rawParts[0].length <= 2 &&
      lastToken.length > 2 &&
      pLastToken === lastToken &&
      pFirstInitial === firstInitial
    ) {
      candidatesSet.add(p);
    }
  }

  const candidates = Array.from(candidatesSet);
  if (candidates.length === 1) {
    return { exactMatch: candidates[0], candidates: [] };
  }
  if (candidates.length > 1) {
    return { candidates };
  }
  return { candidates: [] };
}

export interface RetentionExcelParseResult {
  entries: ParsedRetentionRow[];
  skippedRows: number;
  sheetName: string;
}

const RETENTION_ALIASES = {
  playerName: ["player name", "name", "player", "full name", "cricketer"],
  teamRetained: [
    "team retained",
    "retained team",
    "team",
    "franchise",
    "team id",
    "retained_team",
    "franchise retained",
  ],
  priceRetained: [
    "price retained",
    "retained price",
    "retention price",
    "price",
    "amount",
    "price (cr)",
    "price (₹ cr)",
    "amount (cr)",
    "price (lakhs)",
    "amount (lakhs)",
  ],
};

function norm(val: unknown): string {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function findCol(headers: string[], aliases: string[]): number {
  for (const a of aliases) {
    const idx = headers.indexOf(a);
    if (idx !== -1) return idx;
  }
  return -1;
}

function resolveTeamId(rawTeam: unknown): string | null {
  const v = String(rawTeam ?? "").trim();
  if (!v) return null;
  const upper = v.toUpperCase();
  const byId = ALL_TEAMS_TEMPLATE.find((t) => t.id.toUpperCase() === upper);
  if (byId) return byId.id;

  const lower = v.toLowerCase();
  const byName = ALL_TEAMS_TEMPLATE.find(
    (t) =>
      t.name.toLowerCase() === lower ||
      t.name.toLowerCase().includes(lower) ||
      lower.includes(t.id.toLowerCase())
  );
  return byName ? byName.id : null;
}

function parseRetentionPriceToLakhs(raw: unknown, headerText: string): number {
  if (raw === undefined || raw === null || String(raw).trim() === "") return 0;
  const rawStr = String(raw).trim();
  const lower = rawStr.toLowerCase();
  const numMatch = rawStr.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return 0;
  const num = parseFloat(numMatch[1]);
  if (isNaN(num) || num <= 0) return 0;

  if (lower.includes("cr") || headerText.includes("cr")) {
    return Math.round(num * 100);
  }
  if (lower.includes("l") || headerText.includes("lakh")) {
    return Math.round(num);
  }
  // Plain numeric: <= 40 is Crores (e.g. 4, 11, 14, 18, 21), >= 50 is Lakhs (e.g. 400, 1800)
  return num <= 40 ? Math.round(num * 100) : Math.round(num);
}

export function parseRetentionExcel(buffer: ArrayBuffer): RetentionExcelParseResult {
  const workbook = XLSX.read(buffer, { type: "array" });
  if (!workbook.SheetNames.length) {
    throw new Error("The uploaded Excel file contains no worksheets.");
  }

  let chosenSheetName = "";
  let rows2D: unknown[][] = [];
  let headerRowIdx = -1;
  let normalizedHeaders: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
    const scanLimit = Math.min(grid.length, 15);
    for (let r = 0; r < scanLimit; r++) {
      const row = grid[r] || [];
      const nh = row.map(norm);
      const pIdx = findCol(nh, RETENTION_ALIASES.playerName);
      const tIdx = findCol(nh, RETENTION_ALIASES.teamRetained);
      if (pIdx !== -1 && tIdx !== -1) {
        chosenSheetName = sheetName;
        rows2D = grid;
        headerRowIdx = r;
        normalizedHeaders = nh;
        break;
      }
    }
    if (headerRowIdx !== -1) break;
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Could not find "Player Name" and "Team Retained" columns in the uploaded Excel file.'
    );
  }

  const pIdx = findCol(normalizedHeaders, RETENTION_ALIASES.playerName);
  const tIdx = findCol(normalizedHeaders, RETENTION_ALIASES.teamRetained);
  const priceIdx = findCol(normalizedHeaders, RETENTION_ALIASES.priceRetained);
  const priceHeader = priceIdx !== -1 ? normalizedHeaders[priceIdx] : "";

  const entries: ParsedRetentionRow[] = [];
  let skippedRows = 0;

  for (let r = headerRowIdx + 1; r < rows2D.length; r++) {
    const row = rows2D[r];
    if (!row || row.length === 0) continue;

    const playerName = String(row[pIdx] ?? "").trim();
    const teamId = resolveTeamId(row[tIdx]);
    const amountLakhs =
      priceIdx !== -1 ? parseRetentionPriceToLakhs(row[priceIdx], priceHeader) : 0;

    if (!playerName || !teamId || amountLakhs <= 0) {
      if (row.some((c) => String(c ?? "").trim() !== "")) {
        skippedRows++;
      }
      continue;
    }

    entries.push({ playerName, teamId, amountLakhs });
  }

  if (entries.length === 0) {
    throw new Error(
      'No valid retention rows found. Ensure columns "Player Name", "Team Retained", and "Price Retained" have valid values.'
    );
  }

  return {
    entries,
    skippedRows,
    sheetName: chosenSheetName,
  };
}
