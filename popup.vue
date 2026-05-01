<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch, nextTick } from "vue"
import type { Category, Settings, Site } from "./shared/types"
import {
  addCategory,
  addSite,
  filterSites,
  getCategories,
  getSettings,
  getSites,
  groupSitesByCategory,
  isDarkTheme,
  recordSiteUsage,
  removeCategory,
  removeSite,
  setSettings,
  setSites,
  sortSites,
  updateCategory,
  updateSite
} from "./shared/storage"

function getChrome(): any {
  return (globalThis as any).chrome as any
}

function normalizeUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) {
    return ""
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed
  }
  return `https://${trimmed}`
}

const sites = ref<Site[]>([])
const categories = ref<Category[]>([])
const settings = ref<Settings>({
  theme: "auto",
  sortBy: "manual",
  showPinnedFirst: true
})
const searchQuery = ref("")
const error = ref("")
const isDark = ref(false)
const showSettings = ref(false)
const showCategoryManager = ref(false)
const dragState = reactive({
  isDragging: false,
  draggedId: "",
  overId: ""
})

const form = reactive({
  name: "",
  url: "",
  categoryId: "uncategorized"
})

const categoryForm = reactive({
  name: "",
  icon: "📁",
  color: "#6b7280",
  editingId: ""
})

const filteredSites = computed(() => {
  let result = filterSites(sites.value, searchQuery.value)
  result = sortSites(result, settings.value.sortBy, settings.value.showPinnedFirst)
  return result
})

const groupedSites = computed(() => {
  return groupSitesByCategory(filteredSites.value, categories.value)
})

const activeCategories = computed(() => {
  return categories.value.filter((cat) => {
    const group = groupedSites.value.get(cat.id)
    return group && group.length > 0
  })
})

function updateTheme() {
  isDark.value = isDarkTheme(settings.value.theme)
}

watch(
  () => settings.value.theme,
  () => updateTheme()
)

async function loadData() {
  sites.value = await getSites()
  categories.value = await getCategories()
  settings.value = await getSettings()
  updateTheme()
}

async function openSite(site: Site) {
  const c = getChrome()
  const url = site.url

  if (!c?.tabs?.query || !c?.tabs?.update || !c?.tabs?.create) {
    window.open(url, "_blank")
    return
  }

  try {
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
      await c.tabs.update(existing.id, { active: true, url })
      if (existing.windowId !== undefined && c.windows?.update) {
        await c.windows.update(existing.windowId, { focused: true })
      }
    } else {
      await c.tabs.create({ url })
    }

    await recordSiteUsage(site.id)
    await loadData()
  } catch {
    window.open(url, "_blank")
  }
}

async function handleAddSite() {
  error.value = ""
  const name = form.name.trim()
  const url = normalizeUrl(form.url)

  if (!name || !url) {
    error.value = "请填写站点名称和 URL"
    return
  }

  await addSite({
    name,
    url,
    categoryId: form.categoryId
  })

  form.name = ""
  form.url = ""
  form.categoryId = "uncategorized"
  
  await loadData()
}

async function handleRemoveSite(siteId: string) {
  await removeSite(siteId)
  await loadData()
}

async function handleTogglePin(siteId: string) {
  const site = sites.value.find((s) => s.id === siteId)
  if (site) {
    await updateSite(siteId, { isPinned: !site.isPinned })
    await loadData()
  }
}

async function handleUpdateSiteCategory(siteId: string, categoryId: string) {
  await updateSite(siteId, { categoryId })
  await loadData()
}

async function handleAddCategory() {
  if (!categoryForm.name.trim()) {
    return
  }

  if (categoryForm.editingId) {
    await updateCategory(categoryForm.editingId, {
      name: categoryForm.name.trim(),
      icon: categoryForm.icon,
      color: categoryForm.color
    })
  } else {
    await addCategory(
      categoryForm.name.trim(),
      categoryForm.icon,
      categoryForm.color
    )
  }

  categoryForm.name = ""
  categoryForm.icon = "📁"
  categoryForm.color = "#6b7280"
  categoryForm.editingId = ""
  
  await loadData()
}

function handleEditCategory(category: Category) {
  if (category.isBuiltin) {
    return
  }
  categoryForm.name = category.name
  categoryForm.icon = category.icon || "📁"
  categoryForm.color = category.color || "#6b7280"
  categoryForm.editingId = category.id
}

async function handleRemoveCategory(categoryId: string) {
  await removeCategory(categoryId)
  await loadData()
}

