export interface ZoneAccentStyle {
  dot: string
  border: string
  activeTab: string
  badge: string
  leftStripe: string
  hoverBorder: string
}

const ACCENT_MAP: Record<string, ZoneAccentStyle> = {
  amber: {
    dot: 'bg-amber-400',
    border: 'border-amber-500/35',
    activeTab: 'bg-amber-500/15 border-amber-400/60 text-amber-200',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    leftStripe: 'bg-amber-400',
    hoverBorder: 'hover:border-amber-400/60',
  },
  sky: {
    dot: 'bg-sky-400',
    border: 'border-sky-500/35',
    activeTab: 'bg-sky-500/15 border-sky-400/60 text-sky-200',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    leftStripe: 'bg-sky-400',
    hoverBorder: 'hover:border-sky-400/60',
  },
  violet: {
    dot: 'bg-violet-400',
    border: 'border-violet-500/35',
    activeTab: 'bg-violet-500/15 border-violet-400/60 text-violet-200',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    leftStripe: 'bg-violet-400',
    hoverBorder: 'hover:border-violet-400/60',
  },
  rose: {
    dot: 'bg-rose-400',
    border: 'border-rose-500/35',
    activeTab: 'bg-rose-500/15 border-rose-400/60 text-rose-200',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    leftStripe: 'bg-rose-400',
    hoverBorder: 'hover:border-rose-400/60',
  },
  emerald: {
    dot: 'bg-emerald-400',
    border: 'border-emerald-500/35',
    activeTab: 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    leftStripe: 'bg-emerald-400',
    hoverBorder: 'hover:border-emerald-400/60',
  },
  cyan: {
    dot: 'bg-cyan-400',
    border: 'border-cyan-500/35',
    activeTab: 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    leftStripe: 'bg-cyan-400',
    hoverBorder: 'hover:border-cyan-400/60',
  },
  indigo: {
    dot: 'bg-indigo-400',
    border: 'border-indigo-500/35',
    activeTab: 'bg-indigo-500/15 border-indigo-400/60 text-indigo-200',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    leftStripe: 'bg-indigo-400',
    hoverBorder: 'hover:border-indigo-400/60',
  },
  red: {
    dot: 'bg-red-400',
    border: 'border-red-500/40',
    activeTab: 'bg-red-500/15 border-red-400/65 text-red-200',
    badge: 'bg-red-500/15 text-red-300 border-red-500/35',
    leftStripe: 'bg-red-500',
    hoverBorder: 'hover:border-red-400/60',
  },
}

const DEFAULT_ACCENT: ZoneAccentStyle = ACCENT_MAP.sky!

export function getZoneAccent(accentToken?: string): ZoneAccentStyle {
  if (!accentToken) return DEFAULT_ACCENT
  return ACCENT_MAP[accentToken] ?? DEFAULT_ACCENT
}

export function formatFrequencyHeat(frequency?: number): string {
  if (!frequency || frequency <= 0) return ''
  if (frequency >= 1_000_000) {
    return `${(frequency / 1_000_000).toFixed(1)}M`
  }
  if (frequency >= 1_000) {
    return `${Math.round(frequency / 1_000)}K`
  }
  return String(frequency)
}
