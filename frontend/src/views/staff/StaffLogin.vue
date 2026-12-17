<template>
  <div class="min-h-screen flex items-center justify-center bg-surface p-4">
    <div class="bg-white rounded-3xl shadow-xl max-w-sm w-full p-7 sm:p-8 text-center border border-gray-100">
      <img src="/logo.jpg" alt="Em Bông" class="h-16 w-auto mx-auto rounded-2xl mb-4 object-contain" />
      <h2 class="text-2xl font-extrabold text-textmain mb-1">Cổng Nhân Viên</h2>
      <p class="text-gray-500 text-xs font-semibold mb-4">
        Chấm công đầu/cuối ca · Đăng ký lịch rảnh · Xem thời khóa biểu & phiếu lương
      </p>

      <div v-if="redirectTarget === '/pos'" class="mb-4 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center justify-center gap-2 text-left">
        <Lock class="w-4 h-4 shrink-0 text-amber-600" />
        <span>Vui lòng đăng nhập nhân viên hoặc chủ quán để mở màn hình bán hàng (POS)</span>
      </div>

      <form @submit.prevent="handleLogin" class="space-y-4 text-left">
        <div>
          <label class="block text-xs font-bold text-gray-500 mb-1">Số điện thoại</label>
          <input
            v-model="phone"
            type="tel"
            placeholder="0901234567"
            class="w-full border border-gray-200 rounded-xl px-4 py-3 font-bold text-base focus:outline-none focus:border-brand-500 bg-gray-50 focus:bg-white"
            required
          />
        </div>
        <div>
          <label class="block text-xs font-bold text-gray-500 mb-1">Mã PIN</label>
          <input
            v-model="pin"
            type="password"
            inputmode="numeric"
            placeholder="••••"
            class="w-full border border-gray-200 rounded-xl px-4 py-3 font-bold text-lg text-center tracking-widest focus:outline-none focus:border-brand-500 bg-gray-50 focus:bg-white"
            required
          />
        </div>

        <div v-if="errorMsg" class="text-red-500 text-xs font-bold text-center">{{ errorMsg }}</div>

        <button
          type="submit"
          :disabled="isLoading"
          class="w-full bg-brand-500 hover:bg-brand-600 text-white font-extrabold rounded-xl py-3.5 transition disabled:opacity-60 shadow-sm"
        >
          {{ isLoading ? 'Đang đăng nhập...' : 'Đăng Nhập Nhân Viên' }}
        </button>
      </form>

      <div class="mt-6 pt-5 border-t border-gray-100 flex items-center justify-between text-xs font-semibold">
        <router-link v-if="canGoPos" to="/pos" class="text-brand-600 hover:underline inline-flex items-center gap-1">
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>Màn hình POS</span>
        </router-link>
        <span v-else class="text-gray-400 inline-flex items-center gap-1">
          <Lock class="w-3.5 h-3.5" />
          <span>Bảo vệ POS</span>
        </span>
        <router-link :to="adminLoginTo" class="text-gray-500 hover:text-gray-800 inline-flex items-center gap-1">
          <span>Chủ quán ĐN</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Lock, ArrowLeft, ArrowRight } from 'lucide-vue-next'
import { API_BASE } from '../../utils/helpers'
import { hasAnyAuth, setStaffSession } from '../../utils/auth'

const route = useRoute()
const router = useRouter()
const phone = ref('')
const pin = ref('')
const errorMsg = ref('')
const isLoading = ref(false)
const redirectTarget = computed(() => (route.query.redirect === '/pos' ? '/pos' : '/staff'))
const canGoPos = computed(() => hasAnyAuth())
const adminLoginTo = computed(() => (route.query.redirect === '/pos' ? '/login?redirect=/pos' : '/login'))

const handleLogin = async () => {
  if (isLoading.value) return
  isLoading.value = true
  errorMsg.value = ''
  try {
    const res = await fetch(`${API_BASE}/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phone.value, pin: pin.value })
    })
    const data = await res.json()
    if (res.ok && data.token) {
      setStaffSession(data.token, data.employee)
      router.push(redirectTarget.value)
    } else {
      errorMsg.value = data.error || 'Sai số điện thoại hoặc mã PIN!'
    }
  } catch (e) {
    errorMsg.value = 'Không thể kết nối máy chủ!'
  } finally {
    isLoading.value = false
  }
}
</script>