function cancelEditCategory() {
  categoryForm.name = ""
  categoryForm.icon = "📁"
  categoryForm.color = "#6b7280"
  categoryForm.editingId = ""
}

function handleDragStart(siteId: string) {
  dragState.isDragging = true
  dragState.draggedId = siteId
}

function handleDragOver(siteId: string) {
  if (dragState.draggedId === siteId) return
  dragState.overId = siteId
}

function handleDragEnd() {
  if (dragState.draggedId && dragState.overId && dragState.draggedId !== dragState.overId) {
    const draggedIndex = sites.value.findIndex((s) => s.id === dragState.draggedId)
    const overIndex = sites.value.findIndex((s) => s.id === dragState.overId)
    
    if (draggedIndex !== -1 && overIndex !== -1) {
      const newSites = [...sites.value]
      const [dragged] = newSites.splice(draggedIndex, 1)
      newSites.splice(overIndex, 0, dragged)
      
      newSites.forEach((site, index) => {
        site.order = index
      })
      
      setSites(newSites)
      sites.value = newSites
    }
  }
  
  dragState.isDragging = false
  dragState.draggedId = ""
  dragState.overId = ""
}

async function handleSortByChange(sortBy: Settings["sortBy"]) {
  settings.value.sortBy = sortBy
  await setSettings({ sortBy })
}

async function handleThemeChange(theme: Settings["theme"]) {
  settings.value.theme = theme
  await setSettings({ theme })
}

async function handleShowPinnedFirstChange(value: boolean) {
  settings.value.showPinnedFirst = value
  await setSettings({ showPinnedFirst: value })
}

function getFaviconUrl(url: string): string {
  try {
    const origin = new URL(url).origin
    return `${origin}/favicon.ico`
  } catch {
    return ""
  }
}

function getCategoryById(id: string): Category | undefined {
  return categories.value.find((c) => c.id === id)
}

function handleFaviconError(event: Event) {
  const target = event.target as HTMLImageElement
  if (target) {
    target.style.display = "none"
  }
}

onMounted(() => {
  loadData()
  
  if (window.matchMedia) {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)")
    mediaQuery.addEventListener("change", () => {
      updateTheme()
    })
  }
})
</script>

