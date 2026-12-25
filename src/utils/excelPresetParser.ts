import * as XLSX from "xlsx";
import { AuctionPlayer, PLAYERS } from "../data/players";

export interface ExcelParseResult {
  players: AuctionPlayer[];
  setsInOrder: { setName: string; count: number }[];
  sheetName: string;
  skippedRows: number;
}

const HEADER_ALIASES = {
  name: ["player name", "name", "player", "full name", "cricketer", "player_name"],
  set: ["set", "auction set", "set name", "auction set name", "pool", "group"],
  role: ["role", "playing role", "player role", "position", "specialization"],
  basePriceLakhs: [
    "base price (lakhs)",
    "base price lakhs",
    "base_price_lakhs",
    "price (lakhs)",
    "lakhs",
  ],
  basePriceCr: [
    "base price (₹ cr)",
    "base price (cr)",
    "base price cr",
    "base_price_cr",
    "price (cr)",
  ],
  basePrice: ["base price", "base_price", "reserve price", "price"],
  country: ["country", "nationality", "nation", "country / nationality"],
  category: ["category", "overseas", "origin", "indian/overseas", "player type"],
  capped: ["capped", "capped status", "cap status", "status_capped"],
  originalTeam: [
    "2027 team",
    "2027_team",
    "current team",
    "ipl team",
    "last team",
    "2026 team",
    "original team",
    "team",
    "prev team",
    "previous team",
    "franchise",
    "2025 team",
  ],
  batting: ["batting style", "batting", "bat style", "batting hand", "bat", "bats"],
  bowling: ["bowling style", "bowling", "bowl style", "bowling arm", "bowl", "bowls"],
  style: ["style", "playing style", "player style"],
  photo: [
    "image url",
    "img url",
    "photo url",
    "image_url",
    "img_url",
    "photo_url",
    "imagefile",
    "image file",
    "photo",
    "image",
    "picture",
    "pic",
    "avatar",
    "player photo",
    "player image",
    "img",
  ],
};

function normalizeHeader(val: unknown): string {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const idx = headers.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

function normalizeRole(raw: unknown): "BAT" | "BOWL" | "AR" | "WK" {
  const v = String(raw ?? "").trim().toLowerCase();
  if (!v) return "BAT";
  if (
    v === "wk" ||
    v.includes("wicket") ||
    v.includes("keeper") ||
    v.includes("wk/") ||
    v.includes("wk-")
  ) {
    return "WK";
  }
  if (v === "ar" || v.includes("all-rounder") || v.includes("all rounder") || v.includes("allrounder")) {
    return "AR";
  }
  if (
    v === "bowl" ||
    v.includes("bowler") ||
    v.includes("pacer") ||
    v.includes("spinner") ||
    v === "pace" ||
    v === "spin" ||
    v.includes("fast") ||
    v.includes("seamer")
  ) {
    return "BOWL";
  }
  if (v === "bat" || v.includes("batsman") || v.includes("batter")) {
    return "BAT";
  }
  return "BAT";
}

function parseBasePriceToLakhs(
  lakhsRaw: unknown,
  crRaw: unknown,
  genericRaw: unknown
): number {
  // 1. Prefer explicit Lakhs column if numeric and valid
  if (lakhsRaw !== undefined && lakhsRaw !== null && String(lakhsRaw).trim() !== "") {
    const cleaned = String(lakhsRaw).replace(/[₹,\s]/g, "").replace(/l(akhs?)?$/i, "");
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) {
      return Math.round(num);
    }
  }

  // 2. Explicit Cr column
  if (crRaw !== undefined && crRaw !== null && String(crRaw).trim() !== "") {
    const cleaned = String(crRaw).replace(/[₹,\s]/g, "").replace(/cr(ore)?s?$/i, "");
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) {
      return Math.round(num * 100);
    }
  }

  // 3. Generic Base Price column (e.g. "₹2 Cr", "₹1.50 Cr", "₹30 L", 200, 2.0)
  if (genericRaw !== undefined && genericRaw !== null && String(genericRaw).trim() !== "") {
    const rawStr = String(genericRaw).trim();
    const lower = rawStr.toLowerCase();
    const numMatch = rawStr.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
    if (numMatch) {
      const num = parseFloat(numMatch[1]);
      if (!isNaN(num) && num > 0) {
        if (lower.includes("cr")) {
          return Math.round(num * 100);
        }
        if (lower.includes("l")) {
          return Math.round(num);
        }
        // Ambiguous plain number: <= 10 means Crores (e.g., 0.3, 0.5, 1, 1.5, 2), >= 15 means Lakhs (e.g., 20, 30, 50, 75, 100, 150, 200)
        return num <= 10 ? Math.round(num * 100) : Math.round(num);
      }
    }
  }

  return 30;
}

