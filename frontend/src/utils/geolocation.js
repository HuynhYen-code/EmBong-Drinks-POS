export function detectInAppBrowser() {
  if (typeof navigator === 'undefined') return ''
  const ua = navigator.userAgent || ''
  if (/Zalo/i.test(ua)) return 'Zalo'
  if (/Messenger/i.test(ua)) return 'Messenger'
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook'
  if (/Instagram/i.test(ua)) return 'Instagram'
  if (/Line\//i.test(ua)) return 'Line'
  if (/TikTok|Bytedance/i.test(ua)) return 'TikTok'
  return ''
}

function requestOnce(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  })
}

function buildErrorHint(code, inAppName) {
  if (inAppName) {
    return `Bạn đang mở link trong trình duyệt ${inAppName} (thường chặn GPS). Hãy bấm dấu ⋮ hoặc nút chia sẻ → chọn "Mở bằng Safari" (iPhone) hoặc "Mở bằng Chrome" (Android).`
  }
  if (code === 'PERMISSION_DENIED') {
    return 'iPhone: Cài đặt → Quyền riêng tư & Bảo mật → Dịch vụ định vị → Trang web Safari (Khi dùng ứng dụng) và bật Vị trí chính xác. Android: Biểu tượng ổ khóa trên thanh địa chỉ → Quyền → Vị trí → Cho phép.'
  }
  if (code === 'TIMEOUT') {
    return 'Tín hiệu GPS trong nhà hơi yếu. Hãy thử bật Wi-Fi / 4G, bước ra gần cửa rồi bấm "Lấy lại GPS".'
  }
  return 'Hãy kiểm tra đã bật Dịch vụ định vị (GPS) trên điện thoại và mở bằng Safari (iPhone) hoặc Chrome (Android).'
}

export async function queryGeolocationPermission() {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions || typeof navigator.permissions.query !== 'function') {
      return 'unknown'
    }
    const status = await navigator.permissions.query({ name: 'geolocation' })
    if (status && (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied')) {
      return status.state
    }
    return 'unknown'
  } catch {
    return 'unknown'
  }
}

export function getPermissionDeniedResult() {
  return {
    ok: false,
    code: 'PERMISSION_DENIED',
    message: 'Điện thoại hoặc trình duyệt đang chặn quyền Vị trí (GPS).',
    hint: buildErrorHint('PERMISSION_DENIED', detectInAppBrowser())
  }
}

export async function getCurrentPositionSmart({
  highAccuracyTimeout = 10000,
  lowAccuracyTimeout = 12000
} = {}) {
  const inAppName = detectInAppBrowser()

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      ok: false,
      code: 'INSECURE_CONTEXT',
      message: 'Trang web cần chạy qua HTTPS (https://embong.me) để lấy vị trí GPS.',
      hint: 'Vui lòng truy cập bằng địa chỉ https://embong.me.'
    }
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      code: 'UNSUPPORTED',
      message: 'Trình duyệt không hỗ trợ định vị GPS.',
      hint: buildErrorHint('UNSUPPORTED', inAppName)
    }
  }

  // Pass 1: GPS độ chính xác cao
  try {
    const pos = await requestOnce({
      enableHighAccuracy: true,
      timeout: highAccuracyTimeout,
      maximumAge: 30000
    })
    return {
      ok: true,
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 0),
      mode: 'high'
    }
  } catch (err1) {
    if (err1 && err1.code === 1) {
      return {
        ok: false,
        code: 'PERMISSION_DENIED',
        message: 'Điện thoại hoặc trình duyệt đang chặn quyền Vị trí (GPS).',
        hint: buildErrorHint('PERMISSION_DENIED', inAppName)
      }
    }
  }

  // Pass 2: Fallback định vị mạng / Wi-Fi (rất hữu ích khi đứng trong nhà trên điện thoại)
  try {
    const pos = await requestOnce({
      enableHighAccuracy: false,
      timeout: lowAccuracyTimeout,
      maximumAge: 60000
    })
    return {
      ok: true,
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 0),
      mode: 'low'
    }
  } catch (err2) {
    const code = err2 && err2.code === 1
      ? 'PERMISSION_DENIED'
      : (err2 && err2.code === 3 ? 'TIMEOUT' : 'POSITION_UNAVAILABLE')
    const message = code === 'PERMISSION_DENIED'
      ? 'Điện thoại hoặc trình duyệt đang chặn quyền Vị trí (GPS).'
      : (code === 'TIMEOUT'
        ? 'Lấy vị trí GPS bị quá thời gian chờ.'
        : 'Không xác định được vị trí GPS trên thiết bị.')
    return {
      ok: false,
      code,
      message,
      hint: buildErrorHint(code, inAppName)
    }
  }
}
