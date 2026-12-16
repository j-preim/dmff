import "server-only";
import type { FantasyLeague, FantasyTeam, Player, PlayoffMatchup } from "./types";
import { getDemoLeagues } from "./demo";

const POSITION: Record<number, string> = {
  1: "QB",
  2: "RB",
  3: "WR",
  4: "TE",
  5: "K",
  7: "P",
  9: "DT",
  10: "DE",
  11: "LB",
  12: "CB",
  13: "S",
  14: "Coach",
  15: "TQB",
  16: "D/ST",
  17: "IR",
  18: "IR",
};

const SLOT: Record<number, string> = {
  0: "QB",
  1: "TQB",
  2: "RB",
  3: "RB/WR",
  4: "WR",
  5: "WR/TE",
  6: "TE",
  7: "SFLEX",
  8: "DT",
  9: "DE",
  10: "LB",
  11: "DL",
  12: "CB",
  13: "S",
  14: "DB",
  15: "DP",
  16: "D/ST",
  17: "K",
  18: "P",
  19: "HC",
  20: "BE",
  21: "IR",
  22: "",
  23: "FLEX",
  24: "ER",
  25: "Rookie",
};

const STATUS: Record<string, string> = {
  QUESTIONABLE: "Q",
  DOUBTFUL: "D",
  OUT: "OUT",
  INJURY_RESERVE: "IR",
};

const PRO_TEAM: Record<number, string> = {
  0: "None",
  1: "ATL",
  2: "BUF",
  3: "CHI",
  4: "CIN",
  5: "CLE",
  6: "DAL",
  7: "DEN",
  8: "DET",
  9: "GB",
  10: "TEN",
  11: "IND",
  12: "KC",
  13: "LV",
  14: "LAR",
  15: "MIA",
  16: "MIN",
  17: "NE",
  18: "NO",
  19: "NYG",
  20: "NYJ",
  21: "PHI",
  22: "ARI",
  23: "PIT",
  24: "LAC",
  25: "SF",
  26: "SEA",
  27: "TB",
  28: "WSH",
  29: "CAR",
  30: "JAX",
  33: "BAL",
  34: "HOU",
}

