export type Visibility = "public" | "logged_in" | "members" | "staff" | "disabled"

export type SiteNavEntry = {
  id: string
  label: string
  href?: string
  enabled: boolean
  visibility: Visibility
  children?: SiteNavEntry[]
}

export type SiteSectionConfig = {
  id: string
  label: string
  route: string
  enabled: boolean
  visibility: Visibility
  includeInApp: boolean
  includeOnHomepage: boolean
}

export type SiteFeatureConfig = Record<string, boolean>

export type FooterLink = { id: string; label: string; href: string; enabled: boolean }
export type FooterGroup = { id: string; title: string; enabled: boolean; links: FooterLink[] }
export type SiteFooterConfig = { groups: FooterGroup[]; utilityLinks: FooterLink[] }

export type SitePlatformConfig = {
  navigation: SiteNavEntry[]
  sections: SiteSectionConfig[]
  features: SiteFeatureConfig
  footer: SiteFooterConfig
  updatedAt?: string
}

export const defaultNavigation: SiteNavEntry[] = [
  { id: "news", label: "News", enabled: true, visibility: "public", children: [
    { id: "latest", label: "Latest Stories", href: "/articles", enabled: true, visibility: "public" },
    { id: "local", label: "Local News", href: "/news", enabled: true, visibility: "public" },
    { id: "mountie-minute", label: "Mountie Minute", href: "/mountie-minute", enabled: true, visibility: "public" },
    { id: "sports", label: "Sports", href: "/sports", enabled: true, visibility: "public" },
  ]},
  { id: "opinion", label: "Opinion", enabled: true, visibility: "public", children: [
    { id: "editorials", label: "Editorials", href: "/opinion/editorials", enabled: true, visibility: "public" },
    { id: "columns", label: "Columns", href: "/columns", enabled: true, visibility: "public" },
    { id: "letters", label: "Letters to the Editor", href: "/letters", enabled: true, visibility: "public" },
    { id: "guest-opinion", label: "Submit a Guest Opinion", href: "/submit-guest-opinion", enabled: true, visibility: "public" },
    { id: "on-the-record", label: "On the Record", href: "/opinion/on-the-record", enabled: true, visibility: "public" },
  ]},
  { id: "weather", label: "Weather", href: "/weather", enabled: true, visibility: "public" },
  { id: "community", label: "Community", enabled: true, visibility: "public", children: [
    { id: "events", label: "Events", href: "/events", enabled: true, visibility: "public" },
    { id: "island-lens", label: "Island Lens", href: "/island-lens", enabled: true, visibility: "public" },
    { id: "looking-back", label: "Looking Back", href: "/looking-back", enabled: true, visibility: "public" },
    { id: "games", label: "Games", href: "/games", enabled: true, visibility: "public" },
    { id: "contests", label: "Contests", href: "/contests", enabled: true, visibility: "public" },
    { id: "election", label: "Election Guide", href: "/election", enabled: true, visibility: "public" },
    { id: "bc-election-2026", label: "B.C. Election Results", href: "/bc-election-2026", enabled: true, visibility: "public" },
    { id: "obituaries", label: "Obituaries", href: "/obituaries", enabled: true, visibility: "public" },
    { id: "ferry", label: "Ferry Info", href: "/ferry-info", enabled: true, visibility: "public" },
    { id: "notices", label: "Notices", href: "/notices", enabled: true, visibility: "public" },
  ]},
  { id: "marketplace", label: "Marketplace", href: "/marketplace", enabled: true, visibility: "public" },
  { id: "horoscopes", label: "Horoscopes", href: "/horoscope", enabled: true, visibility: "public" },
  { id: "guide", label: "Haida Gwaii Guide", enabled: false, visibility: "public", children: [
    { id: "guide-home", label: "Guide Home", href: "/explore", enabled: true, visibility: "public" },
    { id: "guide-map", label: "Island Map", href: "/explore/map", enabled: true, visibility: "public" },
    { id: "guide-travel", label: "Ferries & Travel", href: "/explore/travel", enabled: true, visibility: "public" },
    { id: "guide-cams", label: "Island Cams", href: "/explore/cams", enabled: true, visibility: "public" },
    { id: "guide-directory", label: "Directory", href: "/explore/directory", enabled: true, visibility: "public" },
  ]},
]

export const defaultSections: SiteSectionConfig[] = [
  ["news","News","/news"], ["opinion","Opinion","/opinion"], ["sports","Sports","/sports"], ["events","Events","/events"],
  ["marketplace","Marketplace","/marketplace"], ["obituaries","Obituaries","/obituaries"],
  ["island-lens","Island Lens","/island-lens"], ["looking-back","Looking Back","/looking-back"], ["games","Games","/games"], ["contests","Contests","/contests"], ["archives","Archives","/digital-paper"], ["weather","Weather","/weather"],
].map(([id,label,route]) => ({ id, label, route, enabled: true, visibility: "public" as Visibility, includeInApp: true, includeOnHomepage: true }))


