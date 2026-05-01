import type { PlasmoCSConfig } from "plasmo"
import type { Site } from "../shared/types"
import { defaultSites } from "../shared/defaults"
import { STORAGE_KEYS } from "../shared/types"

export const config: PlasmoCSConfig = {
  matches: ["*://*/*"],
  run_at: "document_idle"
}

function getChrome(): any {
  return (globalThis as any).chrome as any
}

function getQueryText(): string {
  try {
    const url = new URL(window.location.href)
    const value = url.searchParams.get("q")
    if (!value) {
      return ""
    }
    return value.trim()
  } catch {
    return ""
  }
}

function isElementEmpty(el: HTMLElement): boolean {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return !el.value.trim()
  }
  return !el.textContent?.trim()
}

function fillElement(el: HTMLElement, text: string): boolean {
  if (!isElementEmpty(el)) {
    return true
  }

  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    el.focus()
    el.value = text
    
    const inputEvent = new Event("input", { bubbles: true })
    el.dispatchEvent(inputEvent)
    
    const changeEvent = new Event("change", { bubbles: true })
    el.dispatchEvent(changeEvent)
    
    try {
      el.setSelectionRange(text.length, text.length)
    } catch {
      // 某些输入框不支持 setSelectionRange
    }
    
    const finalInputEvent = new Event("input", { bubbles: true })
    el.dispatchEvent(finalInputEvent)
  } else {
    el.focus()
    
    try {
      const selection = window.getSelection()
      if (selection) {
        selection.removeAllRanges()
        
        const range = document.createRange()
        range.selectNodeContents(el)
        selection.addRange(range)
      }
      
      try {
        document.execCommand("insertText", false, text)
      } catch {
        // execCommand 可能被 CSP 阻止，使用备选方案
        el.textContent = text
      }
    } catch {
      el.textContent = text
    }
    
    if (!el.textContent || el.textContent.trim() !== text.trim()) {
      el.textContent = text
    }
    
    const inputEvent = new InputEvent("input", { 
      bubbles: true,
      data: text,
      inputType: "insertText"
    })
    el.dispatchEvent(inputEvent)
    
    const changeEvent = new Event("change", { bubbles: true })
    el.dispatchEvent(changeEvent)
  }

  return true
}

const platformSelectors: Record<string, string[]> = {
  "chatgpt.com": [
    'textarea[id="prompt-textarea"]',
    '[data-testid="prompt-textarea"]',
    '[data-testid="send-button"] ~ textarea',
    'form textarea',
    '[role="textbox"]'
  ],
  "chat.openai.com": [
    'textarea[id="prompt-textarea"]',
    '[data-testid="prompt-textarea"]',
    '[role="textbox"]'
  ],
  "gemini.google.com": [
    '[aria-label*="输入提示"]',
    '[aria-label*="Enter a prompt"]',
    'textarea[aria-label*="prompt"]',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]'
  ],
  "claude.ai": [
    '[data-testid="message-input"]',
    '[contenteditable="true"][aria-multiline="true"]',
    'textarea',
    '[role="textbox"]'
  ],
  "perplexity.ai": [
    '[data-testid="search-input"]',
    '[placeholder*="Ask"]',
    'textarea',
    '[role="textbox"]'
  ],
  "poe.com": [
    '[data-testid="text-input"]',
    'textarea[placeholder*="Message"]',
    '[role="textbox"][contenteditable="true"]'
  ],
  "doubao.com": [
    '[class*="chat-input"]',
    'textarea[placeholder*="输入"]',
    '[contenteditable="true"][aria-label*="输入"]',
    '[role="textbox"]'
  ],
  "qianwen.com": [
    '[class*="chat-input"]',
    'textarea[placeholder*="输入"]',
    '[contenteditable="true"]',
    '[role="textbox"]'
  ],
  "chat.deepseek.com": [
    '[class*="chat-input"]',
    'textarea[placeholder*="输入"]',
    'textarea[placeholder*="Type"]',
    '[contenteditable="true"]',
    '[role="textbox"]'
  ],
  "grok.com": [
    '[class*="chat-input"]',
    'textarea[placeholder*="问"]',
    'textarea[placeholder*="Ask"]',
    '[contenteditable="true"]',
    '[role="textbox"]'
  ]
}

