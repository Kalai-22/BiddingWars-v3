"use client";
import React, { useState, useEffect } from "react";
import { ShieldIcon, LockIcon, UserIcon, EyeIcon, CrossIcon, CheckIcon, GavelIcon, SettingsIcon, ArrowLeftIcon } from "@/components/Icons";
import styles from "./RoleAuthModal.module.css";

export type UserRole = "auctioneer" | "manager" | "viewer";

interface Props {
  isOpen: boolean;
  currentRole: UserRole | null;
  onSelectRole: (role: UserRole) => void;
  onClose?: () => void;
}

const ROLE_PINS: Record<"auctioneer" | "manager", string> = {
  auctioneer: "2026",
  manager: "1111",
};

export default function RoleAuthModal({ isOpen, currentRole, onSelectRole, onClose }: Props) {
  const [targetRole, setTargetRole] = useState<"auctioneer" | "manager" | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setTargetRole(null);
      setPinInput("");
      setPinError("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCardClick = (role: UserRole) => {
    if (role === "viewer") {
      onSelectRole("viewer");
      return;
    }
    setTargetRole(role);
    setPinInput("");
    setPinError("");
  };

  const handlePinSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!targetRole) return;

    const expectedPin = ROLE_PINS[targetRole];
    if (pinInput.trim() === expectedPin) {
      onSelectRole(targetRole);
      setTargetRole(null);
      setPinInput("");
      setPinError("");
    } else {
      setPinError("Incorrect Security PIN. Please try again.");
    }
  };

  return (
    <div className={styles.overlay}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {currentRole && onClose && (
          <button className={styles.closeBtn} onClick={onClose} title="Close authorization dialog">
            <CrossIcon size={14} />
          </button>
        )}

        <div className={styles.header}>
          <div className={styles.brandBadge}>BIDDING WARS • ACCESS GATE</div>
          <div className={styles.shieldIconWrap}>
            <ShieldIcon size={25} />
          </div>
          <h2 className={styles.title}>
            {targetRole ? "ENTER SECURITY PIN" : "SELECT AUTHORIZATION"}
          </h2>
          <p className={styles.subtitle}>
            {targetRole
              ? `Verification required to access ${targetRole.toUpperCase()} controls.`
              : "Choose your role to continue. Auctioneer and Manager require a security PIN."}
          </p>
        </div>

        {!targetRole ? (
          <div className={styles.cardsGrid}>
            {/* 1. Auctioneer */}
            <div
              className={`${styles.roleCard} ${currentRole === "auctioneer" ? styles.activeRoleCard : ""}`}
              onClick={() => handleCardClick("auctioneer")}
            >
              <div className={styles.cardLeft}>
                <div className={`${styles.roleIconBadge} ${styles.roleAuctioneer}`}>
                  <GavelIcon size={24} />
                </div>
                <div className={styles.roleInfo}>
                  <div className={styles.roleTitleRow}>
                    <span className={styles.roleName}>AUCTIONEER</span>
                    <span className={`${styles.roleTag} ${styles.tagAuctioneer}`}>Master Control</span>
                  </div>
                  <span className={styles.roleDesc}>
                    Full control over bidding gavel, sell/unsold, RTM, all settings tabs, presets &amp; player pool.
                  </span>
                </div>
              </div>
              <div className={styles.cardRight}>
                <div className={styles.pinRequiredPill}>
                  <LockIcon size={13} />
                  <span>PIN Protected</span>
                </div>
              </div>
            </div>

            {/* 2. Manager */}
            <div
              className={`${styles.roleCard} ${currentRole === "manager" ? styles.activeRoleCard : ""}`}
              onClick={() => handleCardClick("manager")}
            >
              <div className={styles.cardLeft}>
                <div className={`${styles.roleIconBadge} ${styles.roleManager}`}>
                  <SettingsIcon size={24} />
                </div>
                <div className={styles.roleInfo}>
                  <div className={styles.roleTitleRow}>
                    <span className={styles.roleName}>MANAGER</span>
                    <span className={`${styles.roleTag} ${styles.tagManager}`}>General Settings</span>
                  </div>
                  <span className={styles.roleDesc}>
                    View live auction &amp; control &quot;General Settings&quot; (theme, accelerated round, unsold reports &amp; sold edits).
                  </span>
                </div>
              </div>
              <div className={styles.cardRight}>
                <div className={styles.pinRequiredPill}>
                  <LockIcon size={13} />
                  <span>PIN Protected</span>
                </div>
              </div>
            </div>

            {/* 3. Viewer */}
            <div
              className={`${styles.roleCard} ${currentRole === "viewer" ? styles.activeRoleCard : ""}`}
              onClick={() => handleCardClick("viewer")}
            >
              <div className={styles.cardLeft}>
                <div className={`${styles.roleIconBadge} ${styles.roleViewer}`}>
                  <EyeIcon size={24} />
                </div>
                <div className={styles.roleInfo}>
                  <div className={styles.roleTitleRow}>
                    <span className={styles.roleName}>VIEWER</span>
                    <span className={`${styles.roleTag} ${styles.tagViewer}`}>Spectator Mode</span>
                  </div>
                  <span className={styles.roleDesc}>
                    Live spectator view of auction stage. Click franchises on sidebar to inspect squads.
                  </span>
                </div>
              </div>
              <div className={styles.cardRight}>
                <div className={styles.noPinPill}>
                  <CheckIcon size={13} />
                  <span>No PIN Needed</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form className={styles.pinForm} onSubmit={handlePinSubmit}>
            <div className={styles.pinRoleHeader}>
              <div
                className={`${styles.roleIconBadge} ${
                  targetRole === "auctioneer" ? styles.roleAuctioneer : styles.roleManager
                }`}
                style={{ width: 40, height: 40 }}
              >
                {targetRole === "auctioneer" ? <GavelIcon size={20} /> : <SettingsIcon size={20} />}
              </div>
              <span className={styles.pinTitle}>{targetRole.toUpperCase()} AUTHENTICATION</span>
            </div>

            <p className={styles.pinPrompt}>
              Enter the 4-digit security PIN for {targetRole === "auctioneer" ? "Auctioneer" : "Manager"} authorization.
            </p>

            <div className={styles.pinInputWrap}>
              <input
                type="password"
                maxLength={8}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError("");
                }}
                className={styles.pinInput}
                placeholder="••••"
                autoFocus
              />
              {pinError && <div className={styles.pinError}>{pinError}</div>}
            </div>

            <div className={styles.pinActions}>
              <button
                type="button"
                className={styles.pinBackBtn}
                onClick={() => {
                  setTargetRole(null);
                  setPinInput("");
                  setPinError("");
                }}
                style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
              >
                <ArrowLeftIcon size={16} />
                <span>Back</span>
              </button>
              <button type="submit" className={styles.pinSubmitBtn}>
                Authorize &amp; Enter
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
