export type TeamRecord = {
  wins: number;
  losses: number;
  ties: number;
  percentage: number;
};

export type Player = {
  id: number;
  fullName: string;
  position: string;
  proTeamId?: number;
  proTeam?: string;
  lineupSlot: string;
  injuryStatus?: string;
  actualPoints?: number;
  projectedPoints?: number;
  positionRank?: number;
};

export type FantasyTeam = {
  id: number;
  leagueId: string;
  leagueName: string;
  name: string;
  abbrev?: string;
  manager: string;
  logo?: string;
  record: TeamRecord;
  pointsFor: number;
  pointsAgainst: number;
  streak?: string;
  playoffSeed?: number;
  finalRank?: number;
  roster: Player[];
};

export type PlayoffMatchup = {
  matchupPeriodId: number;
  homeTeamId: number;
  awayTeamId: number;
  homePoints?: number;
  awayPoints?: number;
  winnerTeamId?: number;
  playoffTierType?: string;
};

export type FantasyLeague = {
  id: string;
  name: string;
  season: number;
  currentMatchupPeriod?: number;
  currentScoringPeriod?: number;
  regularSeasonMatchupCount?: number;
  playoffTeamCount?: number;
  teams: FantasyTeam[];
  playoffMatchups?: PlayoffMatchup[];
  source: "espn" | "demo" | "unavailable";
  error?: string;
};

export type PowerRankedTeam = FantasyTeam & {
  powerScore: number;
  rank: number;
};
