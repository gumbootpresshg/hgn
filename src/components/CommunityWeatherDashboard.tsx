import Link from "next/link"
import WeatherEmbed from "@/components/WeatherEmbed"
import LiveTideCards from "@/components/LiveTideCards"
import OfficialTidePredictions from "@/components/OfficialTidePredictions"
import { tideStations, weatherLocations } from "@/lib/haida-weather-data"

type Location = (typeof weatherLocations)[number]
type ForecastPeriod = { name: string; summary: string }
type Weather = { sourceName: string; issued: number; periods: ForecastPeriod[]; observation: { time: number; station: string; temperature: number; condition: string; wind: string } | null }

const forecastStations: Record<string, string> = { masset: "Masset", "old-massett": "Masset", "port-clements": "Masset", tlell: "Daajing Giids", skidegate: "Daajing Giids", "daajing-giids": "Daajing Giids", sandspit: "Sandspit" }
const tideStationsForTown: Record<string, string> = { masset: "masset", "old-massett": "masset", "port-clements": "port-clements", tlell: "tlell", skidegate: "daajing-giids", "daajing-giids": "daajing-giids", sandspit: "sandspit" }
const localTime = (time: number) => new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Vancouver", timeZoneName: "short" }).format(time)
const asText = (value: unknown) => typeof value === "string" ? value.trim() : ""

async function getWeather(location: Location): Promise<Weather | null> {
  try {
    const response = await fetch("https://api.weather.gc.ca/collections/citypageweather-realtime/items?bbox=-133.45,52,-131,54.4&f=json&limit=50", { next: { revalidate: 900 }, signal: AbortSignal.timeout(6000) })
    if (!response.ok) return null
    const data = await response.json()
    const desired = forecastStations[location.slug]
    // The government feed does not always contain a Daajing Giids city-page
    // feature. Use its nearby Sandspit regional forecast when needed, and
    // make the source explicit rather than presenting it as a local sensor.
    const candidates = desired === "Daajing Giids" ? [desired, "Sandspit"] : [desired]
    const features = Array.isArray(data.features) ? data.features : []
    let p: any = null, issued = NaN, periods: ForecastPeriod[] = []
    for (const name of candidates) {
      const candidate = features.find((item: any) => asText(item?.properties?.name?.en).toLowerCase() === name.toLowerCase())?.properties
      const timestamp = Date.parse(candidate?.forecastGroup?.timestamp?.en || "")
      const list = (Array.isArray(candidate?.forecastGroup?.forecasts) ? candidate.forecastGroup.forecasts : []).map((period: any) => ({ name: asText(period?.period?.textForecastName?.en || period?.period?.value?.en), summary: asText(period?.textSummary?.en) })).filter((period: ForecastPeriod) => period.name && period.summary).slice(0, 4)
      if (Number.isFinite(timestamp) && timestamp <= Date.now() + 300000 && Date.now() - timestamp <= 24 * 3600000 && list.length) { p = candidate; issued = timestamp; periods = list; break }
    }
    if (!p) return null
    const c = p?.currentConditions, time = Date.parse(c?.timestamp?.en || ""), temperature = c?.temperature?.value?.en, speed = c?.wind?.speed?.value?.en, gust = c?.wind?.gust?.value?.en
    const fresh = Number.isFinite(time) && time <= Date.now() + 300000 && Date.now() - time <= 3 * 3600000 && typeof temperature === "number" && Number.isFinite(temperature)
    const direction = asText(c?.wind?.direction?.value?.en)
    const wind = typeof speed === "number" && Number.isFinite(speed) && speed >= 0 ? speed === 0 ? "Calm" : `${direction ? `${direction} ` : ""}${Math.round(speed)} km/h${typeof gust === "number" && Number.isFinite(gust) && gust > 0 ? ` · gusts ${Math.round(gust)} km/h` : ""}` : "Not reported"
    const observation = fresh ? { time, temperature, station: asText(c?.station?.value?.en) || asText(p?.name?.en), condition: asText(c?.condition?.en) || "Condition not reported", wind } : null
    return { sourceName: asText(p?.name?.en), issued, periods, observation }
  } catch { return null }
}

