import Link from "next/link"
import { pageMetadata } from "@/lib/page-metadata"
export const metadata = pageMetadata("Events", "Community events, gatherings and things to do around Haida Gwaii.", "/events")
import { supabase } from "@/lib/supabase"
import { fetchPublicEvents } from "@/lib/public-events"
import { buildCalendarDays, eventDayKeysInRange, eventOverlapsRange, formatEventDateRange, formatMonthTitle } from "@/lib/events"

const eventCommunities = ["Daajing Giids", "Skidegate", "Tlell", "Port Clements", "Masset", "Old Massett", "Sandspit", "Island-wide", "Other"]

export const revalidate = 60

export default async function EventsPage({
  searchParams,
}: {
  searchParams?: Promise<{ month?: string; community?: string }>
}) {
  const params = await searchParams
  const now = new Date()
  const selectedMonth = params?.month ? new Date(`${params.month}-01T00:00:00Z`) : new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))
  const year = selectedMonth.getUTCFullYear()
  const month = selectedMonth.getUTCMonth()
  const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`
  const currentMonthKey = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)).toISOString().slice(0, 7)

  const start = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)
  const end = new Date(Date.UTC(year, month + 1, 1)).toISOString().slice(0, 10)

  const { data, error } = await fetchPublicEvents(supabase)

  const publishedEvents = (data || [])
    .sort((a: any, b: any) => {
      const aDate = String(a.start_date || a.event_date || "")
      const bDate = String(b.start_date || b.event_date || "")
      const dateCompare = aDate.localeCompare(bDate)
      if (dateCompare !== 0) return dateCompare
      return String(a.start_time || "").localeCompare(String(b.start_time || ""))
    })
  const allEvents = publishedEvents.filter((event: any) => eventOverlapsRange(event, start, end))
  const todayKey = new Date().toISOString().slice(0, 10)
  const weekEnd = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const thisWeek = publishedEvents.filter((event: any) => eventOverlapsRange(event, todayKey, weekEnd)).slice(0, 8)
  // Filters should always include every island community, not just places with an event this month.
  const communities = Array.from(new Set([...eventCommunities, ...publishedEvents.map((event: any) => event.community).filter(Boolean)]))
  const selectedCommunity = params?.community || ""

  const events = selectedCommunity
    ? allEvents.filter((event: any) => String(event.community || "") === selectedCommunity)
    : allEvents

  const eventsByDay = events.reduce((acc: Record<string, any[]>, event: any) => {
    for (const key of eventDayKeysInRange(event, start, end)) {
      acc[key] = acc[key] || []
      acc[key].push(event)
    }
    return acc
  }, {})

  const calendarDays = buildCalendarDays(year, month)
  const previous = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 7)
  const next = new Date(Date.UTC(year, month + 1, 1)).toISOString().slice(0, 7)

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-6 py-8">
      <section className="overflow-hidden rounded-3xl border border-[#0e4361] bg-[#071f35] p-5 text-white shadow-sm sm:p-7">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-red-300">Haida Gwaii Community Calendar</p>
            <h1 className="mt-2 font-serif text-4xl font-bold tracking-tight sm:text-5xl">Events</h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-stone-200">Find out what’s happening across the islands — meetings, markets, sports, performances, gatherings and important community dates.</p>
          </div>
          <Link href="/submit-event" className="rounded-full bg-white px-6 py-3 text-center text-sm font-black text-[#071f35]">Add an event →</Link>
        </div>
      </section>

      {error ? <p className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">{error.message}</p> : null}

      <section className="rounded-3xl border border-[#d9e4ea] bg-[#edf5f7] p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-[11px] font-black uppercase tracking-[0.18em] text-hgnBlue">Make plans</p><h2 className="mt-1 font-serif text-3xl font-bold text-stone-950">On this week</h2></div>
          <Link href="/submit-event" className="text-sm font-bold text-hgnRed hover:underline">Have something happening? Add it →</Link>
        </div>
        {thisWeek.length ? <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{thisWeek.map((event: any) => <Link key={event.id} href={`/events/${encodeURIComponent(event.id)}`} className="rounded-2xl border border-white bg-white p-4 shadow-sm transition hover:border-hgnRed"><p className="text-xs font-black uppercase tracking-wide text-hgnRed">{formatEventDateRange(event)}</p><h3 className="mt-2 font-serif text-xl font-bold leading-tight">{event.title}</h3><p className="mt-2 text-sm text-stone-600">{[event.is_all_day ? "All day" : event.start_time, event.location || event.community].filter(Boolean).join(" · ")}</p></Link>)}</div> : <p className="mt-4 text-sm text-stone-600">No events are published for the next seven days yet.</p>}
      </section>

      <div className="flex flex-col gap-8">
      <section id="event-calendar" className="order-2 grid scroll-mt-24 gap-6 xl:grid-cols-[minmax(0,1fr)_250px]">
        <div className="rounded-3xl border bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-hgnBlue">Calendar</p>
              <h2 className="text-3xl font-black">{formatMonthTitle(selectedMonth)}</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {monthKey !== currentMonthKey ? <Link href={`/events?month=${currentMonthKey}${selectedCommunity ? `&community=${encodeURIComponent(selectedCommunity)}` : ""}`} className="rounded-full border border-hgnRed px-3 py-2 text-sm font-bold text-hgnRed">Today</Link> : null}
              <Link href={`/events?month=${previous}${selectedCommunity ? `&community=${encodeURIComponent(selectedCommunity)}` : ""}`} className="rounded-full border px-3 py-2 text-sm font-bold">← Previous</Link>
              <Link href={`/events?month=${next}${selectedCommunity ? `&community=${encodeURIComponent(selectedCommunity)}` : ""}`} className="rounded-full border px-3 py-2 text-sm font-bold">Next →</Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-2 text-center text-xs font-black uppercase tracking-wide text-slate-500">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day}>{day}</div>)}
          </div>

          <div className="mt-4 overflow-x-auto pb-2">
          <div className="min-w-[720px] grid grid-cols-7 gap-2">
            {calendarDays.map((cell) => {
              const dayEvents = cell.date ? eventsByDay[cell.key] || [] : []
              return (
                <div key={cell.key} className={["min-h-[96px] rounded-xl border p-2", cell.date ? cell.key === todayKey ? "border-hgnRed bg-red-50/40" : "bg-white" : "bg-slate-50"].join(" ")}>
                  {cell.date ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-black">{cell.date.getUTCDate()}</span>
                        {dayEvents.length > 0 ? <span className="rounded-full bg-hgnBlue px-2 py-0.5 text-[10px] font-black text-white">{dayEvents.length}</span> : null}
                      </div>
                      <div className="mt-2 space-y-1">
                        {dayEvents.slice(0, 3).map((event: any) => (
                          <Link key={event.id} href={`/events/${encodeURIComponent(event.id)}`} className="block rounded-lg bg-[#edf5f7] px-2 py-1.5 text-left text-[11px] font-bold leading-[1.2] text-[#143d59] transition hover:bg-hgnBlue hover:text-white">
                            <span className="mr-1 text-hgnRed">{event.is_all_day ? "All day" : event.start_time || ""}</span><span className="block line-clamp-2">{event.title}</span>
                          </Link>
                        ))}
                        {dayEvents.length > 3 ? <p className="text-[11px] font-bold text-slate-400">+{dayEvents.length - 3} more</p> : null}
                      </div>
                    </>
                  ) : null}
                </div>
              )
            })}
          </div>
          </div>
        </div>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-[#d9e4ea] bg-[#f8fbfc] p-5 shadow-sm">
            <h2 className="text-2xl font-black">Filters</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/events?month=${monthKey}`} className={["rounded-full px-4 py-2 text-sm font-bold", selectedCommunity ? "border" : "bg-slate-950 text-white"].join(" ")}>All communities</Link>
              {communities.map((community: any) => (
                <Link key={community} href={`/events?month=${monthKey}&community=${encodeURIComponent(community)}`} className={["rounded-full px-4 py-2 text-sm font-bold", selectedCommunity === community ? "bg-slate-950 text-white" : "border"].join(" ")}>
                  {community}
                </Link>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-[#0e4361] bg-[#071f35] p-5 text-white shadow-sm">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-hgnBlue">HGN Events</p>
            <h2 className="mt-2 text-2xl font-black">Got an event?</h2>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Signed-in readers may post after an automatic safety check. Guest submissions are reviewed by HGN before they appear.
            </p>
            <Link href="/submit-event" className="mt-5 inline-flex rounded-full bg-white px-5 py-3 text-sm font-bold text-slate-950">
              Submit Event
            </Link>
          </section>
        </aside>
      </section>

      <section className="order-1">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold tracking-[0.18em] text-hgnBlue">Event List</p>
            <h2 className="text-3xl font-black">{formatMonthTitle(selectedMonth)} events</h2>
            <p className="mt-1 text-sm text-slate-600">{events.length} event{events.length === 1 ? "" : "s"}{selectedCommunity ? ` · ${selectedCommunity}` : ""}</p>
          </div>
          <div className="flex flex-wrap gap-2"><Link href={`/events?month=${previous}${selectedCommunity ? `&community=${encodeURIComponent(selectedCommunity)}` : ""}`} className="rounded-full border bg-white px-4 py-2 text-sm font-bold">← Previous month</Link><Link href={`/events?month=${next}${selectedCommunity ? `&community=${encodeURIComponent(selectedCommunity)}` : ""}`} className="rounded-full border bg-white px-4 py-2 text-sm font-bold">Next month →</Link><a href="#event-calendar" className="rounded-full border bg-white px-4 py-2 text-sm font-bold">Calendar & filters ↓</a></div>
        </div>

        {events.length === 0 ? (
          <p className="rounded-2xl border bg-white p-6 text-slate-600">No events found for this month.</p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {events.map((event: any) => (
              <article id={`event-${event.id}`} key={event.id} className="scroll-mt-28 rounded-3xl border bg-white shadow-sm">
                <Link href={`/events/${encodeURIComponent(event.id)}`} className="block rounded-3xl p-6 hover:border-hgnBlue focus-visible:outline focus-visible:outline-2 focus-visible:outline-hgnBlue">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-hgnBlue/10 px-3 py-1 text-xs font-black text-hgnBlue">{formatEventDateRange(event)}</span>
                  {event.community ? <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600">{event.community}</span> : null}
                  {event.category ? <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600">{event.category}</span> : null}
                </div>

                {event.image_url ? <img src={event.image_url} alt="" className="mt-4 h-48 w-full rounded-2xl bg-slate-100 object-contain" /> : null}
                <h3 className="mt-4 text-2xl font-black">{event.title}</h3>
                <p className="mt-2 text-sm font-semibold text-slate-500">
                  {[event.is_all_day ? "All day" : event.start_time, !event.is_all_day && event.end_time ? `to ${event.end_time}` : null, event.location].filter(Boolean).join(" · ")}
                </p>
                {event.description ? <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-600">{event.description}</p> : null}
                <span className="mt-4 inline-block text-sm font-bold text-hgnBlue">View event details →</span>
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
      </div>
    </main>
  )
}
