"use client";
import React from "react";
import { Team, TEAM_LOGO_MAP } from "@/data/teams";
import { AuctionPlayer, formatCr } from "@/data/players";
import { SlidersIcon } from "@/components/Icons";
import PlayerSearchBar from "@/components/PlayerSearchBar";
import styles from "./TeamSidebar.module.css";

interface Props {
  teams: Team[];
  maxSquad: number;
  maxOverseas: number;
  leadingTeam: string | null;
  onSelectTeam: (team: Team) => void;
  auctionPool?: AuctionPlayer[];
  onJumpToPlayer?: (playerName: string) => void;
  canJumpToPlayer?: boolean;
  onOpenFilter?: () => void;
}

export default function TeamSidebar({
  teams,
  maxSquad,
  maxOverseas,
  leadingTeam,
  onSelectTeam,
  auctionPool,
  onJumpToPlayer,
  canJumpToPlayer = false,
  onOpenFilter,
}: Props) {
  const is12Teams = teams.length > 10;
  const displayedTeams = is12Teams
    ? [...teams].sort((a, b) => b.purse - a.purse)
    : teams;

  return (
    <aside className={`${styles.sidebar} ${is12Teams ? styles.sidebar12 : ""}`}>
      {auctionPool && (canJumpToPlayer || onOpenFilter) && (
        <div className={styles.sidebarTopSearch}>
          {canJumpToPlayer && onJumpToPlayer && (
            <PlayerSearchBar
              auctionPool={auctionPool}
              onSelect={onJumpToPlayer}
              dropUp={false}
              fullWidth={true}
            />
          )}
          {onOpenFilter && (
            <button
              type="button"
              className={styles.filterBtn}
              onClick={onOpenFilter}
              title="Open Player Pool Filters"
              aria-label="Filter players"
            >
              <SlidersIcon size={16} />
            </button>
          )}
        </div>
      )}

      <div className={styles.sidebarHeader}>
        <div className={styles.headerTitleWrap}>
          <div className={styles.titleLeftGroup}>
            <span className={styles.sidebarTitle}>FRANCHISES</span>
            <span className={styles.sidebarSubInline}>(Click to view squads)</span>
          </div>
          <span className={styles.teamCount}>{teams.length}</span>
        </div>
      </div>

      <div className={`${styles.list} ${is12Teams ? styles.list12 : ""}`}>
        {displayedTeams.map((team) => {
          const isLeading = team.id === leadingTeam;
          const squadPercent =
            maxSquad > 0
              ? Math.max(0, Math.min(100, (team.squad.length / maxSquad) * 100))
              : 0;

          return (
            <div
              key={team.id}
              className={`${styles.teamCard} ${isLeading ? styles.leadingCard : ""}`}
              onClick={() => onSelectTeam(team)}
              style={{
                "--team-color": team.color,
              } as React.CSSProperties}
            >
              {/* Card Header: Logo, Team ID & Leading Badge */}
              <div className={styles.cardHeader}>
                <div className={styles.brandWrap}>
                  <img
                    src={`/logos/${TEAM_LOGO_MAP[team.id]}`}
                    alt={team.id}
                    className={styles.logo}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <span className={styles.teamId}>{team.id}</span>
                </div>
                {isLeading && <span className={styles.leadBadge}>BID</span>}
              </div>

              {/* Card Middle: Large High-Visibility Purse */}
              <div className={styles.purseWrap}>
                <span className={styles.purse}>
                  {formatCr(team.purse).replace(/\s*Cr$/i, " C")}
                </span>
              </div>

              {/* Squad progress meter bar */}
              <div className={styles.meter}>
                <div
                  className={styles.meterFill}
                  style={{ width: `${squadPercent}%`, backgroundColor: team.color }}
                />
              </div>

              {/* Card Bottom: Squad & Overseas Counters (single line for 10-team, stacked for 12-team) */}
              <div className={styles.cardBottom}>
                {is12Teams ? (
                  <>
                    <span className={styles.metaBadge}>
                      <span className={styles.metaTitle}>Sq</span>
                      <span className={styles.metaVal}><b>{team.squad.length}</b>/{maxSquad}</span>
                    </span>
                    <span className={styles.metaBadge}>
                      <span className={styles.metaTitle}>OS</span>
                      <span className={styles.metaVal}><b>{team.overseas}</b>/{maxOverseas}</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className={styles.metaBadgeInline}>
                      Sq: <b>{team.squad.length}</b>/{maxSquad}
                    </span>
                    <span className={styles.metaBadgeInline}>
                      OS: <b>{team.overseas}</b>/{maxOverseas}
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
