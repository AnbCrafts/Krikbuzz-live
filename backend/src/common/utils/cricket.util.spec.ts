import {
  calculateRunRate,
  computeScorecard,
  formatOvers,
  type BallStatInput,
} from './cricket.util.js';

function makeBall(overrides: Partial<BallStatInput>): BallStatInput {
  return {
    seq: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    batter: 'Rohit',
    nonStriker: 'Gill',
    bowler: 'Starc',
    runsOffBat: 0,
    extras: 0,
    totalRuns: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    dismissedPlayer: null,
    ...overrides,
  };
}

describe('cricket.util', () => {
  it('formats overs strictly from legal balls', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(11)).toBe('1.5');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('calculates run rate safely when zero balls bowled', () => {
    expect(calculateRunRate(10, 0)).toBe(0);
    expect(calculateRunRate(9, 6)).toBe(9);
    expect(calculateRunRate(10, 7)).toBe(8.57);
  });

  it('ignores wides and no-balls in legal balls count while keeping total runs', () => {
    const balls: BallStatInput[] = [
      makeBall({ seq: 1, runsOffBat: 4, totalRuns: 4 }),
      makeBall({
        seq: 2,
        extras: 1,
        totalRuns: 1,
        extraType: 'wide',
        isLegal: false,
      }),
      makeBall({
        seq: 3,
        runsOffBat: 1,
        extras: 1,
        totalRuns: 2,
        extraType: 'no_ball',
        isLegal: false,
      }),
      makeBall({
        seq: 4,
        batter: 'Gill',
        runsOffBat: 6,
        totalRuns: 6,
      }),
      makeBall({
        seq: 5,
        batter: 'Gill',
        isWicket: true,
        wicketType: 'caught',
        dismissedPlayer: 'Gill',
      }),
      makeBall({
        seq: 6,
        batter: 'Kohli',
        runsOffBat: 0,
        extras: 2,
        totalRuns: 2,
        extraType: 'bye',
      }),
    ];

    const card = computeScorecard(balls);

    expect(card.totalRuns).toBe(15);
    expect(card.extras).toBe(4);
    expect(card.wickets).toBe(1);
    expect(card.legalBalls).toBe(4);
    expect(card.overs).toBe('0.4');
    expect(card.runRate).toBe(22.5);
    expect(card.currentOver).toBe(1);
    expect(card.ballInCurrentOver).toBe(4);

    // Wide doesn't count as a ball faced; bye counts as a ball faced but not bowler runs
    expect(card.topScorer?.name).toBe('Gill');
    expect(card.topScorer?.runs).toBe(6);
    expect(card.topScorer?.isOut).toBe(true);
    expect(card.bowlers[0]?.runsConceded).toBe(13);
    expect(card.bowlers[0]?.wickets).toBe(1);
  });

  it('does not credit bowler for run_out wickets', () => {
    const card = computeScorecard([
      makeBall({
        isWicket: true,
        wicketType: 'run_out',
        dismissedPlayer: 'Rohit',
      }),
    ]);

    expect(card.wickets).toBe(1);
    expect(card.bowlers[0]?.wickets).toBe(0);
  });
});
