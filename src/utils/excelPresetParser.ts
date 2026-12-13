import * as XLSX from "xlsx";
import { AuctionPlayer, PLAYERS } from "../data/players";
import { TEAMS_TEMPLATE } from "../data/teams";

export interface ExcelParseResult {
  players: AuctionPlayer[];
  setsInOrder: { setName: string; count: number }[];
  sheetName: string;
  skippedRows: number;
}

export interface RetentionExcelEntry {
  playerName: string;
  teamId: string;
  amountLakhs: number;
  fallbackPlayer: AuctionPlayer;
}

export interface RetentionExcelResult {
  entries: RetentionExcelEntry[];
  sheetName: string;
  skippedRows: number;
  warnings: string[];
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
    "2026 team",
    "original team",
    "team",
    "prev team",
    "previous team",
    "franchise",
    "2025 team",
  ],
  batting: ["batting style", "batting", "bat style"],
  bowling: ["bowling style", "bowling", "bowl style"],
};

function normalizeHeader(val: unknown): string {
  return String(val ?? "")
    .trim()
    .toLowerCase()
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
  return country.toLowerCase() !== "india";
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

    const rawTeam =
      colIdx.originalTeam !== -1 ? String(row[colIdx.originalTeam] ?? "").trim() : "";
    const originalTeam = rawTeam && rawTeam !== "—" && rawTeam !== "-" ? rawTeam : "FA";

    const batting = colIdx.batting !== -1 ? cleanStyle(row[colIdx.batting]) : undefined;
    const bowling = colIdx.bowling !== -1 ? cleanStyle(row[colIdx.bowling]) : undefined;

    const existingMatch = existingByName.get(rawName.toLowerCase());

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
      batting: colIdx.batting !== -1 ? batting : existingMatch?.batting,
      bowling: colIdx.bowling !== -1 ? bowling : existingMatch?.bowling,
      status: "pending",
      imageFile: existingMatch?.imageFile ?? null,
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

const RETENTION_HEADER_ALIASES = {
  team: [
    "team",
    "franchise",
    "retaining team",
    "retaining franchise",
    "retained by",
    "retained team",
    "2026 team",
    "2025 team",
    "original team",
    "team id",
    "franchise id",
    "club",
  ],
  priceCr: [
    "retained price (cr)",
    "retained price (₹ cr)",
    "retained price (rs cr)",
    "retained amount (cr)",
    "retained amount (₹ cr)",
    "retention price (cr)",
    "retention price (₹ cr)",
    "retention amount (cr)",
    "retention amount (₹ cr)",
    "retained (cr)",
    "retained (₹ cr)",
    "retention (cr)",
    "retained amt (cr)",
    "price (cr)",
    "price (₹ cr)",
    "amount (cr)",
    "amount (₹ cr)",
    "cost (cr)",
    "price cr",
    "amount cr",
    "retained price cr",
    "retention price cr",
    "base price (cr)",
    "base price (₹ cr)",
  ],
  priceLakhs: [
    "retained price (lakhs)",
    "retained price (l)",
    "retained amount (lakhs)",
    "retention price (lakhs)",
    "retention amount (lakhs)",
    "price (lakhs)",
    "amount (lakhs)",
    "base price (lakhs)",
    "lakhs",
  ],
  priceGeneric: [
    "retained price",
    "retained amount",
    "retention price",
    "retention amount",
    "retained amt",
    "retention fee",
    "retained fee",
    "purse deducted",
    "deduction",
    "price",
    "amount",
    "cost",
    "fee",
    "salary",
    "slab",
    "base price",
  ],
};

function findRetentionPriceColumns(headers: string[]): {
  priceCr: number;
  priceLakhs: number;
  priceGeneric: number;
} {
  let priceCr = findColumnIndex(headers, RETENTION_HEADER_ALIASES.priceCr);
  let priceLakhs = findColumnIndex(headers, RETENTION_HEADER_ALIASES.priceLakhs);
  let priceGeneric = findColumnIndex(headers, RETENTION_HEADER_ALIASES.priceGeneric);

  // Fuzzy fallback if exact alias didn't match (e.g. "Retained Price (Cr.)" or "Amt (₹ Cr)")
  if (priceCr === -1 && priceLakhs === -1 && priceGeneric === -1) {
    headers.forEach((h, idx) => {
      if (!h) return;
      const isPriceLike =
        h.includes("price") ||
        h.includes("amount") ||
        h.includes("amt") ||
        h.includes("cost") ||
        h.includes("fee") ||
        h.includes("salary") ||
        h.includes("slab") ||
        h.includes("purse");
      if (!isPriceLike) return;

      if (h.includes("lakh") || /\(l\)/i.test(h)) {
        if (priceLakhs === -1) priceLakhs = idx;
      } else if (h.includes("cr") || h.includes("crore")) {
        if (priceCr === -1) priceCr = idx;
      } else if (priceGeneric === -1) {
        priceGeneric = idx;
      }
    });
  }

  return { priceCr, priceLakhs, priceGeneric };
}

const TEAM_KEYWORD_MAP: { keywords: string[]; id: string }[] = [
  { keywords: ["csk", "chennai", "super kings"], id: "CSK" },
  { keywords: ["mi", "mumbai", "indians"], id: "MI" },
  { keywords: ["rcb", "bengaluru", "bangalore", "royal challengers"], id: "RCB" },
  { keywords: ["kkr", "kolkata", "knight riders"], id: "KKR" },
  { keywords: ["dc", "delhi", "capitals"], id: "DC" },
  { keywords: ["pbks", "punjab", "kings"], id: "PBKS" },
  { keywords: ["rr", "rajasthan", "royals"], id: "RR" },
  { keywords: ["srh", "hyderabad", "sunrisers"], id: "SRH" },
  { keywords: ["gt", "gujarat", "titans"], id: "GT" },
  { keywords: ["lsg", "lucknow", "super giants"], id: "LSG" },
];

function resolveTeamId(raw: unknown): string | null {
  const v = String(raw ?? "").trim().toLowerCase();
  if (!v) return null;

  const exact = TEAMS_TEMPLATE.find(
    (t) => t.id.toLowerCase() === v || t.name.toLowerCase() === v
  );
  if (exact) return exact.id;

  for (const entry of TEAM_KEYWORD_MAP) {
    if (entry.keywords.some((kw) => v === kw || v.includes(kw))) {
      return entry.id;
    }
  }
  return null;
}

function parseRetentionPriceToLakhs(
  lakhsRaw: unknown,
  crRaw: unknown,
  genericRaw: unknown
): number | null {
  if (lakhsRaw !== undefined && lakhsRaw !== null && String(lakhsRaw).trim() !== "") {
    const cleaned = String(lakhsRaw).replace(/[₹,\s]/g, "").replace(/l(akhs?)?$/i, "");
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) return Math.round(num);
  }

  if (crRaw !== undefined && crRaw !== null && String(crRaw).trim() !== "") {
    const cleaned = String(crRaw).replace(/[₹,\s]/g, "").replace(/cr(ore)?s?$/i, "");
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) return Math.round(num * 100);
  }

  if (genericRaw !== undefined && genericRaw !== null && String(genericRaw).trim() !== "") {
    const rawStr = String(genericRaw).trim();
    const lower = rawStr.toLowerCase();
    const numMatch = rawStr.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
    if (numMatch) {
      const num = parseFloat(numMatch[1]);
      if (!isNaN(num) && num > 0) {
        if (lower.includes("cr")) return Math.round(num * 100);
        if (lower.includes("l")) return Math.round(num);
        // Plain number: <= 30 means Crores (e.g., 4, 11, 14, 18, 21, 23, 27), > 30 means Lakhs (e.g., 50, 75, 100, 400, 1400, 1800)
        return num <= 30 ? Math.round(num * 100) : Math.round(num);
      }
    }
  }

  return null;
}

