import type { ScorecardSnapshot } from '../../lib/types'

interface ScorecardPanelProps {
  scorecard: ScorecardSnapshot
  battingTeam: string
  bowlingTeam: string
}

export function ScorecardPanel({
  scorecard,
  battingTeam,
  bowlingTeam,
}: ScorecardPanelProps) {
  if (scorecard.batters.length === 0 && scorecard.bowlers.length === 0) {
    return (
      <div className="rounded-2xl border border-[#24324d] bg-[#111a2e] p-8 text-center">
        <p className="text-sm text-slate-300">No deliveries bowled yet.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Batting Table */}
      <div className="overflow-hidden rounded-2xl border border-[#24324d] bg-[#111a2e]">
        <div className="flex items-center justify-between border-b border-[#24324d] px-4 py-3">
          <h3 className="text-sm font-bold text-white">{battingTeam} Batting</h3>
          <span className="text-xs font-semibold text-emerald-300 tabular-nums">
            {scorecard.totalRuns}/{scorecard.wickets} ({scorecard.overs})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-[#24324d]/70 bg-[#0b1120]/50 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-2.5">Batter</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">B</th>
                <th className="px-3 py-2.5 text-right">4s</th>
                <th className="px-3 py-2.5 text-right">6s</th>
                <th className="px-4 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#24324d]/50">
              {scorecard.batters.map((batter) => (
                <tr key={batter.name} className="hover:bg-slate-800/30">
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-white">{batter.name}</span>
                    <span
                      className={`ml-2 text-[11px] ${
                        batter.isOut ? 'text-red-300/80' : 'text-emerald-400'
                      }`}
                    >
                      {batter.isOut ? 'out' : 'not out'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-white tabular-nums">
                    {batter.runs}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                    {batter.balls}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                    {batter.fours}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                    {batter.sixes}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-300 tabular-nums">
                    {batter.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#24324d]/70 bg-[#0b1120]/40 px-4 py-2.5 text-xs text-slate-400">
          <span>Extras</span>
          <span className="font-semibold text-slate-200 tabular-nums">
            {scorecard.extras}
          </span>
        </div>
      </div>

      {/* Bowling Table */}
      <div className="overflow-hidden rounded-2xl border border-[#24324d] bg-[#111a2e]">
        <div className="border-b border-[#24324d] px-4 py-3">
          <h3 className="text-sm font-bold text-white">{bowlingTeam} Bowling</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-[#24324d]/70 bg-[#0b1120]/50 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-2.5">Bowler</th>
                <th className="px-3 py-2.5 text-right">O</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">W</th>
                <th className="px-4 py-2.5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#24324d]/50">
              {scorecard.bowlers.map((bowler) => (
                <tr key={bowler.name} className="hover:bg-slate-800/30">
                  <td className="px-4 py-2.5 font-medium text-white">
                    {bowler.name}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                    {bowler.overs}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                    {bowler.runsConceded}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-sky-300 tabular-nums">
                    {bowler.wickets}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-300 tabular-nums">
                    {bowler.economy.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
