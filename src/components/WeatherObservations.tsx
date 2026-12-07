type Observation = { name: string; station: string; time: number; temperature: number; condition: string | null; speed: number | null; direction: string | null; gust: number | null }

async function observations(): Promise<Observation[]> {
  try {
    const response = await fetch("https://api.weather.gc.ca/collections/citypageweather-realtime/items?bbox=-133.45,52,-131,54.4&f=json&limit=50", { next: { revalidate: 900 }, signal: AbortSignal.timeout(6000) })
    if (!response.ok) return []
    const data = await response.json()
    return (Array.isArray(data.features) ? data.features : []).flatMap((feature: any) => {
      const p = feature?.properties, c = p?.currentConditions, name = p?.name?.en
      const time = Date.parse(c?.timestamp?.en || ""), temperature = c?.temperature?.value?.en
      if (!["Masset", "Sandspit"].includes(name) || typeof temperature !== "number" || !Number.isFinite(temperature) || !Number.isFinite(time) || Date.now() - time > 3 * 3600000 || time > Date.now() + 300000) return []
      const number = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null
      const str = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : null
      return [{ name, station: str(c?.station?.value?.en) || `${name} station`, time, temperature, condition: str(c?.condition?.en), speed: number(c?.wind?.speed?.value?.en), direction: str(c?.wind?.direction?.value?.en), gust: number(c?.wind?.gust?.value?.en) }]
    }).sort((a: Observation, b: Observation) => a.name.localeCompare(b.name))
  } catch { return [] }
}

export default async function WeatherObservations() {
  const rows = await observations()
  return <section aria-labelledby="weather-now" className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><div><p className="text-xs font-black uppercase tracking-[.16em] text-hgnRed">At the stations</p><h2 id="weather-now" className="mt-1 font-serif text-3xl font-bold">Current conditions</h2></div><span className="text-xs text-stone-500">Environment and Climate Change Canada</span></div>
    <p className="mt-2 text-sm text-stone-600">Observed at Masset and Sandspit airports—not a forecast for every community.</p>
    {rows.length ? <div className="mt-5 grid gap-4 sm:grid-cols-2">{rows.map(row => <article key={row.name} className="rounded-xl bg-stone-50 p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="text-lg font-black">{row.name}</h3><p className="text-sm text-stone-600">{row.station}</p></div><span className="font-serif text-3xl font-bold">{Math.round(row.temperature)}°C</span></div><p className="mt-3 text-sm font-semibold">{row.condition || "Condition not reported"}</p><p className="mt-1 text-sm text-stone-700">{row.speed === null ? "Wind not reported" : row.speed === 0 ? "Wind calm" : `Wind ${row.direction ? `${row.direction} ` : ""}${Math.round(row.speed)} km/h`}{row.gust !== null && row.gust > 0 ? ` · gusts ${Math.round(row.gust)} km/h` : ""}</p><p className="mt-2 text-xs text-stone-500">Observed {new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Vancouver", timeZoneName: "short" }).format(new Date(row.time))}</p></article>)}</div> : <p className="mt-4 rounded-xl bg-stone-50 p-4 text-sm text-stone-600">Recent station observations are unavailable. Use the official forecasts below for current information.</p>}
    {rows.length === 1 && <p className="mt-3 text-xs text-stone-500">The other station is not reporting a recent observation.</p>}
  </section>
}
