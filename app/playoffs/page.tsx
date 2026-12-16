import type { FantasyLeague, FantasyTeam, PlayoffMatchup } from "@/lib/types";
import { getLeagues } from "@/lib/espn";
import { TeamLogo } from "@/components/TeamLogo";
import "./playoffs.css";

type Slot = { team?: FantasyTeam; seed?: number; label?: string };
type BracketGame = { title: string; top: Slot; bottom: Slot; matchup?: PlayoffMatchup; note?: string };

function rankedPlayoffTeams(league: FantasyLeague): FantasyTeam[] {
  const standings = [...league.teams].sort((a, b) =>
    b.record.percentage - a.record.percentage ||
    b.pointsFor - a.pointsFor ||
    a.id - b.id
  );
  const official = standings.filter((team) => team.playoffSeed !== undefined);
  // Use ESPN's fixed playoff seeds only when all six are valid and unique.
  if (official.length >= 6) {
    const seeded = [...official].sort((a, b) => (a.playoffSeed ?? 99) - (b.playoffSeed ?? 99)).slice(0, 6);
    if (seeded.every((team, index) => team.playoffSeed === index + 1)) return seeded;
  }
  return standings.slice(0, 6);
}

function winnerOf(game: BracketGame): FantasyTeam | undefined {
  const winnerId = game.matchup?.winnerTeamId;
  if (!winnerId) return undefined;
  return [game.top.team, game.bottom.team].find((team) => team?.id === winnerId);
}

function isChampionshipTier(match: PlayoffMatchup) {
  // Consolation and placement fixtures must not enter the winners' bracket.
  return !match.playoffTierType || match.playoffTierType === "WINNERS_BRACKET";
}

function findGame(
  league: FantasyLeague,
  period: number | undefined,
  first?: FantasyTeam,
  second?: FantasyTeam
): PlayoffMatchup | undefined {
  if (period === undefined || !first || !second) return undefined;
  return league.playoffMatchups?.find((game) =>
    game.matchupPeriodId === period &&
    isChampionshipTier(game) &&
    ((game.homeTeamId === first.id && game.awayTeamId === second.id) ||
      (game.awayTeamId === first.id && game.homeTeamId === second.id))
  );
}

function gameWithTeam(league: FantasyLeague, period: number | undefined, team?: FantasyTeam) {
  if (!team || period === undefined) return undefined;
  return league.playoffMatchups?.find((game) =>
    game.matchupPeriodId === period &&
    isChampionshipTier(game) &&
    (game.homeTeamId === team.id || game.awayTeamId === team.id)
  );
}

function slot(team: FantasyTeam | undefined, seeds: FantasyTeam[], label: string): Slot {
  return { team, seed: team ? seeds.findIndex((candidate) => candidate.id === team.id) + 1 : undefined, label };
}

function matchupOpponent(
  league: FantasyLeague,
  matchup: PlayoffMatchup | undefined,
  known: FantasyTeam | undefined
): FantasyTeam | undefined {
  if (!matchup || !known) return undefined;
  const otherId = matchup.homeTeamId === known.id ? matchup.awayTeamId : matchup.homeTeamId;
  return league.teams.find((team) => team.id === otherId);
}

function scoreFor(matchup: PlayoffMatchup | undefined, team?: FantasyTeam): number | undefined {
  if (!matchup || !team) return undefined;
  if (matchup.homeTeamId === team.id) return matchup.homePoints;
  if (matchup.awayTeamId === team.id) return matchup.awayPoints;
  return undefined;
}

