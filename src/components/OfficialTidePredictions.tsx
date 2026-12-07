"use client"

import { useEffect, useState } from "react"

type Event = { type: "High" | "Low"; time: string; heightMetres: number }
type Result = { events: Event[]; error?: string; sourceUrl?: string }

export default function OfficialTidePredictions({ stationSlug, officialUrl }: { stationSlug: string; officialUrl: string }) {
  const [result, setResult] = useState<Result | null>(null)
  useEffect(() => {
    let cancelled = false
    fetch(`/api/tides/${stationSlug}/predictions`, { cache: "no-store" }).then(response => { if (!response.ok) throw new Error(); return response.json() }).then(data => { if (!cancelled) setResult(data) }).catch(() => { if (!cancelled) setResult({ events: [], error: "Predictions are unavailable. Check the official station table." }) })
    return () => { cancelled = true }
  }, [stationSlug])
  return <div className="rounded-2xl border bg-white p-5"><h3 className="font-serif text-2xl font-bold">Upcoming predicted tides</h3><p className="mt-1 text-xs leading-5 text-stone-600">High/low prediction times and heights from the Canadian Hydrographic Service. High/low labels are determined by comparing adjacent predictions.</p>{!result ? <p className="mt-4 text-sm text-stone-500">Loading predictions…</p> : result.events?.length ? <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{result.events.map(item => <div key={item.time} className="rounded-xl bg-slate-50 p-4"><div className="flex justify-between gap-3"><strong>{item.type}</strong><strong>{item.heightMetres.toFixed(2)} m</strong></div><p className="mt-2 text-sm text-stone-600">{new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Vancouver", timeZoneName: "short" }).format(new Date(item.time))}</p></div>)}</div> : <p className="mt-4 text-sm text-amber-800">{result.error || "No reliably classified upcoming predictions were returned."}</p>}<p className="mt-4 text-xs leading-5 text-stone-600">Predictions are not observed water levels. Always consult the <a href={officialUrl} target="_blank" rel="noreferrer" className="font-bold text-hgnRed underline">official station table</a> for navigation and marine travel.</p></div>
}
