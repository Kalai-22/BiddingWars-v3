"use client";
import React, { useState, useMemo } from "react";
import { AuctionConfig } from "@/hooks/useAuction";
import { AuctionPlayer, PLAYERS } from "@/data/players";
import {
  BUILT_IN_PRESETS,
  PlayerPreset,
  getCustomPresets,
  saveCustomPreset,
} from "@/data/presets";
import { ArrowRightIcon, ArrowLeftIcon, GavelIcon } from "@/components/Icons";
import styles from "./AuctionFormatSetup.module.css";

export type AuctionFormatType = "mega" | "mini" | "custom";

interface Props {
  currentConfig: AuctionConfig;
  allPlayers: AuctionPlayer[];
  isLiveStarted: boolean;
  onBack: () => void;
  onContinueToSettings: (
    config: AuctionConfig,
    format: AuctionFormatType,
    auctionTitle: string,
    presetPlayersToApply?: AuctionPlayer[]
  ) => void;
  onResumeLive: () => void;
  onSwitchRole: () => void;
}

const FORMAT_DEFAULTS: Record<"mega" | "mini", AuctionConfig> = {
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
  allPlayers,
  isLiveStarted,
  onBack,
  onContinueToSettings,
  onResumeLive,
  onSwitchRole,
}: Props) {
  const [format, setFormat] = useState<AuctionFormatType>("mega");
  const [auctionTitle, setAuctionTitle] = useState<string>("");

  // Custom editable state (initialized from currentConfig)
  const [purseCr, setPurseCr] = useState<number>(currentConfig.initialPurseCr ?? 125);
  const [maxSquad, setMaxSquad] = useState<number>(currentConfig.maxSquad ?? 25);
  const [minSquad, setMinSquad] = useState<number>(currentConfig.minSquad ?? 18);
  const [maxOverseas, setMaxOverseas] = useState<number>(currentConfig.maxOverseas ?? 8);
  const [retentionsEnabled, setRetentionsEnabled] = useState<boolean>(
    currentConfig.retentionsEnabled ?? true
  );
  const [maxRetentions, setMaxRetentions] = useState<number>(currentConfig.maxRetentions ?? 5);
  const [rtmMode, setRtmMode] = useState<string>(
    currentConfig.rtmEnabled ? String(currentConfig.maxRtm ?? 0) : "none"
  );

  // Simple checkbox to save & apply auction preset
  const [saveAndApplyPreset, setSaveAndApplyPreset] = useState<boolean>(false);
  const [customPresets] = useState<PlayerPreset[]>(() => getCustomPresets());
  const combinedPresets = useMemo(
    () => [...BUILT_IN_PRESETS, ...customPresets],
    [customPresets]
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>(BUILT_IN_PRESETS[0].id);
  const [newPresetName, setNewPresetName] = useState<string>("");

  const handleSelectFormat = (next: AuctionFormatType) => {
    setFormat(next);
    if (next === "mega" || next === "mini") {
      const def = FORMAT_DEFAULTS[next];
      setPurseCr(def.initialPurseCr);
      setMaxSquad(def.maxSquad);
      setMinSquad(def.minSquad);
      setMaxOverseas(def.maxOverseas);
      setRetentionsEnabled(def.retentionsEnabled);
      setMaxRetentions(def.maxRetentions);
      setRtmMode(def.rtmEnabled ? String(def.maxRtm) : "none");
    }
  };

  const handleContinue = () => {
    const selectedConfig: AuctionConfig =
      format === "custom"
        ? {
            initialPurseCr: Math.max(10, Number(purseCr) || 125),
            maxSquad: Math.max(11, Number(maxSquad) || 25),
            minSquad: Math.max(11, Math.min(Number(minSquad) || 18, Number(maxSquad) || 25)),
            maxOverseas: Math.max(0, Number(maxOverseas) || 8),
            retentionsEnabled,
            maxRetentions: retentionsEnabled ? Math.max(0, Number(maxRetentions) || 0) : 0,
            rtmEnabled: rtmMode !== "none",
            maxRtm: rtmMode === "none" ? 0 : Math.max(0, parseInt(rtmMode, 10) || 0),
          }
        : FORMAT_DEFAULTS[format];

    let presetPlayersToApply: AuctionPlayer[] | undefined;

    if (saveAndApplyPreset) {
      const chosen = combinedPresets.find((p) => p.id === selectedPresetId) || combinedPresets[0];
      if (chosen.players && chosen.players.length > 0) {
        presetPlayersToApply = chosen.players;
      } else {
        const playerMap = new Map<string, AuctionPlayer>();
        PLAYERS.forEach((p) => playerMap.set(p.name, p));
        allPlayers.forEach((p) => playerMap.set(p.name, p));
        presetPlayersToApply = chosen.playerNames
          .map((n) => playerMap.get(n))
          .filter((p): p is AuctionPlayer => Boolean(p));
      }

      if (newPresetName.trim() && presetPlayersToApply.length > 0) {
        saveCustomPreset(
          newPresetName.trim(),
          `${format.toUpperCase()} preset (${presetPlayersToApply.length} players)`,
          presetPlayersToApply
        );
      }
    }

    const defaultTitle =
      format === "mega"
        ? "IPL Mega Auction"
        : format === "mini"
        ? "IPL Mini Auction"
        : "Custom IPL Auction";
    onContinueToSettings(
      selectedConfig,
      format,
      auctionTitle.trim() || defaultTitle,
      presetPlayersToApply
    );
  };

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

        {/* 3 Format Cards */}
        <div className={styles.formatsGrid}>
          {/* Mega Auction */}
          <button
            type="button"
            className={`${styles.formatCard} ${format === "mega" ? styles.formatCardActive : ""}`}
            onClick={() => handleSelectFormat("mega")}
          >
            <div className={styles.formatHeader}>
              <span className={styles.formatTitle}>MEGA AUCTION</span>
              <span className={styles.formatBadge}>Full Rebuild</span>
            </div>
            <p className={styles.formatDesc}>
              Full squad overhaul with retentions, RTM cards, and ₹125 Cr franchise purse.
            </p>
            <div className={styles.defaultsList}>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Purse</span>
                <span className={styles.defaultVal}>₹125 Cr</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Squad Min / Max</span>
                <span className={styles.defaultVal}>18 / 25</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Max Overseas</span>
                <span className={styles.defaultVal}>8 Players</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Retentions / RTM</span>
                <span className={styles.defaultVal}>5 Max / 0+RTM</span>
              </div>
            </div>
          </button>

          {/* Mini Auction */}
          <button
            type="button"
            className={`${styles.formatCard} ${format === "mini" ? styles.formatCardActive : ""}`}
            onClick={() => handleSelectFormat("mini")}
          >
            <div className={styles.formatHeader}>
              <span className={styles.formatTitle}>MINI AUCTION</span>
              <span className={styles.formatBadge}>Targeted</span>
            </div>
            <p className={styles.formatDesc}>
              Quick seasonal auction with ₹45 Cr purse, no retentions, and no RTM cards.
            </p>
            <div className={styles.defaultsList}>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Purse</span>
                <span className={styles.defaultVal}>₹45 Cr</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Squad Min / Max</span>
                <span className={styles.defaultVal}>18 / 25</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Max Overseas</span>
                <span className={styles.defaultVal}>8 Players</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Retentions / RTM</span>
                <span className={styles.defaultVal}>Disabled / No RTM</span>
              </div>
            </div>
          </button>

          {/* Custom Auction */}
          <button
            type="button"
            className={`${styles.formatCard} ${format === "custom" ? styles.formatCardActive : ""}`}
            onClick={() => handleSelectFormat("custom")}
          >
            <div className={styles.formatHeader}>
              <span className={styles.formatTitle}>CUSTOM AUCTION</span>
              <span className={styles.formatBadge}>Flexible</span>
            </div>
            <p className={styles.formatDesc}>
              Define custom purse, min/max squad size, overseas cap, retentions, and RTM rules.
            </p>
            <div className={styles.defaultsList}>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Purse</span>
                <span className={styles.defaultVal}>₹{purseCr} Cr</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Squad Min / Max</span>
                <span className={styles.defaultVal}>{minSquad} / {maxSquad}</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>Max Overseas</span>
                <span className={styles.defaultVal}>{maxOverseas} Players</span>
              </div>
              <div className={styles.defaultItem}>
                <span className={styles.defaultLabel}>RTM Mode</span>
                <span className={styles.defaultVal}>
                  {rtmMode === "none" ? "No RTM" : `${rtmMode} RTM`}
                </span>
              </div>
            </div>
          </button>
        </div>

        {/* Custom Auction Editable Fields */}
        {format === "custom" && (
          <div className={styles.customBox}>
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
        )}

        {/* Simple Checkbox to Save & Apply Auction Preset */}
        <div className={styles.presetBox}>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              className={styles.checkboxInput}
              checked={saveAndApplyPreset}
              onChange={(e) => setSaveAndApplyPreset(e.target.checked)}
            />
            <span className={styles.checkboxLabel}>Save &amp; apply auction preset</span>
            <span className={styles.checkboxHint}>
              Optional: load or save a player pool preset before entering Overall Settings
            </span>
          </label>

          {saveAndApplyPreset && (
            <div className={styles.presetControls}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Select Preset to Apply</label>
                <select
                  className={styles.fieldSelect}
                  value={selectedPresetId}
                  onChange={(e) => setSelectedPresetId(e.target.value)}
                >
                  {combinedPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.players?.length || p.playerNames.length} Players)
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Save As New Preset Name (Optional)</label>
                <input
                  type="text"
                  className={styles.fieldInput}
                  placeholder="Leave blank to apply selected preset..."
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                />
              </div>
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