function MatchTeam({ slot: entrant, matchup }: { slot: Slot; matchup?: PlayoffMatchup }) {
  if (!entrant.team) {
    return <div className="bracket-team pending"><span className="bracket-seed">—</span><span className="bracket-tbd">{entrant.label || "TBD"}</span></div>;
  }
  const team = entrant.team;
  const won = matchup?.winnerTeamId === team.id;
  const lost = !!matchup?.winnerTeamId && !won;
  const score = scoreFor(matchup, team);
  return (
    <div className={`bracket-team${won ? " bracket-team-winner" : ""}${lost ? " bracket-team-loser" : ""}`}>
      <span className="bracket-seed">{entrant.seed ?? "—"}</span>
      <TeamLogo src={team.logo} name={team.abbrev} size={32} />
      <span className="bracket-team-info">
        <strong title={team.name}>{team.name}{won ? <span className="bracket-win-mark" aria-label="Winner"> ✓</span> : null}</strong>
        <small>{team.record.wins}-{team.record.losses}{team.record.ties ? `-${team.record.ties}` : ""} · {team.pointsFor.toFixed(1)} PF</small>
      </span>
      {score !== undefined && <span className="bracket-score">{score.toFixed(1)}</span>}
    </div>
  );
}

function Match({ game }: { game: BracketGame }) {
  const confirmed = !!game.matchup?.winnerTeamId;
  const hasScore = game.matchup?.homePoints !== undefined || game.matchup?.awayPoints !== undefined;
  return (
    <div className="bracket-match">
      <div className="bracket-match-title">
        <span>{game.title}</span>
        {confirmed ? <span className="bracket-status">Final</span> : hasScore ? <span className="bracket-status">In progress</span> : null}
      </div>
      <div className="bracket-match-teams">
        <MatchTeam slot={game.top} matchup={game.matchup} />
        <MatchTeam slot={game.bottom} matchup={game.matchup} />
      </div>
      {game.note && <div className="bracket-match-note">{game.note}</div>}
    </div>
  );
}

function createBracket(league: FantasyLeague) {
  const seeds = rankedPlayoffTeams(league);
  const seed = (n: number) => seeds[n - 1];
  const playoffPeriods = [...new Set(
    (league.playoffMatchups ?? [])
      .filter(isChampionshipTier)
      .map((game) => game.matchupPeriodId)
  )].sort((a, b) => a - b);
  // ESPN matchup periods determine rounds, not a fixed NFL week assumption.
  const startPeriod = league.regularSeasonMatchupCount !== undefined
    ? league.regularSeasonMatchupCount + 1
    : undefined;
  const firstPeriod = startPeriod ?? playoffPeriods[0];
  const semiPeriod = firstPeriod !== undefined ? firstPeriod + 1 : undefined;
  const finalPeriod = firstPeriod !== undefined ? firstPeriod + 2 : undefined;

  const a: BracketGame = {
    title: "Game A", top: slot(seed(4), seeds, "Seed 4"), bottom: slot(seed(5), seeds, "Seed 5"),
    matchup: findGame(league, firstPeriod, seed(4), seed(5))
  };
  const b: BracketGame = {
    title: "Game B", top: slot(seed(3), seeds, "Seed 3"), bottom: slot(seed(6), seeds, "Seed 6"),
    matchup: findGame(league, firstPeriod, seed(3), seed(6))
  };

  const semiA = gameWithTeam(league, semiPeriod, seed(1));
  const semiB = gameWithTeam(league, semiPeriod, seed(2));
  const entrantC = matchupOpponent(league, semiA, seed(1)) ?? winnerOf(a);
  const entrantD = matchupOpponent(league, semiB, seed(2)) ?? winnerOf(b);
  const c: BracketGame = {
    title: "Game C", top: slot(seed(1), seeds, "Seed 1"), bottom: slot(entrantC, seeds, "Winner of Game A"),
    matchup: findGame(league, semiPeriod, seed(1), entrantC), note: "#1 seed: bye"
  };
  const d: BracketGame = {
    title: "Game D", top: slot(seed(2), seeds, "Seed 2"), bottom: slot(entrantD, seeds, "Winner of Game B"),
    matchup: findGame(league, semiPeriod, seed(2), entrantD), note: "#2 seed: bye"
  };

  const finalGames = (league.playoffMatchups ?? []).filter((game) =>
    game.matchupPeriodId === finalPeriod && isChampionshipTier(game)
  );
  const winners = [winnerOf(c), winnerOf(d)];
  const finalMatch = finalGames.find((game) =>
    winners.every((winner) => !winner || game.homeTeamId === winner.id || game.awayTeamId === winner.id)
  );
  const knownFinalists = finalMatch
    ? [league.teams.find((team) => team.id === finalMatch.homeTeamId),
       league.teams.find((team) => team.id === finalMatch.awayTeamId)]
    : [];
  const finalist1 = winners[0] ?? knownFinalists[0];
  const finalist2 = winners[1] ?? knownFinalists.find((team) => team?.id !== finalist1?.id);
  const final: BracketGame = {
    title: "League final",
    top: slot(finalist1, seeds, "Winner of Game C"),
    bottom: slot(finalist2, seeds, "Winner of Game D"),
    matchup: findGame(league, finalPeriod, finalist1, finalist2)
  };
  return { seeds, first: [a, b], semifinals: [c, d], final, champion: winnerOf(final),
    periods: [firstPeriod, semiPeriod, finalPeriod] };
}