export default async function CommunityWeatherDashboard({ location }: { location: Location }) {
  const weather = await getWeather(location)
  const station = tideStations.find(item => item.slug === tideStationsForTown[location.slug])
  return <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
    <header className="rounded-2xl bg-slate-950 p-6 text-white sm:p-9"><Link href="/weather" className="text-xs font-bold uppercase tracking-[.16em] text-slate-300 hover:text-white">← Island weather desk</Link><p className="mt-7 text-xs font-black uppercase tracking-[.2em] text-amber-300">Haida Gwaii News · Weather</p><h1 className="mt-2 font-serif text-4xl font-bold sm:text-6xl">{location.name} Weather</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Forecasts, nearby observations, tide predictions and marine conditions for planning your day.</p><div className="mt-5 flex flex-wrap gap-2 text-sm font-bold">{[["#forecast", "Forecast"], ["#tides", "Tides"], ["#map", "Wind & rain"], ["#satellite", "Satellite"], ["#travel", "Travel & alerts"]].map(([href,label]) => <a key={href} href={href} className="rounded-full border border-slate-600 px-4 py-2 hover:border-white">{label}</a>)}</div></header>
    <section id="forecast" className="grid gap-4 lg:grid-cols-[1fr_2fr]"><div className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-xs font-black uppercase tracking-[.16em] text-hgnRed">Latest observation</p>{weather?.observation ? <><div className="mt-3 flex items-baseline gap-3"><span className="font-serif text-5xl font-bold">{Math.round(weather.observation.temperature)}°C</span><span className="text-sm font-semibold text-stone-700">{weather.observation.condition}</span></div><p className="mt-4 text-lg font-bold">Wind {weather.observation.wind}</p><p className="mt-3 text-xs leading-5 text-stone-500">Observed at {weather.observation.station} · {localTime(weather.observation.time)}. This station may not be in {location.name}.</p></> : <p className="mt-4 text-sm leading-6 text-stone-600">A recent observation is unavailable. Check the official forecast for the latest information.</p>}</div><div className="rounded-2xl border border-stone-200 bg-white p-6"><div className="flex flex-wrap justify-between gap-2"><div><p className="text-xs font-black uppercase tracking-[.16em] text-hgnRed">Environment Canada</p><h2 className="mt-1 font-serif text-3xl font-bold">Forecast</h2></div><a href={location.forecastUrl} target="_blank" rel="noreferrer" className="text-sm font-bold text-hgnRed underline">Full official forecast ↗</a></div><p className="mt-2 text-xs leading-5 text-stone-500">{weather ? `${weather.sourceName} forecast · issued ${localTime(weather.issued)}` : `${location.forecastName} forecast`}. Local conditions may differ.</p>{weather?.periods.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{weather.periods.map((period,index) => <article key={`${period.name}-${index}`} className="rounded-xl bg-stone-50 p-4"><h3 className="text-sm font-black">{period.name}</h3><p className="mt-2 text-sm leading-6 text-stone-700">{period.summary}</p></article>)}</div> : <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">The recent forecast feed is unavailable. Open the official forecast above.</p>}</div></section>
    {station && <section id="tides" className="border-t-2 border-slate-900 pt-6"><div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-black uppercase tracking-[.16em] text-hgnRed">Canadian Hydrographic Service</p><h2 className="mt-1 font-serif text-3xl font-bold">Tides · {station.name}</h2></div><a href={station.officialUrl} target="_blank" rel="noreferrer" className="text-sm font-bold text-hgnRed underline">Official high/low tables ↗</a></div><p className="mb-4 mt-2 text-sm text-stone-600">{station.area}. Tides vary across the islands; choose the right station for your trip.</p><OfficialTidePredictions stationSlug={station.slug} officialUrl={station.officialUrl} /><details className="mt-4"><summary className="cursor-pointer text-sm font-bold text-stone-600">View approximate hourly-sample estimates</summary><div className="mt-3"><LiveTideCards stationSlug={station.slug} stationName={station.name} /></div></details></section>}
    <section id="map"><WeatherEmbed title={`${location.name} Wind & Rain`} lat={location.lat} lon={location.lon} /></section>
    <section id="satellite" className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:grid-cols-[1fr_auto]"><div><p className="text-xs font-black uppercase tracking-[.16em] text-hgnRed">Clouds & weather systems</p><h2 className="mt-1 font-serif text-3xl font-bold">Satellite imagery</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">View Environment Canada's latest available British Columbia infrared images and animation. Updates are available intermittently; check the image timestamp.</p></div><a href="https://weather.gc.ca/satellite/satellite_anim_e.html?area=bci&sat=hrpt&type=ir" target="_blank" rel="noreferrer" className="self-center rounded-full bg-slate-950 px-5 py-3 text-center text-sm font-bold text-white">Open satellite animation ↗</a></section>
    <section id="travel" className="border-t-2 border-slate-900 pt-6"><h2 className="font-serif text-3xl font-bold">Marine, travel & alerts</h2><p className="mt-2 text-sm text-stone-600">Check the forecast for your exact marine area and follow official safety instructions.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><a href={location.marineUrl} target="_blank" rel="noreferrer" className="rounded-xl border p-4 font-bold hover:border-slate-700">Marine forecasts ↗</a><a href="https://www.bchydro.com/power-outages/app/outage-map.html" target="_blank" rel="noreferrer" className="rounded-xl border p-4 font-bold hover:border-slate-700">BC Hydro outages ↗</a><a href="https://www.drivebc.ca/" target="_blank" rel="noreferrer" className="rounded-xl border p-4 font-bold hover:border-slate-700">DriveBC road conditions ↗</a><Link href="/weather/tsunami-alerts" className="rounded-xl border p-4 font-bold hover:border-slate-700">Tsunami information →</Link></div></section>
  </main>
}
