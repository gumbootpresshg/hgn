import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export const runtime = "nodejs"

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon || !service) return NextResponse.json({ error: "Event submission is temporarily unavailable. Please try again." }, { status: 503 })
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return NextResponse.json({ error: "Please sign in again to submit your event." }, { status: 401 })
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: identity, error: authError } = await auth.auth.getUser(token)
  if (authError || !identity.user) return NextResponse.json({ error: "Please sign in again to submit your event." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid event submission." }, { status: 400 })
  const str = (key: string, max: number) => typeof body[key] === "string" ? body[key].trim().slice(0, max) : ""
  const title = str("title", 200), description = str("description", 5000), location = str("location", 300), community = str("community", 100)
  const start = str("start_date", 10), end = str("end_date", 10) || start
  if (!title || !description || !location || !community || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) return NextResponse.json({ error: "Check the required event details and dates." }, { status: 400 })
  const image = str("image_url", 2000)
  if (image) {
    try {
      const parsed = new URL(image), base = new URL(url)
      if (parsed.origin !== base.origin || !parsed.pathname.startsWith("/storage/v1/object/public/hgn-media/events/") || parsed.search || parsed.hash) throw new Error()
    } catch { return NextResponse.json({ error: "Please upload the event photo using the form." }, { status: 400 }) }
  }
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const row = { user_id: identity.user.id, title, description, location, community, contact_name: str("contact_name", 200), contact_email: str("contact_email", 320), contact_phone: str("contact_phone", 60), is_all_day: body.is_all_day === true, start_date: start, end_date: end, start_time: body.is_all_day ? null : str("start_time", 8) || null, end_time: body.is_all_day ? null : str("end_time", 8) || null, image_url: image || null, status: "pending", updated_at: new Date().toISOString() }
  const saved = await admin.from("event_submissions").insert(row).select("id").single()
  if (saved.error || !saved.data) { console.error("Event submission failed", saved.error); return NextResponse.json({ error: "Could not save your event. Please try again." }, { status: 500 }) }

  // Default to human review on any missing configuration, quota, or AI error.
  let safe = false
  try {
    const since = new Date(Date.now() - 86400000).toISOString()
    const count = await admin.from("event_submissions").select("id", { count: "exact", head: true }).eq("user_id", identity.user.id).gte("created_at", since)
    const key = process.env.OPENAI_API_KEY
    if (identity.user.email_confirmed_at && key && !count.error && (count.count ?? 99) <= 5) {
      const input: any[] = [{ type: "text", text: `${title}\n${description}\n${location}\n${community}` }]
      if (image) input.push({ type: "image_url", image_url: { url: image } })
      const response = await fetch("https://api.openai.com/v1/moderations", { method: "POST", headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: "omni-moderation-latest", input }), signal: AbortSignal.timeout(12000) })
      const result = response.ok ? await response.json() : null
      safe = Boolean(response.ok && Array.isArray(result?.results) && result.results.length > 0 && result.results.every((entry: any) => entry.flagged === false))
    }
  } catch (error) { console.error("Event safety check failed", error instanceof Error ? error.name : "unknown") }
  if (!safe) return NextResponse.json({ status: "pending" })

  const publicEvent = { title, description, event_date: start, start_date: start, end_date: end, start_time: row.start_time, end_time: row.end_time, is_all_day: row.is_all_day, location, community, organizer_name: row.contact_name || null, organizer_email: row.contact_email || null, organizer_phone: row.contact_phone || null, image_url: row.image_url, status: "published", source: "submitted", updated_at: row.updated_at }
  const published = await admin.from("events").insert(publicEvent).select("id").single()
  if (published.error || !published.data) { console.error("Automatic event publishing failed", published.error); return NextResponse.json({ status: "pending" }) }
  const linked = await admin.from("event_submissions").update({ status: "approved", published_event_id: published.data.id, updated_at: new Date().toISOString() }).eq("id", saved.data.id)
  if (linked.error) console.error("Published event could not be linked to submission", linked.error)
  return NextResponse.json({ status: "published", id: published.data.id })
}
