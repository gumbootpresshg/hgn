"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { supabase } from "@/lib/supabase"
import { haidaGwaiiCommunities, marketplaceCategories, marketplaceCommunities } from "@/lib/marketplace-options"
import { marketplaceCategoryConfig } from "@/lib/marketplace"

const jobCategoryKeywords = ["job", "jobs", "employment", "work", "hiring"]
const realEstateCategoryKeywords = [
  "real-estate",
  "real estate",
  "realestate",
  "rental",
  "rentals",
  "wanted-rentals",
  "wanted rental",
  "property",
  "properties",
  "house",
  "housing",
  "land",
  "apartment",
  "suite",
  "commercial",
]
const vehicleCategoryKeywords = [
  "vehicles-boats",
  "vehicle",
  "vehicles",
  "car",
  "cars",
  "truck",
  "trucks",
  "boat",
  "boats",
  "motorcycle",
  "motorcycles",
  "rv",
  "rvs",
  "trailer",
  "trailers",
]

type PhotoDraft = { id: string; file: File; url: string; zoom: number; x: number; y: number }

function categoryMatches(value: string, keywords: string[]) {
  const normalized = value.toLowerCase().replace(/_/g, "-")
  return keywords.some((keyword) => normalized.includes(keyword))
}

export default function SubmitClassifiedPage() {
  const [user, setUser] = useState<any>(null)
  const [permissions, setPermissions] = useState<any>(null)
  const [checking, setChecking] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [photos, setPhotos] = useState<PhotoDraft[]>([])
  const photoUrls = useRef(new Set<string>())
  const [category, setCategory] = useState("")
  const [categories, setCategories] = useState(marketplaceCategories)
  const [communities, setCommunities] = useState(haidaGwaiiCommunities)

  const isJobCategory = useMemo(() => categoryMatches(category, jobCategoryKeywords), [category])
  const isRealEstateCategory = useMemo(() => categoryMatches(category, realEstateCategoryKeywords), [category])
  const isVehicleCategory = useMemo(() => categoryMatches(category, vehicleCategoryKeywords), [category])

  useEffect(() => () => { photoUrls.current.forEach((url) => URL.revokeObjectURL(url)); photoUrls.current.clear() }, [])

  function clearPhotos() {
    photoUrls.current.forEach((url) => URL.revokeObjectURL(url))
    photoUrls.current.clear()
    setPhotos([])
  }

  function updatePhoto(id: string, changes: Partial<PhotoDraft>) {
    setPhotos((current) => current.map((photo) => photo.id === id ? { ...photo, ...changes } : photo))
  }

  useEffect(() => {
    async function check() {
      const settings = await supabase.from("classified_settings").select("label,slug,is_active").eq("setting_type", "marketplace_category").order("sort_order")
      if (!settings.error) setCategories(marketplaceCategoryConfig(settings.data || []).categories)
      const towns = await supabase.from("classified_settings").select("label,is_active").eq("setting_type", "town").order("sort_order")
      if (!towns.error) setCommunities(marketplaceCommunities(towns.data || []))
      const { data } = await supabase.auth.getUser()
      setUser(data.user)

      if (data.user) {
        const { data: perms } = await supabase
          .from("member_permissions")
          .select("*")
          .eq("user_id", data.user.id)
          .maybeSingle()
        setPermissions(perms)
      }

      setChecking(false)
    }
    check()
  }, [])

  async function optimizePhoto(photo: PhotoDraft) {
    const { file } = photo
    if (!file.type.startsWith("image/")) throw new Error("Choose image files only.")
    if (file.size > 15 * 1024 * 1024) throw new Error("Each photo must be smaller than 15 MB.")

    const sourceUrl = URL.createObjectURL(file)
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const next = new Image()
        next.onload = () => resolve(next)
        next.onerror = () => reject(new Error("This image could not be prepared. Please try a JPG, PNG, or WebP photo."))
        next.src = sourceUrl
      })
      // Match the 4:3 marketplace card. Start by showing the whole photo; the
      // reader's zoom and position are applied identically to the preview.
      const width = Math.max(4, Math.min(1600, Math.round(Math.max(image.naturalWidth, image.naturalHeight) * 4 / 3 / 4) * 4))
      const height = width * 3 / 4
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext("2d")
      if (!context) throw new Error("This browser could not optimize the image.")
      context.fillStyle = "#f1f5f9"
      context.fillRect(0, 0, width, height)
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight) * photo.zoom
      const drawWidth = image.naturalWidth * scale
      const drawHeight = image.naturalHeight * scale
      context.drawImage(image, (width - drawWidth) / 2 + width * photo.x / 100, (height - drawHeight) / 2 + height * photo.y / 100, drawWidth, drawHeight)
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Image conversion failed.")), "image/webp", 0.82)
      })
      if (blob.type !== "image/webp") throw new Error("This browser could not prepare the photo. Please try an up-to-date browser.")
      const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9.-]/g, "-") || "marketplace-photo"
      return new File([blob], `${baseName}.webp`, { type: "image/webp" })
    } finally {
      URL.revokeObjectURL(sourceUrl)
    }
  }

  async function uploadPhoto(photo: PhotoDraft) {
    if (!user) return ""

    const optimized = await optimizePhoto(photo)

    const safeName = optimized.name.replace(/[^a-zA-Z0-9.-]/g, "-")
    const path = `${user.id}/${crypto.randomUUID()}-${safeName}`

    const { error } = await supabase.storage
      .from("marketplace-photos")
      .upload(path, optimized, {
        cacheControl: "3600",
        contentType: "image/webp",
        upsert: false,
      })

    if (error) throw error

    const { data } = supabase.storage.from("marketplace-photos").getPublicUrl(path)
    return data.publicUrl
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage("")
    setSaving(true)

    try {
      if (!user) {
        setMessage("Please log in before posting.")
        return
      }

      const formElement = event.currentTarget
      const form = new FormData(formElement)
      const selectedCategory = String(form.get("category") || category).trim()
      if (!selectedCategory) {
        setMessage("Choose a category before posting your listing.")
        return
      }
      const contactEmail = String(form.get("contact_email") || "").trim()
      const contactPhone = String(form.get("phone") || "").trim()
      if (!contactEmail && !contactPhone) {
        setMessage("Please provide an email address or phone number so buyers can contact you.")
        return
      }
      const imageUrls = await Promise.all(photos.map(uploadPhoto))

      const isJob = categoryMatches(selectedCategory, jobCategoryKeywords)
      const isRealEstate = categoryMatches(selectedCategory, realEstateCategoryKeywords)
      const isVehicle = categoryMatches(selectedCategory, vehicleCategoryKeywords)

      const rawPrice = isJob ? "" : String(form.get("price") || "").replace(/[^0-9.]/g, "")
      const priceAmount = rawPrice ? Number(rawPrice) : null
      const now = new Date().toISOString()

      const payload: Record<string, any> = {
        user_id: user.id,
        owner_email: user.email,
        title: String(form.get("title") || ""),
        price: isJob ? "" : priceAmount ? String(priceAmount) : "",
        price_amount: isJob ? null : priceAmount,
        category: selectedCategory,
        listing_type: isRealEstate ? String(form.get("property_type") || selectedCategory) : isVehicle ? "vehicle" : isJob ? "job" : null,
        town: String(form.get("town") || ""),
        location: String(form.get("town") || ""),
        image_url: imageUrls[0] || "",
        photo_urls: imageUrls,
        description: String(form.get("description") || ""),
        contact_name: String(form.get("contact_name") || user.email || "HGN Marketplace User"),
        contact_email: contactEmail,
        phone: contactPhone,
        // The database safety rule changes this to pending only when a configured
        // review keyword appears in the title or description.
        status: "active",
        updated_at: now,
      }

      if (isJob) {
        payload.employment_type = String(form.get("employment_type") || "")
        payload.rate_of_pay = String(form.get("rate_of_pay") || "")
        payload.contract_amount = String(form.get("contract_amount") || "")
        payload.application_deadline = String(form.get("application_deadline") || "")
        payload.how_to_apply = String(form.get("how_to_apply") || "")
      }

      if (isRealEstate) {
        payload.property_type = String(form.get("property_type") || "")
        payload.property_address = String(form.get("property_address") || "")
        payload.bedrooms = String(form.get("bedrooms") || "")
        payload.bathrooms = String(form.get("bathrooms") || "")
        payload.square_feet = String(form.get("square_feet") || "")
        payload.lot_size = String(form.get("lot_size") || "")
      }

      if (isVehicle) {
        payload.year = String(form.get("year") || "")
        payload.make = String(form.get("make") || "")
        payload.model = String(form.get("model") || "")
        payload.mileage = String(form.get("mileage") || "")
        payload.transmission = String(form.get("transmission") || "")
        payload.colour = String(form.get("colour") || "")
      }

      const { data: savedListing, error } = await supabase
        .from("classifieds")
        .insert(payload)
        .select("status")
        .single()
      if (error) {
        setMessage(error.message)
      } else {
        setMessage(String(savedListing?.status || "").toLowerCase() === "pending" ? "Listing submitted for a quick safety review." : "Listing posted live.")
        clearPhotos()
        formElement.reset()
        setCategory("")
      }
    } catch (error: any) {
      setMessage(error?.message || "Unable to submit listing.")
    } finally {
      setSaving(false)
    }
  }

  if (checking) return <main className="mx-auto max-w-3xl px-6 py-10">Checking login…</main>

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-6 py-10">
        <section className="rounded-3xl border bg-white p-8 shadow-sm">
          <h1 className="text-4xl font-black tracking-tight">Log in to post</h1>
          <p className="mt-3 text-slate-600">HGN Marketplace requires login to reduce fake ads and help people manage their listings.</p>
          <Link href="/login" className="mt-6 inline-flex rounded-full bg-slate-950 px-5 py-3 text-sm font-bold text-white">Log in / Sign up</Link>
        </section>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-10">
      <section className="rounded-3xl border bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold tracking-[0.18em] text-hgnBlue">Marketplace</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight">Post a Listing</h1>
        <p className="mt-3 text-slate-600">
          Choose a category and the form will show the fields needed for jobs, real estate, vehicles, or regular marketplace listings. Most listings go live right away; only listings matching a safety-review keyword are held for review.
        </p>
        <Link href="/marketplace/my-listings" className="mt-4 block text-sm font-bold text-hgnBlue">Manage my listings →</Link>
      </section>

      <form onSubmit={submit} className="space-y-4 rounded-3xl border bg-white p-6 shadow-sm">
        <input name="title" required placeholder="Title" className="w-full rounded-2xl border px-4 py-3" />

        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-bold">
            Category
            <select
              name="category"
              required
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-2 w-full rounded-2xl border px-4 py-3"
            >
              <option value="" disabled>Choose a category</option>
              {categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
            </select>
          </label>

          <label className="text-sm font-bold">
            Community / Town
            <select name="town" required className="mt-2 w-full rounded-2xl border px-4 py-3">
              {communities.map((town) => <option key={town} value={town}>{town}</option>)}
            </select>
          </label>
        </div>

        {isJobCategory ? (
          <section className="rounded-2xl border bg-slate-50 p-4">
            <h2 className="text-lg font-black text-hgnNavy">Job details</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-bold">Employment type
                <select name="employment_type" className="mt-2 w-full rounded-2xl border px-4 py-3">
                  <option value="Full time">Full time</option>
                  <option value="Part time">Part time</option>
                  <option value="Contract">Contract</option>
                  <option value="Seasonal">Seasonal</option>
                  <option value="Casual">Casual</option>
                </select>
              </label>
              <label className="text-sm font-bold">Rate of pay <span className="font-normal text-slate-500">optional</span>
                <input name="rate_of_pay" placeholder="$25/hour, salary, negotiable" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Contract amount / project budget <span className="font-normal text-slate-500">optional</span>
                <input name="contract_amount" placeholder="$1,500 project, negotiable" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Application deadline <span className="font-normal text-slate-500">optional</span>
                <input name="application_deadline" type="date" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
            </div>
            <label className="mt-4 block text-sm font-bold">How to apply <span className="font-normal text-slate-500">optional</span>
              <textarea name="how_to_apply" rows={3} placeholder="Email a resume, call, apply in person, etc." className="mt-2 w-full rounded-2xl border px-4 py-3" />
            </label>
          </section>
        ) : null}

        {isRealEstateCategory ? (
          <section className="rounded-2xl border bg-slate-50 p-4">
            <h2 className="text-lg font-black text-hgnNavy">Real estate details</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-bold">Property type
                <select name="property_type" className="mt-2 w-full rounded-2xl border px-4 py-3">
                  <option value="House">House</option>
                  <option value="Rental">Rental</option>
                  <option value="Land">Land</option>
                  <option value="Cabin">Cabin</option>
                  <option value="Apartment / suite">Apartment / suite</option>
                  <option value="Commercial">Commercial</option>
                  <option value="Waterfront">Waterfront</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="text-sm font-bold">Address / area
                <input name="property_address" placeholder="Address or general area" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-4">
              <label className="text-sm font-bold">Beds
                <input name="bedrooms" type="number" min="0" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Baths
                <input name="bathrooms" type="number" min="0" step="0.5" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Sq. ft.
                <input name="square_feet" type="number" min="0" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Lot size
                <input name="lot_size" placeholder="0.5 acre" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
            </div>
          </section>
        ) : null}

        {isVehicleCategory ? (
          <section className="rounded-2xl border bg-slate-50 p-4">
            <h2 className="text-lg font-black text-hgnNavy">Vehicle / boat details</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <label className="text-sm font-bold">Year
                <input name="year" type="number" min="1900" placeholder="2020" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Make
                <input name="make" placeholder="Ford" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Model
                <input name="model" placeholder="F-150" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <label className="text-sm font-bold">Mileage / hours
                <input name="mileage" placeholder="123000 km" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
              <label className="text-sm font-bold">Transmission
                <select name="transmission" className="mt-2 w-full rounded-2xl border px-4 py-3">
                  <option value="Automatic">Automatic</option>
                  <option value="Manual">Manual</option>
                  <option value="CVT">CVT</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="text-sm font-bold">Colour
                <input name="colour" placeholder="Blue" className="mt-2 w-full rounded-2xl border px-4 py-3" />
              </label>
            </div>
          </section>
        ) : null}

        {!isJobCategory ? (
          <label className="text-sm font-bold">
            Price
            <div className="mt-2 flex overflow-hidden rounded-2xl border">
              <span className="bg-slate-100 px-4 py-3 font-black text-slate-500">$</span>
              <input name="price" inputMode="decimal" placeholder="0" className="min-w-0 flex-1 px-4 py-3 outline-none" />
            </div>
          </label>
        ) : null}

        <fieldset disabled={saving} className="space-y-4">
        <div className="text-sm font-bold">
          <label htmlFor="marketplace-photos">Photos <span className="font-normal text-slate-500">up to 3</span></label>
          <input
            id="marketplace-photos"
            name="photos"
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files || [])
              if (!files.length) return
              if (files.length > 3 || files.some((file) => !file.type.startsWith("image/") || file.size > 15 * 1024 * 1024)) {
                setMessage("Choose up to three image files, each smaller than 15 MB.")
                event.currentTarget.value = ""
                return
              }
              clearPhotos()
              setMessage("")
              setPhotos(files.map((file) => {
                const url = URL.createObjectURL(file)
                photoUrls.current.add(url)
                return { id: crypto.randomUUID(), file, url, zoom: 1, x: 0, y: 0 }
              }))
              event.currentTarget.value = ""
            }}
            className="mt-2 w-full rounded-2xl border px-4 py-3"
          />
          <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">Choose up to three photos. Choosing photos again replaces your selection. Photos are resized and optimized before upload.</span>
        </div>

        {photos.length ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">The full photo is shown by default. Use the controls to zoom and move it; the preview shows the finished listing image. The first photo is the cover.</p>
            {photos.map((photo, index) => (
              <section key={photo.id} className="grid gap-4 rounded-2xl border p-4 sm:grid-cols-2">
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt={`Photo ${index + 1} framing preview`} className="h-full w-full object-contain" style={{ transform: `translate(${photo.x}%, ${photo.y}%) scale(${photo.zoom})` }} />
                </div>
                <div className="space-y-3"><div className="flex items-center justify-between gap-2"><h3 className="font-bold">Photo {index + 1}{index === 0 ? " · Cover" : ""}</h3><button type="button" className="text-sm font-bold text-red-700 underline" onClick={() => { URL.revokeObjectURL(photo.url); photoUrls.current.delete(photo.url); setPhotos((current) => current.filter((entry) => entry.id !== photo.id)) }}>Remove</button></div>
                  <label className="block text-sm font-bold">Zoom <span className="font-normal">{photo.zoom.toFixed(1)}×</span><input aria-label={`Photo ${index + 1} zoom`} className="w-full" type="range" min="1" max="3" step="0.05" value={photo.zoom} onChange={(event) => updatePhoto(photo.id, { zoom: Number(event.target.value) })} /></label>
                  <label className="block text-sm font-bold">Move left / right<input aria-label={`Photo ${index + 1} move left or right`} className="w-full" type="range" min="-50" max="50" value={photo.x} onChange={(event) => updatePhoto(photo.id, { x: Number(event.target.value) })} /></label>
                  <label className="block text-sm font-bold">Move up / down<input aria-label={`Photo ${index + 1} move up or down`} className="w-full" type="range" min="-50" max="50" value={photo.y} onChange={(event) => updatePhoto(photo.id, { y: Number(event.target.value) })} /></label>
                  <button type="button" className="text-sm font-bold text-hgnBlue underline" onClick={() => updatePhoto(photo.id, { zoom: 1, x: 0, y: 0 })}>Reset to full photo</button>
                </div>
              </section>
            ))}
          </div>
        ) : null}
        </fieldset>

        <textarea name="description" required placeholder="Description" rows={6} className="w-full rounded-2xl border px-4 py-3" />
        <input name="contact_name" placeholder="Contact name" className="w-full rounded-2xl border px-4 py-3" />
        <input name="contact_email" type="email" defaultValue={user.email || ""} placeholder="Contact email" className="w-full rounded-2xl border px-4 py-3" />
        <input name="phone" placeholder="Phone, optional" className="w-full rounded-2xl border px-4 py-3" />

        <button disabled={saving} className="rounded-full bg-slate-950 px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
          {saving ? "Posting..." : "Post Listing"}
        </button>
        {message ? <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">{message}</p> : null}
      </form>
    </main>
  )
}
