import type { Site } from "../shared/types"
import { defaultSites } from "../shared/defaults"
import { STORAGE_KEYS } from "../shared/types"

function getChrome(): any {
  return (globalThis as any).chrome as any
}

function hasChromeStorage(): boolean {
  const c = getChrome()
  return !!(c?.storage?.local)
}

async function getSites(): Promise<Site[]> {
  if (!hasChromeStorage()) {
    return [...defaultSites]
  }
  try {
    const c = getChrome()
    const result = await c.storage.local.get(STORAGE_KEYS.SITES)
    const stored = result[STORAGE_KEYS.SITES] as Site[] | undefined
    if (stored && stored.length > 0) {
      return stored.map((site) => ({
        ...defaultSites.find((d) => d.id === site.id) || {},
        ...site
      }))
    }
    await c.storage.local.set({ [STORAGE_KEYS.SITES]: defaultSites })
    return [...defaultSites]
  } catch {
    return [...defaultSites]
  }
}

function buildQueryUrl(url: string, queryText?: string): string {
  const q = queryText?.trim()
  if (!q) {
    return url
  }
  const encoded = encodeURIComponent(q)
  if (url.includes("?")) {
    return `${url}&q=${encoded}`
  }
  return `${url}?q=${encoded}`
}

async function openSiteUrl(url: string, queryText?: string): Promise<void> {
  const c = getChrome()
  if (!c?.tabs?.query || !c?.tabs?.update || !c?.tabs?.create) {
    return
  }
  try {
    const fullUrl = buildQueryUrl(url, queryText)
    const urlOrigin = new URL(url).origin
    const tabs = await c.tabs.query({})
    const existing = tabs.find((t: any) => {
      if (!t.url) return false
      try {
        return new URL(t.url).origin === urlOrigin
      } catch {
        return false
      }
    })
    if (existing?.id) {
      await c.tabs.update(existing.id, { active: true, url: fullUrl })
      if (existing.windowId !== undefined && c.windows?.update) {
        await c.windows.update(existing.windowId, { focused: true })
      }
    } else {
      await c.tabs.create({ url: fullUrl })
    }
  } catch {
    // ignore
  }
}

let rebuilding = false

async function safeRebuildContextMenus(): Promise<void> {
  if (rebuilding) {
    return
  }
  rebuilding = true
  try {
    await rebuildContextMenus()
  } finally {
    rebuilding = false
  }
}

async function rebuildContextMenus(): Promise<void> {
  const c = getChrome()
  if (!c?.contextMenus) {
    return
  }
  await new Promise<void>((resolve) => {
    c.contextMenus.removeAll(() => resolve())
  })
  const sites = await getSites()
  
  c.contextMenus.create({
    id: "aihop_root",
    title: "Aihop · AI 导航",
    contexts: ["page", "link", "action"]
  })
  
  c.contextMenus.create({
    id: "aihop_ask_root",
    title: "Aihop · AI 对话",
    contexts: ["selection"]
  })
  
  for (const site of sites) {
    c.contextMenus.create({
      id: `aihop_site_${site.id}_general`,
      parentId: "aihop_root",
      title: site.name,
      contexts: ["page", "link", "action"]
    })
    
    c.contextMenus.create({
      id: `aihop_site_${site.id}_ask`,
      parentId: "aihop_ask_root",
      title: site.name,
      contexts: ["selection"]
    })
  }
}

function setupListeners(): void {
  const c = getChrome()
  if (!c) {
    return
  }
  
  if (c.runtime?.onInstalled) {
    c.runtime.onInstalled.addListener(() => {
      safeRebuildContextMenus()
    })
  }
  
  if (c.runtime?.onStartup) {
    c.runtime.onStartup.addListener(() => {
      safeRebuildContextMenus()
    })
  }
  
  if (c.storage?.onChanged) {
    c.storage.onChanged.addListener((changes: any, areaName: string) => {
      if (areaName === "local" && changes[STORAGE_KEYS.SITES]) {
        safeRebuildContextMenus()
      }
    })
  }
  
  if (c.contextMenus?.onClicked) {
    c.contextMenus.onClicked.addListener(async (info: any) => {
      const id = info.menuItemId
      if (typeof id !== "string") {
        return
      }
      if (!id.startsWith("aihop_site_")) {
        return
      }
      
      const raw = id.slice("aihop_site_".length)
      let siteId = raw
      let withSelection = false
      
      if (raw.endsWith("_ask")) {
        siteId = raw.slice(0, -4)
        withSelection = true
      } else if (raw.endsWith("_general")) {
        siteId = raw.slice(0, -8)
      }
      
      const sites = await getSites()
      const site = sites.find((s) => s.id === siteId)
      if (!site) {
        return
      }
      
      const selection = withSelection ? info.selectionText : undefined
      await openSiteUrl(site.url, selection)
    })
  }
}

setupListeners()
safeRebuildContextMenus()
