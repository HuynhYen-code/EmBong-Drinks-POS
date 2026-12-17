<template>
  <div class="space-y-3">
    <!-- Đã có ảnh chụp -->
    <div v-if="photoUrl" class="relative rounded-2xl overflow-hidden border border-emerald-200 bg-gray-900">
      <img :src="photoUrl" alt="Ảnh báo cáo ca" class="w-full max-h-72 object-cover" />
      <div class="p-2.5 bg-black/75 text-white flex items-center justify-between text-xs font-semibold gap-2">
        <span :class="['inline-flex items-center gap-1.5', photoSource === 'live_camera' ? 'text-emerald-300' : 'text-amber-300']">
          <CheckCircle2 v-if="photoSource === 'live_camera'" class="w-4 h-4 shrink-0" />
          <AlertTriangle v-else class="w-4 h-4 shrink-0" />
          <span>{{ photoSource === 'live_camera' ? 'Chụp trực tiếp (Có dấu giờ máy chủ)' : 'Ảnh từ Camera máy (Đã đóng dấu giờ)' }}</span>
        </span>
        <button
          type="button"
          @click="resetPhoto"
          class="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold shrink-0"
        >
          Chụp lại
        </button>
      </div>
    </div>

    <!-- Đang mở camera live -->
    <div v-else-if="isCameraOpen" class="rounded-2xl overflow-hidden border-2 border-brand-500 bg-black relative">
      <video
        ref="videoEl"
        autoplay
        playsinline
        webkit-playsinline
        muted
        @loadedmetadata="onVideoReady"
        @canplay="onVideoReady"
        class="w-full min-h-[220px] max-h-80 object-cover bg-black"
      ></video>

      <div v-if="!isVideoReady" class="absolute inset-0 flex items-center justify-center bg-black/70 text-white text-xs font-semibold pointer-events-none">
        Đang khởi động hình ảnh camera...
      </div>

      <div class="absolute top-3 left-3 right-3 flex items-center justify-between">
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] font-bold tracking-wide">
          <span class="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
          CAMERA TRỰC TIẾP
        </span>
        <button
          type="button"
          @click="switchCamera"
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-black/65 text-white text-xs font-semibold hover:bg-black/80"
        >
          <RefreshCw class="w-3.5 h-3.5" />
          <span>Đổi cam</span>
        </button>
      </div>

      <div v-if="uploadError" class="px-3 py-2 bg-red-600 text-white text-xs font-semibold text-center">
        {{ uploadError }}
      </div>

      <div class="p-3 bg-gray-900 flex items-center justify-center gap-3">
        <button
          type="button"
          @click="stopCamera"
          class="px-4 py-2.5 rounded-xl bg-gray-700 text-white text-xs font-semibold"
        >
          Đóng
        </button>
        <button
          type="button"
          @click="captureAndUpload"
          :disabled="isUploading"
          class="flex-1 py-2.5 px-5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-sm shadow-md disabled:opacity-60 inline-flex items-center justify-center gap-2"
        >
          <Camera class="w-4 h-4 shrink-0" />
          <span>{{ isUploading ? 'Đang đóng dấu & tải ảnh...' : 'Chụp & Đóng Dấu Giờ' }}</span>
        </button>
      </div>
    </div>

    <!-- Nút mở camera & dự phòng camera máy -->
    <div v-else class="space-y-2.5">
      <button
        type="button"
        @click="startCamera"
        :disabled="isUploading"
        class="w-full py-4 px-4 rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50/70 hover:bg-brand-100/70 text-brand-700 font-bold text-sm flex flex-col items-center justify-center gap-1.5 transition disabled:opacity-60"
      >
        <Camera class="w-7 h-7 text-brand-600" />
        <span>{{ isUploading ? 'Đang xử lý & tải ảnh lên...' : buttonLabel }}</span>
        <span class="text-[11px] font-medium text-gray-500">Chụp ảnh trực tiếp tình trạng quầy / quán</span>
      </button>

      <!-- Nút Camera gốc của điện thoại (ổn định 100% trên iOS Safari, Zalo/Messenger WebView) -->
      <div class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-amber-50/80 border border-amber-200/80">
        <span class="text-[11px] font-medium text-amber-900 leading-snug">
          Nếu camera trực tiếp không lên hình hoặc bị chặn quyền:
        </span>
        <label class="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer shrink-0 hover:bg-amber-50 active:scale-95 transition">
          <Smartphone class="w-3.5 h-3.5" />
          <span>Chụp Camera Máy</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            :disabled="isUploading"
            class="sr-only"
            @change="handleFallbackFile"
          />
        </label>
      </div>

      <div v-if="cameraError || uploadError" class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
        {{ cameraError || uploadError }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, nextTick, onBeforeUnmount } from 'vue'
