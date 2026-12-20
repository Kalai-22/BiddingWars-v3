"use client";
import React from "react";
import { Team, TEAM_LOGO_MAP } from "@/data/teams";
import { formatCr } from "@/data/players";
import styles from "./TeamBar.module.css";

interface Props {
  teams: Team[];
  maxSquad: number;
  maxOverseas: number;
  leadingTeam: string | null;
  onSelectTeam: (team: Team) => void;
}

export default function TeamBar({ teams, maxSquad, maxOverseas, leadingTeam, onSelectTeam }: Props) {
  return (
    <div className={styles.bar}>
      <div className={styles.container}>
        {teams.map((team) => {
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
              <div className={styles.header}>
                <img
                  src={`/logos/${TEAM_LOGO_MAP[team.id]}`}
                  alt={team.id}
                  className={styles.logo}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
                <div className={styles.teamId}>{team.id}</div>
              </div>

              <div className={styles.purse}>{formatCr(team.purse)}</div>

              <div className={styles.meter}>
                <div
                  className={styles.meterFill}
                  style={{ width: `${squadPercent}%`, backgroundColor: team.color }}
                />
              </div>

              <div className={styles.meta}>
                <span>Sq: {team.squad.length}/{maxSquad}</span>
                <span>OS: {team.overseas}/{maxOverseas}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
