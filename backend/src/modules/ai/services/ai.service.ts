import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import {
  APP_EVENTS,
  type BallCommentaryUpdatedPayload,
  type BallEventPayload,
  type InningsCompletedPayload,
} from '../../../common/types/events.types.js';
import { computeScorecard } from '../../../common/utils/cricket.util.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { LlmService } from '../../../infrastructure/llm/llm.service.js';
import { toBallStatInput } from '../../matches/services/ball.mapper.js';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly llmService: LlmService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent(APP_EVENTS.BALL_RECORDED)
  async handleBallRecorded(ball: BallEventPayload): Promise<void> {
    try {
      const commentary = await this.generateBallCommentary(ball);
      await this.prisma.ball.update({
        where: { id: ball.id },
        data: { commentary },
      });

      const updateEvent: BallCommentaryUpdatedPayload = {
        matchId: ball.matchId,
        seq: ball.seq,
        commentary,
      };
      this.eventEmitter.emit(APP_EVENTS.BALL_COMMENTARY_UPDATED, updateEvent);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Async commentary failed for match="${ball.matchId}" seq=${ball.seq}: ${msg}`,
      );
    }
  }

  async generateBallCommentary(ball: BallEventPayload): Promise<string> {
    const demoMatchId = process.env.DEMO_MATCH_ID ?? 'demo';

    // Preserve Gemini free-tier quota for the primary demo match, Ask AI, and chat moderation.
    if (ball.matchId !== demoMatchId) {
      return this.buildFallbackCommentary(ball);
    }

    const ballFacts = JSON.stringify({
      over: `${ball.over - 1}.${ball.ballInOver}`,
      bowler: ball.bowler,
      batter: ball.batter,
      runsOffBat: ball.runsOffBat,
      extras: ball.extras,
      extraType: ball.extraType,
      totalRuns: ball.totalRuns,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      dismissedPlayer: ball.dismissedPlayer,
    });

    const aiLine = await this.llmService.generateText({
      systemInstruction:
        'You are a crisp cricket commentator. Write EXACTLY one lively sentence (max 22 words) describing ONLY the given ball facts. Do NOT invent scores, totals, wickets count, weather, venue, or prior events not present in the facts.',
      prompt: `Ball data: ${ballFacts}`,
      temperature: 0.5,
      maxOutputTokens: 60,
    });

    return aiLine ?? this.buildFallbackCommentary(ball);
  }

  async askMatch(
    matchId: string,
    question: string,
  ): Promise<{ answer: string }> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        inningsSummaries: { orderBy: { innings: 'asc' } },
      },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const allBalls = await this.prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'asc' },
    });

    const innings1Balls = allBalls.filter((b) => b.innings === 1);
    const innings2Balls = allBalls.filter((b) => b.innings === 2);

    const innings1Card = computeScorecard(innings1Balls.map(toBallStatInput));
    const innings2Card = computeScorecard(innings2Balls.map(toBallStatInput));

    const recentBalls = allBalls.slice(-12).map((b) => ({
      seq: b.seq,
      innings: b.innings,
      overBall: `${b.over - 1}.${b.ballInOver}`,
      batter: b.batter,
      bowler: b.bowler,
      runsOffBat: b.runsOffBat,
      extras: b.extras,
      totalRuns: b.totalRuns,
      extraType: b.extraType?.toLowerCase() ?? null,
      isWicket: b.isWicket,
      wicketType: b.wicketType?.toLowerCase() ?? null,
    }));

    const facts = {
      match: {
        id: match.id,
        title: match.title,
        teamA: match.teamA,
        teamB: match.teamB,
        venue: match.venue,
        status: match.status.toLowerCase(),
        oversPerInnings: match.oversPerInnings,
        currentInnings: match.currentInnings,
        battingTeam: match.battingTeam,
        bowlingTeam: match.bowlingTeam,
        target: match.target,
      },
      innings1: {
        totalBallsRecorded: innings1Balls.length,
        scorecard: innings1Card,
      },
      innings2: {
        totalBallsRecorded: innings2Balls.length,
        scorecard: innings2Card,
      },
      recentBalls,
      completedInningsSummaries: match.inningsSummaries.map((s) => ({
        innings: s.innings,
        summary: s.summary,
        highlights: s.highlights,
      })),
    };

    const aiAnswer = await this.llmService.generateText({
      systemInstruction: [
        'You are the grounded Q&A assistant for Krikbuzz Live.',
        'STRICT RULES:',
        '1. Answer ONLY using the JSON match data provided below.',
        '2. NEVER invent, estimate, or guess any number, player stat, career record, weather, toss, or future outcome.',
        '3. If the stored data cannot answer the question (or no balls have been bowled yet for that stat), say clearly: "I cannot answer that from the stored match data."',
        '4. Keep answers concise (1 to 3 sentences), exact, and factual.',
      ].join('\n'),
      prompt: `MATCH_DATA:\n${JSON.stringify(facts)}\n\nQUESTION: ${question}`,
      temperature: 0.1,
      maxOutputTokens: 200,
    });

    if (aiAnswer) {
      return { answer: aiAnswer };
    }

    return {
      answer: this.buildFallbackAnswer(
        question,
        match.currentInnings === 1 ? innings1Card : innings2Card,
        match.battingTeam,
        allBalls.length,
      ),
    };
  }

  @OnEvent(APP_EVENTS.INNINGS_COMPLETED)
  async handleInningsCompleted(payload: InningsCompletedPayload): Promise<void> {
    try {
      await this.generateInningsSummary(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Innings summary failed for match="${payload.matchId}" inn=${payload.innings}: ${msg}`,
      );
    }
  }

  async generateInningsSummary(payload: InningsCompletedPayload): Promise<void> {
    const balls = await this.prisma.ball.findMany({
      where: { matchId: payload.matchId, innings: payload.innings },
      orderBy: { seq: 'asc' },
    });

    const card = computeScorecard(balls.map(toBallStatInput));

    const promptData = JSON.stringify({
      innings: payload.innings,
      battingTeam: payload.battingTeam,
      totalRuns: card.totalRuns,
      wickets: card.wickets,
      overs: card.overs,
      runRate: card.runRate,
      extras: card.extras,
      topScorer: card.topScorer,
      topBowler: card.topBowler,
      batters: card.batters,
      bowlers: card.bowlers,
    });

    const raw = await this.llmService.generateText({
      systemInstruction:
        'Summarize the completed cricket innings ONLY from the JSON data. Return strict JSON with keys "summary" (1-2 sentences) and "highlights" (array of EXACTLY 3 concise factual strings). No markdown code fences.',
      prompt: `Innings data: ${promptData}`,
      temperature: 0.2,
      maxOutputTokens: 300,
    });

    let summary = `${payload.battingTeam} finished innings ${payload.innings} on ${card.totalRuns}/${card.wickets} in ${card.overs} overs (RR ${card.runRate}).`;
    let highlights: string[] = [
      `Total: ${card.totalRuns}/${card.wickets} in ${card.overs} overs (extras: ${card.extras}).`,
      card.topScorer
        ? `Top scorer: ${card.topScorer.name} with ${card.topScorer.runs} off ${card.topScorer.balls} balls.`
        : 'No batters recorded runs.',
      card.topBowler
        ? `Top bowler: ${card.topBowler.name} with ${card.topBowler.wickets}/${card.topBowler.runsConceded} in ${card.topBowler.overs} overs.`
        : 'No bowling figures recorded.',
    ];

    if (raw) {
      try {
        const cleaned = raw.replace(/^```json\s*|\s*```$/g, '').trim();
        const parsed = JSON.parse(cleaned) as {
          summary?: string;
          highlights?: unknown[];
        };
        if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
          summary = parsed.summary.trim();
        }
        if (
          Array.isArray(parsed.highlights) &&
          parsed.highlights.length === 3 &&
          parsed.highlights.every((h) => typeof h === 'string')
        ) {
          highlights = parsed.highlights;
        }
      } catch {
        // Keep deterministic grounded fallback when model output isn't strict JSON.
      }
    }

    await this.prisma.inningsSummary.upsert({
      where: {
        matchId_innings: {
          matchId: payload.matchId,
          innings: payload.innings,
        },
      },
      update: { summary, highlights },
      create: {
        matchId: payload.matchId,
        innings: payload.innings,
        summary,
        highlights,
      },
    });
  }

  async getSummaries(matchId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const summaries = await this.prisma.inningsSummary.findMany({
      where: { matchId },
      orderBy: { innings: 'asc' },
    });

    return {
      summaries: summaries.map((s) => ({
        innings: s.innings,
        summary: s.summary,
        highlights: s.highlights,
        createdAt: s.createdAt.toISOString(),
      })),
    };
  }

  private buildFallbackCommentary(ball: BallEventPayload): string {
    if (ball.isWicket) {
      return `WICKET! ${ball.bowler} dismisses ${ball.dismissedPlayer ?? ball.batter} (${ball.wicketType ?? 'out'}).`;
    }
    if (ball.extraType === 'wide') {
      return `Wide ball from ${ball.bowler}, ${ball.extras} extra run added.`;
    }
    if (ball.extraType === 'no_ball') {
      return `No-ball by ${ball.bowler} — ${ball.totalRuns} total run${ball.totalRuns === 1 ? '' : 's'} on the delivery.`;
    }
    if (ball.runsOffBat === 6) {
      return `SIX! ${ball.batter} launches ${ball.bowler} clean over the ropes!`;
    }
    if (ball.runsOffBat === 4) {
      return `FOUR! ${ball.batter} finds the boundary off ${ball.bowler}.`;
    }
    if (ball.totalRuns === 0) {
      return `Dot ball — ${ball.bowler} keeps ${ball.batter} quiet.`;
    }
    return `${ball.batter} takes ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} off ${ball.bowler}.`;
  }

  private buildFallbackAnswer(
    question: string,
    card: ReturnType<typeof computeScorecard>,
    battingTeam: string,
    totalBalls: number,
  ): string {
    if (totalBalls === 0) {
      return 'I cannot answer that from the stored match data yet because no deliveries have been recorded.';
    }

    const q = question.toLowerCase();
    if (q.includes('top scorer') || q.includes('most runs')) {
      return card.topScorer
        ? `${card.topScorer.name} is the top scorer with ${card.topScorer.runs} runs off ${card.topScorer.balls} balls.`
        : 'I cannot answer that from the stored match data.';
    }
    if (q.includes('wicket') && (q.includes('most') || q.includes('top'))) {
      return card.topBowler
        ? `${card.topBowler.name} leads with ${card.topBowler.wickets} wicket(s) for ${card.topBowler.runsConceded} runs.`
        : 'I cannot answer that from the stored match data.';
    }
    if (q.includes('score') || q.includes('run rate')) {
      return `${battingTeam} are ${card.totalRuns}/${card.wickets} in ${card.overs} overs (run rate ${card.runRate}).`;
    }
    return 'I cannot answer that from the stored match data.';
  }
}
