"use client";
import React, { useState, useEffect } from "react";
import { AuctionConfig } from "@/hooks/useAuction";
import { ArrowRightIcon, ArrowLeftIcon, GavelIcon, EditIcon, CheckIcon, TrashIcon } from "@/components/Icons";
import styles from "./AuctionFormatSetup.module.css";

export type AuctionFormatType = "mega" | "mini" | "custom";

export interface SavedFormatPreset {
  id: string;
  name: string;
  config: AuctionConfig;
}

const FORMAT_PRESETS_KEY = "bidding_wars_format_presets_v1";

function loadSavedFormatPresets(): SavedFormatPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FORMAT_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistFormatPresets(list: SavedFormatPreset[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FORMAT_PRESETS_KEY, JSON.stringify(list));
  } catch {}
}

interface Props {
  currentConfig: AuctionConfig;
  isLiveStarted: boolean;
  onBack: () => void;
  onContinueToSettings: (
    config: AuctionConfig,
    format: AuctionFormatType,
    auctionTitle: string
  ) => void;
  onResumeLive: () => void;
  onSwitchRole: () => void;
}

const INITIAL_FORMAT_DEFAULTS: Record<"mega" | "mini", AuctionConfig> = {
  mega: {
    initialPurseCr: 125,
    maxSquad: 25,
    minSquad: 18,
    maxOverseas: 8,
    retentionsEnabled: true,
    maxRetentions: 5,
    rtmEnabled: true,
    maxRtm: 0,
  },
  mini: {
    initialPurseCr: 45,
    maxSquad: 25,
    minSquad: 18,
    maxOverseas: 8,
    retentionsEnabled: false,
    maxRetentions: 0,
    rtmEnabled: false,
    maxRtm: 0,
  },
};

