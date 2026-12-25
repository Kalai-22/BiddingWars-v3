"use client";
import React, { useState, useEffect } from "react";
import { AuctionPlayer, ROLE_COLORS, ROLE_SHORT, formatCr } from "@/data/players";
import { GlobeIcon, CricketBatIcon, CricketBallIcon, RupeeIcon } from "@/components/Icons";
import PlayerPhoto from "@/components/PlayerPhoto";
import { resolvePlayerPhotoSrc } from "@/utils/removeImageBg";
import styles from "./PlayerCard.module.css";

interface Props {
  player: AuctionPlayer;
  animKey: number;
}

export default function PlayerCard({ player, animKey }: Props) {
  const roleColor = ROLE_COLORS[player.role];

  // Get initial image source
  const getInitialSrc = () => resolvePlayerPhotoSrc(player);

  const [currentSrc, setCurrentSrc] = useState<string | null>(getInitialSrc);
  const [imgError, setImgError] = useState(false);

  // Reset image state whenever player changes
  useEffect(() => {
    setImgError(false);
    setCurrentSrc(getInitialSrc());
  }, [player.name, player.imageFile]);

  const handleImageError = () => {
    if (!currentSrc) {
      setImgError(true);
      return;
    }

    // Try fallback extensions
    if (currentSrc.endsWith(".png")) {
      setCurrentSrc(`/Players/${encodeURI(player.name)}.avif`);
    } else if (currentSrc.endsWith(".avif")) {
      setCurrentSrc(`/Players/${encodeURI(player.name)}.jpeg`);
    } else if (currentSrc.endsWith(".jpeg")) {
      setCurrentSrc(`/Players/${encodeURI(player.name)}.jpg`);
    } else {
      setImgError(true);
    }
  };

  const initials = player.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

  return (
    <div className={styles.card} key={animKey} data-anim="true">
      <div className={styles.setLabel}>
        {player.set} {!player.capped && <span className={styles.uncapped}>UNCAPPED</span>}
      </div>

      <div className={styles.photoWrap}>
        {!imgError && currentSrc ? (
          <PlayerPhoto
            src={currentSrc}
            alt={player.name}
            className={styles.photo}
            onError={handleImageError}
          />
        ) : (
          <div
            className={styles.avatar}
            style={{
              background: `radial-gradient(${roleColor}44, #0a1024)`,
              border: `3px solid ${roleColor}`,
            }}
          >
            <span style={{ color: roleColor }}>{initials}</span>
          </div>
        )}
        <div
          className={styles.glow}
          style={{ background: `radial-gradient(${roleColor}66, transparent 70%)` }}
        />
      </div>

      <div className={styles.nameRow}>
        <h2 className={styles.name}>{player.name}</h2>
      </div>

      <div className={styles.tags}>
        <span
          className={styles.roleTag}
          style={{
            background: `${roleColor}22`,
            border: `1px solid ${roleColor}55`,
            color: roleColor,
          }}
        >
          {ROLE_SHORT[player.role]}
        </span>
        {player.overseas && (
          <span className={styles.tag}>
            <GlobeIcon size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
            OVERSEAS
          </span>
        )}
        {player.originalTeam && (
          <span className={styles.prevTag}>
            2026 Team: {player.originalTeam}
          </span>
        )}
      </div>

      <div className={styles.stats}>
        {player.batting && (
          <div className={styles.stat}>
            <span className={styles.statIcon}><CricketBatIcon size={14} /></span>
            <span>{player.batting}</span>
          </div>
        )}
        {player.bowling && (
          <div className={styles.stat}>
            <span className={styles.statIcon}><CricketBallIcon size={14} /></span>
            <span>{player.bowling}</span>
          </div>
        )}
        <div className={styles.stat}>
          <span className={styles.statIcon}><RupeeIcon size={14} /></span>
          <span>Base Price: {formatCr(player.basePrice)}</span>
        </div>
      </div>
    </div>
  );
}