function extractCountryAndFlag(raw: unknown): { country: string; flag: string } {
  const str = String(raw ?? "").trim();
  if (!str) return { country: "India", flag: "" };

  // Strip any leading emoji/flag sequence (regional indicators, subdivision flags like England 🏴󠁧󠁢󠁥󠁮󠁧󠁿, 🏝️, etc.)
  const emojiMatch = str.match(/^([^A-Za-z]+?)\s*([A-Za-z].*)$/);
  if (emojiMatch) {
    const cleanCountry = emojiMatch[2].trim();
    // Also strip leading 2-letter uppercase country code if present after emoji (just in case)
    const codeAfter = cleanCountry.match(/^[A-Z]{2}\s+([A-Za-z].*)$/);
    return {
      flag: emojiMatch[1].trim(),
      country: (codeAfter ? codeAfter[1].trim() : cleanCountry) || "India",
    };
  }

  // Strip leading 2-letter uppercase country code prefix e.g. "IN India", "AU Australia", "ZA South Africa"
  const codeMatch = str.match(/^([A-Z]{2})\s+([A-Za-z].*)$/);
  if (codeMatch) {
    return {
      flag: "",
      country: codeMatch[2].trim() || "India",
    };
  }

  return { country: str, flag: "" };
}

function parseOverseas(categoryRaw: unknown, country: string): boolean {
  const v = String(categoryRaw ?? "").trim().toLowerCase();
  if (v) {
    if (v.includes("overseas") || v.includes("foreign") || v === "true" || v === "yes") {
      return true;
    }
    if (v.includes("indian") || v.includes("domestic") || v === "false" || v === "no") {
      return false;
    }
  }
  const c = country.trim().toLowerCase();
  return c !== "india" && c !== "indian" && c !== "ind";
}

function parseCapped(cappedRaw: unknown, setName: string): boolean {
  const v = String(cappedRaw ?? "").trim().toLowerCase();
  if (v) {
    if (v.includes("uncapped") || v === "no" || v === "false" || v === "0") {
      return false;
    }
    if (v.includes("capped") || v === "yes" || v === "true" || v === "1") {
      return true;
    }
  }
  if (setName.toLowerCase().includes("uncapped")) {
    return false;
  }
  return true;
}

function cleanStyle(raw: unknown): string | undefined {
  const v = String(raw ?? "").trim();
  if (!v || v === "—" || v === "-" || /^none/i.test(v) || /^n\/a$/i.test(v)) {
    return undefined;
  }
  return v;
}

/**
 * Parses an Excel/CSV file buffer into an ordered AuctionPlayer[] list,
 * preserving 100% of provided player details and keeping the exact set order from the file.
 */
