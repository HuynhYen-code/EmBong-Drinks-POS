<template>
  <div class="space-y-5 pb-12">
    <!-- Banner Cảnh báo nhân viên đủ 7 buổi thử việc cần xét lên Chính thức -->
    <div v-if="promotionCandidates.length > 0" class="bg-gradient-to-r from-amber-50 to-emerald-50 border border-amber-200 rounded-3xl p-4 sm:p-5 space-y-3">
      <div class="flex items-center gap-2 text-amber-800 font-extrabold text-sm sm:text-base">
        <span>🎉</span>
        <span>Có {{ promotionCandidates.length }} nhân viên Thử việc đã đủ số buổi để xét thăng chức Chính thức!</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          v-for="cand in promotionCandidates"
          :key="'promo-' + cand.id"
          class="bg-white p-3.5 rounded-2xl border border-amber-200/80 flex items-center justify-between gap-3 shadow-2xs"
        >
          <div>
            <div class="font-extrabold text-sm text-textmain">{{ cand.full_name }}</div>
            <div class="text-xs font-semibold text-gray-500">
              {{ cand.primary_branch_code }} · Đã làm <strong class="text-emerald-600">{{ cand.probation_shifts_completed }}/{{ cand.probation_target_shifts }} buổi</strong> (Hiện tại {{ formatPrice(cand.hourly_rate) }}/giờ)
            </div>
          </div>
          <button
            @click="promoteEmployee(cand)"
            class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shrink-0 transition"
          >
            Lên Chính Thức
          </button>
        </div>
      </div>
    </div>

    <!-- Header & Bộ lọc -->
    <div class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl sm:text-2xl font-extrabold text-textmain">Quản Lý Nhân Viên</h2>
          <p class="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
            Nhân viên đăng nhập cổng chấm công & lịch làm bằng <strong>Số điện thoại + Mã PIN</strong> (mặc định 4 số cuối SĐT)
          </p>
        </div>
        <button
          @click="openModal()"
          class="bg-brand-500 text-white px-5 py-2.5 rounded-2xl font-extrabold text-sm hover:bg-brand-600 transition shadow-sm shrink-0"
        >
          + Thêm Nhân Viên
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="🔍 Tìm tên hoặc số điện thoại..."
          class="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-brand-500"
        />
        <select v-model="filterBranch" class="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-700">
          <option value="all">Tất cả chi nhánh chính</option>
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <select v-model="filterStatus" class="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-700">
          <option value="all">Tất cả trạng thái</option>
          <option value="probation">Đang thử việc</option>
          <option value="official">Chính thức</option>
          <option value="on_leave">Tạm nghỉ</option>
          <option value="resigned">Đã nghỉ làm</option>
        </select>
      </div>
    </div>

    <!-- Empty -->
    <div v-if="filteredEmployees.length === 0" class="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200 text-gray-400 font-bold">
      Chưa có nhân viên nào phù hợp bộ lọc.
    </div>

    <!-- Desktop Table -->
    <div v-else class="hidden lg:block bg-white rounded-3xl p-6 shadow-2xs border border-gray-100 overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="text-xs font-extrabold uppercase tracking-wider text-gray-400 border-b border-gray-200">
            <th class="py-3.5 px-3">Nhân Viên</th>
            <th class="py-3.5 px-3">CN Chính</th>
            <th class="py-3.5 px-3">Chức Vụ</th>
            <th class="py-3.5 px-3">Trạng Thái & Thử Việc</th>
            <th class="py-3.5 px-3 text-right">Đơn Giá / Giờ</th>
            <th class="py-3.5 px-3">Tài Khoản Ngân Hàng</th>
            <th class="py-3.5 px-3 text-right">Thao Tác</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100 text-sm">
          <tr v-for="emp in filteredEmployees" :key="emp.id" class="hover:bg-gray-50/70 transition">
            <td class="py-3.5 px-3">
              <div class="font-extrabold text-textmain">{{ emp.full_name }}</div>
              <div class="text-xs text-gray-500 font-semibold">📞 {{ emp.phone }}</div>
            </td>
            <td class="py-3.5 px-3">
              <span :class="['px-2.5 py-1 rounded-lg text-xs font-black text-white', emp.primary_branch_id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">
                {{ emp.primary_branch_code || `CN${emp.primary_branch_id}` }}
              </span>
            </td>
            <td class="py-3.5 px-3">
              <span :class="['px-2.5 py-1 rounded-lg text-xs font-extrabold', emp.role === 'manager' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-700']">
                {{ emp.role === 'manager' ? 'Quản lý' : 'Nhân viên' }}
              </span>
            </td>
            <td class="py-3.5 px-3">
              <span :class="['px-2.5 py-1 rounded-lg text-xs font-extrabold', statusBadgeClass(emp.employment_status)]">
                {{ statusLabel(emp.employment_status) }}
              </span>
              <div v-if="emp.employment_status === 'probation'" class="text-[11px] font-bold mt-1" :class="emp.needs_promotion_review ? 'text-emerald-600' : 'text-gray-500'">
                Thử việc: {{ emp.probation_shifts_completed }}/{{ emp.probation_target_shifts }} buổi
              </div>
              <div v-else class="text-[11px] text-gray-400 font-semibold mt-1">
                Tổng {{ emp.total_shifts_completed }} ca đã làm
              </div>
            </td>
            <td class="py-3.5 px-3 text-right font-black text-brand-600">
              {{ formatPrice(emp.hourly_rate) }}
            </td>
            <td class="py-3.5 px-3 text-xs">
              <div v-if="emp.bank_account_no" class="font-bold text-gray-700">
                {{ emp.bank_short_name }} · {{ emp.bank_account_no }}
                <div class="text-[11px] text-gray-400 uppercase">{{ emp.bank_account_name }}</div>
              </div>
              <span v-else class="text-gray-400 italic">Chưa có STK</span>
            </td>
            <td class="py-3.5 px-3 text-right space-x-1.5 whitespace-nowrap">
              <button
                v-if="emp.employment_status === 'probation'"
                @click="promoteEmployee(emp)"
                class="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 font-bold text-xs rounded-xl hover:bg-emerald-100"
              >
                Lên CT
              </button>
              <button @click="openModal(emp)" class="px-3 py-1.5 bg-blue-50 text-blue-600 font-bold text-xs rounded-xl hover:bg-blue-100">Sửa</button>
              <button @click="deleteEmployee(emp)" class="px-2.5 py-1.5 bg-red-50 text-red-500 font-bold text-xs rounded-xl hover:bg-red-100">Xóa</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredEmployees.length > 0" class="lg:hidden grid grid-cols-1 gap-3">
      <div v-for="emp in filteredEmployees" :key="'mob-' + emp.id" class="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span :class="['px-2 py-0.5 rounded text-[10px] font-black text-white', emp.primary_branch_id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">
                {{ emp.primary_branch_code }}
              </span>
              <h3 class="font-extrabold text-base text-textmain">{{ emp.full_name }}</h3>
            </div>
            <div class="text-xs text-gray-500 font-semibold mt-0.5">📞 {{ emp.phone }} · {{ emp.role === 'manager' ? 'Quản lý' : 'Nhân viên' }}</div>
          </div>
          <span :class="['px-2.5 py-1 rounded-lg text-xs font-extrabold', statusBadgeClass(emp.employment_status)]">
            {{ statusLabel(emp.employment_status) }}
          </span>
        </div>

        <div class="flex items-center justify-between text-xs pt-2 border-t border-gray-100">
          <span class="font-black text-brand-600">{{ formatPrice(emp.hourly_rate) }}/giờ</span>
          <span v-if="emp.employment_status === 'probation'" class="font-bold text-amber-700">
            Thử việc: {{ emp.probation_shifts_completed }}/{{ emp.probation_target_shifts }} buổi
          </span>
          <span v-else class="text-gray-400 font-semibold">{{ emp.bank_short_name }} {{ emp.bank_account_no }}</span>
        </div>

        <div class="flex justify-end gap-2 pt-1">
          <button v-if="emp.employment_status === 'probation'" @click="promoteEmployee(emp)" class="px-3 py-1.5 bg-emerald-50 text-emerald-700 font-bold text-xs rounded-xl">Lên Chính thức</button>
          <button @click="openModal(emp)" class="px-3.5 py-1.5 bg-blue-50 text-blue-600 font-bold text-xs rounded-xl">Sửa</button>
          <button @click="deleteEmployee(emp)" class="px-3 py-1.5 bg-red-50 text-red-500 font-bold text-xs rounded-xl">Xóa</button>
        </div>
      </div>
    </div>

    <!-- Modal Thêm / Sửa Nhân Viên -->
    <div v-if="showModal" class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div class="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-surface shrink-0">
          <h3 class="font-extrabold text-lg text-textmain">{{ form.id ? 'Cập Nhật Nhân Viên' : 'Thêm Nhân Viên Mới' }}</h3>
          <button @click="showModal = false" class="w-8 h-8 rounded-full bg-gray-100 font-bold text-gray-500">✕</button>
        </div>

        <div class="p-5 space-y-3.5 overflow-y-auto">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Họ và tên *</label>
              <input v-model="form.full_name" type="text" placeholder="Nguyễn Văn A" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold outline-none focus:border-brand-500" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Số điện thoại (Tên ĐN) *</label>
              <input v-model="form.phone" type="tel" placeholder="0901234567" class="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold outline-none focus:border-brand-500" />
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Chi nhánh chính</label>
              <select v-model="form.primary_branch_id" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
                <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.code }} - {{ b.name }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Chức vụ</label>
              <select v-model="form.role" @change="applySuggestedRate" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
                <option value="staff">Nhân viên</option>
                <option value="manager">Quản lý</option>
              </select>
            </div>
            <div class="col-span-2 sm:col-span-1">
              <label class="block text-xs font-bold text-gray-600 mb-1">Tình trạng</label>
              <select v-model="form.employment_status" @change="applySuggestedRate" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold">
                <option value="probation">Thử việc</option>
                <option value="official">Chính thức</option>
                <option value="on_leave">Tạm nghỉ</option>
                <option value="resigned">Nghỉ làm</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Đơn giá lương (đ/giờ)</label>
              <input v-model.number="form.hourly_rate" type="number" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-black text-brand-600" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Mục tiêu thử việc (buổi)</label>
              <input v-model.number="form.probation_target_shifts" type="number" min="1" class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            </div>
            <div class="col-span-2 sm:col-span-1">
              <label class="block text-xs font-bold text-gray-600 mb-1">
                {{ form.id ? 'Đặt lại Mã PIN (Để trống nếu giữ)' : 'Mã PIN (Mặc định 4 số cuối SĐT)' }}
              </label>
              <input v-model="form.pin_input" type="text" placeholder="4-8 số..." class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            </div>
          </div>

          <!-- Thông tin ngân hàng trả lương VietQR -->
          <div class="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 space-y-2.5">
            <div class="text-xs font-extrabold text-blue-800">🏦 Số Tài Khoản Ngân Hàng (Dùng tạo mã VietQR trả lương)</div>
            <select v-model="form.bank_bin" @change="onBankChange" class="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold">
              <option value="">-- Chọn ngân hàng --</option>
              <option v-for="b in VIETQR_BANKS" :key="b.bin" :value="b.bin">{{ b.name }}</option>
            </select>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input v-model="form.bank_account_no" type="text" placeholder="Số tài khoản..." class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold" />
              <input v-model="form.bank_account_name" type="text" placeholder="TÊN CHỦ TK (KHÔNG DẤU)" class="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold uppercase" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Ngày vào làm</label>
              <input v-model="form.start_date" type="date" class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-600 mb-1">Ghi chú</label>
              <input v-model="form.notes" type="text" placeholder="VD: Sinh viên trường ĐH..." class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium" />
            </div>
          </div>
        </div>

        <div class="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-2 shrink-0">
          <button @click="showModal = false" class="px-4 py-2.5 rounded-xl bg-white border border-gray-200 font-bold text-sm text-gray-600">Hủy</button>
          <button @click="saveEmployee" :disabled="isSaving" class="px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-extrabold text-sm">
            {{ isSaving ? 'Đang lưu...' : 'Lưu Nhân Viên' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { formatPrice, removeAccents, showToast, getTodayVN, VIETQR_BANKS } from '../../utils/helpers'
import { adminFetch } from '../../utils/auth'
import { branches, loadBranches } from '../../utils/branchStore'

const employees = ref([])
const ratesConfig = ref({ rate_probation: 17000, rate_official: 18000, rate_manager: 22000, probation_target_shifts: 7 })
const searchQuery = ref('')
const filterBranch = ref('all')
const filterStatus = ref('all')

const showModal = ref(false)
const isSaving = ref(false)
const form = ref({})

const promotionCandidates = computed(() => employees.value.filter(e => e.needs_promotion_review))

const filteredEmployees = computed(() => {
  const q = removeAccents(searchQuery.value)
  return employees.value.filter(e => {
    if (filterBranch.value !== 'all' && Number(e.primary_branch_id) !== Number(filterBranch.value)) return false
    if (filterStatus.value !== 'all' && e.employment_status !== filterStatus.value) return false
    if (q && !removeAccents(e.full_name).includes(q) && !String(e.phone).includes(q)) return false
    return true
  })
})

const statusLabel = (st) => ({
  probation: 'Thử việc',
  official: 'Chính thức',
  on_leave: 'Tạm nghỉ',
  resigned: 'Nghỉ làm'
}[st] || st)

const statusBadgeClass = (st) => ({
  probation: 'bg-amber-100 text-amber-800',
  official: 'bg-emerald-100 text-emerald-700',
  on_leave: 'bg-blue-100 text-blue-700',
  resigned: 'bg-gray-200 text-gray-600'
}[st] || 'bg-gray-100 text-gray-600')

const fetchData = async () => {
  await loadBranches()
  const [empRes, setRes] = await Promise.all([
    adminFetch('/employees'),
    adminFetch('/settings/admin')
  ])
  if (empRes.ok) employees.value = await empRes.json()
  if (setRes.ok) {
    const s = await setRes.json()
    ratesConfig.value = {
      rate_probation: Number(s.rate_probation) || 17000,
      rate_official: Number(s.rate_official) || 18000,
      rate_manager: Number(s.rate_manager) || 22000,
      probation_target_shifts: Number(s.probation_target_shifts) || 7
    }
  }
}

onMounted(fetchData)

const applySuggestedRate = () => {
  if (form.value.role === 'manager') {
    form.value.hourly_rate = ratesConfig.value.rate_manager
  } else if (form.value.employment_status === 'probation') {
    form.value.hourly_rate = ratesConfig.value.rate_probation
  } else {
    form.value.hourly_rate = ratesConfig.value.rate_official
  }
}

const onBankChange = () => {
  const b = VIETQR_BANKS.find(x => x.bin === form.value.bank_bin)
  form.value.bank_short_name = b ? b.shortName : ''
}

const openModal = (emp = null) => {
  if (emp) {
    form.value = {
      ...emp,
      pin_input: ''
    }
  } else {
    form.value = {
      id: null,
      full_name: '',
      phone: '',
      pin_input: '',
      primary_branch_id: branches.value[0]?.id || 1,
      role: 'staff',
      employment_status: 'probation',
      hourly_rate: ratesConfig.value.rate_probation,
      probation_target_shifts: ratesConfig.value.probation_target_shifts,
      bank_bin: '',
      bank_short_name: '',
      bank_account_no: '',
      bank_account_name: '',
      start_date: getTodayVN(),
      notes: ''
    }
  }
  showModal.value = true
}

const saveEmployee = async () => {
  if (!form.value.full_name || !form.value.phone) {
    showToast('Vui lòng nhập Tên và Số điện thoại', 'warning')
    return
  }
  onBankChange()
  isSaving.value = true
  try {
    const payload = { ...form.value }
    if (form.value.id) {
      if (form.value.pin_input) payload.new_pin = form.value.pin_input
    } else {
      if (form.value.pin_input) payload.pin = form.value.pin_input
    }
    const url = form.value.id ? `/employees/${form.value.id}` : '/employees'
    const method = form.value.id ? 'PUT' : 'POST'
    const res = await adminFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message || 'Đã lưu thông tin nhân viên!')
      showModal.value = false
      await fetchData()
    } else {
      showToast(data.error || 'Lỗi lưu nhân viên', 'error')
    }
  } finally {
    isSaving.value = false
  }
}

const promoteEmployee = async (emp) => {
  const nextRate = emp.role === 'manager' ? ratesConfig.value.rate_manager : ratesConfig.value.rate_official
  if (!confirm(`Thăng chức "${emp.full_name}" lên Chính thức (${formatPrice(nextRate)}/giờ)?`)) return
  const res = await adminFetch(`/employees/${emp.id}/promote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hourly_rate: nextRate })
  })
  const data = await res.json()
  if (res.ok) {
    showToast(data.message)
    await fetchData()
  } else {
    showToast(data.error || 'Thăng chức thất bại', 'error')
  }
}

const deleteEmployee = async (emp) => {
  if (!confirm(`Xóa / Nghỉ việc đối với "${emp.full_name}"?`)) return
  const res = await adminFetch(`/employees/${emp.id}`, { method: 'DELETE' })
  const data = await res.json()
  if (res.ok) {
    showToast(data.message)
    await fetchData()
  }
}
</script>