const commonSelectors = [
  '[role="textbox"][contenteditable="true"]',
  '[contenteditable="true"][aria-multiline="true"]',
  '[contenteditable="true"]:not([aria-hidden="true"])',
  'textarea:not([type="hidden"]):not([disabled])',
  'textarea[data-testid]',
  'textarea[aria-label]',
  'textarea[placeholder]',
  'textarea',
  'input[type="text"][placeholder*="搜索"]',
  'input[type="text"][placeholder*="搜索"]',
  'input[type="search"]',
  'input[type="text"]'
]

function getPlatformSelectors(): string[] {
  const hostname = window.location.hostname
  const selectors: string[] = []

  for (const [domain, domainSelectors] of Object.entries(platformSelectors)) {
    if (hostname.includes(domain) || hostname.endsWith(domain)) {
      selectors.push(...domainSelectors)
      break
    }
  }

  selectors.push(...commonSelectors)
  return selectors
}

function findChatInput(): HTMLElement | null {
  const selectors = getPlatformSelectors()

  for (const selector of selectors) {
    const elements = document.querySelectorAll(selector)
    for (const el of Array.from(elements)) {
      const htmlEl = el as HTMLElement
      if (
        htmlEl.offsetParent !== null &&
        !htmlEl.hasAttribute("disabled") &&
        !htmlEl.hasAttribute("aria-hidden")
      ) {
        const style = window.getComputedStyle(htmlEl)
        if (style.display !== "none" && style.visibility !== "hidden") {
          return htmlEl
        }
      }
    }
  }

  const shadowRoots = document.querySelectorAll('*')
  for (const el of Array.from(shadowRoots)) {
    if ('shadowRoot' in el && el.shadowRoot) {
      for (const selector of commonSelectors) {
        const found = el.shadowRoot.querySelector(selector)
        if (found) {
          return found as HTMLElement
        }
      }
    }
  }

  return null
}

function tryFill(text: string): boolean {
  if (!text) {
    return true
  }

  const el = findChatInput()
  if (!el) {
    return false
  }

  if (!isElementEmpty(el)) {
    return true
  }

  return fillElement(el, text)
}

async function isCurrentSiteAllowed(): Promise<boolean> {
  try {
    const c = getChrome()
    if (!c?.storage?.local) {
      const currentOrigin = new URL(window.location.href).origin
      return defaultSites.some((site) => {
        try {
          return new URL(site.url).origin === currentOrigin
        } catch {
          return false
        }
      })
    }

    const result = await c.storage.local.get(STORAGE_KEYS.SITES)
    let sites = (result[STORAGE_KEYS.SITES] || []) as Site[]

    if (sites.length === 0) {
      sites = defaultSites
    }

    const currentOrigin = new URL(window.location.href).origin
    return sites.some((site) => {
      try {
        return new URL(site.url).origin === currentOrigin
      } catch {
        return false
      }
    })
  } catch {
    return false
  }
}

async function main(): Promise<void> {
  const allowed = await isCurrentSiteAllowed()
  if (!allowed) {
    return
  }

  const text = getQueryText()
  if (!text) {
    return
  }

  if (tryFill(text)) {
    return
  }

  const observer = new MutationObserver(() => {
    if (tryFill(text)) {
      observer.disconnect()
    }
  })

  observer.observe(document.documentElement || document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style", "contenteditable"]
  })

  setTimeout(() => {
    observer.disconnect()
  }, 10000)
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", () => {
    main()
  })
} else {
  main()
}
