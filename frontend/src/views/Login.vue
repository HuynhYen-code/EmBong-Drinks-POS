<template>
  <div class="min-h-screen flex items-center justify-center bg-surface p-4">
    <div class="bg-white rounded-3xl shadow-xl max-w-sm w-full p-8 text-center border border-gray-100">
      <div class="w-16 h-16 bg-brand-500/10 rounded-2xl mx-auto flex items-center justify-center mb-6">
        <svg class="w-8 h-8 text-brand-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path>
        </svg>
      </div>
      <h2 class="text-2xl font-bold text-textmain mb-2">Quản Trị Chủ Quán</h2>
      <p class="text-gray-500 text-sm mb-6">Chỉ Chủ quán mới có quyền truy cập trang quản trị</p>

      <form @submit.prevent="handleLogin" class="space-y-4">
        <div>
          <input
            type="password"
            v-model="password"
            class="w-full text-center border border-gray-200 rounded-xl px-4 py-3 font-bold text-lg focus:outline-none focus:border-brand-500 transition-colors bg-gray-50 focus:bg-white"
            placeholder="Nhập mật khẩu chủ quán..."
            autofocus
          />
        </div>
        <div v-if="errorMsg" class="text-red-500 text-sm font-bold">{{ errorMsg }}</div>

        <button
          type="submit"
          :disabled="isLoading"
          class="w-full bg-brand-500 text-white font-bold rounded-xl py-3 hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          {{ isLoading ? 'Đang xác thực...' : 'Đăng Nhập Chủ Quán' }}
        </button>
      </form>

      <div class="mt-6 pt-5 border-t border-gray-100 flex flex-col gap-2.5">
        <router-link
          :to="staffLoginTo"
          class="w-full py-2.5 px-3 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-sm hover:bg-emerald-100 transition inline-flex items-center justify-center gap-1.5"
        >
          <UserCheck class="w-4 h-4 shrink-0" />
          <span>Cổng Nhân Viên (Chấm công &amp; Lịch)</span>
          <ArrowRight class="w-4 h-4 shrink-0" />
        </router-link>
        <router-link v-if="canGoPos" to="/pos" class="text-brand-600 text-sm font-semibold hover:underline inline-flex items-center justify-center gap-1.5">
          <Store class="w-4 h-4" />
          <span>Quay về Màn hình Bán Hàng (POS)</span>
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UserCheck, ArrowRight, Store } from 'lucide-vue-next'
import { API_BASE } from '../utils/helpers'
import { hasAnyAuth, setAdminSession } from '../utils/auth'

const route = useRoute()
const router = useRouter()
const password = ref('')
const errorMsg = ref('')
const isLoading = ref(false)
const canGoPos = computed(() => hasAnyAuth())
const staffLoginTo = computed(() => (route.query.redirect === '/pos' ? '/staff/login?redirect=/pos' : '/staff/login'))

const handleLogin = async () => {
  if (!password.value || isLoading.value) return
  isLoading.value = true
  errorMsg.value = ''
  try {
    const res = await fetch(`${API_BASE}/auth/admin-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password.value })
    })
    const data = await res.json()
    if (res.ok && data.token) {
      setAdminSession(data.token)
      router.push(route.query.redirect === '/pos' ? '/pos' : '/admin/dashboard')
    } else {
      errorMsg.value = data.error || 'Mật khẩu không đúng!'
      password.value = ''
    }
  } catch (e) {
    errorMsg.value = 'Không thể kết nối máy chủ!'
  } finally {
    isLoading.value = false
  }
}
</script>
