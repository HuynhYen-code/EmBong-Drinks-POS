import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import './style.css'
import App from './App.vue'

function setupPwaAutoUpdate() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return

  const RELOAD_KEY = 'embong_sw_reload_at'
  const RELOAD_COOLDOWN_MS = 10000
  let hasActiveController = Boolean(navigator.serviceWorker.controller)
  let isReloading = false
  let lastUpdateCheckAt = 0

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hasActiveController) {
      hasActiveController = true
      return
    }
    if (isReloading) return

    try {
      const lastReloadAt = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
      if (Date.now() - lastReloadAt < RELOAD_COOLDOWN_MS) return
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }

    isReloading = true
    window.location.reload()
  })

  const checkForSwUpdate = (minIntervalMs = 30000) => {
    const now = Date.now()
    if (now - lastUpdateCheckAt < minIntervalMs) return
    lastUpdateCheckAt = now

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg) return reg.update()
      })
      .catch(() => {})
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForSwUpdate(30000)
    }
  })

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      checkForSwUpdate(30000)
    }
  })

  router.afterEach(() => {
    checkForSwUpdate(5 * 60 * 1000)
  })
}

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
setupPwaAutoUpdate()