function LeagueBracket({ league, number }: { league: FantasyLeague; number: number }) {
  const bracket = createBracket(league);
  return (
    <section className="bracket-league" aria-label={`League ${number} playoff bracket`}>
      <div className="bracket-heading">
        <span className="eyebrow">League {number} · Six-team playoff bracket</span>
        <h2>{league.name}</h2>
        <p>Official ESPN playoff seeds and reported matchup winners.</p>
      </div>
      {bracket.seeds.length < 6 ? (
        <div className="empty-state">
          <strong>Playoff picture unavailable</strong>
          <span>{league.error || "Six teams are required to display the bracket."}</span>
        </div>
      ) : (
        <div className="bracket-scroll">
          <div className="bracket-columns">
            <div className="bracket-round">
              <h3>First round <span className="bracket-week">{bracket.periods[0] ? `Matchup period ${bracket.periods[0]}` : "Awaiting schedule"}</span></h3>
              {bracket.first.map((game) => <Match key={game.title} game={game} />)}
            </div>
            <div className="bracket-round bracket-round-semis">
              <h3>Semifinals <span className="bracket-week">{bracket.periods[1] ? `Matchup period ${bracket.periods[1]}` : "Awaiting schedule"}</span></h3>
              {bracket.semifinals.map((game) => <Match key={game.title} game={game} />)}
            </div>
            <div className="bracket-round bracket-round-final">
              <h3>League championship <span className="bracket-week">{bracket.periods[2] ? `Matchup period ${bracket.periods[2]}` : "Awaiting schedule"}</span></h3>
              <Match game={bracket.final} />
              <div className="bracket-champ">
                <span>League champion</span>
                <strong>{bracket.champion?.name || "To be determined"}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default async function PlayoffsPage() {
  const leagues = await getLeagues();
  return (
    <main className="page-shell page-top playoffs-page">
      <div className="page-title">
        <span className="eyebrow">2026 season · Road to the Faceoff</span>
        <h1>Playoff Bracket</h1>
        <p>ESPN playoff seeds, live matchup scores, and confirmed winners. Seeds 1 and 2 receive a first-round bye.</p>
      </div>
      <div className="playoff-brackets">
        {leagues.map((league, i) => <LeagueBracket key={league.id} league={league} number={i + 1} />)}
      </div>
      <section className="faceoff-finale" aria-label="Digital Mass Fantasy Faceoff championship">
        <span className="eyebrow">Ultimate championship · NFL Week 17</span>
        <h2>Digital Mass Fantasy Faceoff</h2>
        <div className="faceoff-contenders">
          {leagues.map((league, index) => (
            <div className="faceoff-contender" key={league.id}>
              <span>League {index + 1} champion</span>
              <strong>{createBracket(league).champion?.name || "To be determined"}</strong>
            </div>
          ))}
        </div>
        <p>Championship participants populate when ESPN confirms each league final.</p>
      </section>
    </main>
  );
}
