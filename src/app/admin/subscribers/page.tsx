"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { supabase } from "@/lib/supabase"

async function token() { return (await supabase.auth.getSession()).data.session?.access_token || "" }

export default function AdminSubscribersPage() {
  const [rows, setRows] = useState<any[]>([]), [total, setTotal] = useState(0)
  const [q, setQ] = useState(""), [status, setStatus] = useState("")
  const [msg, setMsg] = useState("Loading newsletter subscribers…"), [busy, setBusy] = useState(false)
  const [working, setWorking] = useState<{ id: string; action: "welcome" | "delete" } | null>(null)
  async function load() {
    setBusy(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set("q", q.trim())
      if (status) params.set("status", status)
      const r = await fetch(`/api/newsletters/subscribers?${params}`, { headers: { Authorization: `Bearer ${await token()}` }, cache: "no-store" })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) setMsg(j.error || "Could not load newsletter subscribers.")
      else { setRows(j.subscribers || []); setTotal(j.total || 0); setMsg("") }
    } catch { setMsg("Could not load newsletter subscribers. Please try again.") }
    finally { setBusy(false) }
  }
  useEffect(() => { void load() }, [])
  function csv() {
    const head = ["name", "email", "town", "status", "frequency", "products", "source", "created_at", "welcome_status"]
    const body = rows.map(row => head.map(key => `"${String(key === "products" ? (row.newsletter_product_slugs || []).join("; ") : key === "welcome_status" ? row.welcome?.status || "" : row[key] ?? "").replaceAll('"', '""')}"`).join(","))
    const url = URL.createObjectURL(new Blob([[head.join(","), ...body].join("\n")], { type: "text/csv" }))
    const a = document.createElement("a"); a.href = url; a.download = "hgn-newsletter-subscribers.csv"; a.click(); URL.revokeObjectURL(url)
  }
  async function resend(id: string) {
    if (busy) return
    setWorking({ id, action: "welcome" })
    setBusy(true)
    try {
      const r = await fetch("/api/newsletters/subscribers", { method: "POST", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: JSON.stringify({ action: "send_welcome", subscriber_id: id }) })
      const j = await r.json().catch(() => ({}))
      await load()
      setMsg(r.ok ? (j.welcome?.sent ? "Welcome email accepted by Resend." : j.welcome?.reason || "Welcome email could not be sent.") : (j.error || "Could not send welcome email."))
    } catch { setMsg("Could not send the welcome email. Please try again.") }
    finally { setBusy(false); setWorking(null) }
  }
  async function remove(row: any) {
    if (busy || !row.email) return
    if (!window.confirm(`Permanently delete newsletter subscriber ${row.email}? This removes their newsletter subscription record and preferences. It does not delete their HGN login. Deleting an unsubscribed record also removes that opt-out record. This cannot be undone.`)) return
    setWorking({ id: row.id, action: "delete" })
    setBusy(true)
    try {
      const r = await fetch("/api/newsletters/subscribers", { method: "DELETE", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: JSON.stringify({ subscriber_id: row.id, confirm_email: row.email, confirmed: true }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || "Could not delete the subscriber.")
      await load()
      setMsg(`Deleted newsletter subscriber ${row.email}. Their HGN login was not deleted.`)
    } catch (error: any) { setMsg(error.message || "Could not delete the subscriber.") }
    finally { setBusy(false); setWorking(null) }
  }
  return <main className="mx-auto max-w-7xl px-4 py-10">
    <div className="flex flex-col gap-4 border-b pb-6 md:flex-row md:items-end md:justify-between"><div><p className="text-sm font-black uppercase tracking-widest text-hgnBlue">Newsletter</p><h1 className="mt-2 text-5xl font-black text-hgnNavy">Subscribers</h1><p className="mt-2 text-slate-600">Canonical HGN newsletter subscribers. Older audience lists are not used for newsletter delivery.</p></div><div className="flex flex-wrap gap-2"><Link href="/admin/newsletter" className="hgn-btn-dark">Newsletter dashboard</Link><button onClick={csv} disabled={!rows.length} className="hgn-btn-primary">Export CSV</button></div></div>
    {msg && <p role="status" className="mt-5 rounded-xl border bg-slate-50 p-4 font-bold">{msg}</p>}
    <section className="mt-6 flex flex-col gap-3 rounded-2xl border bg-white p-4 md:flex-row"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search email or name" className="flex-1"/><select value={status} onChange={e => setStatus(e.target.value)} className="md:w-48"><option value="">All statuses</option><option value="active">Active</option><option value="unsubscribed">Unsubscribed</option></select><button onClick={() => void load()} disabled={busy} className="hgn-btn-primary">{busy ? "Working…" : "Search"}</button></section>
    <p className="mt-4 text-sm font-bold text-slate-600">{total} subscriber{total === 1 ? "" : "s"} · newest first</p>
    <div className="hgn-card mt-4 overflow-x-auto"><table className="w-full min-w-[950px] text-left text-sm"><thead className="bg-slate-50"><tr>{["Subscriber", "Status", "Products", "Source", "Joined", "Welcome email", "Actions"].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-t align-top"><td className="p-3"><b>{row.name || "—"}</b><div className="text-slate-600">{row.email}</div>{row.town && <div className="text-slate-500">{row.town}</div>}</td><td className="p-3"><b className={row.status === "active" ? "text-green-700" : "text-slate-600"}>{row.status}</b><div className="text-slate-500">{row.frequency}</div></td><td className="p-3">{(row.newsletter_product_slugs || []).join(", ") || "—"}</td><td className="p-3">{row.source || "—"}</td><td className="p-3">{row.created_at ? new Date(row.created_at).toLocaleString() : "—"}</td><td className="p-3"><b>{row.welcome?.status || "Not sent"}</b>{row.welcome?.error_message && <div className="mt-1 max-w-48 text-xs text-red-700">{row.welcome.error_message}</div>}</td><td className="p-3"><div className="flex flex-wrap gap-2"><button onClick={() => void resend(row.id)} disabled={busy} className="rounded-lg border px-3 py-2 font-bold text-hgnNavy disabled:opacity-50">{working?.id === row.id && working?.action === "welcome" ? "Sending…" : "Send welcome"}</button><button onClick={() => void remove(row)} disabled={busy || !row.email} className="rounded-lg border border-red-300 px-3 py-2 font-bold text-red-700 disabled:opacity-50">{working?.id === row.id && working?.action === "delete" ? "Deleting…" : "Delete"}</button></div></td></tr>)}</tbody></table>{!rows.length && !busy && <div className="p-8 text-slate-600">No newsletter subscribers match this search.</div>}</div>
  </main>
}
