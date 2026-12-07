import { NextResponse } from "next/server"
import { tideStations } from "@/lib/haida-weather-data"

export const dynamic = "force-dynamic"

export async function GET(_request: Request, { params }: { params: Promise<{ station: string }> }) {
  const { station } = await params
  const info = tideStations.find(item => item.slug === station)
  if (!info) return NextResponse.json({ error: "Unknown tide station" }, { status: 404 })
  try {
    const stationResponse = await fetch(`https://api-iwls.dfo-mpo.gc.ca/api/v1/stations?code=${encodeURIComponent(info.stationCode)}`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(6000) })
    if (!stationResponse.ok) throw new Error("Station lookup unavailable")
    const stations = await stationResponse.json()
    const match = Array.isArray(stations) ? stations.find((item: any) => String(item?.code) === info.stationCode) : null
    if (!match?.id) throw new Error("Station not found")
    const url = new URL(`https://api-iwls.dfo-mpo.gc.ca/api/v1/stations/${encodeURIComponent(match.id)}/data`)
    url.searchParams.set("time-series-code", "wlp-hilo")
    // Stable half-hour windows allow caching and avoid overwhelming the CHS API.
    const anchor = Math.floor(Date.now() / 1800000) * 1800000
    url.searchParams.set("from", new Date(anchor - 24 * 3600000).toISOString().replace(/\.\d{3}Z$/, "Z"))
    url.searchParams.set("to", new Date(anchor + 48 * 3600000).toISOString().replace(/\.\d{3}Z$/, "Z"))
    const response = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(6000) })
    if (!response.ok) throw new Error("High/low predictions unavailable")
    const payload = await response.json()
    if (!Array.isArray(payload)) throw new Error("Unexpected prediction response")
    const points = payload.filter(item => typeof item?.value === "number" && Number.isFinite(item.value) && typeof item.eventDate === "string" && Number.isFinite(Date.parse(item.eventDate)) && !["3", "4", "9"].includes(String(item.qcFlagCode))).sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate))
    if (points.length < 5 || points.some((point, index) => index > 0 && (Date.parse(point.eventDate) - Date.parse(points[index - 1].eventDate) < 3600000 || Date.parse(point.eventDate) - Date.parse(points[index - 1].eventDate) > 12 * 3600000))) throw new Error("Incomplete prediction sequence")
    const types = points.slice(1, -1).map((point, index) => point.value > points[index].value && point.value > points[index + 2].value ? "High" : point.value < points[index].value && point.value < points[index + 2].value ? "Low" : null)
    if (types.some((type, index) => !type || (index > 0 && types[index - 1] === type))) throw new Error("Ambiguous prediction sequence")
    const events = points.slice(1, -1).flatMap((point, index) => {
      const type = types[index]
      return type && Date.parse(point.eventDate) >= Date.now() ? [{ type, time: point.eventDate, heightMetres: point.value }] : []
    }).slice(0, 6)
    return NextResponse.json({ events, station: info.name, sourceUrl: info.officialUrl }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ events: [], station: info.name, sourceUrl: info.officialUrl, error: "High/low prediction data is unavailable. Check the official station table." }, { headers: { "Cache-Control": "no-store" } })
  }
}
