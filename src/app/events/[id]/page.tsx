import Link from "next/link"
import { notFound } from "next/navigation"
import { supabase } from "@/lib/supabase"
import { fetchPublicEvents } from "@/lib/public-events"
import { formatEventDateRange } from "@/lib/events"

export const revalidate = 60

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data, error } = await fetchPublicEvents(supabase)
  if (error) return <main className="mx-auto max-w-4xl px-6 py-10"><Link href="/events" className="font-bold text-hgnBlue">← Back to events</Link><p className="mt-6 rounded-xl border bg-white p-6">Event details are temporarily unavailable. Please try again.</p></main>
  const event = (data || []).find((item: any) => String(item.id) === id)
  if (!event) notFound()
  let website = ""
  try { const url = new URL(event.website); if (["https:", "http:"].includes(url.protocol)) website = url.href } catch { /* Invalid links are not displayed. */ }
  const email = event.contact_email || event.organizer_email
  const phone = event.contact_phone || event.organizer_phone
  const time = event.is_all_day ? "All day" : [event.start_time, event.end_time].filter(Boolean).join(" – ")
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
    <Link href="/events" className="font-bold text-hgnBlue hover:underline">← Back to events</Link>
    <article className="overflow-hidden rounded-3xl border bg-white shadow-sm">
      <div className="p-6 sm:p-8"><p className="text-xs font-black uppercase tracking-widest text-hgnBlue">Community event</p><h1 className="mt-3 font-serif text-4xl font-bold sm:text-5xl">{event.title}</h1>
        <div className="mt-5 flex flex-wrap gap-2 text-sm font-bold"><span className="rounded-full bg-blue-50 px-3 py-1 text-hgnBlue">{formatEventDateRange(event)}</span>{event.community ? <span className="rounded-full bg-slate-100 px-3 py-1">{event.community}</span> : null}{event.category ? <span className="rounded-full bg-slate-100 px-3 py-1">{event.category}</span> : null}</div>
        <dl className="mt-6 grid gap-3 text-slate-700 sm:grid-cols-2">{time ? <div><dt className="font-bold">Time</dt><dd>{time}</dd></div> : null}{event.location ? <div><dt className="font-bold">Location</dt><dd>{event.location}</dd></div> : null}{event.organizer_name ? <div><dt className="font-bold">Organizer</dt><dd>{event.organizer_name}</dd></div> : null}</dl>
      </div>
      {event.image_url ? <figure className="border-y bg-slate-100 p-3 sm:p-5"><img src={event.image_url} alt={`Poster or photo for ${event.title}`} className="mx-auto max-h-[85vh] w-auto max-w-full object-contain" /></figure> : null}
      <div className="p-6 sm:p-8">{event.description ? <><h2 className="text-2xl font-bold">About this event</h2><p className="mt-3 whitespace-pre-wrap leading-7 text-slate-700">{event.description}</p></> : null}
        <div className="mt-6 flex flex-wrap gap-3">{website ? <a href={website} target="_blank" rel="noopener noreferrer" className="rounded-full bg-slate-950 px-5 py-3 text-sm font-bold text-white">Event website ↗</a> : null}{email ? <a href={`mailto:${encodeURIComponent(email)}`} className="rounded-full border px-5 py-3 text-sm font-bold">Email organizer</a> : null}{phone ? <a href={`tel:${encodeURIComponent(phone)}`} className="rounded-full border px-5 py-3 text-sm font-bold">Call organizer</a> : null}</div>
      </div>
    </article>
  </main>
}
