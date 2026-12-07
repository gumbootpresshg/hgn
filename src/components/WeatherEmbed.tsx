"use client"

import { useState } from "react"
import { windyEmbedUrl } from "@/lib/haida-weather-data"

export default function WeatherEmbed({
  title,
  lat,
  lon,
}: {
  title: string
  lat: number
  lon: number
}) {
  const [loaded, setLoaded] = useState(false)
  const [overlay, setOverlay] = useState<"wind" | "rain">("wind")
  return (
    <section className="overflow-hidden rounded-3xl border bg-white shadow-sm">
      <div className="border-b p-5">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-hgnBlue">Interactive Forecast Map</p>
        <h2 className="mt-1 text-2xl font-black">{title}</h2>
      </div>
      {loaded ? <><div className="flex gap-2 border-b p-3" aria-label="Forecast map layer">{(["wind", "rain"] as const).map(layer => <button key={layer} type="button" aria-pressed={overlay === layer} onClick={() => setOverlay(layer)} className={`rounded-full px-4 py-2 text-sm font-bold ${overlay === layer ? "bg-slate-950 text-white" : "border bg-white text-slate-800"}`}>{layer === "wind" ? "Wind forecast" : "Rain forecast"}</button>)}</div><iframe
        title={`${title} Windy weather map`}
        src={windyEmbedUrl(lat, lon, overlay)}
        className="h-[420px] w-full"
        loading="lazy"
      /></> : <div className="bg-stone-50 p-6"><p className="text-sm text-stone-600">Explore forecast wind and rain on Windy. Modelled conditions may differ from what is observed. The map loads only when requested.</p><button type="button" onClick={() => setLoaded(true)} className="mt-4 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-700">Load forecast map</button></div>}
    </section>
  )
}
