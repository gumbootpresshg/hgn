"use client"

import { useEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase"
import NewsletterAdminNav from "@/components/NewsletterAdminNav"

async function auth() { return (await supabase.auth.getSession()).data.session?.access_token || "" }
const blank = { advertiser_name: "", placement: "top_banner", creative_url: "", destination_url: "", alt_text: "", start_date: "", end_date: "", status: "active", inventory_status: "sold", operations_campaign_ref: "", internal_note: "", sort_order: 100 }

export default function NewsletterAdvertising() {
  const [items, setItems] = useState<any[]>([])
  const [form, setForm] = useState<any>({ ...blank })
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState<"upload" | "save" | null>(null)
  const [loading, setLoading] = useState(true)
  const saved = useRef(JSON.stringify(blank))
  const dirty = JSON.stringify(form) !== saved.current

  async function load() {
    setLoading(true)
    try {
      const response = await fetch("/api/newsletters/advertising", { headers: { Authorization: `Bearer ${await auth()}` }, cache: "no-store" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Could not load advertising.")
      setItems(result.campaigns || [])
      return true
    } catch (error: any) { setMessage(error.message || "Could not load advertising."); return false }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  function choose(campaign: any) {
    if (busy) return
    if (dirty && !window.confirm("Discard unsaved campaign changes?")) return
    const next = campaign ? { ...campaign } : { ...blank }
    saved.current = JSON.stringify(next); setForm(next); setMessage("")
  }

  async function upload(file: File) {
    if (busy) return
    setBusy("upload"); setMessage("")
    try {
      const response = await fetch("/api/newsletters/advertising/upload-url", { method: "POST", headers: { Authorization: `Bearer ${await auth()}`, "Content-Type": "application/json" }, body: JSON.stringify({ filename: file.name, contentType: file.type, size: file.size }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Could not prepare upload.")
      const { error } = await supabase.storage.from(result.bucket).uploadToSignedUrl(result.path, result.token, file)
      if (error) throw error
      setForm((current: any) => ({ ...current, creative_url: result.publicUrl }))
      setMessage("Image uploaded. Save the campaign to attach it.")
    } catch (error: any) { setMessage(error.message || "Could not upload the image. Your other changes remain in the form.") }
    finally { setBusy(null) }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy("save"); setMessage("")
    try {
      const response = await fetch("/api/newsletters/advertising", { method: "POST", headers: { Authorization: `Bearer ${await auth()}`, "Content-Type": "application/json" }, body: JSON.stringify(form) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Could not save the campaign.")
      saved.current = JSON.stringify(blank); setForm({ ...blank })
      const refreshed = await load()
      setMessage(refreshed ? "Newsletter advertising saved." : "Campaign saved, but the list could not be refreshed. Refresh before making more changes.")
    } catch (error: any) { setMessage(`The save could not be confirmed: ${error.message || "connection error"}. Your changes remain in the form; check the campaign list before retrying to avoid duplicates.`) }
    finally { setBusy(null) }
  }

  return <main className="mx-auto max-w-6xl px-4 py-10">
    <p className="text-sm font-black uppercase tracking-widest text-hgnBlue">Newsletter</p><h1 className="mt-2 text-4xl font-black text-hgnNavy">Advertising</h1><NewsletterAdminNav />
    {(message || busy) && <p role="status" aria-live="polite" className="mt-5 rounded-xl border bg-slate-50 p-4 font-bold">{busy === "upload" ? "Uploading image…" : busy === "save" ? "Saving campaign…" : message}</p>}
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><section className="hgn-card p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-black">Inventory & campaigns</h2><button type="button" disabled={Boolean(busy)} onClick={() => choose(null)} className="rounded-full border px-4 py-2 text-sm font-bold disabled:opacity-50">New campaign</button></div>
      {loading ? <p className="mt-4 text-sm text-slate-600">Loading campaigns…</p> : !items.length ? <p className="mt-4 text-sm text-slate-600">No campaigns to display.</p> : null}
      <div className="mt-4 grid gap-3">{items.map(x => <button type="button" key={x.id} disabled={Boolean(busy)} onClick={() => choose(x)} aria-pressed={form.id === x.id} className={`rounded-xl border p-4 text-left disabled:opacity-50 ${form.id === x.id ? "border-hgnBlue bg-blue-50 ring-2 ring-blue-100" : "hover:bg-slate-50"}`}><div className="flex justify-between gap-3"><b>{x.advertiser_name}</b><span className="text-sm">{x.inventory_status}</span></div><p className="mt-1 text-sm text-slate-600">{String(x.placement || "").replace("_", " ")} · {x.status}</p>{x.creative_url && <img src={x.creative_url} alt="" className="mt-3 max-h-24 max-w-full object-contain" />}</button>)}</div></section>
    <form onSubmit={save} className="hgn-card p-6"><fieldset disabled={Boolean(busy)} className="grid gap-3 disabled:opacity-70"><h2 className="text-2xl font-black">{form.id ? "Edit campaign" : "New campaign"}</h2>
      <label>Advertiser / display name<input value={form.advertiser_name || ""} onChange={e => setForm({ ...form, advertiser_name: e.target.value })} /></label>
      <div className="grid gap-3 sm:grid-cols-2"><label>Placement<select value={form.placement} onChange={e => setForm({ ...form, placement: e.target.value })}><option value="top_banner">Top Banner</option><option value="mid_banner">Mid-Newsletter Banner</option><option value="business_card">Business Card</option><option value="footer_sponsor">Footer Sponsor</option></select></label><label>Inventory<select value={form.inventory_status} onChange={e => setForm({ ...form, inventory_status: e.target.value })}><option value="open">Open</option><option value="reserved">Reserved</option><option value="sold">Sold</option><option value="house_ad">House Ad</option></select></label></div>
      <label>Campaign status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option value="active">Active</option><option value="paused">Paused</option><option value="completed">Completed</option><option value="house_ad">House Ad</option><option value="reserved">Reserved</option><option value="open">Open</option></select></label>
      <label>Creative image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = "" }} /></label>{form.creative_url && <img src={form.creative_url} alt="Creative preview" className="max-h-40 max-w-full object-contain" />}
      <label>Destination URL<input type="url" value={form.destination_url || ""} onChange={e => setForm({ ...form, destination_url: e.target.value })} /></label><label>Alt text<input value={form.alt_text || ""} onChange={e => setForm({ ...form, alt_text: e.target.value })} /></label>
      <div className="grid gap-3 sm:grid-cols-2"><label>Start date<input type="date" value={form.start_date || ""} onChange={e => setForm({ ...form, start_date: e.target.value })} /></label><label>End date<input type="date" value={form.end_date || ""} onChange={e => setForm({ ...form, end_date: e.target.value })} /></label></div>
      <label>Operations reference (optional)<input value={form.operations_campaign_ref || ""} onChange={e => setForm({ ...form, operations_campaign_ref: e.target.value })} /></label><label>Internal note<textarea rows={2} value={form.internal_note || ""} onChange={e => setForm({ ...form, internal_note: e.target.value })} /></label><button className="hgn-btn-primary">{busy === "save" ? "Saving…" : "Save advertising"}</button>
    </fieldset></form></div>
  </main>
}
