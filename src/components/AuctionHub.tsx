"use client";
import React, { useState, useEffect } from "react";
import { UserRole } from "@/components/RoleAuthModal";
import {
  StoredAuctionRecord,
  getLiveStoredAuctions,
  getCompletedStoredAuctions,
  fetchSyncedAuctions,
  syncDeleteAuction,
} from "@/utils/auctionStorage";
import {
  ArrowLeftIcon,
  PlusIcon,
  PlayIcon,
  HistoryIcon,
  DownloadIcon,
  TrashIcon,
  SettingsIcon,
  RefreshIcon,
} from "@/components/Icons";
import styles from "./AuctionHub.module.css";

interface Props {
  userRole: UserRole;
  onBack: () => void;
  onCreateNewAuction: () => void;
  onResumeAuction: (record: StoredAuctionRecord, target?: "stage" | "settings") => void;
  onOpenManagerGeneralSettings: (record?: StoredAuctionRecord) => void;
  onViewHistory: (record: StoredAuctionRecord, autoPrintPdf?: boolean) => void;
}

export default function AuctionHub({
  userRole,
  onBack,
  onCreateNewAuction,
  onResumeAuction,
  onOpenManagerGeneralSettings,
  onViewHistory,
}: Props) {
  const [liveAuctions, setLiveAuctions] = useState<StoredAuctionRecord[]>([]);
  const [completedAuctions, setCompletedAuctions] = useState<StoredAuctionRecord[]>([]);
  const [storageMode, setStorageMode] = useState<string>("");

  const applyLists = (all: StoredAuctionRecord[]) => {
    setLiveAuctions(all.filter((a) => a.status === "live" && a.state?.phase !== "finished"));
    setCompletedAuctions(
      all.filter((a) => a.status === "completed" || a.state?.phase === "finished")
    );
  };

  const refreshLists = async () => {
    setLiveAuctions(getLiveStoredAuctions());
    setCompletedAuctions(getCompletedStoredAuctions());
    const { auctions, storageMode: mode } = await fetchSyncedAuctions();
    setStorageMode(mode);
    applyLists(auctions);
  };

  useEffect(() => {
    refreshLists();
    const interval = setInterval(() => {
      fetchSyncedAuctions().then(({ auctions, storageMode: mode }) => {
        setStorageMode(mode);
        applyLists(auctions);
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleDeleteHistory = async (e: React.MouseEvent, id: string, title: string) => {
    e.stopPropagation();
    if (window.confirm(`Delete "${title}" from previous auction history?`)) {
      await syncDeleteAuction(id);
      await refreshLists();
    }
  };

  const formatTimestamp = (ts: number) => {
    try {
      return new Date(ts).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  const getCounts = (record: StoredAuctionRecord) => {
    const all = record.state?.allPlayers || [];
    const sold = all.filter((p) => p.status === "sold").length;
    const retained = all.filter((p) => p.status === "retained").length;
    const unsold = all.filter((p) => p.status === "unsold").length;
    const pending = all.filter((p) => p.status === "pending").length;
    return { sold, retained, unsold, pending };
  };

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Top Bar with Google Back Arrow */}
        <div className={styles.topBar}>
          <div className={styles.topLeft}>
            <button
              type="button"
              className={styles.backIconBtn}
              onClick={onBack}
              title="Back to Authorization"
            >
              <ArrowLeftIcon size={20} />
            </button>
            <div>
              <h1 className={styles.title}>
                {userRole === "viewer" ? "CURRENT LIVE AUCTIONS" : "AUCTION CONTROL HUB"}
              </h1>
              <p className={styles.subtitle}>
                {userRole === "viewer"
                  ? "Select an active live auction to watch the broadcast and inspect team squads."
                  : userRole === "manager"
                  ? "Manage General Settings for live auctions or review previous auction reports."
                  : "Start a new auction, resume a live auction, or view completed auction history."}
              </p>
            </div>
          </div>

          <div className={styles.topActions}>
            {storageMode && (
              <span
                className={styles.roleBadge}
                style={{
                  background:
                    storageMode === "cloud-kv"
                      ? "rgba(16, 185, 129, 0.14)"
                      : storageMode === "ephemeral"
                      ? "rgba(239, 68, 68, 0.14)"
                      : "rgba(255, 255, 255, 0.06)",
                  borderColor:
                    storageMode === "cloud-kv"
                      ? "rgba(16, 185, 129, 0.4)"
                      : storageMode === "ephemeral"
                      ? "rgba(239, 68, 68, 0.4)"
                      : "rgba(255, 255, 255, 0.15)",
                  color:
                    storageMode === "cloud-kv"
                      ? "#34d399"
                      : storageMode === "ephemeral"
                      ? "#f87171"
                      : "#cbd5e1",
                }}
              >
                {storageMode === "cloud-kv"
                  ? "Cloud Sync Active"
                  : storageMode === "ephemeral"
                  ? "No Cloud DB"
                  : "Local Sync"}
              </span>
            )}
            <span className={styles.roleBadge}>{userRole.toUpperCase()}</span>
            {userRole === "auctioneer" && (
              <button type="button" className={styles.primaryBtn} onClick={onCreateNewAuction}>
                <PlusIcon size={15} />
                <span>New Live Auction</span>
              </button>
            )}
            {userRole === "manager" && (
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={() => onOpenManagerGeneralSettings(liveAuctions[0])}
              >
                <SettingsIcon size={15} />
                <span>General Settings</span>
              </button>
            )}
            {userRole === "viewer" && (
              <button type="button" className={styles.secondaryBtn} onClick={refreshLists}>
                <RefreshIcon size={14} />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </div>

        {/* Section 1: Current Live / Resume Auctions */}
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitle}>
              <span className={styles.liveDot} />
              <span>{userRole === "viewer" ? "Active Live Auctions" : "Live & Resume Auctions"}</span>
              <span className={styles.countPill}>{liveAuctions.length}</span>
            </div>
          </div>

          {liveAuctions.length === 0 ? (
            <div className={styles.emptyBox}>
              {userRole === "viewer"
                ? "No live auctions are currently active. Waiting for the Auctioneer to start an auction."
                : "No live auctions in progress. Click \"New Live Auction\" above to configure and launch one."}
            </div>
          ) : (
            <div className={styles.cardsList}>
              {liveAuctions.map((rec) => {
                const { sold, unsold, pending } = getCounts(rec);
                return (
                  <div key={rec.id} className={styles.auctionCard}>
                    <div className={styles.cardInfo}>
                      <div className={styles.cardTitleRow}>
                        <span className={styles.cardTitle}>{rec.title}</span>
                        <span className={styles.formatTag}>{rec.format.toUpperCase()}</span>
                      </div>
                      <div className={styles.cardMeta}>
                        <span>Purse: ₹{rec.state.config?.initialPurseCr ?? 125} Cr</span>
                        <span>•</span>
                        <span>{sold} Sold</span>
                        <span>•</span>
                        <span>{unsold} Unsold</span>
                        <span>•</span>
                        <span>{pending} Remaining</span>
                        <span>•</span>
                        <span>Updated {formatTimestamp(rec.updatedAt)}</span>
                      </div>
                    </div>

                    <div className={styles.cardActions}>
                      {userRole === "viewer" && (
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() => onResumeAuction(rec, "stage")}
                        >
                          <PlayIcon size={14} />
                          <span>Watch Live</span>
                        </button>
                      )}
                      {userRole === "manager" && (
                        <>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => onOpenManagerGeneralSettings(rec)}
                          >
                            <SettingsIcon size={14} />
                            <span>General Settings</span>
                          </button>
                          <button
                            type="button"
                            className={styles.primaryBtn}
                            onClick={() => onResumeAuction(rec, "stage")}
                          >
                            <PlayIcon size={14} />
                            <span>View Auction</span>
                          </button>
                        </>
                      )}
                      {userRole === "auctioneer" && (
                        <>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => onResumeAuction(rec, "settings")}
                          >
                            <SettingsIcon size={14} />
                            <span>Settings</span>
                          </button>
                          <button
                            type="button"
                            className={styles.primaryBtn}
                            onClick={() => onResumeAuction(rec, "stage")}
                          >
                            <PlayIcon size={14} />
                            <span>Resume Auction</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Section 2: Previous Auctions (History) — Only for Auctioneer & Manager */}
        {userRole !== "viewer" && (
          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <div className={styles.sectionTitle}>
                <HistoryIcon size={16} />
                <span>Previous Auctions (History)</span>
                <span className={styles.countPill}>{completedAuctions.length}</span>
              </div>
            </div>

            {completedAuctions.length === 0 ? (
              <div className={styles.emptyBox}>
                No completed auctions yet. Finished auctions appear here with full squad assembly, top buys, stats, and PDF export.
              </div>
            ) : (
              <div className={styles.cardsList}>
                {completedAuctions.map((rec) => {
                  const { sold, retained, unsold } = getCounts(rec);
                  return (
                    <div
                      key={rec.id}
                      className={`${styles.auctionCard} ${styles.historyCardClickable}`}
                      onClick={() => onViewHistory(rec, false)}
                      title="Click to view final squad assembly, top buys & stats"
                    >
                      <div className={styles.cardInfo}>
                        <div className={styles.cardTitleRow}>
                          <span className={styles.cardTitle}>{rec.title}</span>
                          <span className={styles.formatTag}>{rec.format.toUpperCase()}</span>
                        </div>
                        <div className={styles.cardMeta}>
                          <span>{sold} Sold</span>
                          <span>•</span>
                          <span>{retained} Retained</span>
                          <span>•</span>
                          <span>{unsold} Unsold</span>
                          <span>•</span>
                          <span>Completed {formatTimestamp(rec.updatedAt)}</span>
                        </div>
                      </div>

                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.pdfBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewHistory(rec, true);
                          }}
                          title="Download Final Squads PDF"
                        >
                          <DownloadIcon size={14} />
                          <span>Download PDF</span>
                        </button>
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={(e) => handleDeleteHistory(e, rec.id, rec.title)}
                          title="Delete from History"
                        >
                          <TrashIcon size={14} />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
