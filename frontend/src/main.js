import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import './style.css'
import App from './App.vue'

function cleanupLegacyServiceWorkers() {
  if (typeof window === 'undefined') return

  if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
      .catch(() => {})
  }

  if ('caches' in window && window.caches.keys) {
    window.caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('workbox-'))
            .map((name) => window.caches.delete(name))
        )
      )
      .catch(() => {})
  }
}

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
cleanupLegacyServiceWorkers()
