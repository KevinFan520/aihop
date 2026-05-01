import { defaultCategories, defaultSettings, defaultSites } from "./defaults"
import type { Category, Settings, Site, StorageKey } from "./types"
import { STORAGE_KEYS } from "./types"

function getChrome(): any {
  return (globalThis as any).chrome as any
}

function hasChromeStorage(): boolean {
  const c = getChrome()
  return !!(c?.storage?.local)
}

async function getStorageItem<T>(key: StorageKey, defaultValue: T): Promise<T> {
  if (!hasChromeStorage()) {
    return defaultValue
  }
  try {
    const c = getChrome()
    const result = await c.storage.local.get(key)
    const stored = result[key]
    if (stored !== undefined && stored !== null) {
      return stored as T
    }
    return defaultValue
  } catch {
    return defaultValue
  }
}

async function setStorageItem<T>(key: StorageKey, value: T): Promise<void> {
  if (!hasChromeStorage()) {
    return
  }
  try {
    const c = getChrome()
    await c.storage.local.set({ [key]: value })
  } catch {
    // ignore
  }
}

export async function getSites(): Promise<Site[]> {
  const stored = await getStorageItem<Site[]>(STORAGE_KEYS.SITES, [])
  if (stored.length === 0) {
    await setSites(defaultSites)
    return [...defaultSites]
  }
  return stored.map((site) => ({
    ...defaultSites.find((d) => d.id === site.id) || {},
    ...site
  }))
}

export async function setSites(sites: Site[]): Promise<void> {
  await setStorageItem(STORAGE_KEYS.SITES, sites)
}

export async function updateSite(siteId: string, updates: Partial<Site>): Promise<Site[]> {
  const sites = await getSites()
  const index = sites.findIndex((s) => s.id === siteId)
  if (index !== -1) {
    sites[index] = { ...sites[index], ...updates }
    await setSites(sites)
  }
  return sites
}

export async function addSite(site: Omit<Site, "id" | "order" | "useCount" | "lastUsed" | "isPinned" | "isBuiltin">): Promise<Site> {
  const sites = await getSites()
  const newSite: Site = {
    ...site,
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    order: sites.length,
    useCount: 0,
    lastUsed: 0,
    isPinned: false,
    isBuiltin: false
  }
  sites.push(newSite)
  await setSites(sites)
  return newSite
}

export async function removeSite(siteId: string): Promise<Site[]> {
  const sites = await getSites()
  const filtered = sites.filter((s) => s.id !== siteId)
  await setSites(filtered)
  return filtered
}

export async function recordSiteUsage(siteId: string): Promise<Site[]> {
  const sites = await getSites()
  const site = sites.find((s) => s.id === siteId)
  if (site) {
    site.useCount += 1
    site.lastUsed = Date.now()
    await setSites(sites)
  }
  return sites
}

export async function getCategories(): Promise<Category[]> {
  const stored = await getStorageItem<Category[]>(STORAGE_KEYS.CATEGORIES, [])
  if (stored.length === 0) {
    await setCategories(defaultCategories)
    return [...defaultCategories]
  }
  const allCategories = [...defaultCategories]
  for (const cat of stored) {
    if (!allCategories.find((c) => c.id === cat.id)) {
      allCategories.push(cat)
    }
  }
  return allCategories.sort((a, b) => a.order - b.order)
}

export async function setCategories(categories: Category[]): Promise<void> {
  await setStorageItem(STORAGE_KEYS.CATEGORIES, categories)
}

export async function addCategory(name: string, icon?: string, color?: string): Promise<Category> {
  const categories = await getCategories()
  const newCategory: Category = {
    id: `cat-${Date.now()}`,
    name,
    icon: icon || "📁",
    color: color || "#6b7280",
    order: categories.length,
    isBuiltin: false
  }
  categories.push(newCategory)
  await setCategories(categories)
  return newCategory
}

export async function updateCategory(categoryId: string, updates: Partial<Category>): Promise<Category[]> {
  const categories = await getCategories()
  const index = categories.findIndex((c) => c.id === categoryId)
  if (index !== -1 && !categories[index].isBuiltin) {
    categories[index] = { ...categories[index], ...updates }
    await setCategories(categories)
  }
  return categories
}

export async function removeCategory(categoryId: string): Promise<{ categories: Category[]; sites: Site[] }> {
  const categories = await getCategories()
  const sites = await getSites()
  
  const filteredCategories = categories.filter((c) => c.id !== categoryId || c.isBuiltin)
  
  const updatedSites = sites.map((site) => {
    if (site.categoryId === categoryId) {
      return { ...site, categoryId: "uncategorized" }
    }
    return site
  })
  
  await setCategories(filteredCategories)
  await setSites(updatedSites)
  
  return { categories: filteredCategories, sites: updatedSites }
}

export async function getSettings(): Promise<Settings> {
  const stored = await getStorageItem<Settings>(STORAGE_KEYS.SETTINGS, defaultSettings)
  return { ...defaultSettings, ...stored }
}

export async function setSettings(settings: Partial<Settings>): Promise<Settings> {
  const current = await getSettings()
  const updated = { ...current, ...settings }
  await setStorageItem(STORAGE_KEYS.SETTINGS, updated)
  return updated
}

export function sortSites(sites: Site[], sortBy: Settings["sortBy"], showPinnedFirst: boolean): Site[] {
  const sorted = [...sites]
  
  if (showPinnedFirst) {
    sorted.sort((a, b) => {
      if (a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1
      }
      return 0
    })
  }
  
  const pinned = sorted.filter((s) => s.isPinned)
  const unpinned = sorted.filter((s) => !s.isPinned)
  
  const sortFn = (a: Site, b: Site): number => {
    switch (sortBy) {
      case "useCount":
        return b.useCount - a.useCount || b.lastUsed - a.lastUsed
      case "name":
        return a.name.localeCompare(b.name, "zh-CN")
      case "manual":
      default:
        return a.order - b.order
    }
  }
  
  return [
    ...pinned.sort(sortFn),
    ...unpinned.sort(sortFn)
  ]
}

export function filterSites(sites: Site[], searchQuery: string): Site[] {
  const query = searchQuery.trim().toLowerCase()
  if (!query) {
    return sites
  }
  return sites.filter((site) => 
    site.name.toLowerCase().includes(query) ||
    site.url.toLowerCase().includes(query)
  )
}

export function groupSitesByCategory(sites: Site[], categories: Category[]): Map<string, Site[]> {
  const groups = new Map<string, Site[]>()
  
  for (const cat of categories) {
    groups.set(cat.id, [])
  }
  groups.set("uncategorized", [])
  
  for (const site of sites) {
    const categoryId = site.categoryId || "uncategorized"
    const group = groups.get(categoryId) || groups.get("uncategorized")!
    group.push(site)
  }
  
  return groups
}

export function isDarkTheme(theme: Settings["theme"]): boolean {
  if (theme === "dark") {
    return true
  }
  if (theme === "light") {
    return false
  }
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
}
