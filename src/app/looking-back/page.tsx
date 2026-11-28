import Link from "next/link"
import { supabase } from "@/lib/supabase"
import { getArticleImage } from "@/lib/article-images"
import { pageMetadata } from "@/lib/page-metadata"

export const metadata = pageMetadata("Looking Back", "Historic Haida Gwaii photographs, memories and the people who made them.", "/looking-back")
export const revalidate = 60

type LookingBackStory = {
  id: string
  slug: string
  title: string
  excerpt?: string | null
  body?: string | null
  category?: string | null
  section?: string | null
  subcategory?: string | null
  type?: string | null
  vertical?: string | null
  image_url?: string | null
  featured_image_url?: string | null
  hero_image_url?: string | null
  cover_image_url?: string | null
  photo_url?: string | null
  image_alt?: string | null
  image_caption?: string | null
  image_credit?: string | null
  published_at?: string | null
}

function excerpt(item: LookingBackStory) {
  const value = String(item.excerpt || item.body || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
  return value.length > 210 ? `${value.slice(0, 207).trimEnd()}…` : value
}

function displayDate(value?: string | null) {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "long", day: "numeric" }).format(date)
}

function isLookingBack(item: LookingBackStory) {
  return [item.category, item.section, item.subcategory, item.type, item.vertical, item.slug]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .includes("looking back") || item.slug.startsWith("looking-back-")
}

export default async function LookingBackPage() {
  const { data, error } = await supabase
    .from("articles")
    .select("id,slug,title,excerpt,body,category,section,subcategory,type,vertical,image_url,featured_image_url,hero_image_url,cover_image_url,photo_url,image_alt,image_caption,image_credit,published_at")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(500)

  const stories = ((data || []) as LookingBackStory[]).filter(isLookingBack)
  const lead = stories[0]
  const rest = stories.slice(1)

  return <main className="newspaper-shell py-7">
    <header className="border-b border-stone-900 pb-6 sm:flex sm:items-end sm:justify-between sm:gap-8">
      <div>
        <p className="newspaper-kicker text-hgnRed">Community archive</p>
        <h1 className="mt-2 font-serif text-5xl font-bold tracking-tight sm:text-6xl">Looking Back</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-stone-600">A window into Haida Gwaii’s past — photographs, memories and the people who recorded them.</p>
      </div>
      <Link href="/looking-back/submit" className="newspaper-button mt-5 shrink-0 sm:mt-0">Submit a historic photo</Link>
    </header>

    <section className="mt-7 border-y border-stone-300 bg-stone-50 px-5 py-4 text-sm leading-6 text-stone-700 sm:flex sm:items-center sm:justify-between sm:gap-6">
      <p><strong>Have a photo to share?</strong> Send it through the form, or email it with the story behind it to <a className="font-bold underline decoration-hgnRed underline-offset-4" href="mailto:publisher@haidagwaiinews.com?subject=Looking%20Back%20photo%20submission">publisher@haidagwaiinews.com</a>.</p>
      <Link href="/looking-back/submit" className="mt-3 inline-block shrink-0 font-bold text-hgnRed hover:underline sm:mt-0">Submission details</Link>
    </section>

    {error ? <p className="mt-7 border border-amber-200 bg-amber-50 p-5 text-amber-900">Looking Back could not load right now.</p> : null}
    {!stories.length ? <section className="mt-8 border border-dashed border-stone-300 p-8 sm:p-10"><p className="newspaper-kicker text-hgnRed">From the HGN archive</p><h2 className="mt-2 font-serif text-3xl font-bold">The first photographs are being prepared.</h2><p className="mt-3 max-w-2xl leading-7 text-stone-600">Do you have a photograph that helps tell Haida Gwaii’s story? We would love to see it, along with the names, place, approximate date and any memory you can share.</p><Link href="/looking-back/submit" className="newspaper-button mt-5">Share a photo</Link></section> : <>
      {lead ? <Link href={`/articles/${lead.slug}`} className="group mt-8 grid overflow-hidden border border-stone-300 bg-stone-950 text-white md:grid-cols-[1.2fr_.8fr]">
        <div className="min-h-[19rem] bg-stone-800">{getArticleImage(lead) ? <img src={getArticleImage(lead) || ""} alt={lead.image_alt || lead.title} className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-[1.015]" /> : null}</div>
        <div className="flex flex-col justify-end p-6 sm:p-8"><p className="newspaper-kicker text-stone-300">Looking Back{displayDate(lead.published_at) ? ` · ${displayDate(lead.published_at)}` : ""}</p><h2 className="mt-3 font-serif text-4xl font-bold leading-[1.03] group-hover:text-stone-200">{lead.title}</h2>{excerpt(lead) ? <p className="mt-4 leading-7 text-stone-200">{excerpt(lead)}</p> : null}{lead.image_caption || lead.image_credit ? <p className="mt-5 border-t border-white/25 pt-3 text-sm leading-6 text-stone-200">{lead.image_caption || "Historic Haida Gwaii photograph"}{lead.image_credit ? ` · Photo: ${lead.image_credit}` : ""}</p> : null}</div>
      </Link> : null}
      {rest.length ? <section className="mt-9 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{rest.map((story) => <Link key={story.id} href={`/articles/${story.slug}`} className="group block border-t border-stone-900 pt-3"><div className="aspect-[4/3] overflow-hidden bg-stone-200">{getArticleImage(story) ? <img src={getArticleImage(story) || ""} alt={story.image_alt || story.title} className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-[1.02]" /> : null}</div><p className="mt-3 text-[11px] font-bold uppercase tracking-[.12em] text-hgnRed">Looking Back{displayDate(story.published_at) ? ` · ${displayDate(story.published_at)}` : ""}</p><h2 className="mt-1 font-serif text-2xl font-bold leading-tight group-hover:text-hgnRed">{story.title}</h2>{excerpt(story) ? <p className="mt-2 line-clamp-3 text-sm leading-6 text-stone-600">{excerpt(story)}</p> : null}{story.image_caption || story.image_credit ? <p className="mt-3 text-xs leading-5 text-stone-500">{story.image_caption || "Historic Haida Gwaii photograph"}{story.image_credit ? ` · Photo: ${story.image_credit}` : ""}</p> : null}</Link>)}</section> : null}
    </>}
  </main>
}
