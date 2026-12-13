"use client";
import React, { useState, useMemo, useEffect } from "react";
import * as XLSX from "xlsx";
import {
  AuctionPlayer,
  formatCr,
  ROLE_COLORS,
  ROLE_SHORT,
  PLAYERS,
  STANDARD_COUNTRIES,
  STANDARD_BATTING_STYLES,
  STANDARD_BOWLING_STYLES,
  BASE_PRICE_OPTIONS,
} from "@/data/players";
import { Team, TEAM_LOGO_MAP } from "@/data/teams";
import {
  BUILT_IN_PRESETS,
  PlayerPreset,
  getCustomPresets,
  saveCustomPreset,
  deleteCustomPreset,
} from "@/data/presets";
import { AuctionConfig, getTeamMaxRtm } from "@/hooks/useAuction";
import ThemeToggle from "@/components/ThemeToggle";
import {
  SettingsIcon,
  CrossIcon,
  ChartIcon,
  SlidersIcon,
  PaletteIcon,
  SearchIcon,
  PlusIcon,
  DownloadIcon,
  GlobeIcon,
  TrashIcon,
  ZapIcon,
  SaveIcon,
  AlertTriangleIcon,
  CheckIcon,
  RefreshIcon,
  EditIcon,
  UploadIcon,
} from "@/components/Icons";
import {
  parseExcelToPlayers,
  parseRetentionExcel,
  ExcelParseResult,
} from "@/utils/excelPresetParser";
import type { RetentionBatchEntry } from "@/hooks/useAuction";
import styles from "./SettingsModal.module.css";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  allPlayers: AuctionPlayer[];
  auctionPool: AuctionPlayer[];
  teams: Team[];
  config?: AuctionConfig;
  retentions?: Record<string, string[]>;
  isAuctionStarted?: boolean;
  onUpdateConfig?: (config: AuctionConfig) => void;
  onStartAcceleratedRound?: () => void;
  onEditSoldPlayer?: (
    playerName: string,
    newTeamId: string,
    newAmountLakhs: number,
    newType: "AUCTION" | "RTM" | "RETAINED"
  ) => void;
  onRetainPlayer?: (playerName: string, teamId: string, amountLakhs: number) => void;
  onBulkRetainPlayers?: (entries: RetentionBatchEntry[]) => void;
  onReset: () => void;
  onFinish: () => void;
  onJumpToPlayer: (name: string) => void;
  onAddPlayer: (player: AuctionPlayer) => void;
  onRemovePlayer: (playerName: string) => void;
  onLoadPreset: (players: AuctionPlayer[]) => void;
  onUpdatePlayer?: (originalName: string, updatedPlayer: AuctionPlayer) => void;
  userRole?: "auctioneer" | "manager" | "viewer";
}

