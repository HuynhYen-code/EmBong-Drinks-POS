<template>
  <div class="space-y-3">
    <!-- Đã có ảnh chụp -->
    <div v-if="photoUrl" class="relative rounded-2xl overflow-hidden border border-emerald-200 bg-gray-900">
      <img :src="photoUrl" alt="Ảnh báo cáo ca" class="w-full max-h-72 object-cover" />
      <div class="p-2.5 bg-black/70 text-white flex items-center justify-between text-xs font-bold">
        <span :class="photoSource === 'live_camera' ? 'text-emerald-300' : 'text-amber-300'">
          {{ photoSource === 'live_camera' ? '✓ Chụp trực tiếp (Có dấu giờ máy chủ)' : '⚠️ Tải từ tệp (Sẽ gắn cờ kiểm tra)' }}
        </span>
        <button
          type="button"
          @click="resetPhoto"
          class="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold"
        >
          Chụp lại
        </button>
      </div>
    </div>

    <!-- Đang mở camera live -->
    <div v-else-if="isCameraOpen" class="rounded-2xl overflow-hidden border-2 border-brand-500 bg-black relative">
      <video ref="videoEl" autoplay playsinline muted class="w-full max-h-80 object-cover"></video>

      <div class="absolute top-3 left-3 right-3 flex items-center justify-between">
        <span class="px-2.5 py-1 rounded-lg bg-black/60 text-white text-[11px] font-bold">
          🔴 CAMERA TRỰC TIẾP
        </span>
        <button
          type="button"
          @click="switchCamera"
          class="px-3 py-1 rounded-lg bg-black/60 text-white text-xs font-bold hover:bg-black/80"
        >
          🔄 Đổi cam
        </button>
      </div>

      <div class="p-3 bg-gray-900 flex items-center justify-center gap-3">
        <button
          type="button"
          @click="stopCamera"
          class="px-4 py-2.5 rounded-xl bg-gray-700 text-white text-xs font-bold"
        >
          Đóng
        </button>
        <button
          type="button"
          @click="captureAndUpload"
          :disabled="isUploading"
          class="flex-1 py-2.5 px-5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-extrabold text-sm shadow-md disabled:opacity-60"
        >
          {{ isUploading ? 'Đang đóng dấu & tải ảnh...' : '📸 Chụp & Đóng Dấu Giờ' }}
        </button>
      </div>
    </div>

    <!-- Nút mở camera -->
    <div v-else class="space-y-2">
      <button
        type="button"
        @click="startCamera"
        :disabled="isUploading"
        class="w-full py-4 px-4 rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50/70 hover:bg-brand-100/70 text-brand-700 font-extrabold text-sm flex flex-col items-center justify-center gap-1.5 transition"
      >
        <span class="text-2xl">📷</span>
        <span>{{ isUploading ? 'Đang tải ảnh lên...' : buttonLabel }}</span>
        <span class="text-[11px] font-semibold text-gray-500">Bắt buộc chụp ảnh trực tiếp tình trạng quầy / quán</span>
      </button>

      <!-- Fallback khi thiết bị chặn camera hoặc không có getUserMedia -->
      <div v-if="cameraError" class="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
        <p class="text-xs font-bold text-amber-800">{{ cameraError }}</p>
        <label class="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-extrabold cursor-pointer">
          <span>📎 Chọn/Chụp ảnh dự phòng (Gắn cờ kiểm tra)</span>
          <input type="file" accept="image/*" capture="environment" class="hidden" @change="handleFallbackFile" />
        </label>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { API_BASE, showToast } from '../utils/helpers'
import { staffToken } from '../utils/auth'

const props = defineProps({
  photoUrl: { type: String, default: '' },
  photoSource: { type: String, default: 'live_camera' },
  buttonLabel: { type: String, default: 'Mở Camera Chụp Ảnh Quán' },
  branchLabel: { type: String, default: '' },
  employeeName: { type: String, default: '' },
  stageLabel: { type: String, default: 'BÁO CÁO CA' },
  gpsText: { type: String, default: '' }
})

const emit = defineEmits(['captured', 'cleared'])

const videoEl = ref(null)
const isCameraOpen = ref(false)
const isUploading = ref(false)
const cameraError = ref('')
const facingMode = ref('environment')
let activeStream = null

