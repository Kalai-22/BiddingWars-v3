"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useAuction } from "@/hooks/useAuction";
import PlayerCard from "@/components/PlayerCard";
import BidPanel from "@/components/BidPanel";
import TeamSidebar from "@/components/TeamSidebar";
import SoldTicker from "@/components/SoldTicker";
import SquadModal from "@/components/SquadModal";
import SoldOverlay from "@/components/SoldOverlay";
import FinishScreen from "@/components/FinishScreen";
import PlayerSearchBar from "@/components/PlayerSearchBar";
import UndoSellButton from "@/components/UndoSellButton";
import SettingsModal from "@/components/SettingsModal";
import RoleAuthModal, { UserRole } from "@/components/RoleAuthModal";
import AuctionFormatSetup from "@/components/AuctionFormatSetup";
import { SettingsIcon, GavelIcon, EyeIcon } from "@/components/Icons";
import { AuctionPlayer } from "@/data/players";
import { Team } from "@/data/teams";
import styles from "./page.module.css";

export default function AuctionDashboard() {
  const {
    state,
    currentPlayer,
    totalSold,
    totalUnsold,
    totalPending,
    hasSaved,
    isClientLoaded,
    raiseBid,
    sell,
    markUnsold,
    next,
    finish,
    reset,
    jumpToPlayer,
    undoSell,
    addPlayer,
    removePlayer,
    loadPresetPool,
    updateConfig,
    startAcceleratedRound,
    editSoldPlayer,
    retainPlayer,
    updatePlayer,
    launchAuction,
  } = useAuction();

  const [selectedTeamModal, setSelectedTeamModal] = useState<Team | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(true);
  const [viewStep, setViewStep] = useState<
    | "auth"
    | "auctioneer-format"
    | "auctioneer-settings"
    | "manager-settings"
    | "viewer-waiting"
    | "stage"
  >("auth");
  const [lastSale, setLastSale] = useState<{
    player: AuctionPlayer;
    team: Team | null;
    saleKey: string;
  } | null>(null);

  const isLiveAuctionActive = Boolean(
    state.isLiveStarted ||
      state.allPlayers.some((p) => p.status === "sold" || p.status === "unsold")
  );

  const handleSelectRole = (role: UserRole) => {
    setUserRole(role);
    setIsAuthModalOpen(false);
    if (role === "viewer") {
      setViewStep(isLiveAuctionActive ? "stage" : "viewer-waiting");
    } else if (role === "manager") {
      setViewStep("manager-settings");
    } else {
      setViewStep("auctioneer-format");
    }
  };

  // When a player is sold, record the sale to show the 10s floating undo button
  useEffect(() => {
    if (state.phase === "sold-anim" && state.lastSoldPlayer && state.lastSoldTeam) {
      setLastSale({
        player: state.lastSoldPlayer,
        team: state.lastSoldTeam,
        saleKey: `${state.lastSoldPlayer.name}_${Date.now()}`,
      });
    }
  }, [state.phase, state.lastSoldPlayer, state.lastSoldTeam]);

  // Clear undo state on finish
  useEffect(() => {
    if (state.phase === "finished") {
      setLastSale(null);
    }
  }, [state.phase]);

  const handleUndo = useCallback(() => {
    undoSell();
    setLastSale(null);
  }, [undoSell]);

  // Next 10 pending players in pool order, but placed in randomized order within those 10
  const upcomingPlayers = useMemo(() => {
    if (!currentPlayer) return [];
    // Take exactly the next 10 pending players from the active auction pool
    const next10 = state.auctionPool
      .filter((p) => p.status === "pending" && p.name !== currentPlayer.name)
      .slice(0, 10);

    // Stably shuffle them for the current lot so they don't jump on every keystroke
    let seed = 0;
    const seedStr = currentPlayer.name + "_" + state.currentIdx;
    for (let i = 0; i < seedStr.length; i++) {
      seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
    }
    const pseudoRandom = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed & 0xffff) / 0x10000;
    };

    const shuffled = [...next10];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(pseudoRandom() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }, [currentPlayer?.name, state.currentIdx, state.auctionPool]);

  const handleExpire = useCallback(() => {
    setLastSale(null);
  }, []);

  const handleRaiseBid = (teamId: string, amount: number, isAbsolute?: boolean) => {
    raiseBid(teamId, amount, isAbsolute);
  };

  const handleSell = (isRtm?: boolean) => {
    sell(isRtm);
  };

  const handleUnsold = () => {
    markUnsold();
  };

  // Prevent SSR/Client hydration mismatch
  if (!isClientLoaded) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#060914",
          color: "#f5c542",
          fontFamily: "'Bebas Neue', sans-serif",
          fontSize: "2rem",
          letterSpacing: "0.08em",
        }}
      >
        LOADING BIDDING WARS...
      </div>
    );
  }

  if (viewStep === "auth" || userRole === null) {
    return (
      <RoleAuthModal
        isOpen={true}
        currentRole={userRole}
        onSelectRole={handleSelectRole}
        onClose={userRole ? () => setIsAuthModalOpen(false) : undefined}
      />
    );
  }

  if (viewStep === "viewer-waiting") {
    return (
      <div className={styles.waitingPage}>
        <div className={styles.waitingCard}>
          <div className={styles.waitingBadge}>VIEWER • SPECTATOR GATE</div>
          <div className={styles.waitingIconWrap}>
            <EyeIcon size={28} />
          </div>
          <h1 className={styles.waitingTitle}>NO LIVE AUCTION STARTED YET</h1>
          <p className={styles.waitingDesc}>
            Viewers can enter the live auction floor only after the Auctioneer configures and launches an auction.
          </p>
          <div className={styles.waitingActions}>
            <button
              type="button"
              className={styles.waitingSecondaryBtn}
              onClick={() => {
                setViewStep("auth");
                setIsAuthModalOpen(true);
              }}
            >
              Back to Authorization
            </button>
            <button
              type="button"
              className={styles.waitingPrimaryBtn}
              onClick={() => {
                if (isLiveAuctionActive) {
                  setViewStep("stage");
                }
              }}
            >
              Check Live Status
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (viewStep === "auctioneer-format") {
    return (
      <AuctionFormatSetup
        currentConfig={state.config}
        allPlayers={state.allPlayers}
        isLiveStarted={isLiveAuctionActive}
        onContinueToSettings={(newCfg, presetPlayersToApply) => {
          updateConfig(newCfg);
          if (presetPlayersToApply && presetPlayersToApply.length > 0) {
            loadPresetPool(presetPlayersToApply);
          }
          setViewStep("auctioneer-settings");
        }}
        onResumeLive={() => {
          launchAuction();
          setViewStep("stage");
        }}
        onSwitchRole={() => {
          setViewStep("auth");
          setIsAuthModalOpen(true);
        }}
      />
    );
  }

  if (viewStep === "auctioneer-settings" || viewStep === "manager-settings") {
    return (
      <SettingsModal
        isOpen={true}
        fullPage={true}
        onClose={() => {
          if (userRole === "auctioneer") {
            setViewStep("stage");
          }
        }}
        allPlayers={state.allPlayers}
        auctionPool={state.auctionPool}
        teams={state.teams}
        config={state.config}
        retentions={state.retentions}
        isAuctionStarted={state.allPlayers.some((p) => p.status === "sold")}
        onUpdateConfig={updateConfig}
        onStartAcceleratedRound={() => {
          startAcceleratedRound();
          if (userRole === "auctioneer") setViewStep("stage");
        }}
        onEditSoldPlayer={editSoldPlayer}
        onRetainPlayer={retainPlayer}
        onUpdatePlayer={updatePlayer}
        onReset={reset}
        onFinish={finish}
        onJumpToPlayer={(name) => {
          jumpToPlayer(name);
          if (userRole === "auctioneer") setViewStep("stage");
        }}
        onAddPlayer={addPlayer}
        onRemovePlayer={removePlayer}
        onLoadPreset={loadPresetPool}
        userRole={userRole}
        onBackToFormat={
          userRole === "auctioneer" ? () => setViewStep("auctioneer-format") : undefined
        }
        onStartAuction={
          userRole === "auctioneer"
            ? () => {
                launchAuction();
                setViewStep("stage");
              }
            : undefined
        }
        onSwitchRole={() => {
          setViewStep("auth");
          setIsAuthModalOpen(true);
        }}
      />
    );
  }

  if (state.phase === "finished") {
    return (
      <FinishScreen
        teams={state.teams}
        players={state.allPlayers}
        onReset={reset}
        onStartAcceleratedRound={startAcceleratedRound}
        userRole={userRole || "viewer"}
      />
    );
  }

  // Active Team modal should reflect the latest state for that team
  const activeModalTeam = selectedTeamModal
    ? state.teams.find((t) => t.id === selectedTeamModal.id) || selectedTeamModal
    : null;

  return (
    <div className={styles.dashboard}>
      {/* Top Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <img src="/bidding-wars-logo.jpg" alt="BIDDING WARS" className={styles.headerLogo} />
          <div>
            <h1 className={styles.headerTitle}>BIDDING WARS</h1>
            <span className={styles.headerSub}>Cricket&apos;s Craziest Auction Ride</span>
          </div>
        </div>

        <div className={styles.headerCenter}>
          <div className={styles.counterBox}>
            <span className={styles.counterLabel}>LOT</span>
            <span className={styles.counterVal}>
              #{state.currentIdx + 1}
              <span className={styles.counterTotal}> / {state.auctionPool.length}</span>
            </span>
          </div>
          <div className={styles.setTag}>
            {currentPlayer?.set || "SET 1"}
          </div>
        </div>

        {/* Player search bar — only shown for Auctioneer during active bidding */}
        {userRole === "auctioneer" && (state.phase === "bidding" || state.phase === "sold-anim" || state.phase === "unsold-anim") && (
          <PlayerSearchBar
            auctionPool={state.auctionPool}
            onSelect={jumpToPlayer}
          />
        )}

        <div className={styles.headerRight}>
          {userRole && (
            <div
              className={`${styles.rolePill} ${
                userRole === "auctioneer"
                  ? styles.rolePillAuctioneer
                  : userRole === "manager"
                  ? styles.rolePillManager
                  : styles.rolePillViewer
              }`}
              title={`Current Authorization: ${userRole.toUpperCase()}`}
            >
              {userRole === "auctioneer" ? (
                <GavelIcon size={14} />
              ) : userRole === "manager" ? (
                <SettingsIcon size={14} />
              ) : (
                <EyeIcon size={14} />
              )}
              <span>{userRole.toUpperCase()}</span>
            </div>
          )}

          <button
            className={styles.switchRoleBtn}
            onClick={() => {
              setIsAuthModalOpen(true);
            }}
            title="Switch Authorization Level (Auctioneer / Manager / Viewer)"
          >
            Switch Role
          </button>

          {userRole !== "viewer" && (
            <button
              className={styles.settingsTriggerBtn}
              onClick={() => setIsSettingsOpen(true)}
              title="Open Settings"
            >
              <SettingsIcon className={styles.settingsGearIcon} size={18} />
              <span className={styles.settingsLabel}>Settings</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Body: Franchises Column on Left + Stage on Right */}
      <div className={styles.mainLayout}>
        <TeamSidebar
          teams={state.teams}
          maxSquad={state.config.maxSquad}
          maxOverseas={state.config.maxOverseas}
          leadingTeam={state.leadingTeam}
          onSelectTeam={(team) => setSelectedTeamModal(team)}
        />

        {/* Main Auction Stage */}
        <main className={styles.stage}>
          {currentPlayer && (
            <>
              <div className={styles.leftPane}>
                <PlayerCard key={currentPlayer.name} player={currentPlayer} animKey={state.currentIdx} />
              </div>

              <div className={styles.rightPane}>
                <BidPanel
                  currentBid={state.currentBid}
                  leadingTeam={state.leadingTeam}
                  teams={state.teams}
                  basePrice={currentPlayer.basePrice}
                  currentSet={currentPlayer.set}
                  config={state.config}
                  upcomingPlayers={upcomingPlayers}
                  onSelectPlayer={(p) => jumpToPlayer(p.name)}
                  onRaiseBid={handleRaiseBid}
                  onSell={handleSell}
                  onUnsold={handleUnsold}
                  userRole={userRole || "viewer"}
                />
              </div>
            </>
          )}
        </main>
      </div>

      {/* Single Highlighted Bottom Row with Right-to-Left Auto-Scrolling Sold Players News Ticker */}
      <SoldTicker
        soldHistory={state.soldHistory}
        allPlayers={state.allPlayers}
        teams={state.teams}
        totalSold={totalSold}
      />

      {/* Overlays */}
      {(state.phase === "sold-anim" || state.phase === "unsold-anim") && state.lastSoldPlayer && (
        <SoldOverlay
          type={state.phase === "sold-anim" ? "sold" : "unsold"}
          player={state.lastSoldPlayer}
          team={state.lastSoldTeam}
          onNext={next}
        />
      )}

      {/* Floating 10-second Undo Sale Button (Auctioneer only) */}
      {userRole === "auctioneer" && lastSale && (state.phase === "bidding" || state.phase === "sold-anim") && (
        <UndoSellButton
          soldPlayer={lastSale.player}
          soldTeam={lastSale.team}
          saleKey={lastSale.saleKey}
          onUndo={handleUndo}
          onExpire={handleExpire}
        />
      )}

      {/* Team Squad Modal */}
      {activeModalTeam && (
        <SquadModal
          team={activeModalTeam}
          maxSquad={state.config.maxSquad}
          maxOverseas={state.config.maxOverseas}
          onClose={() => setSelectedTeamModal(null)}
        />
      )}

      {/* Auction Settings, NLE Presets & Excel Player Pool Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        allPlayers={state.allPlayers}
        auctionPool={state.auctionPool}
        teams={state.teams}
        config={state.config}
        retentions={state.retentions}
        isAuctionStarted={state.allPlayers.some((p) => p.status === "sold")}
        onUpdateConfig={updateConfig}
        onStartAcceleratedRound={startAcceleratedRound}
        onEditSoldPlayer={editSoldPlayer}
        onRetainPlayer={retainPlayer}
        onUpdatePlayer={updatePlayer}
        onReset={reset}
        onFinish={finish}
        onJumpToPlayer={jumpToPlayer}
        onAddPlayer={addPlayer}
        onRemovePlayer={removePlayer}
        onLoadPreset={loadPresetPool}
        userRole={userRole || "auctioneer"}
      />

      {/* Initial Entry Check & Authorization Level Modal */}
      <RoleAuthModal
        isOpen={isAuthModalOpen || userRole === null}
        currentRole={userRole}
        onSelectRole={handleSelectRole}
        onClose={userRole ? () => setIsAuthModalOpen(false) : undefined}
      />
    </div>
  );
}
