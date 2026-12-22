import {
  Activity,
  BarChart3,
  MessageSquare,
  Sparkles,
  Target,
} from 'lucide-react'

export type MobileTab = 'feed' | 'predict' | 'scorecard' | 'chat' | 'ask'

interface BottomNavProps {
  activeTab: MobileTab
  onSelect: (tab: MobileTab) => void
  chatUnread?: number
}

const ITEMS: { id: MobileTab; label: string; icon: typeof Activity }[] = [
  { id: 'feed', label: 'Feed', icon: Activity },
  { id: 'predict', label: 'Predict', icon: Target },
  { id: 'scorecard', label: 'Score', icon: BarChart3 },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask AI', icon: Sparkles },
]

export function BottomNav({ activeTab, onSelect, chatUnread = 0 }: BottomNavProps) {
  return (
    <nav
      aria-label="Match centre sections"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#24324d] bg-[#0b1120]/95 backdrop-blur-md lg:hidden"
    >
      <div
        role="tablist"
        aria-label="Mobile match tabs"
        className="mx-auto grid max-w-lg grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)]"
      >
        {ITEMS.map((item) => {
          const Icon = item.icon
          const selected = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelect(item.id)}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400 ${
                selected ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {selected ? (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-400" />
              ) : null}
              <span className="relative">
                <Icon className="h-4.5 w-4.5" />
                {item.id === 'chat' && chatUnread > 0 && !selected ? (
                  <span className="absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-slate-950">
                    {chatUnread > 9 ? '9+' : chatUnread}
                  </span>
                ) : null}
              </span>
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
