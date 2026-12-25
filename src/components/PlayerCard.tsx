"use client";
import React, { useState, useEffect } from "react";
import { AuctionPlayer, ROLE_COLORS, ROLE_SHORT, formatCr } from "@/data/players";
import { ALL_TEAMS_TEMPLATE } from "@/data/teams";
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

  const matchedTeam = player.originalTeam
    ? ALL_TEAMS_TEMPLATE.find(
        (t) =>
          t.id.toLowerCase() === player.originalTeam.toLowerCase() ||
          t.name.toLowerCase() === player.originalTeam.toLowerCase()
      )
    : undefined;

  return (
    <div className={styles.card} key={animKey} data-anim="true">
      <div className={styles.setLabel}>
        <span>{player.set}</span>
        <span className={player.capped ? styles.cappedBadge : styles.uncapped}>
          {player.capped ? "CAPPED" : "UNCAPPED"}
        </span>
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
        <span className={styles.tag}>
          <GlobeIcon size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
          {player.overseas ? `OVERSEAS · ${player.country}` : player.country || "India"}
        </span>
        {player.originalTeam && (
          <span
            className={styles.prevTag}
            style={
              matchedTeam
                ? {
                    borderColor: `${matchedTeam.color}66`,
                    background: `${matchedTeam.color}1a`,
                    color: "#f8fafc",
                  }
                : undefined
            }
          >
            2027 Team: <b>{player.originalTeam}</b>
          </span>
        )}
      </div>

      {/* Structured Infographic Grid */}
      <div className={styles.infoGrid}>
        <div className={styles.infoBox}>
          <div className={styles.infoHeader}>
            <CricketBatIcon size={13} />
            <span>BATTING STYLE</span>
          </div>
          <div className={styles.infoValue}>{player.batting || "—"}</div>
        </div>

        <div className={styles.infoBox}>
          <div className={styles.infoHeader}>
            <CricketBallIcon size={13} />
            <span>BOWLING STYLE</span>
          </div>
          <div className={styles.infoValue}>{player.bowling || "—"}</div>
        </div>

        <div className={`${styles.infoBox} ${styles.infoBoxHighlight}`}>
          <div className={styles.infoHeader}>
            <RupeeIcon size={13} />
            <span>BASE PRICE</span>
          </div>
          <div className={`${styles.infoValue} ${styles.infoValueGold}`}>
            {formatCr(player.basePrice)}
          </div>
        </div>

        <div className={styles.infoBox}>
          <div className={styles.infoHeader}>
            <GlobeIcon size={13} />
            <span>CATEGORY</span>
          </div>
          <div className={styles.infoValue}>
            {player.overseas ? "Overseas" : "Indian"} · {player.capped ? "Capped" : "Uncapped"}
          </div>
        </div>
      </div>
    </div>
  );
}
