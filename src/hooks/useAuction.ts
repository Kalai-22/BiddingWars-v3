import { PLAYERS, AuctionPlayer, BID_STEPS, sortPlayersBySetOrder, shufflePlayersWithinSet } from "@/data/players";
import { Team, buildTeams, SoldEntry, ALL_TEAMS_TEMPLATE } from "@/data/teams";
import { useCallback, useReducer, useEffect, useState } from "react";

export interface AuctionConfig {
  initialPurseCr: number;
  maxSquad: number;
  minSquad: number;
  maxOverseas: number;
  retentionsEnabled: boolean;
  maxRetentions: number;
  rtmEnabled: boolean;
  maxRtm: number;
  teamCount?: 10 | 12;
}

export type Phase = "setup" | "retention" | "bidding" | "sold-anim" | "unsold-anim" | "finished";

export interface TeamRetentionSelection {
  [teamId: string]: string[]; // array of player names (max 3)
}

export function calculateRetentionCost(retainedPlayers: AuctionPlayer[]): {
  totalCr: number;
  breakdown: { player: AuctionPlayer; costCr: number }[];
} {
  let cappedCount = 0;
  const breakdown = retainedPlayers.map((p) => {
    if (!p.capped) {
      return { player: p, costCr: 4 };
    } else {
      cappedCount++;
      if (cappedCount === 1) return { player: p, costCr: 18 };
      if (cappedCount === 2) return { player: p, costCr: 14 };
      return { player: p, costCr: 11 };
    }
  });
  const totalCr = breakdown.reduce((acc, b) => acc + b.costCr, 0);
  return { totalCr, breakdown };
}

export interface SoldHistoryItem {
  playerName: string;
  teamId: string;
  amount: number; // Lakhs
}

export interface AuctionState {
  config: AuctionConfig;
  phase: Phase;
  allPlayers: AuctionPlayer[];
  auctionPool: AuctionPlayer[];
  currentIdx: number;
  currentBid: number; // Lakhs
  leadingTeam: string | null;
  teams: Team[];
  lastSoldPlayer: AuctionPlayer | null;
  lastSoldTeam: Team | null;
  retentions: TeamRetentionSelection;
  soldHistory?: SoldHistoryItem[];
  isLiveStarted?: boolean;
  isSetShuffled?: boolean;
}

type Action =
  | { type: "START_SETUP"; config: AuctionConfig }
  | { type: "LAUNCH_AUCTION" }
  | { type: "CONFIRM_RETENTIONS"; retentions: TeamRetentionSelection; updatedPlayers?: AuctionPlayer[] }
  | { type: "RAISE_BID"; teamId: string; amount: number; isAbsolute?: boolean }
  | { type: "SELL"; isRtm?: boolean }
  | { type: "UNSOLD" }
  | { type: "NEXT" }
  | { type: "FINISH" }
  | { type: "RESET"; preserveSettings?: boolean }
  | { type: "LOAD"; state: AuctionState }
  | { type: "JUMP_TO_PLAYER"; playerName: string }
  | { type: "UNDO_SELL" }
  | { type: "ADD_PLAYER"; player: AuctionPlayer }
  | { type: "REMOVE_PLAYER"; playerName: string }
  | { type: "LOAD_PRESET_POOL"; players: AuctionPlayer[] }
  | { type: "UPDATE_CONFIG"; config: AuctionConfig }
  | { type: "START_ACCELERATED_ROUND" }
  | {
      type: "EDIT_SOLD_PLAYER";
      playerName: string;
      newTeamId: string;
      newAmountLakhs: number;
      newType: "AUCTION" | "RTM" | "RETAINED";
    }
  | {
      type: "RETAIN_PLAYER";
      playerName: string;
      teamId: string;
      amountLakhs: number;
    }
  | {
      type: "BULK_RETAIN_PLAYERS";
      entries: { playerName: string; teamId: string; amountLakhs: number }[];
    }
  | {
      type: "UPDATE_PLAYER";
      originalName: string;
      player: AuctionPlayer;
    };

export const DEFAULT_CONFIG: AuctionConfig = {
  initialPurseCr: 125,
  maxSquad: 25,
  minSquad: 18,
  maxOverseas: 8,
  retentionsEnabled: true,
  maxRetentions: 3,
  rtmEnabled: true,
  maxRtm: 2,
  teamCount: 10,
};

/**
 * Calculates a team's total allowed RTM cards.
 * If RTM is disabled -> 0
 * If RTM is enabled:
 * - baseRtm is added (e.g. 0 for "0 RTM", or N for "N RTM")
 * - Plus unused retentions from that team (maxRetentions - retainedCount)
 */
export function getTeamMaxRtm(team: Team, config: AuctionConfig): number {
  if (!config || !config.rtmEnabled) return 0;
  const baseRtm = Math.max(0, config.maxRtm || 0);
  let unusedRetentions = 0;
  if (config.retentionsEnabled) {
    const retainedCount = (team.squad || []).filter((s) => s.isRetained).length;
    const maxRet = config.maxRetentions || 0;
    unusedRetentions = Math.max(0, maxRet - retainedCount);
  }
  return baseRtm + unusedRetentions;
}

// Default initial retentions: empty by default so all 269 players enter live auction
export const DEFAULT_RETENTIONS: TeamRetentionSelection = {};

