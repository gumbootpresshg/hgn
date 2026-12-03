import { marketplaceCategories as defaultCategories } from "@/lib/marketplace-options"

export const marketplaceGroups = [
  {
    title: "Main Categories",
    items: [
      { label: "All Listings", slug: "all", icon: "◎" },
      { label: "Vehicles & Boats", slug: "vehicles-boats", icon: "🚗" },
      { label: "Real Estate", slug: "real-estate", icon: "🏠" },
      { label: "Rentals", slug: "rentals", icon: "🔑" },
      { label: "Jobs", slug: "jobs", icon: "💼" },
      { label: "Services", slug: "services", icon: "🛠" },
    ],
  },
  {
    title: "Buy & Sell",
    items: [
      { label: "Home", slug: "home", icon: "🛋" },
      { label: "Tools & Equipment", slug: "tools-equipment", icon: "🧰" },
      { label: "Electronics", slug: "electronics", icon: "💻" },
      { label: "Clothing & Fashion", slug: "clothing-fashion", icon: "👕" },
      { label: "Kids & Baby", slug: "kids-baby", icon: "🧸" },
      { label: "Sports & Outdoors", slug: "sports-outdoors", icon: "🏕" },
      { label: "Health & Wellness", slug: "health-wellness", icon: "🌿" },
      { label: "Hobbies, Music & Collectibles", slug: "hobbies-music-collectibles", icon: "🎸" },
      { label: "Antiques & Vintage", slug: "antiques-vintage", icon: "🕰" },
      { label: "Pets", slug: "pets", icon: "🐾" },
      { label: "Free Stuff", slug: "free-stuff", icon: "🎁" },
    ],
  },
  {
    title: "Community",
    items: [
      { label: "Tickets & Events", slug: "tickets-events", icon: "🎟" },
    ],
  },
]

export const marketplaceCategories = marketplaceGroups.flatMap((group) => group.items)

export function categoryLabel(slug?: string) {
  const value = String(slug || "home").toLowerCase()
  return marketplaceCategories.find((category) => category.slug === value)?.label || value.replaceAll("-", " ")
}

export function categoryIcon(slug?: string) {
  const value = String(slug || "home").toLowerCase()
  return marketplaceCategories.find((category) => category.slug === value)?.icon || "◎"
}

export function normalizeCategorySlug(value: unknown) {
  const slug = String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
  if (["all", "all-listings"].includes(slug)) return "all"
  if (["marketplace", "for-sale", "buy-sell"].includes(slug)) return "home"
  if (["vehicle", "vehicles", "boat", "boats", "vehicles-boats"].includes(slug)) return "vehicles-boats"
  if (["home-sale", "real-estate", "realty"].includes(slug)) return "real-estate"
  if (["rental", "rentals"].includes(slug)) return "rentals"
  if (["wanted-rental", "wanted-rentals"].includes(slug)) return "wanted-rentals"
  if (["free", "free-stuff"].includes(slug)) return "free-stuff"
  if (["tool", "tools", "equipment", "tools-equipment", "farm-industrial", "farm", "industrial"].includes(slug)) return "tools-equipment"
  return slug
}

export function normalizedCategory(item: any) {
  return normalizeCategorySlug(item?.category || item?.listing_type || "home") || "home"
}

type CategorySetting = { label: string; slug: string; is_active: boolean | null }
// v309 stripped capital letters before lowercasing. Only repair an old slug when
// it exactly matches that known bug for its own label; never guess from a prefix.
function brokenImportedSlug(label: string) {
  return label.trim().replace(/[^a-z0-9]+/g, "-").toLowerCase()
}

export function marketplaceCategoryConfig(settings: CategorySetting[]) {
  const bySlug = new Map<string, CategorySetting>()
  const aliases = new Map<string, string>()
  for (const setting of settings) {
    if (!setting.slug || !setting.label) continue
    const correct = normalizeCategorySlug(setting.label)
    const broken = brokenImportedSlug(setting.label)
    const isBroken = setting.slug === broken && setting.slug !== correct
    const target = normalizeCategorySlug(isBroken ? correct : setting.slug)
    if (!target || ["all", "notices"].includes(target)) continue
    if (isBroken) aliases.set(setting.slug, target)
    // Retired aliases are still understood for old listings, but must not
    // reappear as duplicate categories or override the current category name.
    const rawLabelSlug = setting.label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
    if (["marketplace", "for-sale", "buy-sell", "realty", "farm-industrial", "farm", "industrial", "free"].includes(isBroken ? rawLabelSlug : setting.slug)) continue
    // An explicitly configured canonical row takes precedence over imported copies.
    if (!bySlug.has(target) || setting.slug === target) bySlug.set(target, setting)
  }
  const result = defaultCategories.filter((item) => bySlug.get(item.value)?.is_active !== false).map((item) => {
    const setting = bySlug.get(item.value)
    return { value: item.value, label: setting?.label || item.label }
  })
  const known = new Set(defaultCategories.map((item) => item.value))
  for (const [slug, setting] of bySlug) {
    if (!known.has(slug) && setting.is_active !== false) result.push({ value: slug, label: setting.label })
  }
  return { categories: result, aliases }
}

export function isPostedToday(value?: string) {
  if (!value) return false
  const date = new Date(value)
  const today = new Date()
  return date.toDateString() === today.toDateString()
}

export function primaryPhoto(item: any) {
  if (Array.isArray(item?.photos) && item.photos.length > 0) return item.photos[0]
  return item?.image_url || ""
}

export function allPhotos(item: any) {
  const photos = [
    ...(Array.isArray(item?.photos) ? item.photos : []),
    ...(Array.isArray(item?.photo_urls) ? item.photo_urls : []),
    item?.image_url,
  ].filter(Boolean)
  return Array.from(new Set(photos))
}