export default function AuctionFormatSetup({
  currentConfig,
  isLiveStarted,
  onBack,
  onContinueToSettings,
  onResumeLive,
  onSwitchRole,
}: Props) {
  const [format, setFormat] = useState<AuctionFormatType>("mega");
  const [auctionTitle, setAuctionTitle] = useState<string>("");

  // Per-format configs so Mega & Mini can be edited cleanly via their pen icon
  const [megaConfig, setMegaConfig] = useState<AuctionConfig>(INITIAL_FORMAT_DEFAULTS.mega);
  const [miniConfig, setMiniConfig] = useState<AuctionConfig>(INITIAL_FORMAT_DEFAULTS.mini);
  const [customConfig, setCustomConfig] = useState<AuctionConfig>(currentConfig);

  // Which format's edit drawer is currently open (null when Mega/Mini not being edited; always open for Custom)
  const [editingFormat, setEditingFormat] = useState<AuctionFormatType | null>(null);

  // Draft values inside the edit panel
  const [purseCr, setPurseCr] = useState<number>(megaConfig.initialPurseCr);
  const [maxSquad, setMaxSquad] = useState<number>(megaConfig.maxSquad);
  const [minSquad, setMinSquad] = useState<number>(megaConfig.minSquad);
  const [maxOverseas, setMaxOverseas] = useState<number>(megaConfig.maxOverseas);
  const [retentionsEnabled, setRetentionsEnabled] = useState<boolean>(megaConfig.retentionsEnabled);
  const [maxRetentions, setMaxRetentions] = useState<number>(megaConfig.maxRetentions);
  const [rtmMode, setRtmMode] = useState<string>(
    megaConfig.rtmEnabled ? String(megaConfig.maxRtm) : "none"
  );

  // Custom Auction Format Preset state
  const [saveFormatPreset, setSaveFormatPreset] = useState<boolean>(false);
  const [formatPresetName, setFormatPresetName] = useState<string>("");
  const [savedFormatPresets, setSavedFormatPresets] = useState<SavedFormatPreset[]>([]);
  const [selectedFormatPresetId, setSelectedFormatPresetId] = useState<string>("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const list = loadSavedFormatPresets();
    setSavedFormatPresets(list);
    if (list.length > 0) {
      setSelectedFormatPresetId(list[0].id);
    }
  }, []);

  const syncDraftFromConfig = (cfg: AuctionConfig) => {
    setPurseCr(cfg.initialPurseCr);
    setMaxSquad(cfg.maxSquad);
    setMinSquad(cfg.minSquad);
    setMaxOverseas(cfg.maxOverseas);
    setRetentionsEnabled(cfg.retentionsEnabled);
    setMaxRetentions(cfg.maxRetentions);
    setRtmMode(cfg.rtmEnabled ? String(cfg.maxRtm) : "none");
  };

  const buildConfigFromDraft = (): AuctionConfig => {
    const validMax = Math.max(11, Number(maxSquad) || 25);
    const validMin = Math.max(11, Math.min(Number(minSquad) || 18, validMax));
    return {
      initialPurseCr: Math.max(10, Number(purseCr) || 125),
      maxSquad: validMax,
      minSquad: validMin,
      maxOverseas: Math.max(0, Number(maxOverseas) || 8),
      retentionsEnabled,
      maxRetentions: retentionsEnabled ? Math.max(0, Number(maxRetentions) || 0) : 0,
      rtmEnabled: rtmMode !== "none",
      maxRtm: rtmMode === "none" ? 0 : Math.max(0, parseInt(rtmMode, 10) || 0),
    };
  };

  const handleSelectFormat = (next: AuctionFormatType) => {
    setFormat(next);
    if (next === "custom") {
      syncDraftFromConfig(customConfig);
      setEditingFormat("custom");
    } else {
      setEditingFormat(null);
      syncDraftFromConfig(next === "mega" ? megaConfig : miniConfig);
    }
  };

  const handleOpenEdit = (e: React.MouseEvent, target: "mega" | "mini") => {
    e.stopPropagation();
    setFormat(target);
    const cfg = target === "mega" ? megaConfig : miniConfig;
    syncDraftFromConfig(cfg);
    setEditingFormat(editingFormat === target ? null : target);
  };

  const handleSaveEditTick = () => {
    const updated = buildConfigFromDraft();
    if (editingFormat === "mega") {
      setMegaConfig(updated);
      setEditingFormat(null);
    } else if (editingFormat === "mini") {
      setMiniConfig(updated);
      setEditingFormat(null);
    } else {
      setCustomConfig(updated);
    }
    setSavedNotice("Format settings updated");
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const handleApplySavedFormatPreset = (presetId: string) => {
    const found = savedFormatPresets.find((p) => p.id === presetId);
    if (!found) return;
    setFormat("custom");
    setCustomConfig(found.config);
    syncDraftFromConfig(found.config);
    setEditingFormat("custom");
    setSavedNotice(`Applied "${found.name}"`);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleDeleteSavedFormatPreset = (presetId: string) => {
    const updated = savedFormatPresets.filter((p) => p.id !== presetId);
    setSavedFormatPresets(updated);
    persistFormatPresets(updated);
    setSelectedFormatPresetId(updated[0]?.id || "");
  };

  const getActiveConfig = (): AuctionConfig => {
    if (editingFormat !== null) {
      return buildConfigFromDraft();
    }
    if (format === "mega") return megaConfig;
    if (format === "mini") return miniConfig;
    return customConfig;
  };

  const handleContinue = () => {
    const finalConfig = getActiveConfig();

    if (saveFormatPreset && formatPresetName.trim()) {
      const newPreset: SavedFormatPreset = {
        id: `fmt_${Date.now()}`,
        name: formatPresetName.trim(),
        config: finalConfig,
      };
      const updated = [newPreset, ...savedFormatPresets];
      setSavedFormatPresets(updated);
      persistFormatPresets(updated);
      setSelectedFormatPresetId(newPreset.id);
    }

    const defaultTitle =
      format === "mega"
        ? "IPL Mega Auction"
        : format === "mini"
        ? "IPL Mini Auction"
        : "Custom IPL Auction";

    onContinueToSettings(
      finalConfig,
      format,
      auctionTitle.trim() || defaultTitle
    );
  };

  const isEditBoxVisible = format === "custom" || editingFormat === "mega" || editingFormat === "mini";

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.topBar}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
            <button
              type="button"
              className={styles.backIconBtn}
              onClick={onBack}
              title="Back to Auction Hub"
            >
              <ArrowLeftIcon size={20} />
            </button>
            <div>
              <span className={styles.stepPill}>AUCTIONEER • STEP 1 OF 2</span>
              <h1 className={styles.title}>CHOOSE AUCTION FORMAT</h1>
              <p className={styles.subtitle}>
                Select Mega, Mini, or Custom auction rules before reviewing overall settings.
              </p>
            </div>
          </div>
          <button className={styles.switchBtn} onClick={onSwitchRole}>
            Switch Role
          </button>
        </div>

        {/* Optional Auction Title */}
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>Auction Name (Optional)</label>
          <input
            type="text"
            className={styles.fieldInput}
            placeholder={
              format === "mega"
                ? "e.g. IPL Mega Auction 2026"
                : format === "mini"
                ? "e.g. IPL Mini Auction 2026"
                : "e.g. Custom Championship Auction"
            }
            value={auctionTitle}
            onChange={(e) => setAuctionTitle(e.target.value)}
          />
        </div>

        {/* 3 Clean Format Cards (No long body text) */}
        <div className={styles.formatsGrid}>
          {/* Mega Auction */}
          <div
            role="button"
            tabIndex={0}
            className={`${styles.formatCard} ${format === "mega" ? styles.formatCardActive : ""}`}
            onClick={() => handleSelectFormat("mega")}
            onKeyDown={(e) => e.key === "Enter" && handleSelectFormat("mega")}
          >
            <div className={styles.formatHeader}>
              <span className={styles.formatTitle}>MEGA AUCTION</span>
              <div className={styles.formatHeaderRight}>
                <span className={styles.formatBadge}>Full Rebuild</span>
                <button
                  type="button"
                  className={`${styles.penBtn} ${editingFormat === "mega" ? styles.penBtnActive : ""}`}
                  onClick={(e) => handleOpenEdit(e, "mega")}
                  title="Edit Mega Auction defaults"
                >
                  <EditIcon size={13} />
                </button>
              </div>
            </div>
            <div className={styles.defaultsList}>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Purse</span>
                <span className={styles.defaultVal}>₹{megaConfig.initialPurseCr} Cr</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Squad Min / Max</span>
                <span className={styles.defaultVal}>{megaConfig.minSquad} / {megaConfig.maxSquad}</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Max Overseas</span>
                <span className={styles.defaultVal}>{megaConfig.maxOverseas} Players</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Retentions / RTM</span>
                <span className={styles.defaultVal}>
                  {megaConfig.retentionsEnabled ? `${megaConfig.maxRetentions} Max` : "Off"} /{" "}
                  {megaConfig.rtmEnabled ? `${megaConfig.maxRtm}+RTM` : "No RTM"}
                </span>
              </div>
            </div>
          </div>

          {/* Mini Auction */}
          <div
            role="button"
            tabIndex={0}
            className={`${styles.formatCard} ${format === "mini" ? styles.formatCardActive : ""}`}
            onClick={() => handleSelectFormat("mini")}
            onKeyDown={(e) => e.key === "Enter" && handleSelectFormat("mini")}
          >
            <div className={styles.formatHeader}>
              <span className={styles.formatTitle}>MINI AUCTION</span>
              <div className={styles.formatHeaderRight}>
                <span className={styles.formatBadge}>Targeted</span>
                <button
                  type="button"
                  className={`${styles.penBtn} ${editingFormat === "mini" ? styles.penBtnActive : ""}`}
                  onClick={(e) => handleOpenEdit(e, "mini")}
                  title="Edit Mini Auction defaults"
                >
                  <EditIcon size={13} />
                </button>
              </div>
            </div>
            <div className={styles.defaultsList}>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Purse</span>
                <span className={styles.defaultVal}>₹{miniConfig.initialPurseCr} Cr</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Squad Min / Max</span>
                <span className={styles.defaultVal}>{miniConfig.minSquad} / {miniConfig.maxSquad}</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Max Overseas</span>
                <span className={styles.defaultVal}>{miniConfig.maxOverseas} Players</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Retentions / RTM</span>
                <span className={styles.defaultVal}>
                  {miniConfig.retentionsEnabled ? `${miniConfig.maxRetentions} Max` : "Off"} /{" "}
                  {miniConfig.rtmEnabled ? `${miniConfig.maxRtm}+RTM` : "No RTM"}
                </span>
              </div>
            </div>
          </div>

          {/* Custom Auction */}
          <div
            role="button"
            tabIndex={0}
            className={`${styles.formatCard} ${format === "custom" ? styles.formatCardActive : ""}`}
            onClick={() => handleSelectFormat("custom")}
            onKeyDown={(e) => e.key === "Enter" && handleSelectFormat("custom")}
          >
            <div className={styles.formatHeader}>
              <span className={styles.formatTitle}>CUSTOM AUCTION</span>
              <span className={styles.formatBadge}>Flexible</span>
            </div>
            <div className={styles.defaultsList}>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Purse</span>
                <span className={styles.defaultVal}>₹{format === "custom" ? purseCr : customConfig.initialPurseCr} Cr</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Squad Min / Max</span>
                <span className={styles.defaultVal}>
                  {format === "custom" ? minSquad : customConfig.minSquad} /{" "}
                  {format === "custom" ? maxSquad : customConfig.maxSquad}
                </span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Max Overseas</span>
                <span className={styles.defaultVal}>
                  {format === "custom" ? maxOverseas : customConfig.maxOverseas} Players
                </span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>RTM Mode</span>
                <span className={styles.defaultVal}>
                  {(format === "custom" ? rtmMode === "none" : !customConfig.rtmEnabled)
                    ? "No RTM"
                    : `${format === "custom" ? rtmMode : customConfig.maxRtm} RTM`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Editable Rules Box (opens for Custom, or when Pen icon is clicked on Mega/Mini) */}
        {isEditBoxVisible && (
          <div className={styles.customBox}>
            <div className={styles.customBoxFields}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Purse (₹ Cr)</label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  className={styles.fieldInput}
                  value={purseCr}
                  onChange={(e) => setPurseCr(Number(e.target.value))}
                />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Min Players</label>
                <input
                  type="number"
                  min={11}
                  max={30}
                  className={styles.fieldInput}
                  value={minSquad}
                  onChange={(e) => setMinSquad(Number(e.target.value))}
                />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Max Players</label>
                <input
                  type="number"
                  min={11}
                  max={35}
                  className={styles.fieldInput}
                  value={maxSquad}
                  onChange={(e) => setMaxSquad(Number(e.target.value))}
                />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Max Overseas</label>
                <input
                  type="number"
                  min={0}
                  max={15}
                  className={styles.fieldInput}
                  value={maxOverseas}
                  onChange={(e) => setMaxOverseas(Number(e.target.value))}
                />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Retentions</label>
                <select
                  className={styles.fieldSelect}
                  value={retentionsEnabled ? String(maxRetentions) : "off"}
                  onChange={(e) => {
                    if (e.target.value === "off") {
                      setRetentionsEnabled(false);
                      setMaxRetentions(0);
                    } else {
                      setRetentionsEnabled(true);
                      setMaxRetentions(Number(e.target.value));
                    }
                  }}
                >
                  <option value="off">Disabled</option>
                  <option value="3">Max 3</option>
                  <option value="4">Max 4</option>
                  <option value="5">Max 5</option>
                  <option value="6">Max 6</option>
                </select>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>RTM Cards</label>
                <select
                  className={styles.fieldSelect}
                  value={rtmMode}
                  onChange={(e) => setRtmMode(e.target.value)}
                >
                  <option value="none">No RTM (Disabled)</option>
                  <option value="0">0 RTM (Unused Retentions)</option>
                  <option value="1">1 RTM + Unused</option>
                  <option value="2">2 RTM + Unused</option>
                  <option value="3">3 RTM + Unused</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              className={styles.tickSaveBtn}
              onClick={handleSaveEditTick}
              title="Save format changes"
            >
              <CheckIcon size={16} />
            </button>
          </div>
        )}

        {savedNotice && <div className={styles.savedNotice}>{savedNotice}</div>}

        {/* Custom Auction Format Presets Box */}
        <div className={styles.presetBox}>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              className={styles.checkboxInput}
              checked={saveFormatPreset}
              onChange={(e) => setSaveFormatPreset(e.target.checked)}
            />
            <span className={styles.checkboxLabel}>Save custom auction format as preset</span>
          </label>

          {saveFormatPreset && (
            <div className={styles.presetSaveRow}>
              <input
                type="text"
                className={styles.fieldInput}
                placeholder="Format preset name (e.g. 80Cr Blitz Format)..."
                value={formatPresetName}
                onChange={(e) => setFormatPresetName(e.target.value)}
              />
            </div>
          )}

          {savedFormatPresets.length > 0 && (
            <div className={styles.savedFormatsRow}>
              <span className={styles.fieldLabel}>Saved Formats:</span>
              <select
                className={styles.fieldSelect}
                style={{ flex: 1, minWidth: 200 }}
                value={selectedFormatPresetId}
                onChange={(e) => setSelectedFormatPresetId(e.target.value)}
              >
                {savedFormatPresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (₹{p.config.initialPurseCr}Cr · {p.config.minSquad}-{p.config.maxSquad} Squad)
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => handleApplySavedFormatPreset(selectedFormatPresetId)}
              >
                Apply
              </button>
              <button
                type="button"
                className={styles.deleteIconBtn}
                onClick={() => handleDeleteSavedFormatPreset(selectedFormatPresetId)}
                title="Delete saved format preset"
              >
                <TrashIcon size={14} />
              </button>
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className={styles.footerActions}>
          {isLiveStarted && (
            <button type="button" className={styles.secondaryBtn} onClick={onResumeLive}>
              <GavelIcon size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
              Resume Live Auction
            </button>
          )}
          <button type="button" className={styles.primaryBtn} onClick={handleContinue}>
            <span>Continue to Overall Settings</span>
            <ArrowRightIcon size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