/**
 * Parses an Excel/CSV file of retained players with their retaining team and retained price.
 */
export function parseRetentionExcel(buffer: ArrayBuffer): RetentionExcelResult {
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
    const scanLimit = Math.min(grid.length, 25);

    for (let r = 0; r < scanLimit; r++) {
      const row = grid[r] || [];
      const norm = row.map(normalizeHeader);
      const nameIdx = findColumnIndex(norm, HEADER_ALIASES.name);
      const teamIdx = findColumnIndex(norm, RETENTION_HEADER_ALIASES.team);
      if (nameIdx !== -1 && teamIdx !== -1) {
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
      'Could not find both "Player Name" and "Team / Franchise" columns in the uploaded retention Excel file.'
    );
  }

  const priceCols = findRetentionPriceColumns(normalizedHeaders);
  const colIdx = {
    name: findColumnIndex(normalizedHeaders, HEADER_ALIASES.name),
    team: findColumnIndex(normalizedHeaders, RETENTION_HEADER_ALIASES.team),
    priceCr: priceCols.priceCr,
    priceLakhs: priceCols.priceLakhs,
    priceGeneric: priceCols.priceGeneric,
    role: findColumnIndex(normalizedHeaders, HEADER_ALIASES.role),
    country: findColumnIndex(normalizedHeaders, HEADER_ALIASES.country),
    category: findColumnIndex(normalizedHeaders, HEADER_ALIASES.category),
    capped: findColumnIndex(normalizedHeaders, HEADER_ALIASES.capped),
    set: findColumnIndex(normalizedHeaders, HEADER_ALIASES.set),
    batting: findColumnIndex(normalizedHeaders, HEADER_ALIASES.batting),
    bowling: findColumnIndex(normalizedHeaders, HEADER_ALIASES.bowling),
  };

  const existingByName = new Map<string, AuctionPlayer>();
  PLAYERS.forEach((p) => existingByName.set(p.name.trim().toLowerCase(), p));

  const entries: RetentionExcelEntry[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;
  const teamCappedCounter = new Map<string, number>();
  const seenNames = new Set<string>();

  for (let r = headerRowIdx + 1; r < rows2D.length; r++) {
    const row = rows2D[r];
    if (!row || row.length === 0) continue;

    const rawName = String(row[colIdx.name] ?? "").trim();
    if (!rawName || /^total/i.test(rawName)) {
      if (row.some((cell) => String(cell ?? "").trim() !== "")) {
        skippedRows++;
      }
      continue;
    }

    const teamId = resolveTeamId(row[colIdx.team]);
    if (!teamId) {
      skippedRows++;
      warnings.push(`Row ${r + 1} (${rawName}): Unknown or empty team "${String(row[colIdx.team] ?? "").trim()}"`);
      continue;
    }

    const nameKey = rawName.toLowerCase();
    if (seenNames.has(nameKey)) {
      skippedRows++;
      warnings.push(`Row ${r + 1} (${rawName}): Duplicate player in retention sheet`);
      continue;
    }
    seenNames.add(nameKey);

    const existingMatch = existingByName.get(nameKey);
    const setName =
      colIdx.set !== -1 && String(row[colIdx.set] ?? "").trim()
        ? String(row[colIdx.set]).trim()
        : existingMatch?.set || "RETAINED PLAYERS";

    const role = colIdx.role !== -1 ? normalizeRole(row[colIdx.role]) : existingMatch?.role || "BAT";
    const { country, flag } =
      colIdx.country !== -1
        ? extractCountryAndFlag(row[colIdx.country])
        : { country: existingMatch?.country || "India", flag: existingMatch?.flag || "" };
    const overseas =
      colIdx.category !== -1 || colIdx.country !== -1
        ? parseOverseas(colIdx.category !== -1 ? row[colIdx.category] : undefined, country)
        : existingMatch?.overseas ?? false;
    const capped =
      colIdx.capped !== -1
        ? parseCapped(row[colIdx.capped], setName)
        : existingMatch?.capped ?? true;

    let amountLakhs = parseRetentionPriceToLakhs(
      colIdx.priceLakhs !== -1 ? row[colIdx.priceLakhs] : undefined,
      colIdx.priceCr !== -1 ? row[colIdx.priceCr] : undefined,
      colIdx.priceGeneric !== -1 ? row[colIdx.priceGeneric] : undefined
    );

    if (amountLakhs === null) {
      if (!capped) {
        amountLakhs = 400;
      } else {
        const count = (teamCappedCounter.get(teamId) || 0) + 1;
        teamCappedCounter.set(teamId, count);
        amountLakhs = count === 1 ? 1800 : count === 2 ? 1400 : 1100;
      }
      warnings.push(`Row ${r + 1} (${rawName}): No price found, defaulted to ₹${(amountLakhs / 100).toFixed(2)} Cr`);
    }

    const batting = colIdx.batting !== -1 ? cleanStyle(row[colIdx.batting]) : existingMatch?.batting;
    const bowling = colIdx.bowling !== -1 ? cleanStyle(row[colIdx.bowling]) : existingMatch?.bowling;

    const fallbackPlayer: AuctionPlayer = {
      name: existingMatch?.name || rawName,
      originalTeam: teamId,
      role,
      country,
      flag: flag || existingMatch?.flag || "",
      overseas,
      capped,
      basePrice: existingMatch?.basePrice || 200,
      set: setName,
      batting,
      bowling,
      status: "retained",
      soldTo: teamId,
      soldFor: amountLakhs,
      isRtm: false,
      imageFile: existingMatch?.imageFile ?? null,
    };

    entries.push({
      playerName: fallbackPlayer.name,
      teamId,
      amountLakhs,
      fallbackPlayer,
    });
  }

  if (entries.length === 0) {
    throw new Error("No valid retention rows (with Player Name and Team) were found in the uploaded file.");
  }

  return {
    entries,
    sheetName: chosenSheetName,
    skippedRows,
    warnings,
  };
}
