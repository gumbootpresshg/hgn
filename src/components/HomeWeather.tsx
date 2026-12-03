import Link from "next/link"

type Conditions = { name: string; station: string; temperature: number; observedAt: string; condition: string | null; windSpeed: number | null; windDirection: string | null; windGust: number | null }

export default async function HomeWeather() {
  let stations: Conditions[] = []
  try {
    const response = await fetch("https://api.weather.gc.ca/collections/citypageweather-realtime/items?bbox=-133.45,52,-131,54.4&f=json&limit=50", { next: { revalidate: 900 }, signal: AbortSignal.timeout(6000) })
    if (!response.ok) throw new Error("Weather unavailable")
    const data = await response.json()
    stations = (data.features || []).flatMap((feature: any) => {
      const p = feature?.properties
      const name = p?.name?.en
      const c = p?.currentConditions
      const temperature = c?.temperature?.value?.en
      const observedAt = c?.timestamp?.en
      const time = Date.parse(observedAt || "")
      if (!["Masset", "Sandspit"].includes(name) || typeof temperature !== "number" || !Number.isFinite(temperature) || !Number.isFinite(time) || Date.now() - time > 3 * 60 * 60 * 1000 || time > Date.now() + 5 * 60 * 1000) return []
      const speed = c?.wind?.speed?.value?.en
      const gust = c?.wind?.gust?.value?.en
      const direction = c?.wind?.direction?.value?.en
      return [{ name, station: c.station?.value?.en || `${name} station`, temperature, observedAt, condition: typeof c?.condition?.en === "string" && c.condition.en.trim() ? c.condition.en.trim() : null, windSpeed: typeof speed === "number" && Number.isFinite(speed) && speed >= 0 ? speed : null, windDirection: typeof direction === "string" && direction.trim() ? direction.trim() : null, windGust: typeof gust === "number" && Number.isFinite(gust) && gust > 0 ? gust : null }]
    }).sort((a: Conditions, b: Conditions) => a.name.localeCompare(b.name))
  } catch { /* An unavailable feed must not block the homepage. */ }

  return <section className="mt-8 border-t border-stone-300 pt-4" aria-label="Island weather">
    <div className="flex items-baseline justify-between gap-3"><h3 className="newspaper-kicker text-hgnRed">Island weather</h3><Link href="/weather" className="text-xs font-bold hover:text-hgnRed">Weather desk</Link></div>
    {stations.length ? <div className="mt-2 divide-y divide-stone-200">{stations.map((station) => <div key={station.name} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-bold">{station.name}</p><p className="mt-1 text-sm text-stone-700">{station.condition || "Condition unavailable"}</p><p className="mt-1 text-sm text-stone-700">{station.windSpeed === null ? "Wind unavailable" : station.windSpeed === 0 ? "Wind calm" : `Wind ${station.windDirection ? `${station.windDirection} ` : ""}${Math.round(station.windSpeed)} km/h`}{station.windSpeed !== null && station.windGust !== null ? ` · Gusts ${Math.round(station.windGust)} km/h` : ""}</p><p className="mt-1 text-xs text-stone-500">{station.station} · {new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: "America/Vancouver" }).format(new Date(station.observedAt))}</p></div><span className="shrink-0 font-serif text-2xl font-bold">{Math.round(station.temperature)}°C</span></div>)}</div> : <p className="mt-3 text-sm text-stone-600">Current observations are unavailable. Visit the weather desk for forecasts and alerts.</p>}
    <p className="mt-2 text-xs leading-5 text-stone-500">Observed conditions · Environment and Climate Change Canada</p>
  </section>
}