function n(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function managerName(member: any) {
  if (!member) return "Unknown manager";
  return [member.firstName, member.lastName].filter(Boolean).join(" ") || "Unknown manager";
}

function normalizeTeamLogo(team: any) {
  const logo = typeof team?.logo === "string" ? team.logo.trim() : "";
  if (!logo) return undefined;

  if (team?.logoType === "CUSTOM") {
    const match = logo.match(/\/apis\/v1\/domains\/lm\/images\/([^?#/]+)/);
    const imageId = team?.logoId ?? team?.logoImageId ?? match?.[1];
    if (imageId) {
      return `https://mystique-api.fantasy.espn.com/apis/v1/domains/lm/images/${encodeURIComponent(String(imageId))}`;
    }
  }

  return logo;
}

function playerPoints(stats: any[] | undefined, sourceId: number) {
  if (!Array.isArray(stats)) return undefined;
  const candidates = stats.filter((s) => s?.statSourceId === sourceId && typeof s?.appliedTotal === "number");
  if (!candidates.length) return undefined;
  return candidates.sort((a, b) => n(b.scoringPeriodId) - n(a.scoringPeriodId))[0].appliedTotal;
}

function normalizeRoster(entries: any[] | undefined): Player[] {
  if (!Array.isArray(entries)) return [];
  return entries.map((entry) => {
    const p = entry?.playerPoolEntry?.player ?? {};
    return {
      id: n(p.id),
      fullName: p.fullName || "Unknown player",
      position: POSITION[n(p.defaultPositionId)] || `POS ${n(p.defaultPositionId)}`,
      proTeamId: n(p.proTeamId) || undefined,
      lineupSlot: SLOT[n(entry?.lineupSlotId)] || `SLOT ${n(entry?.lineupSlotId)}`,
      injuryStatus: STATUS[p.injuryStatus] || undefined,
      proTeam: PRO_TEAM[n(p.proTeamId)] || undefined,
      actualPoints: playerPoints(p.stats, 0),
      projectedPoints: playerPoints(p.stats, 1),
      positionRank: n(entry?.playerPoolEntry?.ratings?.[0]?.positionalRanking) || undefined
    };
  });
}

function normalizePlayoffMatchups(raw: any): PlayoffMatchup[] {
  const regularSeasonEnd = n(raw?.settings?.scheduleSettings?.matchupPeriodCount);
  const schedule = Array.isArray(raw?.schedule) ? raw.schedule : [];
  return schedule.flatMap((game: any): PlayoffMatchup[] => {
    const period = n(game?.matchupPeriodId);
    const homeId = n(game?.home?.teamId);
    const awayId = n(game?.away?.teamId);
    if (!period || period <= regularSeasonEnd || !homeId || !awayId) return [];
    const homePoints = typeof game.home?.totalPoints === "number" ? game.home.totalPoints : undefined;
    const awayPoints = typeof game.away?.totalPoints === "number" ? game.away.totalPoints : undefined;
    const winnerTeamId = game.winner === "HOME" ? homeId : game.winner === "AWAY" ? awayId : undefined;
    return [{
      matchupPeriodId: period,
      homeTeamId: homeId,
      awayTeamId: awayId,
      homePoints,
      awayPoints,
      winnerTeamId,
      playoffTierType: game.playoffTierType
    }];
  });
}

function normalizeLeague(raw: any, leagueId: string, season: number): FantasyLeague {
  const memberMap = new Map<string, any>((raw?.members ?? []).map((m: any) => [String(m.id), m]));
  const leagueName = raw?.settings?.name || `ESPN League ${leagueId}`;

  const teams: FantasyTeam[] = (raw?.teams ?? []).map((team: any) => {
    const ownerId = team.owners?.length > 1 ? String(team.owners?.[1]) : String(team.primaryOwner || team.owners?.[0] || "");
    const overall = team?.record?.overall ?? {};
    return {
      id: n(team.id),
      leagueId,
      leagueName,
      name: team.name || [team.location, team.nickname].filter(Boolean).join(" ") || `Team ${team.id}`,
      abbrev: team.abbrev,
      manager: managerName(memberMap.get(ownerId)),
      logo: normalizeTeamLogo(team),
      record: {
        wins: n(overall.wins),
        losses: n(overall.losses),
        ties: n(overall.ties),
        percentage: typeof overall.percentage === "number"
          ? overall.percentage
          : (n(overall.wins) + n(overall.losses) + n(overall.ties)) > 0
            ? (n(overall.wins) + 0.5 * n(overall.ties)) / (n(overall.wins) + n(overall.losses) + n(overall.ties))
            : 0
      },
      pointsFor: n(overall.pointsFor ?? team.points),
      pointsAgainst: n(overall.pointsAgainst),
      streak: overall.streakType && overall.streakLength ? `${overall.streakType.slice(0, 1).toUpperCase()}${overall.streakLength}` : undefined,
      playoffSeed: n(team.playoffSeed) || undefined,
      finalRank: n(team.rankCalculatedFinal) || undefined,
      roster: normalizeRoster(team?.roster?.entries)
    };
  });

  return {
    id: leagueId,
    name: leagueName,
    season,
    currentMatchupPeriod: n(raw?.status?.currentMatchupPeriod) || undefined,
    currentScoringPeriod: n(raw?.status?.currentScoringPeriod?.id ?? raw?.status?.currentScoringPeriod) || undefined,
    regularSeasonMatchupCount: n(raw?.settings?.scheduleSettings?.matchupPeriodCount) || undefined,
    playoffTeamCount: n(raw?.settings?.scheduleSettings?.playoffTeamCount) || undefined,
    teams,
    playoffMatchups: normalizePlayoffMatchups(raw),
    source: "espn"
  };
}

async function fetchLeague(leagueId: string, season: number): Promise<FantasyLeague> {
  const url = new URL(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${leagueId}`);
  ["mTeam", "mRoster", "mStandings", "mSettings", "mMatchup"].forEach((view) => url.searchParams.append("view", view));

  const headers: Record<string, string> = { Accept: "application/json" };
  const swid = process.env.ESPN_SWID;
  const s2 = process.env.ESPN_S2;
  if (swid && s2) headers.Cookie = `SWID=${swid}; espn_s2=${s2}`;

  try {
    const response = await fetch(url, {
      headers,
      next: { revalidate: 300 }
    });

    if (!response.ok) {
      const authHint = response.status === 401 || response.status === 403
        ? "Private league access requires ESPN_SWID and ESPN_S2 server environment variables."
        : "ESPN returned an unexpected response.";
      return {
        id: leagueId,
        name: `ESPN League ${leagueId}`,
        season,
        teams: [],
        source: "unavailable",
        error: `${response.status} ${response.statusText}. ${authHint}`
      };
    }

    return normalizeLeague(await response.json(), leagueId, season);
  } catch (error) {
    return {
      id: leagueId,
      name: `ESPN League ${leagueId}`,
      season,
      teams: [],
      source: "unavailable",
      error: error instanceof Error ? error.message : "Unable to reach ESPN."
    };
  }
}

export async function getLeagues(): Promise<FantasyLeague[]> {
  const season = Number(process.env.ESPN_SEASON || 2026);
  if (process.env.ESPN_DEMO_MODE === "true") return getDemoLeagues(season);

  const ids = [
    process.env.ESPN_LEAGUE_1_ID || "2113121559",
    process.env.ESPN_LEAGUE_2_ID || "241743"
  ];
  return Promise.all(ids.map((id) => fetchLeague(id, season)));
}

export function getChampion(league: FantasyLeague) {
  return league.teams.find((team) => team.finalRank === 1);
}
