import { ref } from 'vue'
import { API_BASE } from './helpers'

export const adminToken = ref(localStorage.getItem('embong_admin_token') || '')
export const staffToken = ref(localStorage.getItem('embong_staff_token') || '')
export const staffUser = ref((() => {
  try {
    const raw = localStorage.getItem('embong_staff_user')
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
})())

export function setAdminSession(token) {
  adminToken.value = token || ''
  if (token) {
    localStorage.setItem('embong_admin_token', token)
    localStorage.setItem('adminAuth', 'true')
  } else {
    localStorage.removeItem('embong_admin_token')
    localStorage.removeItem('adminAuth')
  }
}

export function clearAdminSession() {
  setAdminSession('')
}

export function setStaffSession(token, employee) {
  staffToken.value = token || ''
  staffUser.value = employee || null
  if (token && employee) {
    localStorage.setItem('embong_staff_token', token)
    localStorage.setItem('embong_staff_user', JSON.stringify(employee))
  } else {
    localStorage.removeItem('embong_staff_token')
    localStorage.removeItem('embong_staff_user')
  }
}

export function clearStaffSession() {
  setStaffSession('', null)
}

export async function adminFetch(url, options = {}) {
  const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`
  const headers = { ...(options.headers || {}) }
  if (adminToken.value) {
    headers['Authorization'] = `Bearer ${adminToken.value}`
  }
  const res = await fetch(fullUrl, { ...options, headers })
  if (res.status === 401) {
    clearAdminSession()
    if (window.location.pathname.startsWith('/admin')) {
      window.location.href = '/login'
    }
  }
  return res
}

export async function staffFetch(url, options = {}) {
  const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`
  const headers = { ...(options.headers || {}) }
  if (staffToken.value) {
    headers['Authorization'] = `Bearer ${staffToken.value}`
  }
  const res = await fetch(fullUrl, { ...options, headers })
  if (res.status === 401) {
    clearStaffSession()
    if (window.location.pathname.startsWith('/staff') && !window.location.pathname.startsWith('/staff/login')) {
      window.location.href = '/staff/login'
    }
  }
  return res
}