<template>
  <div class="popup" :class="{ 'theme-dark': isDark }">
    <div class="header">
      <div class="header-left">
        <img src="./assets/icon.png" class="logo" alt="Aihop" />
        <h1 class="title">Aihop</h1>
      </div>
      <div class="header-actions">
        <button class="icon-btn" @click="showSettings = !showSettings" title="设置">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"></path>
          </svg>
        </button>
      </div>
    </div>

    <div class="search-box" v-if="sites.length > 0">
      <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="8"></circle>
        <path d="m21 21-4.35-4.35"></path>
      </svg>
      <input
        v-model="searchQuery"
        type="text"
        placeholder="搜索 AI 站点..."
        class="search-input"
      />
      <button v-if="searchQuery" class="clear-btn" @click="searchQuery = ''">✕</button>
    </div>

    <div v-if="showSettings" class="settings-panel">
      <div class="settings-section">
        <h4>主题设置</h4>
        <div class="settings-options">
          <label class="radio-option">
            <input type="radio" v-model="settings.theme" value="light" @change="handleThemeChange('light')" />
            <span>☀️ 亮色</span>
          </label>
          <label class="radio-option">
            <input type="radio" v-model="settings.theme" value="dark" @change="handleThemeChange('dark')" />
            <span>🌙 暗色</span>
          </label>
          <label class="radio-option">
            <input type="radio" v-model="settings.theme" value="auto" @change="handleThemeChange('auto')" />
            <span>🔄 跟随系统</span>
          </label>
        </div>
      </div>

      <div class="settings-section">
        <h4>排序方式</h4>
        <div class="settings-options">
          <label class="radio-option">
            <input type="radio" v-model="settings.sortBy" value="manual" @change="handleSortByChange('manual')" />
            <span>手动排序</span>
          </label>
          <label class="radio-option">
            <input type="radio" v-model="settings.sortBy" value="useCount" @change="handleSortByChange('useCount')" />
            <span>使用频率</span>
          </label>
          <label class="radio-option">
            <input type="radio" v-model="settings.sortBy" value="name" @change="handleSortByChange('name')" />
            <span>名称排序</span>
          </label>
        </div>
      </div>

      <div class="settings-section">
        <label class="checkbox-option">
          <input type="checkbox" v-model="settings.showPinnedFirst" @change="handleShowPinnedFirstChange(settings.showPinnedFirst)" />
          <span>置顶站点优先显示</span>
        </label>
      </div>

      <button class="text-btn" @click="showCategoryManager = !showCategoryManager">
        {{ showCategoryManager ? '收起分类管理' : '展开分类管理' }}
      </button>
    </div>

    <div v-if="showCategoryManager" class="category-manager">
      <h4>分类管理</h4>
      
      <div class="category-list">
        <div v-for="cat in categories" :key="cat.id" class="category-item" :class="{ 'builtin': cat.isBuiltin }">
          <span class="category-icon">{{ cat.icon }}</span>
          <span class="category-name">{{ cat.name }}</span>
          <div v-if="!cat.isBuiltin" class="category-actions">
            <button class="icon-btn small" @click="handleEditCategory(cat)" title="编辑">✏️</button>
            <button class="icon-btn small danger" @click="handleRemoveCategory(cat.id)" title="删除">🗑️</button>
          </div>
        </div>
      </div>

      <div class="category-form">
        <input
          v-model="categoryForm.icon"
          type="text"
          placeholder="图标"
          class="icon-input"
          maxlength="2"
        />
        <input
          v-model="categoryForm.name"
          type="text"
          placeholder="分类名称"
          class="name-input"
        />
        <input
          v-model="categoryForm.color"
          type="color"
          class="color-input"
        />
        <button v-if="categoryForm.editingId" class="secondary-btn" @click="cancelEditCategory">取消</button>
        <button class="primary-btn small" @click="handleAddCategory">
          {{ categoryForm.editingId ? '保存' : '添加' }}
        </button>
      </div>
    </div>

    <div class="site-list-container">
      <template v-if="filteredSites.length === 0 && sites.length > 0">
        <p class="empty">未找到匹配的站点</p>
      </template>
      <template v-else-if="sites.length === 0">
        <p class="empty">暂无站点，请在下方添加</p>
      </template>
      <template v-else>
        <template v-for="cat in activeCategories" :key="cat.id">
          <div v-if="groupedSites.get(cat.id)?.length" class="category-group">
            <div class="category-header" :style="{ '--cat-color': cat.color }">
              <span class="category-icon">{{ cat.icon }}</span>
              <span class="category-title">{{ cat.name }}</span>
              <span class="category-count">({{ groupedSites.get(cat.id)?.length }})</span>
            </div>
            
            <div class="site-list">
              <button
                v-for="site in groupedSites.get(cat.id)"
                :key="site.id"
                class="site-item"
                :class="{ 
                  'pinned': site.isPinned,
                  'dragging': dragState.draggedId === site.id,
                  'drag-over': dragState.overId === site.id
                }"
                :draggable="settings.sortBy === 'manual'"
                @click="openSite(site)"
                @dragstart="handleDragStart(site.id)"
                @dragover.prevent="handleDragOver(site.id)"
                @dragend="handleDragEnd"
              >
                <div v-if="settings.sortBy === 'manual'" class="drag-handle">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="9" cy="6" r="1.5"></circle>
                    <circle cx="15" cy="6" r="1.5"></circle>
                    <circle cx="9" cy="12" r="1.5"></circle>
                    <circle cx="15" cy="12" r="1.5"></circle>
                    <circle cx="9" cy="18" r="1.5"></circle>
                    <circle cx="15" cy="18" r="1.5"></circle>
                  </svg>
                </div>
                
                <img 
                  ref="faviconRef"
                  class="site-favicon" 
                  :src="getFaviconUrl(site.url)" 
                  :alt="site.name"
                  @error="handleFaviconError"
                />
                
                <div class="site-info">
                  <span class="site-name">
                    <span v-if="site.isPinned" class="pin-indicator">📌</span>
                    {{ site.name }}
                  </span>
                  <span class="site-url">{{ site.url }}</span>
                </div>
                
                <div class="site-actions" @click.stop>
                  <select 
                    v-model="site.categoryId" 
                    class="category-select"
                    @change="handleUpdateSiteCategory(site.id, site.categoryId)"
                  >
                    <option v-for="cat in categories" :key="cat.id" :value="cat.id">
                      {{ cat.icon }} {{ cat.name }}
                    </option>
                  </select>
                  
                  <button 
                    class="icon-btn tiny" 
                    :class="{ 'active': site.isPinned }"
                    @click="handleTogglePin(site.id)" 
                    :title="site.isPinned ? '取消置顶' : '置顶'"
                  >
                    📌
                  </button>
                  
                  <button 
                    v-if="!site.isBuiltin"
                    class="icon-btn tiny danger" 
                    @click="handleRemoveSite(site.id)" 
                    title="删除"
                  >
                    ✕
                  </button>
                </div>
              </button>
            </div>
          </div>
        </template>
      </template>
    </div>

    <form class="add-form" @submit.prevent="handleAddSite">
      <h3 class="form-title">添加自定义站点</h3>
      
      <div class="form-row">
        <input 
          v-model="form.name" 
          type="text"
          placeholder="站点名称，如：DeepSeek" 
          class="form-input name-input"
        />
        <input 
          v-model="form.url" 
          type="text"
          placeholder="站点 URL，如：chat.deepseek.com" 
          class="form-input url-input"
        />
      </div>
      
      <div class="form-row">
        <select v-model="form.categoryId" class="form-select">
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">
            {{ cat.icon }} {{ cat.name }}
          </option>
        </select>
        <button type="submit" class="primary-btn">添加站点</button>
      </div>
      
      <p v-if="error" class="error">{{ error }}</p>
    </form>
  </div>
