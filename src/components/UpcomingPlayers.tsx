"use client";
import React from "react";
import { AuctionPlayer } from "@/data/players";
import styles from "./UpcomingPlayers.module.css";

interface Props {
  currentSet: string;
  players: AuctionPlayer[];
  onSelectPlayer?: (player: AuctionPlayer) => void;
  interactive?: boolean;
}

export default function UpcomingPlayers({
  currentSet,
  players,
  onSelectPlayer,
  interactive = true,
}: Props) {
  // Exactly 10 slots (2 columns of 5)
  const slots: (AuctionPlayer | null)[] = Array.from({ length: 10 }, (_, i) => players[i] || null);
  const col1 = slots.slice(0, 5);
  const col2 = slots.slice(5, 10);

  return (
    <div className={styles.wrapper}>
      {currentSet && (
        <div className={styles.ongoingSetBar}>
          <span className={styles.ongoingSetLabel}>ONGOING SET - {currentSet}</span>
        </div>
      )}

      <div className={styles.container}>
        <div className={styles.header}>
          <div className={styles.titleWrap}>
            <span className={styles.dot} />
            <span className={styles.title}>UPCOMING PLAYERS</span>
          </div>
        </div>

      <div className={styles.columnsWrap}>
        {/* Column 1 (Slots 1 to 5) */}
        <div className={styles.column}>
          {col1.map((p, idx) => (
            <div
              key={p ? `${p.name}_${idx}` : `empty_col1_${idx}`}
              className={`${styles.playerItem} ${!p ? styles.slotEmpty : ""} ${!interactive ? styles.slotNonInteractive : ""}`}
              onClick={() => {
                if (interactive && p) onSelectPlayer?.(p);
              }}
              title={interactive && p ? `Click to jump to ${p.name}` : undefined}
              style={{ cursor: interactive && p ? "pointer" : "default" }}
            >
              <span className={styles.playerName}>{p ? p.name : "—"}</span>
            </div>
          ))}
        </div>

        {/* Column 2 (Slots 6 to 10) */}
        <div className={styles.column}>
          {col2.map((p, idx) => (
            <div
              key={p ? `${p.name}_${idx + 5}` : `empty_col2_${idx}`}
              className={`${styles.playerItem} ${!p ? styles.slotEmpty : ""} ${!interactive ? styles.slotNonInteractive : ""}`}
              onClick={() => {
                if (interactive && p) onSelectPlayer?.(p);
              }}
              title={interactive && p ? `Click to jump to ${p.name}` : undefined}
              style={{ cursor: interactive && p ? "pointer" : "default" }}
            >
              <span className={styles.playerName}>{p ? p.name : "—"}</span>
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
}
