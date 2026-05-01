export type Site = {
  id: string
  name: string
  url: string
  categoryId?: string
  order: number
  useCount: number
  lastUsed: number
  isPinned: boolean
  isBuiltin: boolean
}

export type Category = {
  id: string
  name: string
  icon?: string
  color?: string
  order: number
  isBuiltin: boolean
}

export type Settings = {
  theme: "light" | "dark" | "auto"
  sortBy: "manual" | "useCount" | "name"
  showPinnedFirst: boolean
}

export type StorageKey = "aihop_sites" | "aihop_categories" | "aihop_settings"

export const STORAGE_KEYS: Record<string, StorageKey> = {
  SITES: "aihop_sites",
  CATEGORIES: "aihop_categories",
  SETTINGS: "aihop_settings"
}