import { CheckCircle2, AlertTriangle, RefreshCw, Camera, Smartphone } from 'lucide-vue-next'
import { API_BASE, showToast } from '../utils/helpers'
import { staffToken, adminToken } from '../utils/auth'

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
const isVideoReady = ref(false)
const isUploading = ref(false)
const cameraError = ref('')
const uploadError = ref('')
const facingMode = ref('environment')
let activeStream = null

const stopCamera = () => {
  if (activeStream) {
    activeStream.getTracks().forEach(t => t.stop())
    activeStream = null
  }
  isCameraOpen.value = false
  isVideoReady.value = false
}

onBeforeUnmount(() => {
  stopCamera()
})

const onVideoReady = () => {
  if (videoEl.value && videoEl.value.videoWidth > 0) {
    isVideoReady.value = true
  }
}

const getStreamWithFallback = async () => {
  const attempts = [
    {
      video: {
        facingMode: { ideal: facingMode.value },
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    },
    {
      video: { facingMode: { ideal: facingMode.value } },
      audio: false
    },
    {
      video: true,
      audio: false
    }
  ]

  let lastErr = null
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints)
    } catch (err) {
      lastErr = err
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        throw err
      }
    }
  }
  throw lastErr || new Error('Không thể khởi tạo camera')
}

const startCamera = async () => {
  cameraError.value = ''
  uploadError.value = ''

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraError.value = 'Trình duyệt này không hỗ trợ Camera trực tiếp (hoặc chưa chạy trên HTTPS). Hãy bấm "Chụp Camera Máy" ở trên.'
    return
  }

  try {
    stopCamera()
    activeStream = await getStreamWithFallback()
    isVideoReady.value = false
    isCameraOpen.value = true
    await nextTick()

    if (videoEl.value && activeStream) {
      videoEl.value.srcObject = activeStream
      try {
        await videoEl.value.play()
      } catch (playErr) {
        console.warn('Video play warning:', playErr)
      }
      if (videoEl.value.videoWidth > 0) {
        isVideoReady.value = true
      }
    }
  } catch (err) {
    stopCamera()
    const msg = err?.name === 'NotAllowedError'
      ? 'Trình duyệt đang chặn quyền Camera. Hãy cấp quyền hoặc bấm "Chụp Camera Máy".'
      : `Không mở được Camera trực tiếp (${err?.message || 'Lỗi thiết bị'}). Hãy bấm "Chụp Camera Máy".`
    cameraError.value = msg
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

const canvasToJpegBlob = async (canvas) => {
  const blob = await new Promise(resolve => {
    try {
      canvas.toBlob(resolve, 'image/jpeg', 0.82)
    } catch (e) {
      resolve(null)
    }
  })
  if (blob) return blob

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
  const parts = dataUrl.split(',')
  const byteString = atob(parts[1] || '')
  const ab = new ArrayBuffer(byteString.length)
  const ia = new Uint8Array(ab)
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i)
  }
  return new Blob([ab], { type: 'image/jpeg' })
}

