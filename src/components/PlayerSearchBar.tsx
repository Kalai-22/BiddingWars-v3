"use client";
import React, { useState, useRef, useEffect, useCallback } from "react";
import { AuctionPlayer } from "@/data/players";
import { SearchIcon, CrossIcon, GlobeIcon } from "@/components/Icons";
import styles from "./PlayerSearchBar.module.css";

interface Props {
  auctionPool: AuctionPlayer[];
  onSelect: (playerName: string) => void;
  dropUp?: boolean;
  fullWidth?: boolean;
}

export default function PlayerSearchBar({
  auctionPool,
  onSelect,
  dropUp = false,
  fullWidth = false,
}: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const pendingPlayers = auctionPool.filter((p) => p.status === "pending");

  const filtered = query.trim()
    ? pendingPlayers.filter((p) =>
        p.name.toLowerCase().includes(query.toLowerCase())
      )
    : pendingPlayers;

  const handleSelect = useCallback(
    (name: string) => {
      onSelect(name);
      setQuery("");
      setOpen(false);
    },
    [onSelect]
  );

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div
      className={`${styles.wrapper} ${fullWidth ? styles.wrapperFull : ""}`}
      ref={containerRef}
    >
      <div className={styles.inputRow}>
        <SearchIcon className={styles.icon} size={15} />
        <input
          ref={inputRef}
          className={styles.input}
          type="text"
          placeholder="Jump to player…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
            if (e.key === "Enter" && filtered.length === 1) {
              handleSelect(filtered[0].name);
            }
          }}
        />
        {query && (
          <button
            className={styles.clearBtn}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear"
          >
            <CrossIcon size={13} />
          </button>
        )}
      </div>

      {open && filtered.length > 0 && (
        <ul className={`${styles.dropdown} ${dropUp ? styles.dropdownUp : ""}`}>
          {filtered.slice(0, 12).map((p) => (
            <li
              key={p.name}
              className={styles.item}
              onMouseDown={() => handleSelect(p.name)}
            >
              <span className={styles.playerName}>{p.name}</span>
              <span className={styles.meta}>
                <span className={styles.role}>{p.role}</span>
                {p.overseas && (
                  <GlobeIcon size={12} className={styles.overseasIcon} title="Overseas" />
                )}
              </span>
            </li>
          ))}
          {filtered.length > 12 && (
            <li className={styles.moreHint}>
              +{filtered.length - 12} more — type to narrow
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