export function initAuctionData(
  config: AuctionConfig = DEFAULT_CONFIG,
  customRetentions?: TeamRetentionSelection
) {
  const baseTeams = buildTeams(config.initialPurseCr, config.teamCount ?? 10);
  const retMap = customRetentions || {};

  if (!config.retentionsEnabled) {
    const all = PLAYERS.map((p) => ({
      ...p,
      status: "pending" as const,
      soldTo: undefined,
      soldFor: undefined,
    }));
    return {
      teams: baseTeams,
      allPlayers: all,
      auctionPool: all,
      retentions: {},
    };
  }

  // Filter retentions to maxRetentions limit
  const cappedRetMap: TeamRetentionSelection = {};
  for (const [tId, names] of Object.entries(retMap)) {
    cappedRetMap[tId] = names.slice(0, config.maxRetentions);
  }

  const retainedNames = new Set(Object.values(cappedRetMap).flat());
  const retentionPriceMap = new Map<string, number>();

  const updatedTeams = baseTeams.map((team) => {
    const teamRetainedNames = cappedRetMap[team.id] || [];
    const retainedList = PLAYERS.filter((p) => teamRetainedNames.includes(p.name));
    const { totalCr, breakdown } = calculateRetentionCost(retainedList);
    const deductionLakhs = totalCr * 100;

    breakdown.forEach((b) => {
      retentionPriceMap.set(b.player.name, b.costCr * 100);
    });

    const retainedSquadEntries: SoldEntry[] = breakdown.map((b) => ({
      playerName: b.player.name,
      amount: b.costCr * 100,
      role: b.player.role,
      overseas: b.player.overseas,
      isRetained: true,
    }));

    const overseasCount = retainedList.filter((p) => p.overseas).length;

    return {
      ...team,
      purse: Math.max(0, team.initialPurse - deductionLakhs),
      squad: retainedSquadEntries,
      overseas: overseasCount,
      rtmUsed: 0,
    };
  });

  const updatedAll = PLAYERS.map((player) => {
    if (retainedNames.has(player.name)) {
      const teamId = Object.keys(cappedRetMap).find((tId) => (cappedRetMap[tId] || []).includes(player.name));
      return {
        ...player,
        status: "retained" as const,
        soldTo: teamId,
        soldFor: retentionPriceMap.get(player.name) || 400,
      };
    }
    return {
      ...player,
      status: "pending" as const,
    };
  });

  const pool = updatedAll.filter((p) => p.status !== "retained");

  return {
    teams: updatedTeams,
    allPlayers: updatedAll,
    auctionPool: pool,
    retentions: cappedRetMap,
  };
}

export function createInitialState(): AuctionState {
  const init = initAuctionData(DEFAULT_CONFIG);
  return {
    config: DEFAULT_CONFIG,
    phase: "bidding",
    allPlayers: init.allPlayers,
    auctionPool: init.auctionPool,
    currentIdx: 0,
    currentBid: init.auctionPool[0]?.basePrice ?? 20,
    leadingTeam: null,
    teams: init.teams,
    lastSoldPlayer: null,
    lastSoldTeam: null,
    retentions: init.retentions,
    soldHistory: [],
    isLiveStarted: false,
    isSetShuffled: false,
  };
}

