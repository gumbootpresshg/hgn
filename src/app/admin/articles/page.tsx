"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"

type ArticleView = "draft" | "published" | "scheduled" | "all"
const pageSize = 50

export default function AdminArticlesPage() {
  const [articles, setArticles] = useState<any[]>([])
  const [message, setMessage] = useState("")
  const [view, setView] = useState<ArticleView>("draft")
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [workingId, setWorkingId] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    async function load() {
      setLoading(true)
      setArticles([])
      let query = supabase.from("articles").select("*", { count: "exact" })
      if (view !== "all") query = query.eq("status", view)
      const { data, error, count } = await query
        .order("updated_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1)
      if (!current) return
      if (error) { setArticles([]); setTotal(0); setMessage(error.message) }
      else { setArticles(data || []); setTotal(count || 0) }
      setLoading(false)
    }
    void load()
    return () => { current = false }
  }, [view, page, refresh])

  function selectView(next: ArticleView) {
    setPage(0)
    setView(next)
  }

  async function toggleFeatured(article: any) {
    if (workingId) return
    setWorkingId(article.id)
    setMessage("")
    const currentlyFeatured = Boolean(article.is_featured || article.featured)

    try {
    const { error } = await supabase
      .from("articles")
      .update({
        is_featured: !currentlyFeatured,
        featured: !currentlyFeatured,
        featured_at: !currentlyFeatured ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", article.id)

    if (error) {
      setMessage(error.message)
    } else {
      setMessage(!currentlyFeatured ? "Article featured." : "Article unfeatured.")
      setRefresh((value) => value + 1)
    }
    } catch { setMessage("Could not update the featured story. Please try again.") }
    finally { setWorkingId(null) }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-6 py-10">
      <Link href="/admin" className="text-sm font-semibold text-slate-600">
        ← Back to Admin
      </Link>

      <section className="rounded-3xl border bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold tracking-[0.18em] text-hgnBlue">Admin</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight">Articles</h1>
        <p className="mt-3 text-slate-600">
          Manage stories, create drafts, publish articles, and choose which stories are featured on the front page.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/admin/articles/new"
            className="rounded-full bg-slate-950 px-5 py-3 text-sm font-black uppercase tracking-wide text-white"
          >
            Add Article
          </Link>

          {([['draft', 'Drafts'], ['published', 'Published'], ['scheduled', 'Scheduled'], ['all', 'All articles']] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => selectView(value)} aria-pressed={view === value} className={`rounded-full border px-5 py-3 text-sm font-black uppercase tracking-wide ${view === value ? "border-hgnBlue bg-hgnBlue text-white" : "border-slate-300 bg-white text-slate-900"}`}>
              {label}
            </button>
          ))}

          <Link
            href="/admin/content"
            className="rounded-full border px-5 py-3 text-sm font-black uppercase tracking-wide"
          >
            Content Library
          </Link>
        </div>
      </section>

      {message ? <p className="rounded-2xl bg-slate-50 p-4 text-sm">{message}</p> : null}

      <div>
        <h2 className="text-2xl font-black">{view === "draft" ? "Drafts" : view === "published" ? "Published articles" : view === "scheduled" ? "Scheduled articles" : "All articles"}</h2>
        {view === "scheduled" ? <p className="mt-2 text-sm text-slate-600">Articles scheduled in the editor appear here until the automatic publishing check runs at or after their scheduled time.</p> : null}
        {!loading ? <p className="mt-1 text-sm text-slate-600">{total} {total === 1 ? "article" : "articles"}</p> : null}
      </div>

      <section className="grid gap-4">
        {loading ? <p className="rounded-2xl border bg-white p-5 text-slate-600">Loading articles…</p> : null}
        {!loading && !articles.length && !message ? <p className="rounded-2xl border bg-white p-5 text-slate-600">No articles in this view.</p> : null}
        {articles.map((article) => {
          const featured = Boolean(article.is_featured || article.featured)

          return (
            <article key={article.id} className="rounded-3xl border bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-hgnBlue">
                    {article.status || "Article"}{featured ? " · Featured" : ""}
                  </p>
                  <h2 className="mt-2 text-xl font-black">{article.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {[article.category, article.subcategory, article.author_name || article.author]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {article.status === "scheduled" ? <p className="mt-2 text-sm font-semibold text-slate-700">{article.scheduled_for && Number.isFinite(Date.parse(article.scheduled_for)) ? `Scheduled: ${new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Vancouver" }).format(new Date(article.scheduled_for))} Pacific` : "Not queued for automatic publishing — open and schedule this article."}</p> : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/admin/articles/${article.id}`}
                    className="rounded-full border px-4 py-2 text-xs font-black uppercase tracking-wide"
                  >
                    Edit
                  </Link>

                  {article.slug && article.status === "published" ? (
                    <Link
                      href={`/articles/${article.slug}`}
                      className="rounded-full border px-4 py-2 text-xs font-black uppercase tracking-wide"
                    >
                      View
                    </Link>
                  ) : null}

                  <button
                    onClick={() => toggleFeatured(article)}
                    disabled={Boolean(workingId)}
                    aria-pressed={featured}
                    className={
                      featured
                        ? "rounded-full bg-red-600 px-4 py-2 text-xs font-black uppercase tracking-wide text-white"
                        : "rounded-full bg-slate-950 px-4 py-2 text-xs font-black uppercase tracking-wide text-white"
                    }
                  >
                    {workingId === article.id ? "Saving…" : featured ? "Unfeature" : "Feature"}
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </section>
      {total > pageSize ? <nav aria-label="Article pages" className="flex items-center gap-3"><button type="button" disabled={page === 0 || loading} onClick={() => setPage((value) => value - 1)} className="rounded-full border px-4 py-2 text-sm font-bold disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page + 1} of {Math.ceil(total / pageSize)}</span><button type="button" disabled={(page + 1) * pageSize >= total || loading} onClick={() => setPage((value) => value + 1)} className="rounded-full border px-4 py-2 text-sm font-bold disabled:opacity-40">Next</button></nav> : null}
    </main>
  )
}
