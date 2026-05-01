import type { Category, Settings, Site } from "./types"

export const defaultCategories: Category[] = [
  {
    id: "general",
    name: "通用对话",
    icon: "💬",
    color: "#3b82f6",
    order: 0,
    isBuiltin: true
  },
  {
    id: "coding",
    name: "代码助手",
    icon: "💻",
    color: "#10b981",
    order: 1,
    isBuiltin: true
  },
  {
    id: "writing",
    name: "写作生成",
    icon: "✍️",
    color: "#f59e0b",
    order: 2,
    isBuiltin: true
  },
  {
    id: "image",
    name: "图像生成",
    icon: "🎨",
    color: "#ec4899",
    order: 3,
    isBuiltin: true
  },
  {
    id: "uncategorized",
    name: "未分类",
    icon: "📁",
    color: "#6b7280",
    order: 999,
    isBuiltin: true
  }
]

export const defaultSites: Site[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    url: "https://chat.deepseek.com",
    categoryId: "coding",
    order: 0,
    useCount: 0,
    lastUsed: 0,
    isPinned: false,
    isBuiltin: true
  },
  {
    id: "doubao",
    name: "豆包",
    url: "https://doubao.com/chat",
    categoryId: "general",
    order: 1,
    useCount: 0,
    lastUsed: 0,
    isPinned: false,
    isBuiltin: true
  },
  {
    id: "qwen",
    name: "千问",
    url: "https://qianwen.com/chat",
    categoryId: "general",
    order: 2,
    useCount: 0,
    lastUsed: 0,
    isPinned: false,
    isBuiltin: true
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    url: "https://chatgpt.com",
    categoryId: "general",
    order: 3,
    useCount: 0,
    lastUsed: 0,
    isPinned: true,
    isBuiltin: true
  },
  {
    id: "grok",
    name: "Grok",
    url: "https://grok.com",
    categoryId: "general",
    order: 4,
    useCount: 0,
    lastUsed: 0,
    isPinned: false,
    isBuiltin: true
  },
  {
    id: "gemini",
    name: "Gemini",
    url: "https://gemini.google.com/app",
    categoryId: "general",
    order: 5,
    useCount: 0,
    lastUsed: 0,
    isPinned: false,
    isBuiltin: true
  }
]

export const defaultSettings: Settings = {
  theme: "auto",
  sortBy: "manual",
  showPinnedFirst: true
}