function reducer(state: AuctionState, action: Action): AuctionState {
  switch (action.type) {
    case "LOAD": {
      const loaded = action.state;
      // Gather all sold players from allPlayers
      const soldFromAll = (loaded.allPlayers || [])
        .filter((p) => p.status === "sold" && p.soldTo)
        .map((p) => ({
          playerName: p.name,
          teamId: p.soldTo!,
          amount: p.soldFor || 0,
        }));

      // Preserve existing soldHistory order, and merge in any previously sold players from allPlayers
      const existingNames = new Set((loaded.soldHistory || []).map((h) => h.playerName));
      const missingSold = soldFromAll.filter((p) => !existingNames.has(p.playerName));
      const mergedHistory = [...missingSold, ...(loaded.soldHistory || [])];

      const isIndianCountry = (c?: string) => {
        const v = (c || "").trim().toLowerCase();
        return v === "india" || v === "indian" || v === "ind";
      };

      const healedAllPlayers = (loaded.allPlayers || []).map((p) =>
        isIndianCountry(p.country) && p.overseas ? { ...p, overseas: false } : p
      );
      const healedByName = new Map(healedAllPlayers.map((p) => [p.name, p]));

      const templateMap = new Map(ALL_TEAMS_TEMPLATE.map((t) => [t.id, t]));
      const syncedTeams = (loaded.teams || []).map((t) => {
        const tmpl = templateMap.get(t.id);
        const healedSquad = (t.squad || []).map((s) => {
          const hp = healedByName.get(s.playerName);
          return hp ? { ...s, overseas: hp.overseas } : s;
        });
        return {
          ...t,
          color: tmpl ? tmpl.color : t.color,
          name: tmpl ? tmpl.name : t.name,
          squad: healedSquad,
          overseas: healedSquad.filter((s) => s.overseas).length,
        };
      });

      let syncedPool = (loaded.auctionPool || []).map((p) =>
        isIndianCountry(p.country) && p.overseas ? { ...p, overseas: false } : p
      );
      let syncedBid = loaded.currentBid;
      if (!loaded.isSetShuffled && syncedPool.length > 0) {
        const hasSalesOrProgress =
          (loaded.currentIdx ?? 0) > 0 ||
          syncedPool.some((p) => p.status === "sold" || p.status === "unsold");
        if (!hasSalesOrProgress) {
          syncedPool = shufflePlayersWithinSet(syncedPool);
          syncedBid = syncedPool[0]?.basePrice ?? syncedBid;
        } else {
          const idx = Math.min(loaded.currentIdx ?? 0, syncedPool.length - 1);
          const prefix = syncedPool.slice(0, idx + 1);
          const rest = shufflePlayersWithinSet(syncedPool.slice(idx + 1));
          syncedPool = [...prefix, ...rest];
        }
      }

      return {
        ...loaded,
        allPlayers: healedAllPlayers,
        teams: syncedTeams,
        auctionPool: syncedPool,
        currentBid: syncedBid,
        soldHistory: mergedHistory,
        isSetShuffled: true,
      };
    }

    case "LAUNCH_AUCTION": {
      if (!state.isSetShuffled && state.auctionPool.length > 0) {
        const hasSalesOrProgress =
          state.currentIdx > 0 ||
          state.auctionPool.some((p) => p.status === "sold" || p.status === "unsold");
        const shuffledPool = hasSalesOrProgress
          ? [
              ...state.auctionPool.slice(0, state.currentIdx + 1),
              ...shufflePlayersWithinSet(state.auctionPool.slice(state.currentIdx + 1)),
            ]
          : shufflePlayersWithinSet(state.auctionPool);
        return {
          ...state,
          isLiveStarted: true,
          isSetShuffled: true,
          auctionPool: shuffledPool,
          currentBid: !hasSalesOrProgress
            ? shuffledPool[0]?.basePrice ?? state.currentBid
            : state.currentBid,
        };
      }
      return {
        ...state,
        isLiveStarted: true,
      };
    }

    case "START_SETUP":
      return {
        ...state,
        config: action.config,
        teams: buildTeams(action.config.initialPurseCr, action.config.teamCount ?? 10),
        phase: "retention",
      };

    case "CONFIRM_RETENTIONS": {
      const retMap = action.retentions;
      const retainedPlayerNames = new Set(Object.values(retMap).flat());
      const playerSource = action.updatedPlayers || state.allPlayers;

      // Update teams with retained players and purse deductions
      const updatedTeams = state.teams.map((team) => {
        const teamRetainedNames = retMap[team.id] || [];
        const retainedList = playerSource.filter((p) => teamRetainedNames.includes(p.name));
        const { totalCr, breakdown } = calculateRetentionCost(retainedList);
        const deductionLakhs = totalCr * 100;

        const retainedSquadEntries: SoldEntry[] = breakdown.map((b) => ({
          playerName: b.player.name,
          amount: b.costCr * 100,
          role: b.player.role,
          overseas: b.player.overseas,
        }));

        const overseasCount = retainedList.filter((p) => p.overseas).length;

        return {
          ...team,
          purse: Math.max(0, team.initialPurse - deductionLakhs),
          squad: retainedSquadEntries,
          overseas: overseasCount,
        };
      });

      // Mark retained players in allPlayers
      const updatedAllPlayers = playerSource.map((player) => {
        if (retainedPlayerNames.has(player.name)) {
          const teamId = Object.keys(retMap).find((tId) => (retMap[tId] || []).includes(player.name));
          return {
            ...player,
            status: "retained" as const,
            soldTo: teamId,
          };
        }
        return {
          ...player,
          status: "pending" as const,
        };
      });

      // Filter out retained players so they cannot be in the auction pool
      const pool = shufflePlayersWithinSet(
        updatedAllPlayers.filter((p) => p.status !== "retained")
      );

      return {
        ...state,
        phase: "bidding",
        retentions: retMap,
        teams: updatedTeams,
        allPlayers: updatedAllPlayers,
        auctionPool: pool,
        currentIdx: 0,
        currentBid: pool[0]?.basePrice ?? 20,
        leadingTeam: null,
        soldHistory: state.soldHistory || [],
      };
    }

    case "RAISE_BID": {
      if (state.phase !== "bidding") return state;
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team) return state;
      const newBid = action.isAbsolute ? action.amount : state.currentBid + action.amount;
      if (newBid > team.purse) return state;
      return { ...state, currentBid: newBid, leadingTeam: action.teamId };
    }

    case "SELL": {
      if (state.phase !== "bidding" || !state.leadingTeam) return state;
      const player = state.auctionPool[state.currentIdx];
      if (!player) return state;

      const isRtm = !!action.isRtm;

      const updatedPlayer: AuctionPlayer = {
        ...player,
        status: "sold",
        soldTo: state.leadingTeam,
        soldFor: state.currentBid,
        isRtm: isRtm,
      };

      const soldTeamSnapshot = state.teams.find((t) => t.id === state.leadingTeam)!;
      const entry: SoldEntry = {
        playerName: player.name,
        amount: state.currentBid,
        role: player.role,
        overseas: player.overseas,
        isRtm: isRtm,
      };

      const updatedTeams = state.teams.map((t) => {
        if (t.id !== state.leadingTeam) return t;
        return {
          ...t,
          purse: t.purse - state.currentBid,
          squad: [...t.squad, entry],
          overseas: t.overseas + (player.overseas ? 1 : 0),
          rtmUsed: (t.rtmUsed || 0) + (isRtm ? 1 : 0),
        };
      });

      const updatedPool = state.auctionPool.map((p, i) => (i === state.currentIdx ? updatedPlayer : p));
      const updatedAll = state.allPlayers.map((p) => (p.name === player.name ? updatedPlayer : p));

      const historyItem: SoldHistoryItem = {
        playerName: player.name,
        teamId: state.leadingTeam,
        amount: state.currentBid,
      };

      return {
        ...state,
        phase: "sold-anim",
        auctionPool: updatedPool,
        allPlayers: updatedAll,
        teams: updatedTeams,
        lastSoldPlayer: updatedPlayer,
        lastSoldTeam: { ...soldTeamSnapshot },
        soldHistory: [...(state.soldHistory || []), historyItem],
      };
    }

    case "UNSOLD": {
      if (state.phase !== "bidding") return state;
      const player = state.auctionPool[state.currentIdx];
      if (!player) return state;

      const updatedPlayer: AuctionPlayer = { ...player, status: "unsold" };
      const updatedPool = state.auctionPool.map((p, i) => (i === state.currentIdx ? updatedPlayer : p));
      const updatedAll = state.allPlayers.map((p) => (p.name === player.name ? updatedPlayer : p));

      return {
        ...state,
        phase: "unsold-anim",
        auctionPool: updatedPool,
        allPlayers: updatedAll,
        lastSoldPlayer: updatedPlayer,
        lastSoldTeam: null,
      };
    }

    case "NEXT": {
      let next = state.currentIdx + 1;
      while (next < state.auctionPool.length && state.auctionPool[next].status !== "pending") {
        next++;
      }
      if (next >= state.auctionPool.length) return { ...state, phase: "finished" };
      return {
        ...state,
        phase: "bidding",
        currentIdx: next,
        currentBid: state.auctionPool[next].basePrice,
        leadingTeam: null,
      };
    }

    case "JUMP_TO_PLAYER": {
      if (state.phase !== "bidding") return state;
      const idx = state.auctionPool.findIndex(
        (p) => p.name === action.playerName && p.status === "pending"
      );
      if (idx === -1) return state;
      return {
        ...state,
        currentIdx: idx,
        currentBid: state.auctionPool[idx].basePrice,
        leadingTeam: null,
      };
    }

    case "UNDO_SELL": {
      // Only valid when we have a sold-player snapshot to revert
      if (!state.lastSoldPlayer || !state.lastSoldTeam) return state;
      const player = state.lastSoldPlayer;
      const teamSnapshot = state.lastSoldTeam; // team state BEFORE the sale

      // Revert player back to pending
      const revertedPlayer: AuctionPlayer = {
        ...player,
        status: "pending",
        soldTo: undefined,
        soldFor: undefined,
      };

      const updatedPool = state.auctionPool.map((p) =>
        p.name === player.name ? revertedPlayer : p
      );
      const updatedAll = state.allPlayers.map((p) =>
        p.name === player.name ? revertedPlayer : p
      );

      // Restore team to its pre-sale snapshot
      const updatedTeams = state.teams.map((t) =>
        t.id === teamSnapshot.id ? teamSnapshot : t
      );

      // Jump back to that player's slot
      const playerIdx = updatedPool.findIndex((p) => p.name === player.name);

      return {
        ...state,
        phase: "bidding",
        auctionPool: updatedPool,
        allPlayers: updatedAll,
        teams: updatedTeams,
        currentIdx: playerIdx !== -1 ? playerIdx : state.currentIdx,
        currentBid: revertedPlayer.basePrice,
        leadingTeam: null,
        lastSoldPlayer: null,
        lastSoldTeam: null,
        soldHistory: (state.soldHistory || []).filter((h) => h.playerName !== player.name),
      };
    }

    case "ADD_PLAYER": {
      const newPlayer: AuctionPlayer = {
        ...action.player,
        status: "pending",
      };
      const updatedAll = sortPlayersBySetOrder([...state.allPlayers, newPlayer]);
      const updatedPool = sortPlayersBySetOrder([...state.auctionPool, newPlayer]);

      // Preserve currently active lot index
      const activeName = state.auctionPool[state.currentIdx]?.name;
      const newIdx = activeName ? updatedPool.findIndex((p) => p.name === activeName) : state.currentIdx;

      return {
        ...state,
        allPlayers: updatedAll,
        auctionPool: updatedPool,
        currentIdx: newIdx >= 0 ? newIdx : state.currentIdx,
      };
    }

    case "REMOVE_PLAYER": {
      const name = action.playerName;
      const updatedAll = state.allPlayers.filter((p) => p.name !== name);
      const updatedPool = state.auctionPool.filter((p) => p.name !== name);
      const newIdx = Math.min(state.currentIdx, Math.max(0, updatedPool.length - 1));
      return {
        ...state,
        allPlayers: updatedAll,
        auctionPool: updatedPool,
        currentIdx: newIdx,
        currentBid: updatedPool[newIdx]?.basePrice ?? 20,
        soldHistory: (state.soldHistory || []).filter((h) => h.playerName !== name),
      };
    }

    case "LOAD_PRESET_POOL": {
      const incoming = action.players;
      const retMap = state.retentions || {};
      const retainedPlayerNames = new Set(Object.values(retMap).flat());

      const updatedAll = incoming.map((p) => {
        if (retainedPlayerNames.has(p.name)) {
          const teamId = Object.keys(retMap).find((tId) => (retMap[tId] || []).includes(p.name));
          return {
            ...p,
            status: "retained" as const,
            soldTo: teamId,
          };
        }
        return {
          ...p,
          status: "pending" as const,
        };
      });

      const pool = updatedAll.filter((p) => p.status !== "retained");

      return {
        ...state,
        allPlayers: updatedAll,
        auctionPool: pool,
        currentIdx: 0,
        currentBid: pool[0]?.basePrice ?? 20,
        leadingTeam: null,
      };
    }

    case "UPDATE_CONFIG": {
      const newConfig = action.config;
      const targetTeamCount = newConfig.teamCount ?? 10;
      const targetBaseTeams = buildTeams(newConfig.initialPurseCr, targetTeamCount);
      const targetTeamIds = new Set(targetBaseTeams.map((t) => t.id));
      const existingTeamMap = new Map(state.teams.map((t) => [t.id, t]));

      // Handle retentions enable/disable toggle & team count changes
      let updatedAllPlayers = state.allPlayers;
      let updatedRetMap = state.retentions;
      let updatedTeams: Team[];

      // If switching down from 12 to 10 teams, release any players assigned to removed teams
      const removedTeamIds = state.teams
        .filter((t) => !targetTeamIds.has(t.id))
        .map((t) => t.id);
      if (removedTeamIds.length > 0) {
        const removedSet = new Set(removedTeamIds);
        updatedAllPlayers = updatedAllPlayers.map((p) =>
          p.soldTo && removedSet.has(p.soldTo)
            ? { ...p, status: "pending" as const, soldTo: undefined, soldFor: undefined }
            : p
        );
        const cleanedRetMap: TeamRetentionSelection = {};
        for (const [tId, names] of Object.entries(updatedRetMap || {})) {
          if (!removedSet.has(tId)) cleanedRetMap[tId] = names;
        }
        updatedRetMap = cleanedRetMap;
      }

      if (!newConfig.retentionsEnabled && state.config.retentionsEnabled) {
        // Retentions were disabled: release retained players back to pending and refund their cost
        updatedAllPlayers = updatedAllPlayers.map((p) =>
          p.status === "retained"
            ? { ...p, status: "pending" as const, soldTo: undefined, soldFor: undefined }
            : p
        );
        updatedRetMap = {};
        updatedTeams = targetBaseTeams.map((baseTeam) => {
          const t = existingTeamMap.get(baseTeam.id);
          if (!t) return baseTeam;
          // Remove retention entries from squad
          const nonRetentionSquad = t.squad.filter(
            (s) => !Object.values(state.retentions).flat().includes(s.playerName)
          );
          const nonRetentionSpent = nonRetentionSquad.reduce((acc, s) => acc + s.amount, 0);
          const newInitial = newConfig.initialPurseCr * 100;
          return {
            ...t,
            name: baseTeam.name,
            color: baseTeam.color,
            initialPurse: newInitial,
            purse: Math.max(0, newInitial - nonRetentionSpent),
            squad: nonRetentionSquad,
            overseas: nonRetentionSquad.filter((s) => s.overseas).length,
          };
        });
      } else if (newConfig.retentionsEnabled && !state.config.retentionsEnabled) {
        // Retentions were enabled from disabled: maintain current user retentions (no automatic stars)
        updatedRetMap = updatedRetMap || {};
        updatedTeams = targetBaseTeams.map((baseTeam) => {
          const t = existingTeamMap.get(baseTeam.id);
          if (!t) return baseTeam;
          const newInitial = newConfig.initialPurseCr * 100;
          const currentSpent = t.initialPurse - t.purse;
          return {
            ...t,
            name: baseTeam.name,
            color: baseTeam.color,
            initialPurse: newInitial,
            purse: Math.max(0, newInitial - currentSpent),
          };
        });
      } else {
        // Just purse, squad limits, or team count changed
        updatedTeams = targetBaseTeams.map((baseTeam) => {
          const t = existingTeamMap.get(baseTeam.id);
          if (!t) return baseTeam;
          const newInitial = newConfig.initialPurseCr * 100;
          const currentSpent = t.initialPurse - t.purse;
          return {
            ...t,
            name: baseTeam.name,
            color: baseTeam.color,
            initialPurse: newInitial,
            purse: Math.max(0, newInitial - currentSpent),
          };
        });
      }

      const pool = shufflePlayersWithinSet(
        updatedAllPlayers.filter((p) => p.status !== "retained")
      );

      return {
        ...state,
        config: newConfig,
        retentions: updatedRetMap,
        allPlayers: updatedAllPlayers,
        auctionPool: pool,
        teams: updatedTeams,
      };
    }

    case "START_ACCELERATED_ROUND": {
      const unsoldPlayers = state.allPlayers.filter((p) => p.status === "unsold");
      if (unsoldPlayers.length === 0) return state;

      const resetUnsold = shufflePlayersWithinSet(
        unsoldPlayers.map((p) => ({
          ...p,
          status: "pending" as const,
          set: "SET: ACCELERATED ROUND",
          soldTo: undefined,
          soldFor: undefined,
        }))
      );

      const resetNames = new Set(resetUnsold.map((p) => p.name));
      const updatedAll = state.allPlayers.map((p) => {
        if (resetNames.has(p.name)) {
          return resetUnsold.find((u) => u.name === p.name)!;
        }
        return p;
      });

      return {
        ...state,
        phase: "bidding",
        allPlayers: updatedAll,
        auctionPool: resetUnsold,
        currentIdx: 0,
        currentBid: resetUnsold[0]?.basePrice ?? 20,
        leadingTeam: null,
        lastSoldPlayer: null,
        lastSoldTeam: null,
      };
    }

    case "EDIT_SOLD_PLAYER": {
      const { playerName, newTeamId, newAmountLakhs, newType } = action;
      const player = state.allPlayers.find((p) => p.name === playerName);
      if (!player) return state;

      const oldTeamId = player.soldTo;
      const oldAmount = player.soldFor || 0;
      const oldIsRtm = !!player.isRtm;
      const oldIsRetained = player.status === "retained";

      const newIsRtm = newType === "RTM";
      const newIsRetained = newType === "RETAINED";
      const newStatus = newIsRetained ? ("retained" as const) : ("sold" as const);

      // Update retentions map
      let updatedRetMap = { ...state.retentions };
      if (oldIsRetained && oldTeamId) {
        updatedRetMap[oldTeamId] = (updatedRetMap[oldTeamId] || []).filter((n) => n !== playerName);
      }
      if (newIsRetained) {
        if (!updatedRetMap[newTeamId]) updatedRetMap[newTeamId] = [];
        if (!updatedRetMap[newTeamId].includes(playerName)) {
          updatedRetMap[newTeamId] = [...updatedRetMap[newTeamId], playerName];
        }
      }

      // Update teams accurately
      const updatedTeams = state.teams.map((t) => {
        let teamRtmUsed = t.rtmUsed || 0;
        if (oldIsRtm && t.id === oldTeamId) {
          teamRtmUsed = Math.max(0, teamRtmUsed - 1);
        }
        if (newIsRtm && t.id === newTeamId) {
          teamRtmUsed = teamRtmUsed + 1;
        }

        if (oldTeamId === newTeamId && t.id === newTeamId) {
          // Same team, update amount and entry
          const diff = oldAmount - newAmountLakhs;
          const updatedSquad = t.squad.map((s) =>
            s.playerName === playerName
              ? {
                  ...s,
                  amount: newAmountLakhs,
                  isRtm: newIsRtm,
                  isRetained: newIsRetained,
                }
              : s
          );
          return {
            ...t,
            purse: t.purse + diff,
            squad: updatedSquad,
            rtmUsed: teamRtmUsed,
          };
        }

        if (t.id === oldTeamId) {
          // Refund old team and remove squad entry
          const updatedSquad = t.squad.filter((s) => s.playerName !== playerName);
          return {
            ...t,
            purse: t.purse + oldAmount,
            squad: updatedSquad,
            overseas: Math.max(0, t.overseas - (player.overseas ? 1 : 0)),
            rtmUsed: teamRtmUsed,
          };
        }

        if (t.id === newTeamId) {
          // Charge new team and add squad entry
          const newEntry: SoldEntry = {
            playerName: player.name,
            amount: newAmountLakhs,
            role: player.role,
            overseas: player.overseas,
            isRtm: newIsRtm,
            isRetained: newIsRetained,
          };
          return {
            ...t,
            purse: t.purse - newAmountLakhs,
            squad: [...t.squad, newEntry],
            overseas: t.overseas + (player.overseas ? 1 : 0),
            rtmUsed: teamRtmUsed,
          };
        }

        return {
          ...t,
          rtmUsed: teamRtmUsed,
        };
      });

      const updatedPlayer: AuctionPlayer = {
        ...player,
        status: newStatus,
        soldTo: newTeamId,
        soldFor: newAmountLakhs,
        isRtm: newIsRtm,
      };

      const updatedAll = state.allPlayers.map((p) => (p.name === playerName ? updatedPlayer : p));
      let updatedPool = state.auctionPool;
      if (newIsRetained) {
        updatedPool = state.auctionPool.filter((p) => p.name !== playerName);
      } else {
        const inPool = state.auctionPool.some((p) => p.name === playerName);
        if (inPool) {
          updatedPool = state.auctionPool.map((p) => (p.name === playerName ? updatedPlayer : p));
        } else {
          updatedPool = [...state.auctionPool, updatedPlayer];
        }
      }

      // Update soldHistory
      const updatedHistory = (state.soldHistory || []).map((h) =>
        h.playerName === playerName
          ? { ...h, teamId: newTeamId, amount: newAmountLakhs }
          : h
      );

      return {
        ...state,
        allPlayers: updatedAll,
        auctionPool: updatedPool,
        teams: updatedTeams,
        retentions: updatedRetMap,
        soldHistory: updatedHistory,
      };
    }

    case "RETAIN_PLAYER": {
      const { playerName, teamId, amountLakhs } = action;
      const player = state.allPlayers.find((p) => p.name === playerName);
      if (!player) return state;

      const updatedPlayer: AuctionPlayer = {
        ...player,
        status: "retained",
        soldTo: teamId,
        soldFor: amountLakhs,
        isRtm: false,
      };

      const updatedAll = state.allPlayers.map((p) => (p.name === playerName ? updatedPlayer : p));
      const updatedPool = state.auctionPool.filter((p) => p.name !== playerName);

      // Update retentions map
      const currentTeamRet = state.retentions[teamId] || [];
      const updatedRetMap = {
        ...state.retentions,
        [teamId]: [...currentTeamRet.filter((n) => n !== playerName), playerName],
      };

      // Update teams
      const updatedTeams = state.teams.map((t) => {
        if (t.id !== teamId) return t;
        const newEntry: SoldEntry = {
          playerName: player.name,
          amount: amountLakhs,
          role: player.role,
          overseas: player.overseas,
          isRetained: true,
        };
        return {
          ...t,
          purse: Math.max(0, t.purse - amountLakhs),
          squad: [...t.squad, newEntry],
          overseas: t.overseas + (player.overseas ? 1 : 0),
        };
      });

      return {
        ...state,
        allPlayers: updatedAll,
        auctionPool: updatedPool,
        teams: updatedTeams,
        retentions: updatedRetMap,
        soldHistory: (state.soldHistory || []).filter((h) => h.playerName !== playerName),
      };
    }

    case "BULK_RETAIN_PLAYERS": {
      const { entries } = action;
      if (!entries.length) return state;

      // Helper to normalize player names for smart matching (e.g. "R. Sai Kishore" <-> "Sai Kishore", "Gurnoor Brar" <-> "Gurnoor Singh Brar")
      const findMatchingPlayer = (rawName: string): AuctionPlayer | undefined => {
        const lower = rawName.trim().toLowerCase();
        const exact = state.allPlayers.find((p) => p.name.trim().toLowerCase() === lower);
        if (exact) return exact;

        const cleanTokens = (s: string) =>
          s
            .toLowerCase()
            .replace(/\./g, " ")
            .split(/\s+/)
            .filter((t) => t.length > 1); // ignore single-letter initials like "r"

        const targetTokens = cleanTokens(rawName);
        if (targetTokens.length === 0) return undefined;

        const tokenMatches = state.allPlayers.filter((p) => {
          const pTokens = cleanTokens(p.name);
          if (pTokens.length === 0) return false;
          const allTargetInP = targetTokens.every((t) => pTokens.includes(t));
          const allPInTarget = pTokens.every((t) => targetTokens.includes(t));
          return allTargetInP || allPInTarget;
        });

        return tokenMatches.length === 1 ? tokenMatches[0] : undefined;
      };

      const retainedNamesSet = new Set<string>();
      const updatedRetMap: TeamRetentionSelection = { ...state.retentions };
      const teamAdditions = new Map<string, { entry: SoldEntry; amountLakhs: number; isOverseas: boolean }[]>();
      const playerRetentionMap = new Map<string, { teamId: string; amountLakhs: number }>();
      const newCustomRetainedPlayers: AuctionPlayer[] = [];

      for (const entry of entries) {
        const matchedPlayer = findMatchingPlayer(entry.playerName);
        const canonicalName = matchedPlayer ? matchedPlayer.name : entry.playerName.trim();

        // Skip if already retained or sold in current state, or already processed in this batch
        if (retainedNamesSet.has(canonicalName)) continue;
        if (matchedPlayer && (matchedPlayer.status === "sold" || matchedPlayer.status === "retained")) {
          continue;
        }

        // Respect maxRetentions limit if retentions are enabled (using updatedRetMap alone, no double-counting)
        const currentTeamRet = updatedRetMap[entry.teamId] || [];
        if (
          state.config.retentionsEnabled &&
          state.config.maxRetentions > 0 &&
          currentTeamRet.length >= state.config.maxRetentions
        ) {
          continue;
        }

        retainedNamesSet.add(canonicalName);
        updatedRetMap[entry.teamId] = [
          ...currentTeamRet.filter((n) => n !== canonicalName),
          canonicalName,
        ];

        const role = matchedPlayer?.role || "AR";
        const overseas = matchedPlayer?.overseas ?? false;

        const soldEntry: SoldEntry = {
          playerName: canonicalName,
          amount: entry.amountLakhs,
          role,
          overseas,
          isRetained: true,
        };

        const pendingAddsForTeam = teamAdditions.get(entry.teamId) || [];
        pendingAddsForTeam.push({
          entry: soldEntry,
          amountLakhs: entry.amountLakhs,
          isOverseas: overseas,
        });
        teamAdditions.set(entry.teamId, pendingAddsForTeam);

        if (matchedPlayer) {
          playerRetentionMap.set(matchedPlayer.name, {
            teamId: entry.teamId,
            amountLakhs: entry.amountLakhs,
          });
        } else {
          // Player not in current pool -> add as new retained player so any retained list works
          newCustomRetainedPlayers.push({
            name: canonicalName,
            originalTeam: entry.teamId,
            role: "AR",
            country: "India",
            flag: "",
            overseas: false,
            capped: true,
            basePrice: Math.min(200, entry.amountLakhs),
            set: "RETAINED PLAYERS",
            status: "retained",
            soldTo: entry.teamId,
            soldFor: entry.amountLakhs,
            isRtm: false,
            imageFile: null,
          });
        }
      }

      const updatedAllExisting = state.allPlayers.map((p) => {
        const ret = playerRetentionMap.get(p.name);
        if (!ret) return p;
        return {
          ...p,
          status: "retained" as const,
          soldTo: ret.teamId,
          soldFor: ret.amountLakhs,
          isRtm: false,
        };
      });

      const updatedAll = [...updatedAllExisting, ...newCustomRetainedPlayers];
      const updatedPool = state.auctionPool.filter((p) => !retainedNamesSet.has(p.name));
      const newIdx = Math.min(state.currentIdx, Math.max(0, updatedPool.length - 1));

      const updatedTeams = state.teams.map((t) => {
        const adds = teamAdditions.get(t.id);
        if (!adds || adds.length === 0) return t;
        const totalCost = adds.reduce((acc, a) => acc + a.amountLakhs, 0);
        const addedOverseas = adds.filter((a) => a.isOverseas).length;
        return {
          ...t,
          purse: Math.max(0, t.purse - totalCost),
          squad: [...t.squad, ...adds.map((a) => a.entry)],
          overseas: t.overseas + addedOverseas,
        };
      });

      return {
        ...state,
        allPlayers: updatedAll,
        auctionPool: updatedPool,
        currentIdx: newIdx,
        currentBid: updatedPool[newIdx]?.basePrice ?? 20,
        teams: updatedTeams,
        retentions: updatedRetMap,
        soldHistory: (state.soldHistory || []).filter((h) => !retainedNamesSet.has(h.playerName)),
      };
    }

    case "UPDATE_PLAYER": {
      const { originalName, player: updated } = action;

      // Update in allPlayers and re-sort by grouped set order
      const updatedAllRaw = state.allPlayers.map((p) =>
        p.name === originalName ? { ...p, ...updated } : p
      );
      const updatedPoolRaw = state.auctionPool.map((p) =>
        p.name === originalName ? { ...p, ...updated } : p
      );

      const updatedAll = sortPlayersBySetOrder(updatedAllRaw);
      const updatedPool = sortPlayersBySetOrder(updatedPoolRaw);

      // Preserve currently active lot index
      const activeName =
        originalName === state.auctionPool[state.currentIdx]?.name
          ? updated.name
          : state.auctionPool[state.currentIdx]?.name;
      const newIdx = activeName
        ? updatedPool.findIndex((p) => p.name === activeName)
        : state.currentIdx;

      // If active lot is this player and no bid yet, update base price
      let currentBid = state.currentBid;
      if (
        state.auctionPool[state.currentIdx]?.name === originalName &&
        state.leadingTeam === null
      ) {
        currentBid = updated.basePrice;
      }

      // If player is in any team squad, update details
      const updatedTeams = state.teams.map((t) => {
        const hasPlayer = t.squad.some((s) => s.playerName === originalName);
        if (!hasPlayer) return t;
        const newSquad = t.squad.map((s) =>
          s.playerName === originalName
            ? { ...s, playerName: updated.name, role: updated.role, overseas: !!updated.overseas }
            : s
        );
        const overseasCount = newSquad.filter((s) => s.overseas).length;
        return {
          ...t,
          squad: newSquad,
          overseas: overseasCount,
        };
      });

      // Update in soldHistory if present
      const updatedHistory = (state.soldHistory || []).map((h) =>
        h.playerName === originalName ? { ...h, playerName: updated.name } : h
      );

      // Update in retentions map if present
      const updatedRetMap: TeamRetentionSelection = {};
      for (const [tId, names] of Object.entries(state.retentions || {})) {
        updatedRetMap[tId] = names.map((n) => (n === originalName ? updated.name : n));
      }

      return {
        ...state,
        allPlayers: updatedAll,
        auctionPool: updatedPool,
        teams: updatedTeams,
        soldHistory: updatedHistory,
        retentions: updatedRetMap,
        currentIdx: newIdx >= 0 ? newIdx : state.currentIdx,
        currentBid,
      };
    }

    case "FINISH":
      return { ...state, phase: "finished" };

    case "RESET": {
      if (action.preserveSettings) {
        const cfg = state.config;
        const baseTeams = buildTeams(cfg.initialPurseCr, cfg.teamCount ?? 10);
        const retMap = cfg.retentionsEnabled ? state.retentions || {} : {};
        const retainedNames = new Set(Object.values(retMap).flat());

        // Reset sold/unsold players back to pending; keep retained players if retentions are enabled
        const resetAll = state.allPlayers.map((p) => {
          if (cfg.retentionsEnabled && retainedNames.has(p.name)) {
            const teamId = Object.keys(retMap).find((tId) =>
              (retMap[tId] || []).includes(p.name)
            );
            return {
              ...p,
              status: "retained" as const,
              soldTo: teamId || p.soldTo,
              isRtm: false,
            };
          }
          return {
            ...p,
            status: "pending" as const,
            soldTo: undefined,
            soldFor: undefined,
            isRtm: undefined,
          };
        });

        // Rebuild teams with only retained players (if any) and full remaining purse
        const resetTeams = baseTeams.map((baseTeam) => {
          const prevTeam = state.teams.find((t) => t.id === baseTeam.id);
          const retainedEntries = cfg.retentionsEnabled
            ? (prevTeam?.squad || []).filter((s) => s.isRetained)
            : [];
          const retainedSpent = retainedEntries.reduce((acc, s) => acc + s.amount, 0);
          const overseasCount = retainedEntries.filter((s) => s.overseas).length;
          return {
            ...baseTeam,
            purse: Math.max(0, baseTeam.initialPurse - retainedSpent),
            squad: retainedEntries,
            overseas: overseasCount,
            rtmUsed: 0,
          };
        });

        const resetPool = shufflePlayersWithinSet(
          resetAll.filter((p) => p.status !== "retained")
        );

        return {
          ...state,
          phase: "bidding",
          allPlayers: resetAll,
          auctionPool: resetPool,
          currentIdx: 0,
          currentBid: resetPool[0]?.basePrice ?? 20,
          leadingTeam: null,
          teams: resetTeams,
          lastSoldPlayer: null,
          lastSoldTeam: null,
          retentions: retMap,
          soldHistory: [],
          isLiveStarted: true,
          isSetShuffled: true,
        };
      }

      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem("ipl_auction_v3");
          localStorage.removeItem("ipl_auction_v4");
        } catch {}
      }
      return createInitialState();
    }

    default:
      return state;
  }
}