export const defaultFooter: SiteFooterConfig = {
  groups: [
    { id: "news", title: "News", enabled: true, links: [
      { id: "latest", label: "Latest Stories", href: "/articles", enabled: true },
      { id: "opinion", label: "Opinion", href: "/opinion", enabled: true },
      { id: "letters", label: "Letters", href: "/letters", enabled: true },
      { id: "obituaries", label: "Obituaries", href: "/obituaries", enabled: true },
    ]},
    { id: "community", title: "Community", enabled: true, links: [
      { id: "events", label: "Events", href: "/events", enabled: true },
      { id: "looking-back", label: "Looking Back", href: "/looking-back", enabled: true },
      { id: "notices", label: "Notices", href: "/notices", enabled: true },
      { id: "games", label: "Games", href: "/games", enabled: true },
      { id: "contests", label: "Contests", href: "/contests", enabled: true },
      { id: "marketplace", label: "Marketplace", href: "/marketplace", enabled: true },
      { id: "archives", label: "Archives", href: "/digital-paper", enabled: true },
    ]},
    { id: "about", title: "About", enabled: true, links: [
      { id: "about", label: "About HGN", href: "/about", enabled: true },
      { id: "contact", label: "Contact", href: "/contact", enabled: true },
      { id: "advertise", label: "Advertise", href: "/advertise", enabled: true },
      { id: "standards", label: "Community Standards", href: "/community-standards", enabled: true },
    ]},
  ],
  utilityLinks: [
    { id: "privacy", label: "Privacy", href: "/privacy", enabled: true },
    { id: "terms", label: "Terms", href: "/terms", enabled: true },
    { id: "corrections", label: "Corrections", href: "/corrections", enabled: true },
  ],
}

export const defaultFeatures: SiteFeatureConfig = {
  marketplace: true, events: true, guide: false, obituaries: true, polls: true, newsletter: true,
  reader_accounts: true, membership: true, weather: true, tides: true, emergency_alerts: true, island_lens: true,
}

export const defaultSitePlatformConfig: SitePlatformConfig = { navigation: defaultNavigation, sections: defaultSections, features: defaultFeatures, footer: defaultFooter }

function addNewGamesLinks(navigation: SiteNavEntry[], sections: SiteSectionConfig[], footer: SiteFooterConfig) {
  const nav = navigation.map((entry) => {
    const children = [...(entry.children || [])]
    if (entry.id === "opinion") {
      if (!children.some((child) => child.id === "on-the-record")) children.push({ id: "on-the-record", label: "On the Record", href: "/opinion/on-the-record", enabled: true, visibility: "public" as Visibility })
      return { ...entry, children }
    }
    if (entry.id !== "community") return entry
    if (!children.some((child) => child.id === "looking-back")) children.splice(2, 0, { id: "looking-back", label: "Looking Back", href: "/looking-back", enabled: true, visibility: "public" as Visibility })
    if (!children.some((child) => child.id === "games")) children.push({ id: "games", label: "Games", href: "/games", enabled: true, visibility: "public" as Visibility })
    if (!children.some((child) => child.id === "contests")) children.push({ id: "contests", label: "Contests", href: "/contests", enabled: true, visibility: "public" as Visibility })
    if (!children.some((child) => child.id === "bc-election-2026")) children.push({ id: "bc-election-2026", label: "B.C. Election Results", href: "/bc-election-2026", enabled: true, visibility: "public" as Visibility })
    return { ...entry, children }
  })
  const nextSections = sections
    .concat(sections.some((section) => section.id === "contests") ? [] : [{ id: "contests", label: "Contests", route: "/contests", enabled: true, visibility: "public" as Visibility, includeInApp: true, includeOnHomepage: true }])
    .concat(sections.some((section) => section.id === "looking-back") ? [] : [{ id: "looking-back", label: "Looking Back", route: "/looking-back", enabled: true, visibility: "public" as Visibility, includeInApp: true, includeOnHomepage: true }])
  const groups = footer.groups.map((group) => {
    if (group.id !== "community") return group
    const links = [...group.links]
    if (!links.some((link) => link.id === "looking-back")) links.splice(1, 0, { id: "looking-back", label: "Looking Back", href: "/looking-back", enabled: true })
    if (!links.some((link) => link.id === "contests")) links.push({ id: "contests", label: "Contests", href: "/contests", enabled: true })
    return { ...group, links }
  })
  return { nav, nextSections, footer: { ...footer, groups } }
}

export function normalizeSitePlatformConfig(value: Partial<SitePlatformConfig> | null | undefined): SitePlatformConfig {
  const navigation = Array.isArray(value?.navigation) ? value!.navigation : defaultNavigation
  const sections = Array.isArray(value?.sections) ? value!.sections : defaultSections
  const footer = value?.footer && Array.isArray(value.footer.groups) ? value.footer : defaultFooter
  const withGames = addNewGamesLinks(navigation, sections, footer)
  return {
    navigation: withGames.nav,
    sections: withGames.nextSections,
    features: { ...defaultFeatures, ...(value?.features || {}), guide: false },
    footer: withGames.footer,
    updatedAt: value?.updatedAt,
  }
}
