import { ref } from 'vue'
import { API_BASE } from './helpers'

export const branches = ref([])
export const shiftTemplates = ref([])
export const selectedAdminBranchId = ref(localStorage.getItem('embong_admin_branch') || 'all')
export const selectedPosBranchId = ref(parseInt(localStorage.getItem('embong_pos_branch') || '1', 10) || 1)

let loadingPromise = null

export async function loadBranches(force = false) {
  if (!force && branches.value.length > 0 && shiftTemplates.value.length > 0) {
    return { branches: branches.value, shiftTemplates: shiftTemplates.value }
  }
  if (!force && loadingPromise) return loadingPromise

  loadingPromise = (async () => {
    try {
      const [bRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/branches`),
        fetch(`${API_BASE}/branches/shift-templates`)
      ])
      if (bRes.ok) {
        const bData = await bRes.json()
        branches.value = Array.isArray(bData) ? bData : []
        if (branches.value.length > 0 && !branches.value.some(b => Number(b.id) === Number(selectedPosBranchId.value))) {
          setPosBranch(branches.value[0].id)
        }
      }
      if (sRes.ok) {
        const sData = await sRes.json()
        shiftTemplates.value = Array.isArray(sData) ? sData : []
      }
    } catch (e) {
      console.warn('loadBranches error:', e)
    } finally {
      loadingPromise = null
    }
    return { branches: branches.value, shiftTemplates: shiftTemplates.value }
  })()

  return loadingPromise
}

export function setAdminBranch(branchId) {
  const val = branchId === 'all' ? 'all' : String(branchId)
  selectedAdminBranchId.value = val
  localStorage.setItem('embong_admin_branch', val)
}

export function setPosBranch(branchId) {
  const num = Math.max(1, parseInt(branchId, 10) || 1)
  selectedPosBranchId.value = num
  localStorage.setItem('embong_pos_branch', String(num))
}

export function getBranchById(id) {
  return branches.value.find(b => Number(b.id) === Number(id)) || null
}