export function parseExcelToPlayers(buffer: ArrayBuffer): ExcelParseResult {
  const workbook = XLSX.read(buffer, { type: "array" });
  if (!workbook.SheetNames.length) {
    throw new Error("The uploaded Excel file contains no worksheets.");
  }

  // Find the first worksheet that has a valid player header row
  let chosenSheetName = "";
  let rows2D: unknown[][] = [];
  let headerRowIdx = -1;
  let normalizedHeaders: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
    const scanLimit = Math.min(grid.length, 25);

    for (let r = 0; r < scanLimit; r++) {
      const row = grid[r] || [];
      const norm = row.map(normalizeHeader);
      const nameIdx = findColumnIndex(norm, HEADER_ALIASES.name);
      if (nameIdx !== -1) {
        chosenSheetName = sheetName;
        rows2D = grid;
        headerRowIdx = r;
        normalizedHeaders = norm;
        break;
      }
    }
    if (headerRowIdx !== -1) break;
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Could not find a "Player Name" or "Name" column in the uploaded Excel file. Please ensure the spreadsheet has a header row with a Player Name column.'
    );
  }

  const colIdx = {
    name: findColumnIndex(normalizedHeaders, HEADER_ALIASES.name),
    set: findColumnIndex(normalizedHeaders, HEADER_ALIASES.set),
    role: findColumnIndex(normalizedHeaders, HEADER_ALIASES.role),
    basePriceLakhs: findColumnIndex(normalizedHeaders, HEADER_ALIASES.basePriceLakhs),
    basePriceCr: findColumnIndex(normalizedHeaders, HEADER_ALIASES.basePriceCr),
    basePrice: findColumnIndex(normalizedHeaders, HEADER_ALIASES.basePrice),
    country: findColumnIndex(normalizedHeaders, HEADER_ALIASES.country),
    category: findColumnIndex(normalizedHeaders, HEADER_ALIASES.category),
    capped: findColumnIndex(normalizedHeaders, HEADER_ALIASES.capped),
    originalTeam: findColumnIndex(normalizedHeaders, HEADER_ALIASES.originalTeam),
    batting: findColumnIndex(normalizedHeaders, HEADER_ALIASES.batting),
    bowling: findColumnIndex(normalizedHeaders, HEADER_ALIASES.bowling),
    style: findColumnIndex(normalizedHeaders, HEADER_ALIASES.style),
    photo: findColumnIndex(normalizedHeaders, HEADER_ALIASES.photo),
  };

  // Build quick lookup from existing PLAYERS to preserve player photos if available
  const existingByName = new Map<string, AuctionPlayer>();
  PLAYERS.forEach((p) => existingByName.set(p.name.trim().toLowerCase(), p));

  const parsedPlayers: AuctionPlayer[] = [];
  let skippedRows = 0;

  // Group players by set while preserving the exact first-seen order of sets in the Excel file
  const setOrder: string[] = [];
  const playersBySet = new Map<string, AuctionPlayer[]>();

  for (let r = headerRowIdx + 1; r < rows2D.length; r++) {
    const row = rows2D[r];
    if (!row || row.length === 0) continue;

    const rawName = String(row[colIdx.name] ?? "").trim();
    if (!rawName || /^total/i.test(rawName)) {
      // Skip blank or summary footer rows
      if (row.some((cell) => String(cell ?? "").trim() !== "")) {
        skippedRows++;
      }
      continue;
    }

    const setName =
      colIdx.set !== -1 && String(row[colIdx.set] ?? "").trim()
        ? String(row[colIdx.set]).trim()
        : "SET 1: CUSTOM PLAYERS";

    const role = colIdx.role !== -1 ? normalizeRole(row[colIdx.role]) : "BAT";

    const basePrice = parseBasePriceToLakhs(
      colIdx.basePriceLakhs !== -1 ? row[colIdx.basePriceLakhs] : undefined,
      colIdx.basePriceCr !== -1 ? row[colIdx.basePriceCr] : undefined,
      colIdx.basePrice !== -1 ? row[colIdx.basePrice] : undefined
    );

    const { country, flag } =
      colIdx.country !== -1
        ? extractCountryAndFlag(row[colIdx.country])
        : { country: "India", flag: "" };

    const overseas = parseOverseas(
      colIdx.category !== -1 ? row[colIdx.category] : undefined,
      country
    );

    const capped = parseCapped(
      colIdx.capped !== -1 ? row[colIdx.capped] : undefined,
      setName
    );

    const existingMatch = existingByName.get(rawName.toLowerCase());

    const rawTeam =
      colIdx.originalTeam !== -1 ? String(row[colIdx.originalTeam] ?? "").trim() : "";
    const originalTeam =
      rawTeam && rawTeam !== "—" && rawTeam !== "-"
        ? rawTeam
        : existingMatch?.originalTeam || "FA";

    let batting = colIdx.batting !== -1 ? cleanStyle(row[colIdx.batting]) : undefined;
    let bowling = colIdx.bowling !== -1 ? cleanStyle(row[colIdx.bowling]) : undefined;

    if ((!batting || !bowling) && colIdx.style !== -1) {
      const combinedStyle = cleanStyle(row[colIdx.style]);
      if (combinedStyle) {
        const parts = combinedStyle.split(/\s*[\/|,\n]+\s*/).filter(Boolean);
        if (!batting && parts[0]) batting = cleanStyle(parts[0]);
        if (!bowling && parts[1]) bowling = cleanStyle(parts[1]);
      }
    }

    const rawPhoto =
      colIdx.photo !== -1 ? String(row[colIdx.photo] ?? "").trim() : "";
    const excelPhoto =
      rawPhoto && rawPhoto !== "—" && rawPhoto !== "-" && !/^(none|n\/a)$/i.test(rawPhoto)
        ? rawPhoto
        : null;

    const player: AuctionPlayer = {
      name: rawName,
      originalTeam,
      role,
      country,
      flag: flag || existingMatch?.flag || "",
      overseas,
      capped,
      basePrice,
      set: setName,
      batting: batting ?? existingMatch?.batting,
      bowling: bowling ?? existingMatch?.bowling,
      status: "pending",
      imageFile: excelPhoto ?? existingMatch?.imageFile ?? null,
    };

    if (!playersBySet.has(setName)) {
      setOrder.push(setName);
      playersBySet.set(setName, []);
    }
    playersBySet.get(setName)!.push(player);
  }

  for (const setName of setOrder) {
    const group = playersBySet.get(setName) || [];
    parsedPlayers.push(...group);
  }

  if (parsedPlayers.length === 0) {
    throw new Error("No valid player rows were found in the uploaded Excel file.");
  }

  const setsInOrder = setOrder.map((setName) => ({
    setName,
    count: (playersBySet.get(setName) || []).length,
  }));

  return {
    players: parsedPlayers,
    setsInOrder,
    sheetName: chosenSheetName,
    skippedRows,
  };
}