</template>

<style>
* {
  box-sizing: border-box;
}

.popup {
  --bg-primary: #ffffff;
  --bg-secondary: #f9fafb;
  --bg-tertiary: #f3f4f6;
  --text-primary: #111827;
  --text-secondary: #6b7280;
  --text-muted: #9ca3af;
  --border-color: #e5e7eb;
  --border-light: #f3f4f6;
  --accent-color: #3b82f6;
  --accent-hover: #2563eb;
  --danger-color: #ef4444;
  --danger-hover: #dc2626;
  --success-color: #10b981;
  --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1);

  min-width: 380px;
  max-width: 420px;
  max-height: 600px;
  padding: 16px;
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: var(--bg-primary);
  color: var(--text-primary);
  transition: background 0.2s, color 0.2s;
}

.popup.theme-dark {
  --bg-primary: #111827;
  --bg-secondary: #1f2937;
  --bg-tertiary: #374151;
  --text-primary: #f9fafb;
  --text-secondary: #d1d5db;
  --text-muted: #9ca3af;
  --border-color: #374151;
  --border-light: #1f2937;
  --accent-color: #60a5fa;
  --accent-hover: #3b82f6;
  --danger-color: #f87171;
  --danger-hover: #ef4444;
  --success-color: #34d399;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border-color);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.logo {
  width: 28px;
  height: 28px;
  border-radius: 6px;
}

.title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  background: linear-gradient(135deg, var(--accent-color), #8b5cf6);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.header-actions {
  display: flex;
  gap: 4px;
}

.icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 6px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.15s;
}

.icon-btn:hover {
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.icon-btn.small {
  width: 26px;
  height: 26px;
  font-size: 12px;
}

.icon-btn.tiny {
  width: 22px;
  height: 22px;
  padding: 2px;
  font-size: 11px;
}

.icon-btn.danger:hover {
  color: var(--danger-color);
}

.icon-btn.active {
  color: var(--accent-color);
}

.search-box {
  position: relative;
  margin-bottom: 12px;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
}

.search-input {
  width: 100%;
  padding: 10px 12px 10px 36px;
  border: 1px solid var(--border-color);
  border-radius: 10px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 14px;
  transition: all 0.15s;
}

.search-input::placeholder {
  color: var(--text-muted);
}

.search-input:focus {
  outline: none;
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  background: var(--bg-primary);
}

.clear-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.clear-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.settings-panel {
  margin-bottom: 16px;
  padding: 12px;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border-color);
}

.settings-section {
  margin-bottom: 12px;
}

.settings-section:last-child {
  margin-bottom: 0;
}

.settings-section h4 {
  margin: 0 0 8px 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.settings-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.radio-option {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  cursor: pointer;
  font-size: 13px;
  transition: all 0.15s;
}

.radio-option:hover {
  border-color: var(--accent-color);
}

.radio-option input[type="radio"] {
  margin: 0;
  accent-color: var(--accent-color);
}

.checkbox-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  cursor: pointer;
  font-size: 13px;
}

.checkbox-option input[type="checkbox"] {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--accent-color);
}

.text-btn {
  background: none;
  border: none;
  color: var(--accent-color);
  cursor: pointer;
  font-size: 13px;
  padding: 4px 0;
}

.text-btn:hover {
  text-decoration: underline;
}

.category-manager {
  margin-bottom: 16px;
  padding: 12px;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border-color);
}

