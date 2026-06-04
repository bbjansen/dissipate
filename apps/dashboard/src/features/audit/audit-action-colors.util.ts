export function actionDotColor(action: string): string {
  if (action.includes('confirm')) return 'bg-emerald-400';
  if (action.includes('dispute')) return 'bg-amber-400';
  if (action.includes('retract')) return 'bg-red-400';
  if (action.includes('detected')) return 'bg-sky-400';
  if (action.includes('login')) return 'bg-cyan-400';
  if (action.includes('logout')) return 'bg-slate-400';
  if (action.includes('export')) return 'bg-gray-400';
  if (action.includes('acknowledge')) return 'bg-blue-400';
  if (action.includes('dismiss')) return 'bg-orange-400';
  if (action.includes('open')) return 'bg-indigo-400';
  if (action.includes('batch_ingested')) return 'bg-violet-400';
  if (action === 'config_update') return 'bg-yellow-400';
  if (action === 'system.started') return 'bg-teal-400';
  if (action.includes('enrichment_milestone')) return 'bg-pink-400';
  if (action.includes('flag')) return 'bg-rose-400';
  if (action.includes('generate')) return 'bg-purple-400';
  if (action.includes('circuit_opened') || action.includes('provider_exhausted'))
    return 'bg-red-400';
  if (action.includes('circuit_closed')) return 'bg-emerald-400';
  return 'bg-gray-400';
}

export function actionHexColor(action: string): string {
  if (action.includes('confirm')) return '#34d399';
  if (action.includes('dispute')) return '#fbbf24';
  if (action.includes('retract')) return '#f87171';
  if (action.includes('detected')) return '#38bdf8';
  if (action.includes('login')) return '#22d3ee';
  if (action.includes('logout')) return '#94a3b8';
  if (action.includes('export')) return '#9ca3af';
  if (action.includes('acknowledge')) return '#60a5fa';
  if (action.includes('dismiss')) return '#fb923c';
  if (action.includes('open')) return '#818cf8';
  if (action.includes('batch_ingested')) return '#a78bfa';
  if (action === 'config_update') return '#facc15';
  if (action === 'system.started') return '#2dd4bf';
  if (action.includes('enrichment_milestone')) return '#f472b6';
  if (action.includes('flag')) return '#fb7185';
  if (action.includes('generate')) return '#c084fc';
  if (action.includes('circuit_opened') || action.includes('provider_exhausted')) return '#f87171';
  if (action.includes('circuit_closed')) return '#34d399';
  return '#9ca3af';
}

export function actionBadgeClasses(action: string): string {
  if (action.includes('confirm'))
    return 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30';
  if (action.includes('dispute')) return 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30';
  if (action.includes('retract')) return 'bg-red-500/15 text-red-400 ring-1 ring-red-500/30';
  if (action.includes('detected')) return 'bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30';
  if (action.includes('login')) return 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30';
  if (action.includes('logout')) return 'bg-slate-500/15 text-slate-400 ring-1 ring-slate-500/30';
  if (action.includes('export'))
    return 'bg-gray-500/15 text-[var(--text-secondary)] ring-1 ring-gray-500/30';
  if (action.includes('acknowledge')) return 'bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30';
  if (action.includes('dismiss'))
    return 'bg-orange-500/15 text-orange-400 ring-1 ring-orange-500/30';
  if (action.includes('open')) return 'bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30';
  if (action.includes('batch_ingested'))
    return 'bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30';
  if (action === 'config_update')
    return 'bg-yellow-500/15 text-yellow-400 ring-1 ring-yellow-500/30';
  if (action === 'system.started') return 'bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/30';
  if (action.includes('enrichment_milestone'))
    return 'bg-pink-500/15 text-pink-400 ring-1 ring-pink-500/30';
  if (action.includes('flag')) return 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30';
  if (action.includes('generate'))
    return 'bg-purple-500/15 text-purple-400 ring-1 ring-purple-500/30';
  if (action.includes('circuit_opened') || action.includes('provider_exhausted'))
    return 'bg-red-500/15 text-red-400 ring-1 ring-red-500/30';
  if (action.includes('circuit_closed'))
    return 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30';
  return 'bg-gray-500/15 text-[var(--text-secondary)] ring-1 ring-gray-500/30';
}