const SAVE_KEY = "ipl_auction_v4";

export function useAuction() {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  const [hasSaved, setHasSaved] = useState(false);
  const [isClientLoaded, setIsClientLoaded] = useState(false);

  // Restore saved state only after client mount to eliminate Next.js hydration error
  useEffect(() => {
    setIsClientLoaded(true);
    try {
      const saved = localStorage.getItem(SAVE_KEY);
      if (saved) {
        setHasSaved(true);
        const parsed = JSON.parse(saved) as AuctionState;
        if (parsed.phase && parsed.phase !== "setup") {
          dispatch({ type: "LOAD", state: parsed });
          return;
        }
      }
      dispatch({ type: "LOAD", state: createInitialState() });
    } catch {}
  }, []);

  // Persist state to localStorage on updates
  useEffect(() => {
    if (isClientLoaded && state.phase !== "setup") {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      } catch {}
    }
  }, [state, isClientLoaded]);

  const startSetup = useCallback((cfg: AuctionConfig) => dispatch({ type: "START_SETUP", config: cfg }), []);
  const launchAuction = useCallback(() => dispatch({ type: "LAUNCH_AUCTION" }), []);
  const loadState = useCallback((nextState: AuctionState) => dispatch({ type: "LOAD", state: nextState }), []);
  const confirmRetentions = useCallback(
    (retentions: TeamRetentionSelection, updatedPlayers?: AuctionPlayer[]) =>
      dispatch({ type: "CONFIRM_RETENTIONS", retentions, updatedPlayers }),
    []
  );
  const raiseBid = useCallback(
    (teamId: string, amount: number, isAbsolute?: boolean) =>
      dispatch({ type: "RAISE_BID", teamId, amount, isAbsolute }),
    []
  );
  const sell = useCallback((isRtm?: boolean) => dispatch({ type: "SELL", isRtm }), []);
  const markUnsold = useCallback(() => dispatch({ type: "UNSOLD" }), []);
  const next = useCallback(() => dispatch({ type: "NEXT" }), []);
  const finish = useCallback(() => dispatch({ type: "FINISH" }), []);
  const reset = useCallback((preserveSettings?: boolean) => {
    if (!preserveSettings && typeof window !== "undefined") {
      localStorage.removeItem(SAVE_KEY);
    }
    dispatch({ type: "RESET", preserveSettings });
  }, []);
  const jumpToPlayer = useCallback(
    (playerName: string) => dispatch({ type: "JUMP_TO_PLAYER", playerName }),
    []
  );
  const undoSell = useCallback(() => dispatch({ type: "UNDO_SELL" }), []);
  const addPlayer = useCallback(
    (player: AuctionPlayer) => dispatch({ type: "ADD_PLAYER", player }),
    []
  );
  const removePlayer = useCallback(
    (playerName: string) => dispatch({ type: "REMOVE_PLAYER", playerName }),
    []
  );
  const loadPresetPool = useCallback(
    (players: AuctionPlayer[]) => dispatch({ type: "LOAD_PRESET_POOL", players }),
    []
  );
  const updateConfig = useCallback(
    (config: AuctionConfig) => dispatch({ type: "UPDATE_CONFIG", config }),
    []
  );
  const startAcceleratedRound = useCallback(
    () => dispatch({ type: "START_ACCELERATED_ROUND" }),
    []
  );
  const editSoldPlayer = useCallback(
    (
      playerName: string,
      newTeamId: string,
      newAmountLakhs: number,
      newType: "AUCTION" | "RTM" | "RETAINED"
    ) => dispatch({ type: "EDIT_SOLD_PLAYER", playerName, newTeamId, newAmountLakhs, newType }),
    []
  );
  const retainPlayer = useCallback(
    (playerName: string, teamId: string, amountLakhs: number) =>
      dispatch({ type: "RETAIN_PLAYER", playerName, teamId, amountLakhs }),
    []
  );
  const bulkRetainPlayers = useCallback(
    (entries: { playerName: string; teamId: string; amountLakhs: number }[]) =>
      dispatch({ type: "BULK_RETAIN_PLAYERS", entries }),
    []
  );
  const updatePlayer = useCallback(
    (originalName: string, player: AuctionPlayer) =>
      dispatch({ type: "UPDATE_PLAYER", originalName, player }),
    []
  );

  const currentPlayer = state.auctionPool[state.currentIdx];
  const totalSold = state.auctionPool.filter((p) => p.status === "sold").length;
  const totalUnsold = state.auctionPool.filter((p) => p.status === "unsold").length;
  const totalPending = state.auctionPool.filter((p) => p.status === "pending").length;

  const bidSteps = BID_STEPS.filter((s) => {
    if (!state.leadingTeam) return true;
    const team = state.teams.find((t) => t.id === state.leadingTeam);
    return team ? state.currentBid + s <= team.purse : true;
  });

  return {
    state,
    currentPlayer,
    totalSold,
    totalUnsold,
    totalPending,
    bidSteps,
    hasSaved,
    isClientLoaded,
    startSetup,
    launchAuction,
    loadState,
    confirmRetentions,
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
    bulkRetainPlayers,
    updatePlayer,
  };
}
