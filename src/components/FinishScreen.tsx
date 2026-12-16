"use client";
import React, { useState, useEffect } from "react";
import { AuctionPlayer, formatCr, PLAYERS } from "@/data/players";
import { Team, TEAM_LOGO_MAP } from "@/data/teams";
import ThemeToggle from "@/components/ThemeToggle";
import { GlobeIcon, DownloadIcon, TrophyIcon, RefreshIcon, ZapIcon, ArrowLeftIcon } from "@/components/Icons";
import styles from "./FinishScreen.module.css";

interface Props {
  teams: Team[];
  players: AuctionPlayer[];
  onReset: () => void;
  onStartAcceleratedRound?: () => void;
  userRole?: "auctioneer" | "manager" | "viewer";
  isHistoryView?: boolean;
  onBack?: () => void;
  autoPrintPdf?: boolean;
  auctionTitle?: string;
}

export default function FinishScreen({
  teams,
  players,
  onReset,
  onStartAcceleratedRound,
  userRole = "auctioneer",
  isHistoryView = false,
  onBack,
  autoPrintPdf = false,
  auctionTitle,
}: Props) {
  // Tabs: "teams" (Assemble Squads), "topBuys", "retained", "unsold"
  const [activeTab, setActiveTab] = useState<"teams" | "topBuys" | "retained" | "unsold">("teams");
  // selectedTeam can be "ALL" for assembled grid of all 10 teams, or a specific team ID
  const [selectedTeam, setSelectedTeam] = useState<string>("ALL");
  // Print Mode: "squads" for all franchise rosters, "unsold" for unsold catalog
  const [printMode, setPrintMode] = useState<"squads" | "unsold">("squads");

  useEffect(() => {
    if (autoPrintPdf) {
      setPrintMode("squads");
      const t = setTimeout(() => {
        window.print();
      }, 200);
      return () => clearTimeout(t);
    }
  }, [autoPrintPdf]);

  const soldPlayers = players
    .filter((p) => p.status === "sold" && p.soldFor)
    .sort((a, b) => (b.soldFor || 0) - (a.soldFor || 0));

  const retainedPlayers = players.filter((p) => p.status === "retained");
  const unsoldPlayers = players.filter((p) => p.status === "unsold");

  const totalSpent = teams.reduce((acc, t) => acc + (t.initialPurse - t.purse), 0);
  const totalOverseas = teams.reduce((acc, t) => acc + (t.overseas || 0), 0);
  const avgSoldPrice = soldPlayers.length > 0
    ? totalSpent / soldPlayers.length
    : 0;

  const topBuy = soldPlayers[0] || null;

  const handleDownloadPdf = () => {
    setPrintMode("squads");
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const handleDownloadUnsoldPdf = () => {
    setPrintMode("unsold");
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const getPlayerPhoto = (name: string) => {
    const matched = PLAYERS.find((p) => p.name === name);
    if (matched?.imageFile) return `/Players/${matched.imageFile}`;
    return `/Players/${name}.png`;
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  };

  return (
    <div className={styles.screen}>
      {/* Top Header */}
      <div className={styles.header}>
        <div className={styles.titleWrap}>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              title="Back to Auction Hub"
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.14)",
                color: "var(--text, #f8fafc)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <ArrowLeftIcon size={20} />
            </button>
          )}
          <img
            src="/bidding-wars-logo.jpg"
            alt="BIDDING WARS"
            className={styles.brandLogo}
          />
          <div>
            <h1 className={styles.title}>
              {auctionTitle ? `${auctionTitle.toUpperCase()} · FINAL SUMMARY` : "BIDDING WARS · AUCTION COMPLETED"}
            </h1>
            <p className={styles.subtitle}>
              Cricket&apos;s Craziest Auction Ride · Season Wrap-Up &amp; Franchise Rosters
            </p>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button
            className={styles.pdfDownloadBtn}
            onClick={handleDownloadPdf}
            title="Download complete assembled rosters of all 10 teams as PDF"
          >
            <DownloadIcon size={16} />
            <span>Download Squads PDF</span>
          </button>

          {unsoldPlayers.length > 0 && (
            <button
              className={styles.unsoldPdfBtn}
              onClick={handleDownloadUnsoldPdf}
              title={`Download list of ${unsoldPlayers.length} unsold players as PDF`}
            >
              <DownloadIcon size={16} />
              <span>Download Unsold PDF ({unsoldPlayers.length})</span>
            </button>
          )}

          {!isHistoryView && userRole !== "viewer" && unsoldPlayers.length > 0 && onStartAcceleratedRound && (
            <button
              className={styles.acceleratedRoundBtn}
              onClick={onStartAcceleratedRound}
              title={`Push ${unsoldPlayers.length} unsold players back to auction floor under SET: ACCELERATED ROUND`}
            >
              <ZapIcon size={16} />
              <span>Push Accelerated Round ({unsoldPlayers.length})</span>
            </button>
          )}

          <ThemeToggle />

          {!isHistoryView && userRole !== "viewer" && (
            <button className={styles.resetBtn} onClick={onReset} title="Restart fresh auction">
              <RefreshIcon size={15} />
              <span>Restart Auction</span>
            </button>
          )}
        </div>
      </div>

      {/* Accelerated Round Available Banner */}
      {!isHistoryView && userRole !== "viewer" && unsoldPlayers.length > 0 && onStartAcceleratedRound && (
        <div className={styles.acceleratedBanner}>
          <div className={styles.acceleratedBannerLeft}>
            <div className={styles.acceleratedBannerIcon}>
              <ZapIcon size={24} />
            </div>
            <div>
              <h3 className={styles.acceleratedBannerTitle}>
                Accelerated Round Available · {unsoldPlayers.length} Unsold Players
              </h3>
              <p className={styles.acceleratedBannerDesc}>
                The initial auction pool has finished with {unsoldPlayers.length} unsold players. You can push them back into the live bidding floor under SET: ACCELERATED ROUND or download their details.
              </p>
            </div>
          </div>
          <div className={styles.acceleratedBannerActions}>
            <button
              className={styles.unsoldPdfBtn}
              onClick={handleDownloadUnsoldPdf}
              style={{ background: "rgba(255,255,255,0.08)", color: "var(--text)", borderColor: "var(--border-strong)" }}
            >
              <DownloadIcon size={15} />
              <span>Download Unsold PDF</span>
            </button>
            <button
              className={styles.acceleratedBannerActionBtn}
              onClick={onStartAcceleratedRound}
            >
              <ZapIcon size={16} />
              <span>Push Accelerated Round</span>
            </button>
          </div>
        </div>
      )}

      {/* Summary & Stats Row */}
      <div className={styles.statsRow}>
        <div className={styles.statBox}>
          <span className={styles.statLabel}>TOTAL EXPENDITURE</span>
          <span className={styles.statValue} style={{ color: "#f5c542" }}>
            {formatCr(totalSpent)}
          </span>
          <span className={styles.statSub}>Across 10 franchises</span>
        </div>

        <div className={styles.statBox}>
          <span className={styles.statLabel}>PLAYERS SOLD</span>
          <span className={styles.statValue} style={{ color: "#10b981" }}>
            {soldPlayers.length}
          </span>
          <span className={styles.statSub}>Acquired in auction</span>
        </div>

        <div className={styles.statBox}>
          <span className={styles.statLabel}>PLAYERS RETAINED</span>
          <span className={styles.statValue} style={{ color: "#60a5fa" }}>
            {retainedPlayers.length}
          </span>
          <span className={styles.statSub}>Pre-auction retentions</span>
        </div>

        <div className={styles.statBox}>
          <span className={styles.statLabel}>UNSOLD PLAYERS</span>
          <span className={styles.statValue} style={{ color: unsoldPlayers.length > 0 ? "#ef4444" : "#94a3b8" }}>
            {unsoldPlayers.length}
          </span>
          <span className={styles.statSub}>
            {unsoldPlayers.length > 0 ? "Eligible for accelerated round" : "All players found teams"}
          </span>
          {unsoldPlayers.length > 0 && (
            <div className={styles.statBoxBtnRow}>
              {!isHistoryView && userRole !== "viewer" && onStartAcceleratedRound && (
                <button
                  className={styles.statBoxAccelerateBtn}
                  onClick={onStartAcceleratedRound}
                  title="Push Accelerated Round"
                >
                  <ZapIcon size={12} />
                  <span>Accelerate</span>
                </button>
              )}
              <button
                className={styles.statBoxPdfBtn}
                onClick={handleDownloadUnsoldPdf}
                title="Download Unsold Players PDF"
              >
                <DownloadIcon size={12} />
                <span>PDF</span>
              </button>
            </div>
          )}
        </div>

        <div className={styles.statBox}>
          <span className={styles.statLabel}>TOP AUCTION BUY</span>
          <span
            className={styles.statValue}
            style={{ color: "#f5c542", fontSize: "1.35rem", display: "flex", alignItems: "center", gap: "6px" }}
          >
            <TrophyIcon size={18} style={{ color: "#f5c542", flexShrink: 0 }} />
            {topBuy ? topBuy.name : "N/A"}
          </span>
          <span className={styles.statSub}>
            {topBuy ? `${formatCr(topBuy.soldFor || 0)} · ${topBuy.soldTo}` : "None"}
          </span>
        </div>

        <div className={styles.statBox}>
          <span className={styles.statLabel}>AVG SOLD PRICE</span>
          <span className={styles.statValue} style={{ color: "#cbd5e1" }}>
            {formatCr(Math.round(avgSoldPrice))}
          </span>
          <span className={styles.statSub}>{totalOverseas} Overseas signed</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className={styles.tabs}>
        <button
          className={`${styles.tabBtn} ${activeTab === "teams" ? styles.activeTab : ""}`}
          onClick={() => setActiveTab("teams")}
        >
          Team Squad Assemble ({teams.length} Teams)
        </button>
        <button
          className={`${styles.tabBtn} ${activeTab === "topBuys" ? styles.activeTab : ""}`}
          onClick={() => setActiveTab("topBuys")}
        >
          Top Auction Buys ({soldPlayers.length})
        </button>
        <button
          className={`${styles.tabBtn} ${activeTab === "retained" ? styles.activeTab : ""}`}
          onClick={() => setActiveTab("retained")}
        >
          Retained Stars ({retainedPlayers.length})
        </button>
        <button
          className={`${styles.tabBtn} ${activeTab === "unsold" ? styles.activeTab : ""}`}
          onClick={() => setActiveTab("unsold")}
        >
          Unsold Players ({unsoldPlayers.length})
        </button>
      </div>

      {/* Main Content Area */}
      <div>
        {/* TAB 1: TEAM SQUAD ASSEMBLE */}
        {activeTab === "teams" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {/* Franchise Filter Pills */}
            <div className={styles.teamFilterBar}>
              <button
                className={`${styles.allTeamsBtn} ${selectedTeam === "ALL" ? styles.allTeamsActive : ""}`}
                onClick={() => setSelectedTeam("ALL")}
              >
                All 10 Franchises Assemble
              </button>
              {teams.map((t) => (
                <button
                  key={t.id}
                  className={`${styles.teamPill} ${selectedTeam === t.id ? styles.activePill : ""}`}
                  style={{
                    borderColor: selectedTeam === t.id ? t.color : undefined,
                    color: selectedTeam === t.id ? t.color : undefined,
                  }}
                  onClick={() => setSelectedTeam(t.id)}
                >
                  <img
                    src={`/logos/${TEAM_LOGO_MAP[t.id]}`}
                    alt={t.id}
                    className={styles.pillLogo}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <span>{t.id}</span>
                </button>
              ))}
            </div>

            {/* If "ALL" is selected: Clean Grid of all 10 Teams */}
            {selectedTeam === "ALL" ? (
              <div className={styles.assembleGrid}>
                {teams.map((team) => (
                  <div
                    key={team.id}
                    className={styles.teamAssembleCard}
                    style={{ borderTop: `4px solid ${team.color}` }}
                  >
                    <div className={styles.cardTopHeader}>
                      <div className={styles.cardTeamBrand}>
                        <img
                          src={`/logos/${TEAM_LOGO_MAP[team.id]}`}
                          alt={team.id}
                          className={styles.cardTeamLogo}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = "none";
                          }}
                        />
                        <div>
                          <h3 className={styles.cardTeamName} style={{ color: team.color }}>
                            {team.name}
                          </h3>
                        </div>
                      </div>
                      <span className={styles.squadPrice}>{formatCr(team.initialPurse - team.purse)} Spent</span>
                    </div>

                    <div className={styles.cardMetricsSummary}>
                      <span>Squad: <b>{team.squad.length}/25</b></span>
                      <span>Overseas: <b>{team.overseas}/8</b></span>
                      <span>Purse Left: <b style={{ color: "#f5c542" }}>{formatCr(team.purse)}</b></span>
                      {Boolean(team.rtmUsed && team.rtmUsed > 0) && (
                        <span>RTMs Used: <b>{team.rtmUsed}</b></span>
                      )}
                    </div>

                    <div className={styles.assembleSquadList}>
                      {team.squad.length === 0 ? (
                        <p className={styles.emptyNotice}>No players assembled yet.</p>
                      ) : (
                        team.squad.map((item, idx) => {
                          const photoSrc = getPlayerPhoto(item.playerName);
                          const initials = getInitials(item.playerName);

                          return (
                            <div key={idx} className={styles.assembleSquadRow}>
                              <div className={styles.playerLeftInfo}>
                                <span className={styles.squadIdx}>{idx + 1}</span>
                                <div style={{ position: "relative", width: 28, height: 28, flexShrink: 0 }}>
                                  <img
                                    src={photoSrc}
                                    alt={item.playerName}
                                    className={styles.squadPlayerAvatar}
                                    onError={(e) => {
                                      const target = e.target as HTMLImageElement;
                                      target.style.display = "none";
                                      const parent = target.parentElement;
                                      if (parent) {
                                        const fb = parent.querySelector(".fb-init") as HTMLElement;
                                        if (fb) fb.style.display = "flex";
                                      }
                                    }}
                                  />
                                  <div
                                    className="fb-init"
                                    style={{
                                      display: "none",
                                      width: 28,
                                      height: 28,
                                      borderRadius: "50%",
                                      background: "rgba(255,255,255,0.08)",
                                      color: team.color,
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontWeight: "bold",
                                      fontSize: "0.7rem",
                                    }}
                                  >
                                    {initials}
                                  </div>
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div className={styles.squadPlayerName}>{item.playerName}</div>
                                  <div className={styles.squadPlayerRole}>
                                    <span>{item.role}</span>
                                    {item.overseas && (
                                      <span>· <GlobeIcon size={10} style={{ verticalAlign: "middle" }} /> OS</span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className={styles.playerRightInfo}>
                                {item.isRetained ? (
                                  <span className={`${styles.typeBadge} ${styles.typeRetained}`}>RETAINED</span>
                                ) : item.isRtm ? (
                                  <span className={`${styles.typeBadge} ${styles.typeRtm}`}>RTM</span>
                                ) : (
                                  <span className={`${styles.typeBadge} ${styles.typeAuction}`}>AUCTION</span>
                                )}
                                <span className={styles.squadPrice}>{formatCr(item.amount)}</span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Single Team Detailed View */
              (() => {
                const teamData = teams.find((t) => t.id === selectedTeam) || teams[0];
                return (
                  <div
                    className={styles.singleRosterCard}
                    style={{ borderTop: `4px solid ${teamData.color}` }}
                  >
                    <div className={styles.rosterHeader}>
                      <img
                        src={`/logos/${TEAM_LOGO_MAP[teamData.id]}`}
                        alt={teamData.id}
                        className={styles.rosterLogo}
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                      <div>
                        <h2 className={styles.rosterTeamName} style={{ color: teamData.color }}>
                          {teamData.name} ({teamData.id})
                        </h2>
                        <div className={styles.rosterMetrics}>
                          <span>Total Squad: <b>{teamData.squad.length} / 25</b></span>
                          <span>•</span>
                          <span>Overseas: <b>{teamData.overseas} / 8</b></span>
                          <span>•</span>
                          <span>
                            Purse Remaining:{" "}
                            <b style={{ color: "#f5c542" }}>{formatCr(teamData.purse)}</b>
                          </span>
                          <span>•</span>
                          <span>
                            Total Spent: <b>{formatCr(teamData.initialPurse - teamData.purse)}</b>
                          </span>
                          {Boolean(teamData.rtmUsed && teamData.rtmUsed > 0) && (
                            <>
                              <span>•</span>
                              <span>RTM Cards Used: <b>{teamData.rtmUsed}</b></span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className={styles.assembleSquadList} style={{ maxHeight: "none" }}>
                      {teamData.squad.length === 0 ? (
                        <p className={styles.emptyNotice}>No players signed for {teamData.name}.</p>
                      ) : (
                        teamData.squad.map((item, idx) => {
                          const photoSrc = getPlayerPhoto(item.playerName);
                          const initials = getInitials(item.playerName);

                          return (
                            <div key={idx} className={styles.assembleSquadRow}>
                              <div className={styles.playerLeftInfo}>
                                <span className={styles.squadIdx}>{idx + 1}</span>
                                <div style={{ position: "relative", width: 34, height: 34, flexShrink: 0 }}>
                                  <img
                                    src={photoSrc}
                                    alt={item.playerName}
                                    className={styles.squadPlayerAvatar}
                                    style={{ width: 34, height: 34 }}
                                    onError={(e) => {
                                      const target = e.target as HTMLImageElement;
                                      target.style.display = "none";
                                      const parent = target.parentElement;
                                      if (parent) {
                                        const fb = parent.querySelector(".fb-init") as HTMLElement;
                                        if (fb) fb.style.display = "flex";
                                      }
                                    }}
                                  />
                                  <div
                                    className="fb-init"
                                    style={{
                                      display: "none",
                                      width: 34,
                                      height: 34,
                                      borderRadius: "50%",
                                      background: "rgba(255,255,255,0.08)",
                                      color: teamData.color,
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontWeight: "bold",
                                      fontSize: "0.8rem",
                                    }}
                                  >
                                    {initials}
                                  </div>
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div className={styles.squadPlayerName} style={{ fontSize: "0.95rem" }}>
                                    {item.playerName}
                                  </div>
                                  <div className={styles.squadPlayerRole}>
                                    <span>{item.role}</span>
                                    {item.overseas && (
                                      <span>
                                        · <GlobeIcon size={12} style={{ verticalAlign: "middle" }} /> Overseas Player
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className={styles.playerRightInfo}>
                                {item.isRetained ? (
                                  <span className={`${styles.typeBadge} ${styles.typeRetained}`}>RETAINED</span>
                                ) : item.isRtm ? (
                                  <span className={`${styles.typeBadge} ${styles.typeRtm}`}>RTM MATCH</span>
                                ) : (
                                  <span className={`${styles.typeBadge} ${styles.typeAuction}`}>AUCTION BUY</span>
                                )}
                                <span className={styles.squadPrice} style={{ fontSize: "1.2rem" }}>
                                  {formatCr(item.amount)}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}

        {/* TAB 2: TOP AUCTION BUYS */}
        {activeTab === "topBuys" && (
          <div className={styles.topBuysList}>
            {soldPlayers.length === 0 ? (
              <p className={styles.emptyNotice}>No players were sold during the live auction.</p>
            ) : (
              soldPlayers.map((player, idx) => {
                const photoSrc = player.imageFile
                  ? `/Players/${player.imageFile}`
                  : `/Players/${player.name}.png`;
                const initials = getInitials(player.name);

                return (
                  <div key={player.name} className={styles.buyCard}>
                    <span
                      className={`${styles.rankBadge} ${
                        idx === 0
                          ? styles.rankTop1
                          : idx === 1
                          ? styles.rankTop2
                          : idx === 2
                          ? styles.rankTop3
                          : ""
                      }`}
                    >
                      #{idx + 1}
                    </span>

                    <div style={{ position: "relative", width: 44, height: 44, flexShrink: 0 }}>
                      <img
                        src={photoSrc}
                        alt={player.name}
                        className={styles.buyAvatar}
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.style.display = "none";
                          const parent = target.parentElement;
                          if (parent) {
                            const fb = parent.querySelector(".fb-init") as HTMLElement;
                            if (fb) fb.style.display = "flex";
                          }
                        }}
                      />
                      <div
                        className="fb-init"
                        style={{
                          display: "none",
                          width: 44,
                          height: 44,
                          borderRadius: "50%",
                          background: "rgba(255,255,255,0.08)",
                          color: "#f5c542",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: "bold",
                          fontSize: "0.85rem",
                        }}
                      >
                        {initials}
                      </div>
                    </div>

                    <div className={styles.buyInfo}>
                      <span className={styles.buyName}>{player.name}</span>
                      <span className={styles.buyRole}>
                        {player.role} · {player.country} · {player.capped ? "Capped" : "Uncapped"}
                      </span>
                    </div>

                    {player.isRtm && (
                      <span className={`${styles.typeBadge} ${styles.typeRtm}`}>RTM</span>
                    )}

                    <div className={styles.buyTeamBadge}>
                      {player.soldTo && (
                        <img
                          src={`/logos/${TEAM_LOGO_MAP[player.soldTo]}`}
                          alt={player.soldTo}
                          className={styles.buyTeamLogo}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = "none";
                          }}
                        />
                      )}
                      <span>{player.soldTo}</span>
                    </div>

                    <span className={styles.buyPrice}>{formatCr(player.soldFor || 0)}</span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: RETAINED STARS */}
        {activeTab === "retained" && (
          <div className={styles.topBuysList}>
            {retainedPlayers.length === 0 ? (
              <p className={styles.emptyNotice}>No players were marked as retained.</p>
            ) : (
              retainedPlayers.map((player, idx) => {
                const photoSrc = player.imageFile
                  ? `/Players/${player.imageFile}`
                  : `/Players/${player.name}.png`;
                const initials = getInitials(player.name);

                return (
                  <div key={player.name} className={styles.buyCard}>
                    <span className={styles.rankBadge}>#{idx + 1}</span>
                    <div style={{ position: "relative", width: 44, height: 44, flexShrink: 0 }}>
                      <img
                        src={photoSrc}
                        alt={player.name}
                        className={styles.buyAvatar}
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.style.display = "none";
                          const parent = target.parentElement;
                          if (parent) {
                            const fb = parent.querySelector(".fb-init") as HTMLElement;
                            if (fb) fb.style.display = "flex";
                          }
                        }}
                      />
                      <div
                        className="fb-init"
                        style={{
                          display: "none",
                          width: 44,
                          height: 44,
                          borderRadius: "50%",
                          background: "rgba(255,255,255,0.08)",
                          color: "#60a5fa",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: "bold",
                          fontSize: "0.85rem",
                        }}
                      >
                        {initials}
                      </div>
                    </div>

                    <div className={styles.buyInfo}>
                      <span className={styles.buyName}>{player.name}</span>
                      <span className={styles.buyRole}>
                        {player.role} · {player.country} · {player.capped ? "Capped" : "Uncapped"}
                      </span>
                    </div>

                    <div className={styles.buyTeamBadge}>
                      {player.soldTo && (
                        <img
                          src={`/logos/${TEAM_LOGO_MAP[player.soldTo]}`}
                          alt={player.soldTo}
                          className={styles.buyTeamLogo}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = "none";
                          }}
                        />
                      )}
                      <span>{player.soldTo}</span>
                    </div>

                    <span className={styles.buyPrice} style={{ color: "#60a5fa" }}>
                      {player.soldFor ? formatCr(player.soldFor) : "RETAINED"}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 4: UNSOLD PLAYERS */}
        {activeTab === "unsold" && (
          <div>
            {unsoldPlayers.length > 0 && (
              <div className={styles.unsoldHeaderBar}>
                <div>
                  <span style={{ fontWeight: 800, color: "var(--text)", fontSize: "1rem" }}>
                    {unsoldPlayers.length} Unsold Players Available for Accelerated Round
                  </span>
                  <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "var(--muted)" }}>
                    Download the official catalog or push all remaining players back into the auction pool.
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <button
                    className={styles.unsoldPdfBtn}
                    onClick={handleDownloadUnsoldPdf}
                    title="Download unsold players catalog as PDF"
                  >
                    <DownloadIcon size={15} />
                    <span>Download Unsold PDF</span>
                  </button>
                  {!isHistoryView && userRole !== "viewer" && onStartAcceleratedRound && (
                    <button
                      className={styles.acceleratedRoundBtn}
                      onClick={onStartAcceleratedRound}
                      title="Push Accelerated Round"
                    >
                      <ZapIcon size={15} />
                      <span>Push Accelerated Round Now</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className={styles.unsoldGrid}>
              {unsoldPlayers.length === 0 ? (
                <p className={styles.emptyNotice}>All players were sold or retained! No unsold players.</p>
              ) : (
                unsoldPlayers.map((player) => {
                  const photoSrc = player.imageFile
                    ? `/Players/${player.imageFile}`
                    : `/Players/${player.name}.png`;
                  const initials = getInitials(player.name);

                  return (
                    <div key={player.name} className={styles.unsoldCard}>
                      <div style={{ position: "relative", width: 40, height: 40, flexShrink: 0 }}>
                        <img
                          src={photoSrc}
                          alt={player.name}
                          className={styles.unsoldAvatar}
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.style.display = "none";
                            const parent = target.parentElement;
                            if (parent) {
                              const fb = parent.querySelector(".fb-init") as HTMLElement;
                              if (fb) fb.style.display = "flex";
                            }
                          }}
                        />
                        <div
                          className="fb-init"
                          style={{
                            display: "none",
                            width: 40,
                            height: 40,
                            borderRadius: "50%",
                            background: "rgba(255,255,255,0.08)",
                            color: "#ef4444",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: "bold",
                            fontSize: "0.8rem",
                          }}
                        >
                          {initials}
                        </div>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className={styles.unsoldName}>{player.name}</div>
                        <div className={styles.unsoldSubRole}>
                          {player.role} · {player.country} · Base {formatCr(player.basePrice)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* PRINTABLE PDF REPORT 1: ALL SQUADS & FINANCIALS */}
      {printMode === "squads" && (
        <div className={styles.printableReport} id="auction-print-report">
          <div className={styles.printHeader}>
            <div>
              <h1 className={styles.printTitle}>IPL MEGA AUCTION 2026 · OFFICIAL SQUAD REPORT</h1>
              <p className={styles.printSub}>
                Cricket&apos;s Craziest Auction Ride · Complete Franchise Squad Rosters &amp; Financials
              </p>
            </div>
            <div style={{ textAlign: "right", fontSize: "10px", color: "#6b7280" }}>
              Generated on {new Date().toLocaleDateString("en-IN", { dateStyle: "long" })}
            </div>
          </div>

          {/* High Level Stats Summary Table */}
          <table className={styles.printStatsTable}>
            <thead>
              <tr>
                <th>Total Expenditure</th>
                <th>Players Sold</th>
                <th>Retained Stars</th>
                <th>Unsold Players</th>
                <th>Top Buy</th>
                <th>Overseas Signed</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><b>{formatCr(totalSpent)}</b></td>
                <td><b>{soldPlayers.length}</b></td>
                <td><b>{retainedPlayers.length}</b></td>
                <td><b>{unsoldPlayers.length}</b></td>
                <td><b>{topBuy ? `${topBuy.name} (${formatCr(topBuy.soldFor || 0)} - ${topBuy.soldTo})` : "N/A"}</b></td>
                <td><b>{totalOverseas}</b></td>
              </tr>
            </tbody>
          </table>

          {/* All 10 Teams Full Rosters */}
          <div>
            {teams.map((team) => (
              <div key={team.id} className={styles.printTeamBlock}>
                <div className={styles.printTeamHeader}>
                  <span>{team.name} ({team.id})</span>
                  <span style={{ fontSize: "11px" }}>
                    Squad: {team.squad.length}/25 | Overseas: {team.overseas}/8 | Spent: {formatCr(team.initialPurse - team.purse)} | Purse Left: {formatCr(team.purse)}
                  </span>
                </div>
                <table className={styles.printTeamTable}>
                  <thead>
                    <tr>
                      <th style={{ width: "30px" }}>#</th>
                      <th>Player Name</th>
                      <th>Role</th>
                      <th>Category</th>
                      <th>Type</th>
                      <th style={{ textAlign: "right" }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {team.squad.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: "center", color: "#6b7280" }}>
                          No players acquired.
                        </td>
                      </tr>
                    ) : (
                      team.squad.map((item, i) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td><b>{item.playerName}</b></td>
                          <td>{item.role}</td>
                          <td>{item.overseas ? "Overseas" : "Indian"}</td>
                          <td>{item.isRetained ? "Retained" : item.isRtm ? "RTM" : "Auction Buy"}</td>
                          <td style={{ textAlign: "right", fontWeight: "bold" }}>{formatCr(item.amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PRINTABLE PDF REPORT 2: UNSOLD PLAYERS CATALOG */}
      {printMode === "unsold" && (
        <div className={styles.printableReport} id="unsold-print-report">
          <div className={styles.printHeader}>
            <div>
              <h1 className={styles.printTitle}>IPL MEGA AUCTION 2026 · OFFICIAL UNSOLD PLAYERS LIST</h1>
              <p className={styles.printSub}>
                Cricket&apos;s Craziest Auction Ride · Complete Unsold Player Roster Eligible for Accelerated Round
              </p>
            </div>
            <div style={{ textAlign: "right", fontSize: "10px", color: "#6b7280" }}>
              Total Unsold: <b>{unsoldPlayers.length} Players</b> · Printed on {new Date().toLocaleDateString("en-IN", { dateStyle: "long" })}
            </div>
          </div>

          <table className={styles.printUnsoldTable}>
            <thead>
              <tr>
                <th style={{ width: "35px" }}>#</th>
                <th>Player Name</th>
                <th>Specialization / Role</th>
                <th>Country</th>
                <th>Capped Status</th>
                <th style={{ textAlign: "right" }}>Base Price</th>
              </tr>
            </thead>
            <tbody>
              {unsoldPlayers.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "16px", color: "#6b7280" }}>
                    No unsold players remaining.
                  </td>
                </tr>
              ) : (
                unsoldPlayers.map((p, idx) => (
                  <tr key={p.name}>
                    <td>{idx + 1}</td>
                    <td><b>{p.name}</b></td>
                    <td>{p.role}</td>
                    <td>{p.country}</td>
                    <td>{p.capped ? "Capped" : "Uncapped"}</td>
                    <td style={{ textAlign: "right", fontWeight: "bold" }}>{formatCr(p.basePrice)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