export default function SettingsModal({
  isOpen,
  onClose,
  allPlayers,
  auctionPool,
  teams,
  config,
  retentions,
  isAuctionStarted = false,
  onUpdateConfig,
  onStartAcceleratedRound,
  onEditSoldPlayer,
  onRetainPlayer,
  onBulkRetainPlayers,
  onReset,
  onFinish,
  onJumpToPlayer,
  onAddPlayer,
  onRemovePlayer,
  onLoadPreset,
  onUpdatePlayer,
  userRole = "auctioneer",
}: Props) {
  // Tabs: 'pool' (Excel view), 'preAuction', 'presets', 'general'
  const [activeTab, setActiveTab] = useState<"pool" | "preAuction" | "presets" | "general">(() =>
    userRole === "manager" ? "general" : "pool"
  );

  useEffect(() => {
    if (userRole === "manager") {
      setActiveTab("general");
    }
  }, [userRole, isOpen]);

  // Pre-Auction settings state
  const [prePurseCr, setPrePurseCr] = useState<number>(config?.initialPurseCr ?? 125);
  const [preMaxSquad, setPreMaxSquad] = useState<number>(config?.maxSquad ?? 25);
  const [preMinSquad, setPreMinSquad] = useState<number>(config?.minSquad ?? 18);
  const [preMaxOverseas, setPreMaxOverseas] = useState<number>(config?.maxOverseas ?? 8);
  const [preRetentionsEnabled, setPreRetentionsEnabled] = useState<boolean>(config?.retentionsEnabled ?? true);
  const [preMaxRetentions, setPreMaxRetentions] = useState<number>(config?.maxRetentions ?? 5);
  const [preRtmOption, setPreRtmOption] = useState<string>(
    config?.rtmEnabled ? String(config?.maxRtm ?? 2) : "none"
  );
  const [configFeedback, setConfigFeedback] = useState<string | null>(null);

  // Available unique auction sets across all players
  const availableSets = useMemo(() => {
    const s = new Set<string>();
    [
      "SET 1: MARQUEE PLAYERS",
      "SET 2: CAPPED BATTERS (SET 1)",
      "SET 3: CAPPED ALL-ROUNDERS (SET 1)",
      "SET 4: CAPPED BOWLERS (SET 1)",
      "SET 5: CAPPED BATTERS (SET 2)",
      "SET 6: CAPPED ALL-ROUNDERS (SET 2)",
      "SET 7: CAPPED BOWLERS (SET 2)",
      "SET 8: UNCAPPED BATTERS & WK",
      "SET 9: UNCAPPED ALL-ROUNDERS",
      "SET 10: UNCAPPED BOWLERS",
      "SET: ACCELERATED ROUND",
    ].forEach((setName) => s.add(setName));

    allPlayers.forEach((p) => {
      if (p.set && p.set.trim()) s.add(p.set.trim());
    });

    return Array.from(s);
  }, [allPlayers]);

  // Player Pool Edit Modal State
  const [editingPoolPlayer, setEditingPoolPlayer] = useState<AuctionPlayer | null>(null);
  const [editPlayerOriginalName, setEditPlayerOriginalName] = useState<string>("");
  const [editPlayerName, setEditPlayerName] = useState<string>("");
  const [editPlayerRole, setEditPlayerRole] = useState<"BAT" | "BOWL" | "AR" | "WK">("BAT");
  const [editPlayerCountry, setEditPlayerCountry] = useState<string>("India");
  const [isCustomCountry, setIsCustomCountry] = useState<boolean>(false);
  const [editPlayerOverseas, setEditPlayerOverseas] = useState<boolean>(false);
  const [editPlayerCapped, setEditPlayerCapped] = useState<boolean>(true);
  const [editPlayerBasePriceLakhs, setEditPlayerBasePriceLakhs] = useState<number>(200);
  const [editPlayerSet, setEditPlayerSet] = useState<string>("");
  const [isCustomSet, setIsCustomSet] = useState<boolean>(false);
  const [editPlayerBatting, setEditPlayerBatting] = useState<string>("");
  const [editPlayerBowling, setEditPlayerBowling] = useState<string>("");
  const [isCustomBowling, setIsCustomBowling] = useState<boolean>(false);

  const handleOpenEditPlayer = (p: AuctionPlayer) => {
    setEditingPoolPlayer(p);
    setEditPlayerOriginalName(p.name);
    setEditPlayerName(p.name);
    setEditPlayerRole(p.role);
    setEditPlayerCountry(p.country || "India");
    setIsCustomCountry(!STANDARD_COUNTRIES.includes(p.country || "India"));
    setEditPlayerOverseas(!!p.overseas);
    setEditPlayerCapped(!!p.capped);
    setEditPlayerBasePriceLakhs(p.basePrice || 20);
    setEditPlayerSet(p.set || "SET 1: MARQUEE PLAYERS");
    setIsCustomSet(false);
    setEditPlayerBatting(p.batting || "Right-handed");
    setEditPlayerBowling(p.bowling || "— None / Does Not Bowl —");
    setIsCustomBowling(Boolean(p.bowling && !STANDARD_BOWLING_STYLES.includes(p.bowling)));
  };

  const handleSaveEditedPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPlayerName.trim()) return;

    const isOverseas = editPlayerOverseas || editPlayerCountry.trim().toLowerCase() !== "india";

    const updated: AuctionPlayer = {
      name: editPlayerName.trim(),
      originalTeam: editingPoolPlayer?.originalTeam || "-",
      role: editPlayerRole,
      country: editPlayerCountry.trim(),
      flag: isOverseas ? "🌐" : "🇮🇳",
      overseas: isOverseas,
      capped: editPlayerCapped,
      basePrice: Number(editPlayerBasePriceLakhs) || 20,
      set: editPlayerSet.trim() || editingPoolPlayer?.set || "SET 1: MARQUEE PLAYERS",
      batting: editPlayerBatting.trim() || undefined,
      bowling: editPlayerBowling.trim() || undefined,
      status: editingPoolPlayer?.status || "pending",
      soldTo: editingPoolPlayer?.soldTo,
      soldFor: editingPoolPlayer?.soldFor,
      isRtm: editingPoolPlayer?.isRtm,
      imageFile: editingPoolPlayer?.imageFile,
      prevTeam: editingPoolPlayer?.prevTeam,
      notes: editingPoolPlayer?.notes,
    };

    if (onUpdatePlayer) {
      onUpdatePlayer(editPlayerOriginalName, updated);
    }
    setEditingPoolPlayer(null);
  };

  // Sync when config changes
  useEffect(() => {
    if (config) {
      setPrePurseCr(config.initialPurseCr);
      setPreMaxSquad(config.maxSquad);
      setPreMinSquad(config.minSquad);
      setPreMaxOverseas(config.maxOverseas);
      setPreRetentionsEnabled(config.retentionsEnabled);
      setPreMaxRetentions(config.maxRetentions);
      setPreRtmOption(config.rtmEnabled ? String(config.maxRtm ?? 2) : "none");
    }
  }, [config]);

  const handleSavePreAuctionConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (onUpdateConfig) {
      const isRtmOn = preRtmOption !== "none";
      const rtmBaseNum = isRtmOn ? Number(preRtmOption) || 0 : 0;

      onUpdateConfig({
        initialPurseCr: Number(prePurseCr) || 125,
        maxSquad: Number(preMaxSquad) || 25,
        minSquad: Number(preMinSquad) || 18,
        maxOverseas: Number(preMaxOverseas) || 8,
        retentionsEnabled: preRetentionsEnabled,
        maxRetentions: Number(preMaxRetentions) || 5,
        rtmEnabled: isRtmOn,
        maxRtm: rtmBaseNum,
      });
      setConfigFeedback("Pre-Auction Settings updated and applied successfully!");
      setTimeout(() => setConfigFeedback(null), 3500);
    }
  };

  // Sold Players List & Edit State
  const [editingPlayerName, setEditingPlayerName] = useState<string | null>(null);
  const [editSoldAmountCr, setEditSoldAmountCr] = useState<string>("");
  const [editSoldTeamId, setEditSoldTeamId] = useState<string>("");
  const [editSoldType, setEditSoldType] = useState<"AUCTION" | "RTM" | "RETAINED">("AUCTION");
  const [soldSearchTerm, setSoldSearchTerm] = useState<string>("");
  const [editSoldNotice, setEditSoldNotice] = useState<string | null>(null);

  // Quick Player Retention state
  const [retainSearchQuery, setRetainSearchQuery] = useState("");
  const [selectedRetainPlayer, setSelectedRetainPlayer] = useState<AuctionPlayer | null>(null);
  const [retainPriceCr, setRetainPriceCr] = useState<number>(14.0);
  const [retainTeamId, setRetainTeamId] = useState<string>(teams[0]?.id || "CSK");
  const [retainFeedback, setRetainFeedback] = useState<string | null>(null);
  const [retainExcelError, setRetainExcelError] = useState<string | null>(null);
  const retentionExcelInputRef = React.useRef<HTMLInputElement>(null);
  const noRetainPoolInputRef = React.useRef<HTMLInputElement>(null);

  const eligibleForRetention = useMemo(() => {
    if (!retainSearchQuery.trim()) return [];
    const q = retainSearchQuery.toLowerCase();
    return allPlayers
      .filter((p) => p.status === "pending")
      .filter((p) => p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q))
      .slice(0, 8);
  }, [allPlayers, retainSearchQuery]);

  const handleConfirmRetention = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedRetainPlayer) {
      alert("Please search and select a player to retain.");
      return;
    }
    if (!retainTeamId) {
      alert("Please select a franchise.");
      return;
    }
    const teamRetCount = (retentions?.[retainTeamId] || []).length;
    if (teamRetCount >= preMaxRetentions) {
      alert(`${retainTeamId} has already used all ${preMaxRetentions} retentions.`);
      return;
    }
    const targetTeam = teams.find((t) => t.id === retainTeamId);
    const amountLakhs = Math.round(retainPriceCr * 100);
    if (targetTeam && amountLakhs > targetTeam.purse) {
      alert(`${retainTeamId} has insufficient purse (${formatCr(targetTeam.purse)}) for ₹${retainPriceCr} Cr retention.`);
      return;
    }

    if (onRetainPlayer) {
      onRetainPlayer(selectedRetainPlayer.name, retainTeamId, amountLakhs);
      setRetainFeedback(`Successfully retained ${selectedRetainPlayer.name} for ${retainTeamId} at ${formatCr(amountLakhs)}!`);
      setTimeout(() => setRetainFeedback(null), 3500);
    }
    setSelectedRetainPlayer(null);
    setRetainSearchQuery("");
  };

  // Bulk Retain Players via Excel Upload
  const handleRetentionExcelChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setRetainExcelError(null);
    setRetainFeedback(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        if (!(buffer instanceof ArrayBuffer)) {
          throw new Error("Unable to read the uploaded retention file.");
        }
        const parsed = parseRetentionExcel(buffer);
        if (onBulkRetainPlayers) {
          onBulkRetainPlayers(parsed.entries);
        } else if (onRetainPlayer) {
          parsed.entries.forEach((entry) => {
            onRetainPlayer(entry.playerName, entry.teamId, entry.amountLakhs);
          });
        }

        const teamCount = new Set(parsed.entries.map((entry) => entry.teamId)).size;
        const totalCr = (
          parsed.entries.reduce((sum, entry) => sum + entry.amountLakhs, 0) / 100
        ).toFixed(2);
        const warningNote =
          parsed.warnings.length > 0
            ? ` (${parsed.warnings.length} row note${parsed.warnings.length > 1 ? "s" : ""}: ${parsed.warnings[0]})`
            : "";
        setRetainFeedback(
          `Retained ${parsed.entries.length} player${parsed.entries.length !== 1 ? "s" : ""} across ${teamCount} franchise${teamCount !== 1 ? "s" : ""} (₹${totalCr} Cr total) from "${file.name}"!${warningNote}`
        );
        setTimeout(() => setRetainFeedback(null), 6000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to parse retention Excel file.";
        setRetainExcelError(msg);
      }
    };
    reader.onerror = () => {
      setRetainExcelError("Failed to read retention Excel file from computer.");
    };
    reader.readAsArrayBuffer(file);
  };

  // Upload Player Pool WITHOUT Retained Players (preserves existing retentions & prices)
  const handleNoRetainPoolExcelChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setRetainExcelError(null);
    setRetainFeedback(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        if (!(buffer instanceof ArrayBuffer)) {
          throw new Error("Unable to read the uploaded player pool file.");
        }
        const parsed = parseExcelToPlayers(buffer);
        onLoadPreset(parsed.players);

        const retainedCount = allPlayers.filter((p) => p.status === "retained").length;
        setRetainFeedback(
          `Loaded ${parsed.players.length} auction pool players (${parsed.setsInOrder.length} sets) from "${file.name}". Preserved ${retainedCount} retained player${retainedCount !== 1 ? "s" : ""} & purse calculations!`
        );
        setTimeout(() => setRetainFeedback(null), 6000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to parse player pool Excel file.";
        setRetainExcelError(msg);
      }
    };
    reader.onerror = () => {
      setRetainExcelError("Failed to read player pool Excel file from computer.");
    };
    reader.readAsArrayBuffer(file);
  };

  const soldPlayers = useMemo(
    () => allPlayers.filter((p) => (p.status === "sold" || p.status === "retained") && p.soldTo),
    [allPlayers]
  );
  const unsoldPlayers = useMemo(
    () => allPlayers.filter((p) => p.status === "unsold"),
    [allPlayers]
  );
  const pendingPlayers = useMemo(
    () => allPlayers.filter((p) => p.status === "pending"),
    [allPlayers]
  );

  const filteredSoldPlayers = useMemo(() => {
    if (!soldSearchTerm.trim()) return soldPlayers;
    const term = soldSearchTerm.toLowerCase();
    return soldPlayers.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.soldTo?.toLowerCase().includes(term) ||
        p.role.toLowerCase().includes(term)
    );
  }, [soldPlayers, soldSearchTerm]);

  const handleStartEdit = (p: AuctionPlayer) => {
    setEditingPlayerName(p.name);
    setEditSoldAmountCr(((p.soldFor || 0) / 100).toFixed(2));
    setEditSoldTeamId(p.soldTo || teams[0]?.id || "CSK");
    const currentType: "AUCTION" | "RTM" | "RETAINED" =
      p.status === "retained" ? "RETAINED" : p.isRtm ? "RTM" : "AUCTION";
    setEditSoldType(currentType);
  };

  const handleCancelEdit = () => {
    setEditingPlayerName(null);
    setEditSoldAmountCr("");
    setEditSoldTeamId("");
    setEditSoldType("AUCTION");
  };

  const handleSaveEdit = (playerName: string) => {
    const val = parseFloat(editSoldAmountCr);
    if (isNaN(val) || val <= 0) {
      alert("Please enter a valid price in ₹ Cr.");
      return;
    }
    const newLakhs = Math.round(val * 100);
    if (onEditSoldPlayer) {
      onEditSoldPlayer(playerName, editSoldTeamId, newLakhs, editSoldType);
      setEditSoldNotice(`Updated ${playerName} as ${editSoldType} to ${editSoldTeamId} for ${formatCr(newLakhs)}!`);
      setTimeout(() => setEditSoldNotice(null), 3500);
    }
    setEditingPlayerName(null);
  };

  // Download Unsold Players Excel spreadsheet
  const handleDownloadUnsoldExcel = () => {
    if (unsoldPlayers.length === 0) {
      alert("No unsold players available to download.");
      return;
    }
    const data = unsoldPlayers.map((p, idx) => ({
      "Lot #": idx + 1,
      "Player Name": p.name,
      "Role": p.role,
      "Country": p.country,
      "Category": p.overseas ? "Overseas" : "Indian",
      "Capped Status": p.capped ? "Capped" : "Uncapped",
      "Base Price (₹ Cr)": (p.basePrice / 100).toFixed(2),
      "Batting Style": p.batting || "—",
      "Bowling Style": p.bowling || "—",
      "Set": p.set || "—",
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Unsold Players");
    XLSX.writeFile(workbook, "IPL_2026_Unsold_Players.xlsx");
  };

  // Start Accelerated Round
  const handleAcceleratedRound = () => {
    if (unsoldPlayers.length === 0) {
      alert("There are currently no unsold players in the auction.");
      return;
    }
    if (
      window.confirm(
        `Start Accelerated Round with ${unsoldPlayers.length} unsold players? They will re-enter the live auction pool under "SET: ACCELERATED ROUND".`
      )
    ) {
      if (onStartAcceleratedRound) {
        onStartAcceleratedRound();
        onClose();
      }
    }
  };

  // Search & Filter state for Excel table
  const [searchQuery, setSearchQuery] = useState("");
  const [setFilter, setSetFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Add Player Intelligent Form State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<"BAT" | "BOWL" | "AR" | "WK">("BAT");
  
  // Intelligent category: Indian vs Overseas & Capped vs Uncapped
  const [playerCategory, setPlayerCategory] = useState<
    "indian_capped" | "indian_uncapped" | "overseas_capped" | "overseas_uncapped"
  >("indian_capped");
  const [overseasCountry, setOverseasCountry] = useState("Australia");

  const [newBasePriceCr, setNewBasePriceCr] = useState<number>(2.0);

  // Set selection: standard sets or "CUSTOM"
  const [selectedSet, setSelectedSet] = useState("SET 1: MARQUEE PLAYERS");
  const [customSetInput, setCustomSetInput] = useState("");

  // Batting and Bowling style dropdowns
  const [newBatting, setNewBatting] = useState("Right-handed");
  const [newBowling, setNewBowling] = useState("Right-arm fast");

  // Photo mode
  const [photoMode, setPhotoMode] = useState<"default" | "custom_url">("default");
  const [customPhotoUrl, setCustomPhotoUrl] = useState("");

  const [addFeedback, setAddFeedback] = useState<string | null>(null);

  // Preset management state
  const [customPresets, setCustomPresets] = useState<PlayerPreset[]>(() => getCustomPresets());
  const [selectedPresetId, setSelectedPresetId] = useState<string>(BUILT_IN_PRESETS[0].id);
  const [newPresetName, setNewPresetName] = useState("");
  const [presetNotice, setPresetNotice] = useState<string | null>(null);

  // Excel Upload -> Preset Conversion state
  const excelFileInputRef = React.useRef<HTMLInputElement>(null);
  const [pendingExcelImport, setPendingExcelImport] = useState<{
    fileName: string;
    presetName: string;
    result: ExcelParseResult;
  } | null>(null);
  const [excelImportError, setExcelImportError] = useState<string | null>(null);

  // Extract all unique sets for filter dropdown
  const allSets = useMemo(() => {
    const s = new Set<string>();
    allPlayers.forEach((p) => {
      if (p.set) s.add(p.set);
    });
    return Array.from(s);
  }, [allPlayers]);

  // Combined presets list
  const combinedPresets = useMemo(() => {
    return [...BUILT_IN_PRESETS, ...customPresets];
  }, [customPresets]);

  const activePreset = combinedPresets.find((p) => p.id === selectedPresetId) || combinedPresets[0];

  // Filtered players for Excel table
  const filteredPlayers = useMemo(() => {
    return allPlayers.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!p.name.toLowerCase().includes(q) && !(p.set && p.set.toLowerCase().includes(q))) {
          return false;
        }
      }
      if (setFilter !== "all" && p.set !== setFilter) return false;
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (countryFilter === "india" && p.overseas) return false;
      if (countryFilter === "overseas" && !p.overseas) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      return true;
    });
  }, [allPlayers, searchQuery, setFilter, roleFilter, countryFilter, statusFilter]);

  if (!isOpen) return null;

  // Handle Preset Load (fixes bug: preserves custom-added players)
  const handleApplyPreset = (preset: PlayerPreset) => {
    let poolToLoad: AuctionPlayer[] = [];

    if (preset.players && preset.players.length > 0) {
      // Custom preset with stored player objects
      poolToLoad = preset.players;
    } else {
      // Lookup names in both allPlayers (which holds custom additions) and standard PLAYERS
      const playerMap = new Map<string, AuctionPlayer>();
      PLAYERS.forEach((p) => playerMap.set(p.name, p));
      allPlayers.forEach((p) => playerMap.set(p.name, p));

      poolToLoad = preset.playerNames
        .map((name) => playerMap.get(name))
        .filter((p): p is AuctionPlayer => Boolean(p));
    }

    if (poolToLoad.length === 0) {
      alert("No players found in this preset.");
      return;
    }

    if (
      window.confirm(
        `Apply preset "${preset.name}"? This will load ${poolToLoad.length} players into the live auction pool.`
      )
    ) {
      onLoadPreset(poolToLoad);
      setPresetNotice(`Loaded preset "${preset.name}" (${poolToLoad.length} players) successfully!`);
      setTimeout(() => setPresetNotice(null), 4000);
    }
  };

  // Handle Save Custom Preset (fixes bug: saves full player objects including custom players)
  const handleSaveCurrentAsPreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    const poolToSave = allPlayers.length > 0 ? allPlayers : auctionPool;
    const created = saveCustomPreset(
      newPresetName.trim(),
      `Custom user preset (${poolToSave.length} players)`,
      poolToSave
    );
    setCustomPresets(getCustomPresets());
    setSelectedPresetId(created.id);
    setNewPresetName("");
    setPresetNotice(`Saved preset "${created.name}" with ${poolToSave.length} players!`);
    setTimeout(() => setPresetNotice(null), 3000);
  };

  // Handle Delete Custom Preset
  const handleDeletePreset = (id: string) => {
    if (window.confirm("Delete this custom preset?")) {
      deleteCustomPreset(id);
      const updated = getCustomPresets();
      setCustomPresets(updated);
      setSelectedPresetId(BUILT_IN_PRESETS[0].id);
    }
  };

  // Handle Excel File Upload from Computer
  const handleExcelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Allow re-uploading the same file later
    e.target.value = "";
    if (!file) return;

    setExcelImportError(null);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        if (!(buffer instanceof ArrayBuffer)) {
          throw new Error("Unable to read the uploaded file.");
        }
        const parsed = parseExcelToPlayers(buffer);
        const defaultName =
          file.name.replace(/\.(xlsx|xls|csv)$/i, "").replace(/[_-]+/g, " ").trim() ||
          "Uploaded Excel Preset";
        setPendingExcelImport({
          fileName: file.name,
          presetName: defaultName,
          result: parsed,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to parse Excel file.";
        setExcelImportError(msg);
        setPendingExcelImport(null);
      }
    };
    reader.onerror = () => {
      setExcelImportError("Failed to read file from computer.");
    };
    reader.readAsArrayBuffer(file);
  };

  // Save & Apply uploaded Excel preset
  const handleConfirmSaveAndApplyExcelPreset = (applyImmediately: boolean) => {
    if (!pendingExcelImport) return;
    const trimmedName = pendingExcelImport.presetName.trim();
    if (!trimmedName) {
      alert("Please enter a preset name.");
      return;
    }

    const { players, setsInOrder } = pendingExcelImport.result;
    const created = saveCustomPreset(
      trimmedName,
      `Imported from ${pendingExcelImport.fileName} (${players.length} players, ${setsInOrder.length} sets)`,
      players
    );
    setCustomPresets(getCustomPresets());
    setSelectedPresetId(created.id);

    if (applyImmediately) {
      onLoadPreset(players);
      setPresetNotice(
        `Saved & applied preset "${created.name}" (${players.length} players across ${setsInOrder.length} sets)!`
      );
    } else {
      setPresetNotice(
        `Saved preset "${created.name}" (${players.length} players). Click "Apply Preset" anytime to load it.`
      );
    }
    setPendingExcelImport(null);
    setExcelImportError(null);
    setTimeout(() => setPresetNotice(null), 5000);
  };

  // Handle Intelligent Add Player Submission
  const handleAddPlayerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      alert("Please enter a player name.");
      return;
    }

    // Determine nationality & capping from intelligent category menu
    const isOverseas = playerCategory.startsWith("overseas");
    const isCapped = playerCategory.includes("capped") && !playerCategory.includes("uncapped");
    const countryName = isOverseas ? overseasCountry : "India";
    const flagSymbol = "";

    // Determine set name (either selected from existing sets or custom text if CUSTOM selected)
    const assignedSet =
      selectedSet === "CUSTOM"
        ? customSetInput.trim() || "SET 11: CUSTOM PLAYERS"
        : selectedSet;

    const newPlayerObj: AuctionPlayer = {
      name: newName.trim(),
      originalTeam: "FA",
      role: newRole,
      country: countryName,
      flag: flagSymbol,
      overseas: isOverseas,
      capped: isCapped,
      basePrice: Math.round(newBasePriceCr * 100),
      set: assignedSet,
      batting: newBatting,
      bowling: newBowling === "None (Pure Batter)" ? undefined : newBowling,
      status: "pending",
      imageFile: photoMode === "custom_url" && customPhotoUrl.trim() ? customPhotoUrl.trim() : null,
    };

    onAddPlayer(newPlayerObj);
    setAddFeedback(`Player "${newPlayerObj.name}" added to auction pool!`);
    setTimeout(() => {
      setAddFeedback(null);
      setIsAddModalOpen(false);
      setNewName("");
      setCustomSetInput("");
      setCustomPhotoUrl("");
    }, 1200);
  };

  const getPlayerThumbnail = (player: AuctionPlayer) => {
    if (player.imageFile) {
      return player.imageFile.startsWith("http")
        ? player.imageFile
        : `/Players/${encodeURI(player.imageFile)}`;
    }
    return `/Players/${encodeURI(player.name)}.png`;
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <SettingsIcon className={styles.gearIcon} size={22} />
            <div>
              <h2 className={styles.title}>AUCTION SETTINGS &amp; CONTROLS</h2>
              <span className={styles.subtitle}>
                Presets • Excel Player Pool • Quick Controls • Add Players
              </span>
            </div>
          </div>

          <div className={styles.headerRight}>
            <button className={styles.closeBtn} onClick={onClose} title="Close settings">
              <CrossIcon size={14} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className={styles.tabsBar}>
          <div className={styles.tabButtons}>
            {userRole !== "manager" && (
              <>
                <button
                  className={`${styles.tabBtn} ${activeTab === "pool" ? styles.tabActive : ""}`}
                  onClick={() => setActiveTab("pool")}
                >
                  <ChartIcon size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Player Pool (Excel View)
                  <span className={styles.tabCount}>{allPlayers.length}</span>
                </button>

                <button
                  className={`${styles.tabBtn} ${activeTab === "preAuction" ? styles.tabActive : ""}`}
                  onClick={() => setActiveTab("preAuction")}
                >
                  <SettingsIcon size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Pre-Auction Settings
                </button>

                <button
                  className={`${styles.tabBtn} ${activeTab === "presets" ? styles.tabActive : ""}`}
                  onClick={() => setActiveTab("presets")}
                >
                  <SlidersIcon size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Presets Manager
                  <span className={styles.tabCount}>{combinedPresets.length}</span>
                </button>
              </>
            )}

            <button
              className={`${styles.tabBtn} ${activeTab === "general" ? styles.tabActive : ""}`}
              onClick={() => setActiveTab("general")}
            >
              <PaletteIcon size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
              General Settings
            </button>
          </div>

          <div className={styles.quickActions}>
            <ThemeToggle />
          </div>
        </div>

        {/* Tab 1: Player Pool Excel Spreadsheet View */}
        {activeTab === "pool" && (
          <div className={styles.tabContent}>
            {/* Mid-Auction Lockout Banner */}
            {isAuctionStarted && (
              <div className={styles.lockedNoticeBanner}>
                <AlertTriangleIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                <span>Auction is in progress. Player pool modifications (adding and removing players) are locked (View-Only mode).</span>
              </div>
            )}

            {/* Toolbar: Search, Filters, Add Player & Download */}
            <div className={styles.excelToolbar}>
              <div className={styles.searchWrap}>
                <span className={styles.searchIcon}>
                  <SearchIcon size={14} />
                </span>
                <input
                  type="text"
                  placeholder="Search player or set name..."
                  className={styles.searchInput}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button className={styles.clearSearch} onClick={() => setSearchQuery("")}>
                    <CrossIcon size={12} />
                  </button>
                )}
              </div>

              {/* Set Filter */}
              <select
                className={styles.filterSelect}
                value={setFilter}
                onChange={(e) => setSetFilter(e.target.value)}
              >
                <option value="all">All Sets ({allSets.length})</option>
                {allSets.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              {/* Role Filter */}
              <select
                className={styles.filterSelect}
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="all">All Roles</option>
                <option value="BAT">Batter (BAT)</option>
                <option value="BOWL">Bowler (BOWL)</option>
                <option value="AR">All-Rounder (AR)</option>
                <option value="WK">Wicket-Keeper (WK)</option>
              </select>

              {/* Country Filter */}
              <select
                className={styles.filterSelect}
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
              >
                <option value="all">All Countries</option>
                <option value="india">Indian Players</option>
                <option value="overseas">Overseas Players</option>
              </select>

              {/* Status Filter */}
              <select
                className={styles.filterSelect}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="sold">Sold</option>
                <option value="unsold">Unsold</option>
                <option value="retained">Retained</option>
              </select>

              {/* Add Player & Export Buttons */}
              <div className={styles.toolbarActions}>
                <button
                  className={`${styles.addPlayerBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                  onClick={() => !isAuctionStarted && setIsAddModalOpen(true)}
                  disabled={isAuctionStarted}
                  title={isAuctionStarted ? "Adding players is disabled mid-auction (View-Only)" : "Add new player to the auction pool"}
                >
                  <PlusIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Add Player
                </button>

                <a
                  href="/IPL_2026_Players_Auction_List.xlsx"
                  download="IPL_2026_Players_Auction_List.xlsx"
                  className={styles.downloadExcelBtn}
                  title="Download full Excel spreadsheet file"
                >
                  <DownloadIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Excel (.xlsx)
                </a>
              </div>
            </div>

            {/* Summary statistics bar */}
            <div className={styles.statsSummary}>
              <span>
                Showing: <b>{filteredPlayers.length}</b> of {allPlayers.length} Players
              </span>
              <span>•</span>
              <span style={{ color: "#10b981" }}>
                Sold: <b>{allPlayers.filter((p) => p.status === "sold").length}</b>
              </span>
              <span>•</span>
              <span style={{ color: "#ef4444" }}>
                Unsold: <b>{allPlayers.filter((p) => p.status === "unsold").length}</b>
              </span>
              <span>•</span>
              <span style={{ color: "#f5c542" }}>
                Pending: <b>{allPlayers.filter((p) => p.status === "pending").length}</b>
              </span>
              <span>•</span>
              <span style={{ color: "#8b5cf6" }}>
                Retained: <b>{allPlayers.filter((p) => p.status === "retained").length}</b>
              </span>
            </div>

            {/* Excel Grid Table */}
            <div className={styles.tableScroll}>
              <table className={styles.excelTable}>
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>#</th>
                    <th style={{ width: 54 }}>Photo</th>
                    <th>Player Name</th>
                    <th>Set</th>
                    <th>Role</th>
                    <th>Country</th>
                    <th>Style</th>
                    <th>Base Price</th>
                    <th>Status</th>
                    <th>Type</th>
                    <th>Team</th>
                    <th>Sold Price</th>
                    <th style={{ width: 100, textAlign: "center" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={13} className={styles.emptyRow}>
                        No players match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredPlayers.map((player, idx) => {
                      const roleColor = ROLE_COLORS[player.role] || "#94a3b8";
                      const thumbUrl = getPlayerThumbnail(player);
                      return (
                        <tr key={`${player.name}_${idx}`}>
                          <td className={styles.rowIdx}>{idx + 1}</td>
                          <td>
                            <img
                              src={thumbUrl}
                              alt={player.name}
                              className={styles.playerThumb}
                              onError={(e) => {
                                (e.target as HTMLImageElement).src =
                                  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 24 24' fill='%2364748b'><circle cx='12' cy='8' r='4'/><path d='M20 21a8 8 0 1 0-16 0'/></svg>";
                              }}
                            />
                          </td>
                          <td className={styles.nameCell}>
                            <span className={styles.nameText}>{player.name}</span>
                            {player.capped ? (
                              <span className={styles.cappedBadge}>CAPPED</span>
                            ) : (
                              <span className={styles.uncappedBadge}>UNCAPPED</span>
                            )}
                          </td>
                          <td className={styles.setCell}>
                            <span className={styles.setBubble}>{player.set || "—"}</span>
                          </td>
                          <td>
                            <span
                              className={styles.roleBadge}
                              style={{
                                color: roleColor,
                                background: `${roleColor}18`,
                                borderColor: `${roleColor}33`,
                              }}
                            >
                              {ROLE_SHORT[player.role] || player.role}
                            </span>
                          </td>
                          <td>
                            <span className={styles.countryWrap}>
                              {player.overseas ? (
                                <GlobeIcon size={13} style={{ color: "var(--accent-cyan)", verticalAlign: "middle" }} title="Overseas" />
                              ) : (
                                <span style={{ fontSize: "0.7rem", fontWeight: "700", color: "#f97316", background: "rgba(249,115,22,0.12)", padding: "1px 4px", borderRadius: 3 }}>IN</span>
                              )}
                              <span>{player.country}</span>
                            </span>
                          </td>
                          <td className={styles.styleCell}>
                            <div>{player.batting || "—"}</div>
                            <div className={styles.subStyle}>{player.bowling || "—"}</div>
                          </td>
                          <td className={styles.priceCell}>{formatCr(player.basePrice)}</td>
                          <td>
                            <span
                              className={`${styles.statusBadge} ${
                                player.status === "sold"
                                  ? styles.statusSold
                                  : player.status === "unsold"
                                  ? styles.statusUnsold
                                  : player.status === "retained"
                                  ? styles.statusRetained
                                  : styles.statusPending
                              }`}
                            >
                              {player.status.toUpperCase()}
                            </span>
                          </td>
                          <td className={styles.typeCell}>
                            {player.status === "retained" ? (
                              <span className={styles.typeRetainedBadge}>RETAINED</span>
                            ) : player.isRtm ? (
                              <span className={styles.typeRtmBadge}>RTM</span>
                            ) : player.status === "sold" ? (
                              <span className={styles.typeAuctionBadge}>AUCTION</span>
                            ) : (
                              <span style={{ color: "var(--muted)" }}>—</span>
                            )}
                          </td>
                          <td className={styles.teamCell}>
                            {player.soldTo ? (
                              <span className={styles.teamTag}>{player.soldTo}</span>
                            ) : (
                              <span style={{ color: "var(--muted)" }}>—</span>
                            )}
                          </td>
                          <td className={styles.soldPriceCell}>
                            {player.soldFor ? (
                              <b style={{ color: "#10b981" }}>{formatCr(player.soldFor)}</b>
                            ) : (
                              <span style={{ color: "var(--muted)" }}>—</span>
                            )}
                          </td>
                          <td style={{ textAlign: "center" }}>
                            <div className={styles.actionBtnGroup}>
                              <button
                                className={`${styles.editPlayerBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                                disabled={isAuctionStarted}
                                onClick={() => handleOpenEditPlayer(player)}
                                title={
                                  isAuctionStarted
                                    ? "Cannot edit player pool mid-auction (View-Only mode)"
                                    : `Edit details for ${player.name}`
                                }
                              >
                                <EditIcon size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
                                <span>Update</span>
                              </button>
                              <button
                                className={`${styles.removeBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                                disabled={isAuctionStarted}
                                onClick={() => {
                                  if (isAuctionStarted) return;
                                  if (
                                    window.confirm(
                                      `Are you sure you want to remove "${player.name}" from the auction pool?`
                                    )
                                  ) {
                                    onRemovePlayer(player.name);
                                  }
                                }}
                                title={isAuctionStarted ? "Cannot remove players mid-auction (View-Only mode)" : `Remove ${player.name} from auction pool`}
                              >
                                <TrashIcon size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Pre-Auction Settings */}
        {activeTab === "preAuction" && (
          <div className={styles.tabContent}>
            <div className={styles.preAuctionCard}>
              <div className={styles.preAuctionHeader}>
                <div className={styles.preAuctionBadge}>AUCTION RULES &amp; BUDGET</div>
                <h3>Pre-Auction Settings</h3>
                <p>
                  Configure team purses, squad size boundaries, retention limits, and RTM card allocations.
                </p>
              </div>

              {isAuctionStarted && (
                <div className={styles.lockedNoticeBanner}>
                  <AlertTriangleIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  <span>Auction is in progress. Pre-auction configuration is locked (View-Only mode).</span>
                </div>
              )}

              {configFeedback && <div className={styles.feedbackBanner}>{configFeedback}</div>}

              <form onSubmit={handleSavePreAuctionConfig} className={styles.preAuctionForm}>
                <div className={styles.configGrid}>
                  {/* Budget & Squad Group */}
                  <div className={styles.configGroup}>
                    <h4 className={styles.configGroupTitle}>Purse &amp; Squad Limits</h4>

                    <div className={styles.formRow}>
                      <label className={styles.formLabel}>
                        Starting Purse (₹ Cr)
                        <input
                          type="number"
                          step="1"
                          min="50"
                          max="250"
                          className={styles.formInput}
                          value={prePurseCr}
                          onChange={(e) => setPrePurseCr(Number(e.target.value))}
                          disabled={isAuctionStarted}
                          required
                        />
                      </label>

                      <label className={styles.formLabel}>
                        Max Squad Players
                        <input
                          type="number"
                          step="1"
                          min="15"
                          max="30"
                          className={styles.formInput}
                          value={preMaxSquad}
                          onChange={(e) => setPreMaxSquad(Number(e.target.value))}
                          disabled={isAuctionStarted}
                          required
                        />
                      </label>
                    </div>

                    <div className={styles.formRow}>
                      <label className={styles.formLabel}>
                        Min Squad Players
                        <input
                          type="number"
                          step="1"
                          min="10"
                          max="25"
                          className={styles.formInput}
                          value={preMinSquad}
                          onChange={(e) => setPreMinSquad(Number(e.target.value))}
                          disabled={isAuctionStarted}
                          required
                        />
                      </label>

                      <label className={styles.formLabel}>
                        Max Overseas Players
                        <input
                          type="number"
                          step="1"
                          min="4"
                          max="12"
                          className={styles.formInput}
                          value={preMaxOverseas}
                          onChange={(e) => setPreMaxOverseas(Number(e.target.value))}
                          disabled={isAuctionStarted}
                          required
                        />
                      </label>
                    </div>
                  </div>

                  {/* Retentions & RTM Group */}
                  <div className={styles.configGroup}>
                    <h4 className={styles.configGroupTitle}>Retentions &amp; RTM (Right to Match)</h4>

                    <div className={styles.formRow}>
                      <label className={styles.formLabel}>
                        Retentions Available?
                        <select
                          className={styles.formSelect}
                          value={preRetentionsEnabled ? "yes" : "no"}
                          onChange={(e) => setPreRetentionsEnabled(e.target.value === "yes")}
                          disabled={isAuctionStarted}
                        >
                          <option value="yes">Yes — Retentions Enabled</option>
                          <option value="no">No — No Retentions (Full Auction Pool)</option>
                        </select>
                      </label>

                      {preRetentionsEnabled && (
                        <label className={styles.formLabel}>
                          Max Retentions Allowed Per Franchise
                          <select
                            className={styles.formSelect}
                            value={preMaxRetentions}
                            onChange={(e) => setPreMaxRetentions(Number(e.target.value))}
                            disabled={isAuctionStarted}
                          >
                            <option value={1}>1 Player</option>
                            <option value={2}>2 Players</option>
                            <option value={3}>3 Players</option>
                            <option value={4}>4 Players</option>
                            <option value={5}>5 Players</option>
                            <option value={6}>6 Players</option>
                            <option value={12}>12 Players</option>
                            <option value={15}>15 Players</option>
                          </select>
                        </label>
                      )}
                    </div>

                    <div className={styles.formRow}>
                      <label className={styles.formLabel}>
                        Right to Match (RTM) Options
                        <select
                          className={styles.formSelect}
                          value={preRtmOption}
                          onChange={(e) => setPreRtmOption(e.target.value)}
                          disabled={isAuctionStarted}
                        >
                          <option value="none">No RTM (RTM Disabled for All Teams)</option>
                          <option value="0">0 RTM (Only Unused Retentions Become RTM)</option>
                          <option value="1">1 Card (+ Unused Retentions)</option>
                          <option value="2">2 Cards (+ Unused Retentions)</option>
                          <option value="3">3 Cards (+ Unused Retentions)</option>
                          <option value="4">4 Cards (+ Unused Retentions)</option>
                          <option value="5">5 Cards (+ Unused Retentions)</option>
                          <option value="6">6 Cards (+ Unused Retentions)</option>
                        </select>
                      </label>
                    </div>

                    {/* Franchise Retention & RTM Overview Preview Table */}
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>
                        Franchise Retentions &amp; Resulting RTM Cards Preview
                      </div>
                      <div className={styles.rtmTableWrap}>
                        <table className={styles.rtmTable}>
                          <thead>
                            <tr>
                              <th>Franchise</th>
                              <th>Retained / Max</th>
                              <th>Unused Retentions</th>
                              <th>RTM Cards Allowed</th>
                              <th>RTM Cards Left</th>
                            </tr>
                          </thead>
                          <tbody>
                            {teams.map((t) => {
                              const retainedCount = (t.squad || []).filter((s) => s.isRetained).length;
                              const unusedRet = preRetentionsEnabled ? Math.max(0, preMaxRetentions - retainedCount) : 0;
                              const isRtmOn = preRtmOption !== "none";
                              const baseNum = isRtmOn ? Number(preRtmOption) || 0 : 0;
                              const teamAllowedRtm = isRtmOn ? baseNum + unusedRet : 0;
                              const rtmLeft = Math.max(0, teamAllowedRtm - (t.rtmUsed || 0));

                              return (
                                <tr key={t.id}>
                                  <td>
                                    <div className={styles.rtmFranchiseCell}>
                                      <img
                                        src={`/logos/${TEAM_LOGO_MAP[t.id]}`}
                                        alt={t.id}
                                        className={styles.rtmFranchiseLogo}
                                        onError={(e) => {
                                          (e.target as HTMLImageElement).style.display = "none";
                                        }}
                                      />
                                      <span style={{ color: t.color }}>{t.id}</span>
                                      <span style={{ color: "var(--muted)", fontSize: "0.72rem" }}>({t.name})</span>
                                    </div>
                                  </td>
                                  <td>
                                    <b>{retainedCount}</b> / {preRetentionsEnabled ? preMaxRetentions : 0}
                                  </td>
                                  <td>
                                    <span style={{ color: unusedRet > 0 ? "#60a5fa" : "var(--muted)", fontWeight: 700 }}>
                                      {unusedRet}
                                    </span>
                                  </td>
                                  <td>
                                    {isRtmOn ? (
                                      <span className={styles.rtmBadgeAllowed}>
                                        {teamAllowedRtm} Cards
                                      </span>
                                    ) : (
                                      <span className={styles.rtmBadgeDisabled}>Disabled</span>
                                    )}
                                  </td>
                                  <td>
                                    {isRtmOn ? (
                                      <b style={{ color: rtmLeft > 0 ? "#10b981" : "#ef4444" }}>
                                        {rtmLeft} Left
                                      </b>
                                    ) : (
                                      <span style={{ color: "var(--muted)" }}>—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={styles.configActions}>
                  <button
                    type="submit"
                    className={`${styles.applyConfigBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                    disabled={isAuctionStarted}
                  >
                    <SaveIcon size={16} style={{ marginRight: 8, verticalAlign: "middle" }} />
                    {isAuctionStarted ? "Locked Mid-Auction" : "Apply Pre-Auction Settings"}
                  </button>
                </div>
              </form>

              {/* Retain Player Search & Assign Feature */}
              {preRetentionsEnabled && (
                <div className={styles.retentionManagerCard}>
                  <div className={styles.retentionManagerHeader}>
                    <div className={styles.retentionHeaderRow}>
                      <div>
                        <h4 className={styles.configGroupTitle}>Retain Player (Search &amp; Assign)</h4>
                        <p className={styles.retentionDesc}>
                          Search any player from the pool, specify their retained amount, or bulk upload retentions via Excel. Retained players appear directly in the Sold list marked as RETAINED and deduct purse accurately.
                        </p>
                      </div>
                      <div className={styles.retentionActions}>
                        <input
                          ref={retentionExcelInputRef}
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          style={{ display: "none" }}
                          onChange={handleRetentionExcelChange}
                          disabled={isAuctionStarted}
                        />
                        <button
                          type="button"
                          className={`${styles.uploadExcelBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                          onClick={() => !isAuctionStarted && retentionExcelInputRef.current?.click()}
                          disabled={isAuctionStarted}
                          title={
                            isAuctionStarted
                              ? "Retention Excel upload is disabled mid-auction"
                              : "Upload an Excel (.xlsx / .xls / .csv) with Player Name, Team, and Retained Price"
                          }
                        >
                          <UploadIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                          Upload Retentions (Excel)
                        </button>

                        <input
                          ref={noRetainPoolInputRef}
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          style={{ display: "none" }}
                          onChange={handleNoRetainPoolExcelChange}
                          disabled={isAuctionStarted}
                        />
                        <button
                          type="button"
                          className={`${styles.uploadPoolNoRetainBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                          onClick={() => !isAuctionStarted && noRetainPoolInputRef.current?.click()}
                          disabled={isAuctionStarted}
                          title={
                            isAuctionStarted
                              ? "Pool upload is disabled mid-auction"
                              : "Upload an auction player pool Excel without retained players (preserves existing retentions & prices)"
                          }
                        >
                          <UploadIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                          Upload Player Pool (No Retained)
                        </button>
                      </div>
                    </div>
                  </div>

                  {retainFeedback && <div className={styles.feedbackBanner}>{retainFeedback}</div>}
                  {retainExcelError && (
                    <div className={styles.errorBanner} style={{ marginBottom: 12 }}>
                      <AlertTriangleIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                      <span>{retainExcelError}</span>
                    </div>
                  )}

                  <div className={styles.retainForm}>
                    <div className={styles.retainSearchRow}>
                      <div className={styles.searchWrap} style={{ flex: 1 }}>
                        <span className={styles.searchIcon}>
                          <SearchIcon size={14} />
                        </span>
                        <input
                          type="text"
                          placeholder={isAuctionStarted ? "Retentions locked mid-auction" : "Search player name to retain (e.g. Jasprit Bumrah, Virat Kohli)..."}
                          className={styles.searchInput}
                          value={retainSearchQuery}
                          onChange={(e) => {
                            setRetainSearchQuery(e.target.value);
                            if (selectedRetainPlayer && selectedRetainPlayer.name !== e.target.value) {
                              setSelectedRetainPlayer(null);
                            }
                          }}
                          disabled={isAuctionStarted}
                        />
                        {retainSearchQuery && (
                          <button
                            className={styles.clearSearch}
                            onClick={() => {
                              setRetainSearchQuery("");
                              setSelectedRetainPlayer(null);
                            }}
                          >
                            <CrossIcon size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Search Suggestions Dropdown */}
                    {eligibleForRetention.length > 0 && !selectedRetainPlayer && (
                      <div className={styles.retainDropdown}>
                        {eligibleForRetention.map((p) => (
                          <div
                            key={p.name}
                            className={styles.retainDropdownItem}
                            onClick={() => {
                              setSelectedRetainPlayer(p);
                              setRetainSearchQuery(p.name);
                            }}
                          >
                            <img
                              src={getPlayerThumbnail(p)}
                              alt={p.name}
                              className={styles.retainThumb}
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = "none";
                              }}
                            />
                            <span className={styles.retainName}>{p.name}</span>
                            <span className={styles.retainRole}>({p.role} • {p.country})</span>
                            <span className={styles.retainBase}>Base: {formatCr(p.basePrice)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Selected Player Retain Confirmation Box */}
                    {selectedRetainPlayer && (
                      <div className={styles.selectedPlayerBox}>
                        <div className={styles.selectedPlayerHeader}>
                          <img
                            src={getPlayerThumbnail(selectedRetainPlayer)}
                            alt={selectedRetainPlayer.name}
                            className={styles.selectedPlayerThumb}
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = "none";
                            }}
                          />
                          <div>
                            <div className={styles.selectedPlayerTitle}>{selectedRetainPlayer.name}</div>
                            <div className={styles.selectedPlayerSub}>
                              {selectedRetainPlayer.role} • {selectedRetainPlayer.country} • Set: {selectedRetainPlayer.set}
                            </div>
                          </div>
                        </div>

                        <div className={styles.retainInputsGrid}>
                          <label className={styles.formLabel}>
                            Retained Price (₹ Cr)
                            <input
                              type="number"
                              step="0.25"
                              min="0.2"
                              max="50"
                              className={styles.formInput}
                              value={retainPriceCr}
                              onChange={(e) => setRetainPriceCr(Number(e.target.value))}
                              disabled={isAuctionStarted}
                            />
                          </label>

                          <label className={styles.formLabel}>
                            Retaining Franchise
                            <select
                              className={styles.formSelect}
                              value={retainTeamId}
                              onChange={(e) => setRetainTeamId(e.target.value)}
                              disabled={isAuctionStarted}
                            >
                              {teams.map((t) => {
                                const retCount = (retentions?.[t.id] || []).length;
                                const retLeft = Math.max(0, preMaxRetentions - retCount);
                                return (
                                  <option key={t.id} value={t.id} disabled={retLeft <= 0}>
                                    {t.name} ({t.id}) — Retentions Left: {retLeft}/{preMaxRetentions} (Purse: {formatCr(t.purse)})
                                  </option>
                                );
                              })}
                            </select>
                          </label>
                        </div>

                        <button
                          type="button"
                          className={`${styles.confirmRetainBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                          onClick={() => handleConfirmRetention()}
                          disabled={isAuctionStarted}
                        >
                          <CheckIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                          Confirm &amp; Retain {selectedRetainPlayer.name}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Video Editing Software Style Presets Manager */}
        {activeTab === "presets" && (
          <div className={styles.tabContent}>
            <div className={styles.presetsCard}>
              <div className={styles.presetsHeader}>
                <div className={styles.nleTitle}>
                  <span className={styles.nleBadge}>NLE PRESETS</span>
                  <h3>Player Pool Preset Configuration</h3>
                  <p>
                    Quickly switch, customize, or save player lists just like shortcut presets in
                    video editing suites (Premiere Pro, DaVinci Resolve).
                  </p>
                </div>
              </div>

              {isAuctionStarted && (
                <div className={styles.lockedNoticeBanner}>
                  <AlertTriangleIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  <span>Auction is in progress. Presets cannot be loaded or modified mid-auction (View-Only mode).</span>
                </div>
              )}

              {presetNotice && <div className={styles.noticeBanner}>{presetNotice}</div>}
              {excelImportError && (
                <div className={styles.errorBanner}>
                  <AlertTriangleIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  <span>{excelImportError}</span>
                </div>
              )}

              {/* Video Editor Preset Selector Bar */}
              <div className={styles.presetSelectorBar}>
                <span className={styles.presetLabel}>ACTIVE PRESET:</span>
                <select
                  className={styles.presetDropdown}
                  value={selectedPresetId}
                  onChange={(e) => setSelectedPresetId(e.target.value)}
                  disabled={isAuctionStarted}
                >
                  <optgroup label="Official Auction Presets">
                    {BUILT_IN_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.playerNames.length} Players)
                      </option>
                    ))}
                  </optgroup>
                  {customPresets.length > 0 && (
                    <optgroup label="Custom User Presets">
                      {customPresets.map((p) => {
                        const count = p.players?.length || p.playerNames.length;
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} ({count} Players)
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                </select>

                <button
                  className={`${styles.loadPresetBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                  onClick={() => !isAuctionStarted && handleApplyPreset(activePreset)}
                  disabled={isAuctionStarted}
                  title={isAuctionStarted ? "Loading presets is disabled mid-auction" : "Load selected preset into auction pool"}
                >
                  <ZapIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Apply Preset
                </button>

                <input
                  ref={excelFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  style={{ display: "none" }}
                  onChange={handleExcelFileChange}
                  disabled={isAuctionStarted}
                />
                <button
                  type="button"
                  className={`${styles.uploadExcelBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                  onClick={() => !isAuctionStarted && excelFileInputRef.current?.click()}
                  disabled={isAuctionStarted}
                  title={
                    isAuctionStarted
                      ? "Uploading Excel presets is disabled mid-auction"
                      : "Upload a total player list Excel (.xlsx / .xls / .csv) file from your computer to convert into a preset"
                  }
                >
                  <UploadIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Upload Total Player List (Excel)
                </button>

                {activePreset.category === "custom" && (
                  <button
                    className={`${styles.deletePresetBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                    onClick={() => !isAuctionStarted && handleDeletePreset(activePreset.id)}
                    disabled={isAuctionStarted}
                    title={isAuctionStarted ? "Deleting presets is disabled mid-auction" : "Delete this custom preset"}
                  >
                    <TrashIcon size={14} style={{ marginRight: 4, verticalAlign: "middle" }} />
                    Delete
                  </button>
                )}
              </div>

              {/* Excel Upload Conversion Preview & Save/Apply Prompt */}
              {pendingExcelImport && (
                <div className={styles.excelImportCard}>
                  <div className={styles.excelImportHeader}>
                    <div>
                      <span className={styles.excelImportBadge}>EXCEL CONVERTED • READY</span>
                      <h4 className={styles.excelImportTitle}>
                        Save &amp; Apply Uploaded Preset ({pendingExcelImport.result.players.length} Players)
                      </h4>
                      <p className={styles.excelImportSub}>
                        Source: <b>{pendingExcelImport.fileName}</b> • Sheet:{" "}
                        <b>{pendingExcelImport.result.sheetName}</b> • Preserved in exact{" "}
                        <b>{pendingExcelImport.result.setsInOrder.length}-set</b> order
                      </p>
                    </div>
                  </div>

                  {/* Set Order Breakdown */}
                  <div className={styles.excelSetList}>
                    {pendingExcelImport.result.setsInOrder.map((s, idx) => (
                      <span key={s.setName} className={styles.excelSetChip}>
                        <span className={styles.excelSetIdx}>{idx + 1}.</span> {s.setName}{" "}
                        <b>({s.count})</b>
                      </span>
                    ))}
                  </div>

                  {/* Sample Converted Players Table (first 5) */}
                  <div className={styles.excelPreviewTableWrap}>
                    <table className={styles.excelPreviewTable}>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Player</th>
                          <th>Set</th>
                          <th>Role</th>
                          <th>Country</th>
                          <th>Status</th>
                          <th>Base Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingExcelImport.result.players.slice(0, 5).map((p, idx) => (
                          <tr key={`${p.name}-${idx}`}>
                            <td>{idx + 1}</td>
                            <td><b>{p.name}</b></td>
                            <td>{p.set}</td>
                            <td>{p.role}</td>
                            <td>{p.country} ({p.overseas ? "OS" : "IND"})</td>
                            <td>{p.capped ? "Capped" : "Uncapped"}</td>
                            <td>{formatCr(p.basePrice)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {pendingExcelImport.result.players.length > 5 && (
                      <div className={styles.excelPreviewMore}>
                        + {pendingExcelImport.result.players.length - 5} more players converted accurately
                      </div>
                    )}
                  </div>

                  {/* Preset Name & Save/Apply Prompt Actions */}
                  <div className={styles.excelImportActions}>
                    <input
                      type="text"
                      className={styles.savePresetInput}
                      value={pendingExcelImport.presetName}
                      onChange={(e) =>
                        setPendingExcelImport((prev) =>
                          prev ? { ...prev, presetName: e.target.value } : null
                        )
                      }
                      placeholder="Enter preset name..."
                    />
                    <button
                      type="button"
                      className={styles.loadPresetBtn}
                      onClick={() => handleConfirmSaveAndApplyExcelPreset(true)}
                    >
                      <CheckIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                      Save &amp; Apply Current Preset
                    </button>
                    <button
                      type="button"
                      className={styles.savePresetBtn}
                      onClick={() => handleConfirmSaveAndApplyExcelPreset(false)}
                    >
                      Save Only
                    </button>
                    <button
                      type="button"
                      className={styles.deletePresetBtn}
                      onClick={() => setPendingExcelImport(null)}
                    >
                      Discard
                    </button>
                  </div>
                </div>
              )}

              {/* Preset Details Card */}
              <div className={styles.presetInfoBox}>
                <div className={styles.infoRow}>
                  <span className={styles.infoLabel}>Preset Name:</span>
                  <span className={styles.infoValue}>{activePreset.name}</span>
                </div>
                <div className={styles.infoRow}>
                  <span className={styles.infoLabel}>Description:</span>
                  <span className={styles.infoValue}>{activePreset.description}</span>
                </div>
                <div className={styles.infoRow}>
                  <span className={styles.infoLabel}>Total Players in Preset:</span>
                  <span className={styles.infoValue} style={{ color: "var(--gold)" }}>
                    <b>{activePreset.players?.length || activePreset.playerNames.length} Players</b>
                  </span>
                </div>
              </div>

              {/* Save Current List as New Preset */}
              <div className={styles.savePresetSection}>
                <h4>
                  <SaveIcon size={16} style={{ marginRight: 6, verticalAlign: "middle" }} />
                  Save Current Live Pool as New Preset
                </h4>
                <form className={styles.savePresetForm} onSubmit={handleSaveCurrentAsPreset}>
                  <input
                    type="text"
                    placeholder="Enter preset name (e.g. My Custom Finalists)..."
                    className={styles.savePresetInput}
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    disabled={isAuctionStarted}
                  />
                  <button
                    type="submit"
                    className={`${styles.savePresetBtn} ${isAuctionStarted ? styles.btnDisabled : ""}`}
                    disabled={isAuctionStarted}
                  >
                    Save Preset
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: General & Theme Controls + Unsold Excel + Accelerated Round + Sold Players Editor */}
        {activeTab === "general" && (
          <div className={styles.tabContent}>
            <div className={styles.generalCard}>

              {/* Prominent Top Action Bar: Reset & Lifecycle Controls */}
              <div className={styles.topLifecycleBar}>
                <div className={styles.lifecycleInfo}>
                  <div className={styles.lifecycleTitle}>
                    <AlertTriangleIcon size={16} style={{ marginRight: 6, verticalAlign: "middle" }} />
                    Auction Lifecycle &amp; Reset Controls
                  </div>
                  <span className={styles.lifecycleSub}>
                    Reset all live auction lots, team purses, and franchise squads, or finish the auction.
                  </span>
                </div>

                <div className={styles.lifecycleButtons}>
                  <button
                    type="button"
                    className={styles.finishBtn}
                    onClick={() => {
                      if (window.confirm("Finish the auction now and view all squads?")) {
                        onFinish();
                        onClose();
                      }
                    }}
                    title="Finish the auction and view final team rosters"
                  >
                    <CheckIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                    Finish Auction
                  </button>

                  <button
                    type="button"
                    className={styles.resetBtn}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Are you sure you want to RESET the entire auction? All bids, sales, and retentions will be reset to initial state."
                        )
                      ) {
                        onReset();
                        onClose();
                      }
                    }}
                    title="Reset all auction lots, purses, and franchise squads"
                  >
                    <RefreshIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                    Reset Entire Auction
                  </button>
                </div>
              </div>

              {/* Section 1: Unsold Players & Accelerated Round */}
              <div className={styles.generalSection}>
                <div className={styles.sectionHeaderRow}>
                  <div>
                    <div className={styles.sectionTitle}>
                      <DownloadIcon size={16} style={{ marginRight: 8, verticalAlign: "middle" }} />
                      Unsold Players &amp; Accelerated Round
                    </div>
                    <p className={styles.sectionDesc}>
                      Download the Excel sheet of unsold players or initiate an accelerated round to re-auction unsold players.
                    </p>
                  </div>

                  {pendingPlayers.length === 0 && (
                    <span className={styles.allPassedPill}>
                      All Players Auctioned (Pool Complete)
                    </span>
                  )}
                </div>

                <div className={styles.unsoldSummaryCard}>
                  <div className={styles.unsoldMetric}>
                    <span className={styles.unsoldMetricLabel}>Total Unsold Players</span>
                    <span className={styles.unsoldMetricVal}>{unsoldPlayers.length}</span>
                  </div>
                  <div className={styles.unsoldMetric}>
                    <span className={styles.unsoldMetricLabel}>Pending in Live Pool</span>
                    <span className={styles.unsoldMetricVal} style={{ color: "#f5c542" }}>
                      {pendingPlayers.length}
                    </span>
                  </div>

                  <div className={styles.unsoldBtnGroup}>
                    <button
                      type="button"
                      className={styles.unsoldDownloadBtn}
                      onClick={handleDownloadUnsoldExcel}
                      disabled={unsoldPlayers.length === 0}
                      title="Download full Excel (.xlsx) file of all unsold players"
                    >
                      <DownloadIcon size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                      Download Unsold Players Excel ({unsoldPlayers.length})
                    </button>

                    <button
                      type="button"
                      className={styles.acceleratedBtn}
                      onClick={handleAcceleratedRound}
                      disabled={unsoldPlayers.length === 0}
                      title="Re-enter all unsold players into the live auction pool under SET: ACCELERATED ROUND"
                    >
                      <ZapIcon size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                      Start Accelerated Round ({unsoldPlayers.length})
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 2: Sold Players Management & Price/Team Editor */}
              <div className={styles.generalSection} style={{ marginTop: 28 }}>
                <div className={styles.sectionHeaderRow}>
                  <div>
                    <div className={styles.sectionTitle}>
                      <EditIcon size={16} style={{ marginRight: 8, verticalAlign: "middle" }} />
                      Sold Players List &amp; Editor
                    </div>
                    <p className={styles.sectionDesc}>
                      Edit the sold amount or winning franchise for any sold player. Updates are automatically reflected across all team purses, squads, tickers, and stats.
                    </p>
                  </div>
                  <span className={styles.soldCountBadge}>{soldPlayers.length} Players Sold</span>
                </div>

                {editSoldNotice && <div className={styles.feedbackBanner}>{editSoldNotice}</div>}

                <div className={styles.soldEditorToolbar}>
                  <div className={styles.searchWrap} style={{ maxWidth: 300 }}>
                    <span className={styles.searchIcon}>
                      <SearchIcon size={14} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search sold player or team..."
                      className={styles.searchInput}
                      value={soldSearchTerm}
                      onChange={(e) => setSoldSearchTerm(e.target.value)}
                    />
                    {soldSearchTerm && (
                      <button className={styles.clearSearch} onClick={() => setSoldSearchTerm("")}>
                        <CrossIcon size={12} />
                      </button>
                    )}
                  </div>
                </div>

                <div className={styles.soldListContainer}>
                  {filteredSoldPlayers.length === 0 ? (
                    <div className={styles.emptyNotice}>
                      {soldPlayers.length === 0
                        ? "No players have been sold yet in the live auction."
                        : "No sold players matching your search."}
                    </div>
                  ) : (
                    <div className={styles.soldTableScroll}>
                      <table className={styles.soldTable}>
                        <thead>
                          <tr>
                            <th>Player</th>
                            <th>Role &amp; Country</th>
                            <th>Type</th>
                            <th>Winning Franchise</th>
                            <th>Sold Amount</th>
                            <th style={{ textAlign: "center" }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredSoldPlayers.map((player) => {
                            const isEditing = editingPlayerName === player.name;
                            const currentTeam = teams.find((t) => t.id === player.soldTo);

                            return (
                              <tr key={player.name} className={isEditing ? styles.editingRow : ""}>
                                <td className={styles.soldPlayerCell}>
                                  <img
                                    src={getPlayerThumbnail(player)}
                                    alt={player.name}
                                    className={styles.soldAvatar}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).style.display = "none";
                                    }}
                                  />
                                  <span className={styles.soldPlayerName}>{player.name}</span>
                                </td>

                                <td>
                                  <span className={styles.soldRoleBadge}>{player.role}</span>
                                  <span className={styles.soldCountryText}>{player.country}</span>
                                </td>

                                <td className={styles.typeCell}>
                                  {isEditing ? (
                                    <select
                                      className={styles.editTypeSelect}
                                      value={editSoldType}
                                      onChange={(e) =>
                                        setEditSoldType(e.target.value as "AUCTION" | "RTM" | "RETAINED")
                                      }
                                    >
                                      <option value="AUCTION">AUCTION</option>
                                      <option value="RTM">RTM</option>
                                      <option value="RETAINED">RETAINED</option>
                                    </select>
                                  ) : (
                                    <span
                                      className={
                                        player.status === "retained"
                                          ? styles.typeRetainedBadge
                                          : player.isRtm
                                          ? styles.typeRtmBadge
                                          : styles.typeAuctionBadge
                                      }
                                    >
                                      {player.status === "retained"
                                        ? "RETAINED"
                                        : player.isRtm
                                        ? "RTM"
                                        : "AUCTION"}
                                    </span>
                                  )}
                                </td>

                                <td>
                                  {isEditing ? (
                                    <select
                                      className={styles.editTeamSelect}
                                      value={editSoldTeamId}
                                      onChange={(e) => setEditSoldTeamId(e.target.value)}
                                    >
                                      {teams.map((t) => {
                                        const retCount = (retentions?.[t.id] || []).length;
                                        const maxRet = config?.maxRetentions ?? 3;
                                        const retLeft = Math.max(0, maxRet - retCount);
                                        const rtmUsed = t.rtmUsed || 0;
                                        const teamMaxRtm = config ? getTeamMaxRtm(t, config) : 2;
                                        const rtmLeft = Math.max(0, teamMaxRtm - rtmUsed);

                                        return (
                                          <option key={t.id} value={t.id}>
                                            {t.id} - {t.name} (Purse: {formatCr(t.purse)} | RTM left: {rtmLeft} | Ret left: {retLeft})
                                          </option>
                                        );
                                      })}
                                    </select>
                                  ) : (
                                    <div className={styles.soldTeamBadge}>
                                      {currentTeam && (
                                        <img
                                          src={`/logos/${TEAM_LOGO_MAP[currentTeam.id]}`}
                                          alt={currentTeam.id}
                                          className={styles.soldTeamLogo}
                                          onError={(e) => {
                                            (e.target as HTMLImageElement).style.display = "none";
                                          }}
                                        />
                                      )}
                                      <span style={{ color: currentTeam?.color || "inherit", fontWeight: 700 }}>
                                        {player.soldTo}
                                      </span>
                                    </div>
                                  )}
                                </td>

                                <td>
                                  {isEditing ? (
                                    <div className={styles.editPriceInputWrap}>
                                      <span>₹</span>
                                      <input
                                        type="number"
                                        step="0.05"
                                        min="0.2"
                                        max="50"
                                        className={styles.editPriceInput}
                                        value={editSoldAmountCr}
                                        onChange={(e) => setEditSoldAmountCr(e.target.value)}
                                        autoFocus
                                      />
                                      <span>Cr</span>
                                    </div>
                                  ) : (
                                    <b className={styles.soldPriceValue}>
                                      {formatCr(player.soldFor || 0)}
                                    </b>
                                  )}
                                </td>

                                <td style={{ textAlign: "center" }}>
                                  {isEditing ? (
                                    <div className={styles.inlineActionBtns}>
                                      <button
                                        type="button"
                                        className={styles.saveEditBtn}
                                        onClick={() => handleSaveEdit(player.name)}
                                        title="Save price and team changes"
                                      >
                                        <CheckIcon size={13} style={{ marginRight: 4, verticalAlign: "middle" }} />
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        className={styles.cancelEditBtn}
                                        onClick={handleCancelEdit}
                                        title="Cancel edit"
                                      >
                                        <CrossIcon size={12} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className={styles.editSoldBtn}
                                      onClick={() => handleStartEdit(player)}
                                      title={`Edit sold amount or franchise for ${player.name}`}
                                    >
                                      <EditIcon size={14} style={{ marginRight: 5, verticalAlign: "middle" }} />
                                      Edit
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Intelligent Add Player Form Modal */}
        {isAddModalOpen && (
          <div className={styles.subModalOverlay} onClick={() => setIsAddModalOpen(false)}>
            <div className={styles.subModal} onClick={(e) => e.stopPropagation()}>
              <div className={styles.subModalHeader}>
                <h3>
                  <PlusIcon size={16} style={{ marginRight: 8, verticalAlign: "middle" }} />
                  Add New Player to Auction Pool
                </h3>
                <button
                  className={styles.subCloseBtn}
                  onClick={() => setIsAddModalOpen(false)}
                >
                  <CrossIcon size={14} />
                </button>
              </div>

              {addFeedback && <div className={styles.feedbackBanner}>{addFeedback}</div>}

              <form onSubmit={handleAddPlayerSubmit} className={styles.addPlayerForm}>
                {/* Row 1: Player Name & Role */}
                <div className={styles.formRow}>
                  <label className={styles.formLabel}>
                    Player Full Name *
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ben Stokes"
                      className={styles.formInput}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                    />
                  </label>

                  <label className={styles.formLabel}>
                    Specialism / Role *
                    <select
                      className={styles.formSelect}
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as any)}
                    >
                      <option value="BAT">Batter (BAT)</option>
                      <option value="BOWL">Bowler (BOWL)</option>
                      <option value="AR">All-Rounder (AR)</option>
                      <option value="WK">Wicket-Keeper (WK)</option>
                    </select>
                  </label>
                </div>

                {/* Row 2: Intelligent Category Selection (Replaces disconnected checkbox) */}
                <div className={styles.formRow}>
                  <label className={styles.formLabel}>
                    Player Category &amp; Capping *
                    <select
                      className={styles.formSelect}
                      value={playerCategory}
                      onChange={(e) => setPlayerCategory(e.target.value as any)}
                    >
                      <option value="indian_capped">Indian — Capped (International)</option>
                      <option value="indian_uncapped">Indian — Uncapped (Domestic / Emerging)</option>
                      <option value="overseas_capped">Overseas — Capped (International)</option>
                      <option value="overseas_uncapped">Overseas — Uncapped (Emerging)</option>
                    </select>
                  </label>

                  {/* Country Selection — Menu selection only for Overseas */}
                  {playerCategory.startsWith("overseas") && (
                    <label className={styles.formLabel}>
                      Overseas Country *
                      <select
                        className={styles.formSelect}
                        value={overseasCountry}
                        onChange={(e) => setOverseasCountry(e.target.value)}
                      >
                        <option value="Australia">Australia</option>
                        <option value="England">England</option>
                        <option value="South Africa">South Africa</option>
                        <option value="New Zealand">New Zealand</option>
                        <option value="West Indies">West Indies</option>
                        <option value="Afghanistan">Afghanistan</option>
                        <option value="Sri Lanka">Sri Lanka</option>
                        <option value="Bangladesh">Bangladesh</option>
                        <option value="Zimbabwe">Zimbabwe</option>
                        <option value="Ireland">Ireland</option>
                        <option value="USA">USA</option>
                        <option value="Other">Other Overseas</option>
                      </select>
                    </label>
                  )}

                  <label className={styles.formLabel}>
                    Base Price (₹ Cr) *
                    <select
                      className={styles.formSelect}
                      value={newBasePriceCr}
                      onChange={(e) => setNewBasePriceCr(parseFloat(e.target.value))}
                    >
                      <option value={0.2}>₹ 20 Lakhs</option>
                      <option value={0.3}>₹ 30 Lakhs</option>
                      <option value={0.4}>₹ 40 Lakhs</option>
                      <option value={0.5}>₹ 50 Lakhs</option>
                      <option value={0.75}>₹ 75 Lakhs</option>
                      <option value={1.0}>₹ 1.00 Cr</option>
                      <option value={1.25}>₹ 1.25 Cr</option>
                      <option value={1.5}>₹ 1.50 Cr</option>
                      <option value={2.0}>₹ 2.00 Cr</option>
                    </select>
                  </label>
                </div>

                {/* Row 3: Set Selection with Embedded Custom Name Option */}
                <div className={styles.formRow}>
                  <label className={styles.formLabel} style={{ flex: 1 }}>
                    Auction Set *
                    <select
                      className={styles.formSelect}
                      value={selectedSet}
                      onChange={(e) => setSelectedSet(e.target.value)}
                    >
                      <optgroup label="Existing Sets">
                        {allSets.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="New Custom Set">
                        <option value="CUSTOM">Custom Set Name...</option>
                      </optgroup>
                    </select>
                  </label>

                  {/* ONLY shown if "Custom Set Name..." is chosen inside the menu */}
                  {selectedSet === "CUSTOM" && (
                    <label className={styles.formLabel} style={{ flex: 1 }}>
                      Enter Custom Set Name *
                      <input
                        type="text"
                        required
                        placeholder="e.g. SET 11: WILD CARD"
                        className={styles.formInput}
                        value={customSetInput}
                        onChange={(e) => setCustomSetInput(e.target.value)}
                        autoFocus
                      />
                    </label>
                  )}
                </div>

                {/* Row 4: Batting & Bowling Style (All in Menu Selection) */}
                <div className={styles.formRow}>
                  <label className={styles.formLabel}>
                    Batting Style *
                    <select
                      className={styles.formSelect}
                      value={newBatting}
                      onChange={(e) => setNewBatting(e.target.value)}
                    >
                      <option value="Right-handed">Right-handed</option>
                      <option value="Left-handed">Left-handed</option>
                    </select>
                  </label>

                  <label className={styles.formLabel}>
                    Bowling Style *
                    <select
                      className={styles.formSelect}
                      value={newBowling}
                      onChange={(e) => setNewBowling(e.target.value)}
                    >
                      <option value="None (Pure Batter)">None (Pure Batter)</option>
                      <option value="Right-arm fast">Right-arm fast</option>
                      <option value="Right-arm fast-medium">Right-arm fast-medium</option>
                      <option value="Right-arm medium">Right-arm medium</option>
                      <option value="Right-arm off-break">Right-arm off-break</option>
                      <option value="Right-arm leg-break">Right-arm leg-break</option>
                      <option value="Left-arm fast">Left-arm fast</option>
                      <option value="Left-arm fast-medium">Left-arm fast-medium</option>
                      <option value="Left-arm orthodox">Left-arm orthodox spin</option>
                      <option value="Left-arm chinaman">Left-arm unorthodox (chinaman)</option>
                    </select>
                  </label>
                </div>

                {/* Row 5: Photo Mode (Menu selection with optional custom URL) */}
                <div className={styles.formRow}>
                  <label className={styles.formLabel} style={{ flex: 1 }}>
                    Player Photo *
                    <select
                      className={styles.formSelect}
                      value={photoMode}
                      onChange={(e) => setPhotoMode(e.target.value as any)}
                    >
                      <option value="default">Default Cricket Silhouette / Avatar</option>
                      <option value="custom_url">Custom Image URL...</option>
                    </select>
                  </label>

                  {photoMode === "custom_url" && (
                    <label className={styles.formLabel} style={{ flex: 2 }}>
                      Image Web URL *
                      <input
                        type="text"
                        placeholder="https://... image link"
                        className={styles.formInput}
                        value={customPhotoUrl}
                        onChange={(e) => setCustomPhotoUrl(e.target.value)}
                        autoFocus
                      />
                    </label>
                  )}
                </div>

                <div className={styles.formActions}>
                  <button
                    type="button"
                    className={styles.cancelBtn}
                    onClick={() => setIsAddModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={styles.submitBtn}>
                    <PlusIcon size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                    Add Player to Auction
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Player from Pool List Modal */}
        {editingPoolPlayer && (
          <div
            className={styles.editPlayerModalOverlay}
            onClick={() => setEditingPoolPlayer(null)}
          >
            <div
              className={styles.editPlayerModalCard}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.editPlayerHeader}>
                <div>
                  <h3 className={styles.editPlayerTitle}>Edit Player · {editPlayerOriginalName}</h3>
                  <p className={styles.editPlayerSub}>
                    Update base price, country, capped status, role, style, and set in the unified pool.
                  </p>
                </div>
                <button
                  className={styles.closeBtn}
                  onClick={() => setEditingPoolPlayer(null)}
                  title="Close"
                >
                  <CrossIcon size={14} />
                </button>
              </div>

              <form onSubmit={handleSaveEditedPlayer} className={styles.editPlayerForm}>
                <div className={styles.editPlayerGrid}>
                  <label className={styles.editPlayerLabel}>
                    Player Full Name *
                    <input
                      type="text"
                      className={styles.editPlayerInput}
                      value={editPlayerName}
                      onChange={(e) => setEditPlayerName(e.target.value)}
                      required
                    />
                  </label>

                  <label className={styles.editPlayerLabel}>
                    Primary Playing Role *
                    <select
                      className={styles.editPlayerSelect}
                      value={editPlayerRole}
                      onChange={(e) => setEditPlayerRole(e.target.value as "BAT" | "BOWL" | "AR" | "WK")}
                    >
                      <option value="BAT">BATSMAN (BAT)</option>
                      <option value="BOWL">BOWLER (BOWL)</option>
                      <option value="AR">ALL-ROUNDER (AR)</option>
                      <option value="WK">WICKET-KEEPER (WK)</option>
                    </select>
                  </label>

                  <label className={styles.editPlayerLabel}>
                    Country / Nationality *
                    <select
                      className={styles.editPlayerSelect}
                      value={isCustomCountry ? "__custom__" : editPlayerCountry}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__custom__") {
                          setIsCustomCountry(true);
                        } else {
                          setIsCustomCountry(false);
                          setEditPlayerCountry(val);
                          setEditPlayerOverseas(val.trim().toLowerCase() !== "india");
                        }
                      }}
                    >
                      {STANDARD_COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c === "India" ? "🇮🇳 India" : `🌐 ${c}`}
                        </option>
                      ))}
                      {!STANDARD_COUNTRIES.includes(editPlayerCountry) && editPlayerCountry && (
                        <option value={editPlayerCountry}>🌐 {editPlayerCountry}</option>
                      )}
                      <option value="__custom__">+ Custom Country...</option>
                    </select>
                    {isCustomCountry && (
                      <input
                        type="text"
                        placeholder="Type country name..."
                        className={styles.editPlayerInput}
                        style={{ marginTop: 4 }}
                        value={editPlayerCountry}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditPlayerCountry(val);
                          setEditPlayerOverseas(val.trim().toLowerCase() !== "india");
                        }}
                        autoFocus
                        required
                      />
                    )}
                  </label>

                  <label className={styles.editPlayerLabel}>
                    Capped / Uncapped Status *
                    <select
                      className={styles.editPlayerSelect}
                      value={editPlayerCapped ? "capped" : "uncapped"}
                      onChange={(e) => setEditPlayerCapped(e.target.value === "capped")}
                    >
                      <option value="capped">Capped International / Domestic</option>
                      <option value="uncapped">Uncapped Player</option>
                    </select>
                  </label>

                  <label className={styles.editPlayerLabel}>
                    Auction Set Name *
                    <select
                      className={styles.editPlayerSelect}
                      value={isCustomSet ? "__custom__" : editPlayerSet}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__custom__") {
                          setIsCustomSet(true);
                        } else {
                          setIsCustomSet(false);
                          setEditPlayerSet(val);
                        }
                      }}
                    >
                      {availableSets.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      {!availableSets.includes(editPlayerSet) && editPlayerSet && (
                        <option value={editPlayerSet}>{editPlayerSet}</option>
                      )}
                      <option value="__custom__">+ Create New Set...</option>
                    </select>
                    {isCustomSet && (
                      <input
                        type="text"
                        placeholder="e.g. SET 11: EMERGING TALENT"
                        className={styles.editPlayerInput}
                        style={{ marginTop: 4 }}
                        value={editPlayerSet}
                        onChange={(e) => setEditPlayerSet(e.target.value)}
                        autoFocus
                        required
                      />
                    )}
                  </label>

                  <label className={styles.editPlayerLabel}>
                    Overseas Status
                    <select
                      className={styles.editPlayerSelect}
                      value={editPlayerOverseas ? "yes" : "no"}
                      onChange={(e) => setEditPlayerOverseas(e.target.value === "yes")}
                    >
                      <option value="no">Indian Player</option>
                      <option value="yes">Overseas Player</option>
                    </select>
                  </label>

                  <label className={styles.editPlayerLabel}>
                    Batting Style
                    <select
                      className={styles.editPlayerSelect}
                      value={editPlayerBatting || "— None / Not Specified —"}
                      onChange={(e) =>
                        setEditPlayerBatting(
                          e.target.value === "— None / Not Specified —" ? "" : e.target.value
                        )
                      }
                    >
                      {STANDARD_BATTING_STYLES.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={styles.editPlayerLabel}>
                    Bowling Style
                    <select
                      className={styles.editPlayerSelect}
                      value={
                        isCustomBowling
                          ? "__custom__"
                          : editPlayerBowling || "— None / Does Not Bowl —"
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__custom__") {
                          setIsCustomBowling(true);
                        } else {
                          setIsCustomBowling(false);
                          setEditPlayerBowling(val === "— None / Does Not Bowl —" ? "" : val);
                        }
                      }}
                    >
                      {STANDARD_BOWLING_STYLES.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                      {Boolean(
                        editPlayerBowling && !STANDARD_BOWLING_STYLES.includes(editPlayerBowling)
                      ) && <option value={editPlayerBowling}>{editPlayerBowling}</option>}
                      <option value="__custom__">+ Custom Bowling Style...</option>
                    </select>
                    {isCustomBowling && (
                      <input
                        type="text"
                        placeholder="Type bowling style..."
                        className={styles.editPlayerInput}
                        style={{ marginTop: 4 }}
                        value={editPlayerBowling}
                        onChange={(e) => setEditPlayerBowling(e.target.value)}
                        autoFocus
                      />
                    )}
                  </label>
                </div>

                {/* Base Price Selection Menu & Quick Chips */}
                <div>
                  <label className={styles.editPlayerLabel}>
                    Base Price: <b style={{ color: "var(--gold)" }}>{formatCr(editPlayerBasePriceLakhs)}</b> ({editPlayerBasePriceLakhs} Lakhs)
                    <select
                      className={styles.editPlayerSelect}
                      style={{ marginTop: 4 }}
                      value={
                        BASE_PRICE_OPTIONS.some((o) => o.value === editPlayerBasePriceLakhs)
                          ? editPlayerBasePriceLakhs
                          : "custom"
                      }
                      onChange={(e) => {
                        if (e.target.value !== "custom") {
                          setEditPlayerBasePriceLakhs(Number(e.target.value));
                        }
                      }}
                    >
                      {BASE_PRICE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                      <option value="custom">Custom Lakhs Amount...</option>
                    </select>
                  </label>
                  <div className={styles.basePriceChipRow} style={{ marginTop: 8 }}>
                    {BASE_PRICE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`${styles.priceChipBtn} ${
                          editPlayerBasePriceLakhs === opt.value ? styles.priceChipActive : ""
                        }`}
                        onClick={() => setEditPlayerBasePriceLakhs(opt.value)}
                      >
                        {formatCr(opt.value)}
                      </button>
                    ))}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <input
                      type="number"
                      step="5"
                      min="10"
                      max="2000"
                      placeholder="Or enter custom Lakhs (e.g. 200 = ₹2 Cr)"
                      className={styles.editPlayerInput}
                      style={{ width: "100%" }}
                      value={editPlayerBasePriceLakhs}
                      onChange={(e) => setEditPlayerBasePriceLakhs(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className={styles.editPlayerActions}>
                  <button
                    type="button"
                    className={styles.editPlayerCancelBtn}
                    onClick={() => setEditingPoolPlayer(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={styles.editPlayerSaveBtn}>
                    <SaveIcon size={15} />
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
