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
  return (
    <section className="overflow-hidden rounded-3xl border bg-white shadow-sm">
      <div className="border-b p-5">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-hgnBlue">Interactive Forecast Map</p>
        <h2 className="mt-1 text-2xl font-black">{title}</h2>
      </div>
      {loaded ? <iframe
        title={`${title} Windy weather map`}
        src={windyEmbedUrl(lat, lon)}
        className="h-[420px] w-full"
        loading="lazy"
      /> : <div className="bg-stone-50 p-6"><p className="text-sm text-stone-600">Explore forecast wind, rain and other layers on Windy. Modelled conditions may differ from what is observed. The map loads only when requested.</p><button type="button" onClick={() => setLoaded(true)} className="mt-4 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-700">Load wind map</button></div>}
    </section>
  )
}