const stopCamera = () => {
  if (activeStream) {
    activeStream.getTracks().forEach(t => t.stop())
    activeStream = null
  }
  isCameraOpen.value = false
}

onBeforeUnmount(() => {
  stopCamera()
})

const startCamera = async () => {
  cameraError.value = ''
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraError.value = 'Trình duyệt hoặc kết nối không hỗ trợ Camera trực tiếp (yêu cầu HTTPS).'
    return
  }
  try {
    stopCamera()
    activeStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode.value },
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    })
    isCameraOpen.value = true
    requestAnimationFrame(() => {
      if (videoEl.value && activeStream) {
        videoEl.value.srcObject = activeStream
      }
    })
  } catch (err) {
    cameraError.value = 'Không thể truy cập Camera (' + (err.message || 'Từ chối quyền') + '). Hãy cấp quyền camera hoặc dùng ảnh dự phòng.'
  }
}

const switchCamera = () => {
  facingMode.value = facingMode.value === 'environment' ? 'user' : 'environment'
  startCamera()
}

const fetchServerTimestampDisplay = async () => {
  try {
    const controller = new AbortController()
    const t = setTimeout(() => controller.abort(), 3000)
    const res = await fetch(`${API_BASE}/auth/server-time`, { signal: controller.signal })
    clearTimeout(t)
    if (res.ok) {
      const data = await res.json()
      return `${data.display} (Server UTC+7)`
    }
  } catch (e) {}
  const d = new Date(Date.now() + 7 * 3600 * 1000)
  return `${d.toISOString().slice(0, 19).replace('T', ' ')} (Local)`
}

const uploadBlob = async (blob, source) => {
  isUploading.value = true
  try {
    const formData = new FormData()
    formData.append('image', blob, `shift_${Date.now()}.jpg`)
    const res = await fetch(`${API_BASE}/upload/shift`, {
      method: 'POST',
      headers: staffToken.value ? { Authorization: `Bearer ${staffToken.value}` } : {},
      body: formData
    })
    const data = await res.json()
    if (!res.ok) {
      showToast(data.error || 'Tải ảnh thất bại', 'error')
      return
    }
    emit('captured', { photo_url: data.image_url, photo_source: source })
    showToast('Đã chụp và lưu ảnh báo cáo!')
  } catch (err) {
    showToast('Lỗi tải ảnh lên máy chủ', 'error')
  } finally {
    isUploading.value = false
  }
}

const captureAndUpload = async () => {
  if (!videoEl.value || isUploading.value) return
  isUploading.value = true

  try {
    const video = videoEl.value
    const vw = video.videoWidth || 1280
    const vh = video.videoHeight || 720
    const targetW = Math.min(1280, vw)
    const targetH = Math.round((vh / vw) * targetW)

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, targetW, targetH)

    const serverTimeText = await fetchServerTimestampDisplay()

    // Đóng dấu watermark chống ảnh cũ
    const barH = Math.max(64, Math.round(targetH * 0.11))
    ctx.fillStyle = 'rgba(15, 23, 42, 0.80)'
    ctx.fillRect(0, targetH - barH, targetW, barH)

    const fontMain = Math.max(14, Math.round(targetW * 0.018))
    const fontSub = Math.max(12, Math.round(targetW * 0.015))
    ctx.fillStyle = '#86EFAC'
    ctx.font = `bold ${fontMain}px Arial, sans-serif`
    ctx.fillText(
      `EM BÔNG · ${props.branchLabel || 'CHI NHÁNH'} · ${props.stageLabel} · ${props.employeeName}`,
      14,
      targetH - barH + fontMain + 10
    )

    ctx.fillStyle = '#FFFFFF'
    ctx.font = `bold ${fontSub}px Arial, sans-serif`
    ctx.fillText(
      `🕒 ${serverTimeText}${props.gpsText ? ' · 📍 ' + props.gpsText : ''}`,
      14,
      targetH - 14
    )

    stopCamera()

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    await uploadBlob(blob, 'live_camera')
  } catch (err) {
    isUploading.value = false
    showToast('Không thể xử lý ảnh chụp', 'error')
  }
}

const handleFallbackFile = async (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  await uploadBlob(file, 'file_fallback')
}

const resetPhoto = () => {
  emit('cleared')
}
</script>