const uploadBlob = async (blob, source) => {
  uploadError.value = ''
  if (!blob || blob.size === 0) {
    const msg = 'Ảnh chụp bị trống, vui lòng thử lại!'
    uploadError.value = msg
    showToast(msg, 'error')
    return false
  }

  const token = staffToken.value || adminToken.value || ''
  const formData = new FormData()
  formData.append('image', blob, `shift_${Date.now()}.jpg`)

  let res
  try {
    res = await fetch(`${API_BASE}/upload/shift`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData
    })
  } catch (netErr) {
    const msg = `Lỗi kết nối máy chủ khi tải ảnh (${netErr?.message || 'Kiểm tra mạng'})`
    uploadError.value = msg
    showToast(msg, 'error', 4000)
    return false
  }

  const rawText = await res.text()
  let data = {}
  try {
    data = rawText ? JSON.parse(rawText) : {}
  } catch (e) {
    data = { error: rawText?.slice(0, 140) }
  }

  if (!res.ok || !data.image_url) {
    const msg = res.status === 401
      ? (data.error || 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại!')
      : (data.error || `Tải ảnh thất bại (HTTP ${res.status})`)
    uploadError.value = msg
    showToast(msg, 'error', 4000)
    return false
  }

  emit('captured', { photo_url: data.image_url, photo_source: source })
  showToast('Đã chụp và lưu ảnh báo cáo!')
  return true
}

const stampAndUploadImageSource = async (source, srcW, srcH, photoSource) => {
  const safeW = Math.max(1, srcW || 1280)
  const safeH = Math.max(1, srcH || 720)
  const targetW = Math.min(1280, safeW)
  const targetH = Math.max(1, Math.round((safeH / safeW) * targetW))

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  ctx.drawImage(source, 0, 0, targetW, targetH)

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

  const blob = await canvasToJpegBlob(canvas)
  return uploadBlob(blob, photoSource)
}

const captureAndUpload = async () => {
  if (!videoEl.value || isUploading.value) return
  const video = videoEl.value

  if (!video.videoWidth || !video.videoHeight) {
    const msg = 'Camera chưa sẵn sàng khung hình. Vui lòng đợi 1 giây hoặc bấm "Chụp Camera Máy".'
    uploadError.value = msg
    showToast(msg, 'warning', 3500)
    return
  }

  isUploading.value = true
  uploadError.value = ''

  try {
    const ok = await stampAndUploadImageSource(
      video,
      video.videoWidth,
      video.videoHeight,
      'live_camera'
    )
    if (ok) {
      stopCamera()
    }
  } catch (err) {
    const msg = `Lỗi tải ảnh lên máy chủ: ${err?.message || 'Mất kết nối'}`
    uploadError.value = msg
    showToast(msg, 'error', 4000)
  } finally {
    isUploading.value = false
  }
}

const loadImageElementFromFile = (file) => new Promise((resolve, reject) => {
  const objectUrl = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => {
    URL.revokeObjectURL(objectUrl)
    resolve(img)
  }
  img.onerror = (err) => {
    URL.revokeObjectURL(objectUrl)
    reject(err || new Error('Không đọc được định dạng ảnh này'))
  }
  img.src = objectUrl
})

const handleFallbackFile = async (e) => {
  const file = e.target.files?.[0]
  if (!file || isUploading.value) return

  isUploading.value = true
  cameraError.value = ''
  uploadError.value = ''

  try {
    let img = null
    try {
      img = await loadImageElementFromFile(file)
    } catch (decodeErr) {
      img = null
    }

    if (img) {
      await stampAndUploadImageSource(
        img,
        img.naturalWidth || img.width,
        img.naturalHeight || img.height,
        'file_fallback'
      )
    } else {
      await uploadBlob(file, 'file_fallback')
    }
  } catch (err) {
    const msg = `Không thể xử lý hoặc tải ảnh: ${err?.message || 'Lỗi mạng'}`
    uploadError.value = msg
    showToast(msg, 'error', 4000)
  } finally {
    isUploading.value = false
    e.target.value = ''
  }
}

const resetPhoto = () => {
  uploadError.value = ''
  cameraError.value = ''
  emit('cleared')
}
</script>
