"use client";
import React, { useEffect, useState } from "react";
import { AuctionPlayer, formatCr } from "@/data/players";
import { Team, TEAM_LOGO_MAP } from "@/data/teams";
import { ArrowRightIcon } from "@/components/Icons";
import PlayerPhoto from "@/components/PlayerPhoto";
import { resolvePlayerPhotoSrc } from "@/utils/removeImageBg";
import styles from "./SoldOverlay.module.css";

interface Props {
  type: "sold" | "unsold";
  player: AuctionPlayer;
  team?: Team | null;
  onNext: () => void;
}

export default function SoldOverlay({ type, player, team, onNext }: Props) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onNext]);

  const isSold = type === "sold" && team;
  const initials = player.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

  const photoSrc = resolvePlayerPhotoSrc(player);

  return (
    <div className={styles.overlay}>
      <div className={styles.backdrop} onClick={onNext} />
      <div
        className={`${styles.card} ${isSold ? styles.cardSold : styles.cardUnsold}`}
        style={
          isSold
            ? ({ "--sold-team-color": team.color } as React.CSSProperties)
            : undefined
        }
      >
        <div className={styles.stamp}>{isSold ? "SOLD" : "UNSOLD"}</div>

        <div className={styles.playerSection}>
          <div className={styles.photoContainer}>
            {!imgError ? (
              <PlayerPhoto
                src={photoSrc}
                alt={player.name}
                className={styles.photo}
                onError={() => setImgError(true)}
              />
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  background: isSold ? "rgba(245, 197, 66, 0.15)" : "rgba(239, 68, 68, 0.15)",
                  fontFamily: "'Bebas Neue', sans-serif",
                  fontSize: "3rem",
                  color: isSold ? "#f5c542" : "#ef4444",
                }}
              >
                {initials}
              </div>
            )}
          </div>
          <h2 className={styles.playerName}>{player.name}</h2>
          <div className={styles.playerRole}>
            {player.role} • {player.country}
          </div>
        </div>

        {isSold ? (
          <div className={styles.soldDetails}>
            <div className={styles.teamBadge} style={{ borderColor: team.color }}>
              <img
                src={`/logos/${TEAM_LOGO_MAP[team.id]}`}
                alt={team.id}
                className={styles.teamLogo}
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
              <div className={styles.teamText}>
                <span className={styles.soldToLabel}>
                  {team?.squad?.find((s) => s.playerName === player.name)?.isRtm ? "MATCHED VIA RTM TO" : "SOLD TO"}
                </span>
                <span className={styles.teamName} style={{ color: team.color }}>
                  {team.name}
                </span>
              </div>
            </div>

            <div className={styles.priceTag}>
              <span className={styles.finalPriceLabel}>WINNING BID</span>
              <span className={styles.finalPrice}>
                {formatCr(player.soldFor || 0)}
              </span>
            </div>
          </div>
        ) : (
          <div className={styles.unsoldDetails}>
            <p className={styles.unsoldText}>
              No bids received at base price of {formatCr(player.basePrice)}.
            </p>
            <p className={styles.unsoldSub}>Player goes to the accelerated round pool.</p>
          </div>
        )}

        <button className={styles.nextBtn} onClick={onNext} autoFocus>
          Next Player <ArrowRightIcon size={14} style={{ marginLeft: 6, verticalAlign: "middle" }} />
        </button>
        <span className={styles.hint}>Press [Enter] or [Space] to proceed</span>
      </div>
    </div>
  );
}