.category-manager h4 {
  margin: 0 0 10px 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.category-list {
  margin-bottom: 12px;
  max-height: 120px;
  overflow-y: auto;
}

.category-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: 8px;
  margin-bottom: 6px;
}

.category-item.builtin {
  opacity: 0.7;
}

.category-item:last-child {
  margin-bottom: 0;
}

.category-icon {
  font-size: 16px;
}

.category-name {
  flex: 1;
  font-size: 13px;
}

.category-actions {
  display: flex;
  gap: 4px;
}

.category-form {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.icon-input {
  width: 40px;
  text-align: center;
  padding: 8px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-primary);
  color: var(--text-primary);
  font-size: 16px;
}

.name-input {
  flex: 1;
  min-width: 100px;
  padding: 8px 10px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-primary);
  color: var(--text-primary);
  font-size: 13px;
}

.color-input {
  width: 36px;
  height: 36px;
  padding: 2px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  cursor: pointer;
}

.site-list-container {
  max-height: 300px;
  overflow-y: auto;
  margin-bottom: 16px;
}

.category-group {
  margin-bottom: 12px;
}

.category-group:last-child {
  margin-bottom: 0;
}

.category-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  margin-bottom: 6px;
  border-radius: 6px;
  background: var(--bg-secondary);
}

.category-header .category-icon {
  font-size: 14px;
}

.category-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.category-count {
  font-size: 11px;
  color: var(--text-muted);
}

.site-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.site-item {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--border-color);
  background: var(--bg-primary);
  cursor: pointer;
  gap: 10px;
  transition: all 0.15s;
}

.site-item:hover {
  border-color: var(--accent-color);
  box-shadow: var(--shadow-sm);
}

.site-item.pinned {
  background: linear-gradient(135deg, var(--bg-primary), var(--bg-secondary));
  border-color: var(--accent-color);
}

.site-item.dragging {
  opacity: 0.5;
}

.site-item.drag-over {
  border-color: var(--accent-color);
  transform: scale(1.01);
}

.drag-handle {
  display: flex;
  align-items: center;
  color: var(--text-muted);
  cursor: grab;
  padding: 2px;
}

.drag-handle:active {
  cursor: grabbing;
}

.site-favicon {
  width: 20px;
  height: 20px;
  border-radius: 4px;
  flex-shrink: 0;
}

.site-info {
  flex: 1;
  min-width: 0;
  text-align: left;
}

.site-name {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}

.pin-indicator {
  font-size: 12px;
}

.site-url {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
  max-width: 160px;
}

.site-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.15s;
}

.site-item:hover .site-actions {
  opacity: 1;
}

.category-select {
  padding: 4px 6px;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 11px;
  cursor: pointer;
  max-width: 100px;
}

.category-select:hover {
  border-color: var(--accent-color);
}

.category-select:focus {
  outline: none;
  border-color: var(--accent-color);
}

.add-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-top: 1px solid var(--border-color);
  padding-top: 12px;
}

.form-title {
  margin: 0 0 2px 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.form-row {
  display: flex;
  gap: 8px;
}

.form-input {
  flex: 1;
  padding: 8px 10px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 13px;
  transition: all 0.15s;
}

.form-input::placeholder {
  color: var(--text-muted);
}

.form-input:focus {
  outline: none;
  border-color: var(--accent-color);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  background: var(--bg-primary);
}

.form-input.name-input {
  flex: 0 0 120px;
}

.form-select {
  flex: 1;
  padding: 8px 10px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;
}

.form-select:focus {
  outline: none;
  border-color: var(--accent-color);
}

.primary-btn {
  padding: 8px 16px;
  border-radius: 8px;
  border: none;
  background: linear-gradient(135deg, var(--accent-color), #8b5cf6);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
}

.primary-btn:hover {
  transform: translateY(-1px);
  box-shadow: var(--shadow-md);
}

.primary-btn.small {
  padding: 6px 12px;
  font-size: 12px;
}

.secondary-btn {
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s;
}

.secondary-btn:hover {
  background: var(--bg-tertiary);
}

.empty {
  margin: 0;
  padding: 20px 0;
  font-size: 13px;
  color: var(--text-muted);
  text-align: center;
}

.error {
  margin: 4px 0 0 0;
  font-size: 12px;
  color: var(--danger-color);
}

::-webkit-scrollbar {
  width: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: var(--border-color);
  border-radius: 3px;
}

::-webkit-scrollbar-thumb:hover {
  background: var(--text-muted);
}
</style>
