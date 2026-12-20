"use client";
import React, { useState, useMemo } from "react";
import { AuctionPlayer, formatCr } from "@/data/players";
import { CrossIcon, GlobeIcon, SearchIcon, SlidersIcon } from "@/components/Icons";
import styles from "./PlayerFilterModal.module.css";

interface Props {
  isOpen: boolean;
  auctionPool: AuctionPlayer[];
  canPickPlayer: boolean;
  onSelectPlayer: (playerName: string) => void;
  onClose: () => void;
}

export default function PlayerFilterModal({
  isOpen,
  auctionPool,
  canPickPlayer,
  onSelectPlayer,
  onClose,
}: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [cappedFilter, setCappedFilter] = useState<"ALL" | "CAPPED" | "UNCAPPED">("ALL");
  const [overseasFilter, setOverseasFilter] = useState<"ALL" | "INDIAN" | "OVERSEAS">("ALL");
  const [statusFilter, setStatusFilter] = useState<"PENDING" | "UNSOLD" | "ALL">("PENDING");
  const [basePriceFilter, setBasePriceFilter] = useState<string>("ALL");
  const [setFilter, setSetFilter] = useState<string>("ALL");

  const availableRoles = useMemo(() => {
    const roles = new Set<string>();
    auctionPool.forEach((p) => {
      if (p.role) roles.add(p.role);
    });
    return Array.from(roles).sort();
  }, [auctionPool]);

  const availableSets = useMemo(() => {
    const sets = new Set<string>();
    auctionPool.forEach((p) => {
      if (p.set) sets.add(p.set);
    });
    return Array.from(sets);
  }, [auctionPool]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auctionPool.filter((p) => {
      if (statusFilter === "PENDING" && p.status !== "pending") return false;
      if (statusFilter === "UNSOLD" && p.status !== "unsold") return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) {
        return false;
      }
      if (roleFilter !== "ALL" && p.role !== roleFilter) return false;
      if (cappedFilter === "CAPPED" && !p.capped) return false;
      if (cappedFilter === "UNCAPPED" && p.capped) return false;
      if (overseasFilter === "OVERSEAS" && !p.overseas) return false;
      if (overseasFilter === "INDIAN" && p.overseas) return false;
      if (setFilter !== "ALL" && p.set !== setFilter) return false;
      if (basePriceFilter === "200" && p.basePrice !== 200) return false;
      if (basePriceFilter === "150" && p.basePrice !== 150) return false;
      if (basePriceFilter === "100" && p.basePrice !== 100) return false;
      if (basePriceFilter === "UNDER_100" && p.basePrice >= 100) return false;
      return true;
    });
  }, [
    auctionPool,
    searchQuery,
    roleFilter,
    cappedFilter,
    overseasFilter,
    statusFilter,
    basePriceFilter,
    setFilter,
  ]);

  if (!isOpen) return null;

  const handleResetFilters = () => {
    setSearchQuery("");
    setRoleFilter("ALL");
    setCappedFilter("ALL");
    setOverseasFilter("ALL");
    setStatusFilter("PENDING");
    setBasePriceFilter("ALL");
    setSetFilter("ALL");
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <button className={styles.closeBtn} onClick={onClose} title="Close player filter">
          <CrossIcon size={14} />
        </button>

        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerIconBox}>
            <SlidersIcon size={24} />
          </div>
          <div>
            <h2 className={styles.title}>PLAYER POOL EXPLORER &amp; FILTERS</h2>
            <div className={styles.summaryBar}>
              <span>
                Showing <b>{filteredPlayers.length}</b> of <b>{auctionPool.length}</b> pool players
              </span>
              <span>•</span>
              <span>
                Pending: <b>{auctionPool.filter((p) => p.status === "pending").length}</b>
              </span>
              <span>•</span>
              <span>
                Unsold: <b>{auctionPool.filter((p) => p.status === "unsold").length}</b>
              </span>
            </div>
          </div>
        </div>

        {/* Filters Bar */}
        <div className={styles.filtersSection}>
          <div className={styles.searchWrap}>
            <SearchIcon size={15} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search by player name or country..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className={styles.clearSearchBtn}
                onClick={() => setSearchQuery("")}
              >
                <CrossIcon size={12} />
              </button>
            )}
          </div>

          <div className={styles.filtersGrid}>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Player Role</label>
              <select
                className={styles.filterSelect}
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="ALL">All Roles</option>
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Capped Status</label>
              <select
                className={styles.filterSelect}
                value={cappedFilter}
                onChange={(e) => setCappedFilter(e.target.value as "ALL" | "CAPPED" | "UNCAPPED")}
              >
                <option value="ALL">All (Capped &amp; Uncapped)</option>
                <option value="CAPPED">Capped</option>
                <option value="UNCAPPED">Uncapped</option>
              </select>
            </div>

            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Nationality</label>
              <select
                className={styles.filterSelect}
                value={overseasFilter}
                onChange={(e) =>
                  setOverseasFilter(e.target.value as "ALL" | "INDIAN" | "OVERSEAS")
                }
              >
                <option value="ALL">All Players</option>
                <option value="INDIAN">Indian</option>
                <option value="OVERSEAS">Overseas</option>
              </select>
            </div>

            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Auction Status</label>
              <select
                className={styles.filterSelect}
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "PENDING" | "UNSOLD" | "ALL")
                }
              >
                <option value="PENDING">Pending (Available)</option>
                <option value="UNSOLD">Unsold</option>
                <option value="ALL">All Pool Players</option>
              </select>
            </div>

            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Base Price</label>
              <select
                className={styles.filterSelect}
                value={basePriceFilter}
                onChange={(e) => setBasePriceFilter(e.target.value)}
              >
                <option value="ALL">All Base Prices</option>
                <option value="200">₹2.00 Cr</option>
                <option value="150">₹1.50 Cr</option>
                <option value="100">₹1.00 Cr</option>
                <option value="UNDER_100">Under ₹1.00 Cr</option>
              </select>
            </div>

            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Auction Set</label>
              <select
                className={styles.filterSelect}
                value={setFilter}
                onChange={(e) => setSetFilter(e.target.value)}
              >
                <option value="ALL">All Sets</option>
                {availableSets.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={styles.filterActionsRow}>
            <button type="button" className={styles.resetBtn} onClick={handleResetFilters}>
              Reset Filters
            </button>
          </div>
        </div>

        <div className={styles.divider} />

        {/* Results Table */}
        <div className={styles.content}>
          {filteredPlayers.length === 0 ? (
            <div className={styles.empty}>No players match the selected filters.</div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Set</th>
                    <th>Base Price</th>
                    {canPickPlayer && <th style={{ textAlign: "right" }}>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredPlayers.map((p, idx) => (
                    <tr key={p.name}>
                      <td className={styles.idxCol}>{idx + 1}</td>
                      <td className={styles.nameCol}>
                        <div className={styles.playerNameCell}>
                          <span>{p.name}</span>
                          {p.overseas && (
                            <GlobeIcon
                              size={13}
                              className={styles.osTag}
                              title={`Overseas (${p.country})`}
                            />
                          )}
                        </div>
                        <span className={styles.countrySub}>{p.country}</span>
                      </td>
                      <td>
                        <span className={styles.rolePill}>{p.role}</span>
                      </td>
                      <td>
                        <span
                          className={`${styles.capPill} ${
                            p.capped ? styles.capPillCapped : styles.capPillUncapped
                          }`}
                        >
                          {p.capped ? "Capped" : "Uncapped"}
                        </span>
                      </td>
                      <td className={styles.setCol}>{p.set}</td>
                      <td className={styles.priceCol}>{formatCr(p.basePrice)}</td>
                      {canPickPlayer && (
                        <td style={{ textAlign: "right" }}>
                          {p.status === "pending" ? (
                            <button
                              type="button"
                              className={styles.pickBtn}
                              onClick={() => {
                                onSelectPlayer(p.name);
                                onClose();
                              }}
                            >
                              Pick Next
                            </button>
                          ) : (
                            <span className={styles.statusMuted}>
                              {p.status.toUpperCase()}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
