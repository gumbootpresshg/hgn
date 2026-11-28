"use client"

import Link from "next/link"
import { useState } from "react"
import { supabase } from "@/lib/supabase"
import { notifyPublicSubmission } from "@/lib/public-submission-notify"

async function uploadPhoto(file: File | null) {
  if (!file || file.size === 0) throw new Error("Please choose a photo.")
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg"
  const path = `looking-back/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from("hgn-media").upload(path, file, { upsert: false })
  if (error) throw error
  return supabase.storage.from("hgn-media").getPublicUrl(path).data.publicUrl
}

export default function LookingBackSubmitPage() {
  const [preview, setPreview] = useState("")
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    try {
      const form = new FormData(event.currentTarget)
      const photoUrl = await uploadPhoto(form.get("photo") as File | null)
      const details = [
        "LOOKING BACK PHOTO SUBMISSION",
        `Approximate date / era: ${String(form.get("era") || "Not known")}`,
        `Place: ${String(form.get("place") || "Not provided")}`,
        `Photographer / collection: ${String(form.get("credit") || "Not known")}`,
        `Caption / story: ${String(form.get("caption") || "Not provided")}`,
        `Contact phone: ${String(form.get("phone") || "Not provided")}`,
      ].join("\n")
      const { error } = await supabase.from("photo_submissions").insert({ name: form.get("name"), email: form.get("email"), caption: details, photo_url: photoUrl, status: "new" })
      if (error) throw error
      await notifyPublicSubmission("photo", { title: "Looking Back historic photo", submitterName: String(form.get("name") || ""), submitterEmail: String(form.get("email") || ""), publicAdminUrl: "/admin/submissions" })
      setDone(true)
    } catch (error: any) {
      alert(error?.message || "The photo could not be submitted. Please try again or email publisher@haidagwaiinews.com.")
    } finally { setSaving(false) }
  }

  return <main className="mx-auto max-w-3xl px-4 py-10">
    <p className="newspaper-kicker text-hgnRed">Looking Back</p>
    <h1 className="mt-2 font-serif text-5xl font-bold text-hgnNavy">Share a historic photo</h1>
    <p className="mt-3 max-w-2xl leading-7 text-stone-700">Help preserve Haida Gwaii’s visual history. Tell us what you know about the photograph, who took it, and where it came from. HGN will review every submission before it is published.</p>
    <div className="mt-6 border-y border-stone-300 bg-stone-50 p-5 text-sm leading-6 text-stone-700"><strong>Prefer email?</strong> Send the original photo and any details to <a href="mailto:publisher@haidagwaiinews.com?subject=Looking%20Back%20photo%20submission" className="font-bold underline decoration-hgnRed underline-offset-4">publisher@haidagwaiinews.com</a>. Larger scans are best sent by email. By submitting, you confirm that you own the photo or have permission to share it with HGN.</div>
    {done ? <section className="mt-7 border border-emerald-200 bg-emerald-50 p-6"><h2 className="font-serif text-2xl font-bold">Thank you for sharing this piece of history.</h2><p className="mt-2 leading-7 text-stone-700">Your photo is now in the HGN review inbox. We may contact you if we need more details.</p><Link href="/looking-back" className="mt-4 inline-block font-bold text-hgnRed hover:underline">Return to Looking Back</Link></section> : <form onSubmit={submit} className="mt-7 grid gap-5 border border-stone-300 bg-white p-5 sm:p-7"><div className="grid gap-5 sm:grid-cols-2"><label className="grid gap-1 font-bold">Your name<input required name="name" /></label><label className="grid gap-1 font-bold">Email<input required type="email" name="email" /></label></div><label className="grid gap-1 font-bold">Phone <span className="font-normal text-stone-500">(optional)</span><input name="phone" /></label><div className="grid gap-5 sm:grid-cols-2"><label className="grid gap-1 font-bold">Approximate date or era<input name="era" placeholder="e.g. 1960s or about 1948" /></label><label className="grid gap-1 font-bold">Place / community<input name="place" placeholder="e.g. Skidegate, Masset, Tlell" /></label></div><label className="grid gap-1 font-bold">Photographer or collection <span className="font-normal text-stone-500">(if known)</span><input name="credit" placeholder="Name, family collection, archive…" /></label><label className="grid gap-1 font-bold">What is happening in the photo?<textarea required name="caption" rows={6} placeholder="Names, place, approximate year, and any memory or context you can share." /></label><label className="grid gap-1 font-bold">Photo<input required name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={(event) => { const file = event.target.files?.[0]; setPreview(file ? URL.createObjectURL(file) : "") }} /></label>{preview ? <img src={preview} alt="Selected photo preview" className="max-h-[32rem] w-full object-contain" /> : null}<label className="flex items-start gap-3 border border-stone-300 p-4 text-sm leading-6"><input required type="checkbox" className="mt-1 w-auto" /> <span>I own this photo or have permission to share it with Haida Gwaii News for possible publication.</span></label><button disabled={saving} className="newspaper-button w-full justify-center">{saving ? "Submitting photo…" : "Submit historic photo"}</button></form>}
  </main>
}
