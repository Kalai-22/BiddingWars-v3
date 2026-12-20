export interface Team {
  id: string;
  name: string;
  color: string;
  purse: number;        // remaining in Lakhs
  initialPurse: number;
  squad: SoldEntry[];
  overseas: number;
  rtmUsed?: number;
}

export interface SoldEntry {
  playerName: string;
  amount: number; // Lakhs
  role: string;
  overseas: boolean;
  isRtm?: boolean;
  isRetained?: boolean;
}

export const TEAMS_TEMPLATE: Omit<Team, "purse" | "squad" | "overseas" | "initialPurse">[] = [
  { id: "CSK",  name: "Chennai Super Kings",         color: "#facc15" },
  { id: "MI",   name: "Mumbai Indians",              color: "#0077ff" },
  { id: "RCB",  name: "Royal Challengers Bengaluru", color: "#dc2626" },
  { id: "KKR",  name: "Kolkata Knight Riders",       color: "#7c3aed" },
  { id: "DC",   name: "Delhi Capitals",              color: "#06b6d4" },
  { id: "PBKS", name: "Punjab Kings",                color: "#f43f5e" },
  { id: "RR",   name: "Rajasthan Royals",            color: "#ec4899" },
  { id: "SRH",  name: "Sunrisers Hyderabad",         color: "#f97316" },
  { id: "GT",   name: "Gujarat Titans",              color: "#4f46e5" },
  { id: "LSG",  name: "Lucknow Super Giants",        color: "#84cc16" },
];

export const EXTRA_TEAMS_12: Omit<Team, "purse" | "squad" | "overseas" | "initialPurse">[] = [
  { id: "RPS",  name: "Rising Pune Supergiant",      color: "#d946ef" },
  { id: "KTK",  name: "Kochi Tuskers Kerala",        color: "#f59e0b" },
];

export const ALL_TEAMS_TEMPLATE: Omit<Team, "purse" | "squad" | "overseas" | "initialPurse">[] = [
  ...TEAMS_TEMPLATE,
  ...EXTRA_TEAMS_12,
];

export function getTeamsTemplate(teamCount: 10 | 12 = 10) {
  return teamCount === 12 ? ALL_TEAMS_TEMPLATE : TEAMS_TEMPLATE;
}

export function buildTeams(initialPurseCr: number, teamCount: 10 | 12 = 10): Team[] {
  const purseLakhs = initialPurseCr * 100;
  return getTeamsTemplate(teamCount).map(t => ({
    ...t,
    purse: purseLakhs,
    initialPurse: purseLakhs,
    squad: [],
    overseas: 0,
    rtmUsed: 0,
  }));
}

export const TEAM_LOGO_MAP: Record<string, string> = {
  CSK:  "Original Chennai Super Fun Logo PNG - SVG File Download Free Download.png",
  MI:   "Original Mumbai Indians PNG-SVG File Download Free Download.png",
  RCB:  "rcb-logo-png_seeklogo-531612.png",
  KKR:  "Original Kolkata Knight Riders PNG-SVG File Download Free Download.png",
  DC:   "delhi-capitals.png",
  PBKS: "Original Punjab Kings PNG-SVG File Download Free Download.png",
  RR:   "Original Rajasthan Royals Logo PNG-SVG File Download Free Download.png",
  SRH:  "Original Sunrisers Hyderabad PNG-SVG File Download Free Download.png",
  GT:   "Original Gujarat Titans Logo PNG-SVG File Download Free Download.png",
  LSG:  "Original Lucknow Super Giants PNG-SVG File Download Free Download.png",
  RPS:  "rps.png",
  KTK:  "ktk.png",
};
