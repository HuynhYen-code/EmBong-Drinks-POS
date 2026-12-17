<template>
  <div class="space-y-5 pb-12">
    <!-- Header & Week Controls -->
    <div class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 class="text-xl sm:text-2xl font-extrabold text-textmain">Xếp Ca & Thời Khóa Biểu Tuần</h2>
          <p class="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
            Xếp ca tự động công bằng theo tỉ lệ số ca rảnh nhân viên đăng ký · Hỗ trợ xuất ảnh PNG gửi nhóm Zalo
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button @click="shiftWeek(-7)" class="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 font-semibold text-xs inline-flex items-center gap-1">
            <ChevronLeft class="w-3.5 h-3.5" />
            <span>Tuần trước</span>
          </button>
          <button @click="goThisWeek" class="px-3 py-2 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 font-semibold text-xs">Tuần này</button>
          <button @click="goNextWeek" class="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-xs">Tuần sau</button>
          <button @click="shiftWeek(7)" class="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 font-semibold text-xs inline-flex items-center gap-1">
            <span>Tuần sau nữa</span>
            <ChevronRight class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <!-- Period Banner + Actions -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-gray-100">
        <div class="flex items-center gap-2.5 flex-wrap">
          <span class="text-sm sm:text-base font-bold text-brand-700 inline-flex items-center gap-1.5">
            <CalendarDays class="w-4 h-4 shrink-0" />
            <span>Tuần: {{ formatDateVN(weekData.week_dates[0]) }} – {{ formatDateVN(weekData.week_dates[6]) }}</span>
          </span>
          <span
            v-if="weekData.schedules.length > 0"
            :class="[
              'px-2.5 py-0.5 rounded-full text-xs font-bold',
              weekData.is_published ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
            ]"
          >
            {{ weekData.is_published ? 'Đã công bố cho nhân viên' : 'Bản nháp (Chưa công bố)' }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            @click="showAutoModal = true"
            class="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold text-xs shadow-sm inline-flex items-center gap-1.5"
          >
            <Sparkles class="w-3.5 h-3.5 shrink-0" />
            <span>Xếp Ca Tự Động Theo Tỉ Lệ</span>
          </button>
          <button
            @click="togglePublish"
            :disabled="weekData.schedules.length === 0 || isPublishing"
            :class="[
              'px-4 py-2.5 rounded-xl font-semibold text-xs border transition disabled:opacity-50 inline-flex items-center gap-1.5',
              weekData.is_published
                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
            ]"
          >
            <Send v-if="!weekData.is_published" class="w-3.5 h-3.5 shrink-0" />
            <span>{{ isPublishing ? 'Đang cập nhật...' : (weekData.is_published ? 'Ẩn Lịch (Về Nháp)' : 'Công Bố Lịch Tuần') }}</span>
          </button>
          <button
            @click="exportScheduleImage"
            class="px-3.5 py-2.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-semibold text-xs inline-flex items-center gap-1.5"
          >
            <ImageDown class="w-3.5 h-3.5 shrink-0" />
            <span>Tải Ảnh Lịch (Zalo)</span>
          </button>
          <button
            @click="exportScheduleExcel"
            class="px-3.5 py-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-semibold text-xs inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet class="w-3.5 h-3.5 shrink-0" />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Cảnh báo ca chưa xếp được (nếu có) -->
    <div v-if="unfilledSlots.length > 0" class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-start gap-2">
      <AlertTriangle class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
      <span>
        Có {{ unfilledSlots.length }} vị trí ca chưa tìm được nhân viên rảnh phù hợp:
        {{ unfilledSlots.map(u => `${u.branch_code} ${formatDateVN(u.work_date)} (${u.shift_name})`).join(', ') }}
      </span>
    </div>

    <!-- Bảng Tỉ lệ Công Bằng & Lịch Rảnh Nhân Viên -->
    <div class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-3">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h3 class="font-bold text-base sm:text-lg text-textmain inline-flex items-center gap-2">
          <Scale class="w-4 h-4 text-brand-600 shrink-0" />
          <span>Bảng Thống Kê Tỉ Lệ Xếp Ca Công Bằng</span>
        </h3>
        <span class="text-xs text-gray-400 font-semibold">Mục tiêu: Đăng ký rảnh nhiều ca hơn → Được xếp nhiều ca hơn tương ứng</span>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr class="text-[11px] font-extrabold uppercase text-gray-400 border-b border-gray-200">
              <th class="py-2.5 px-3">Nhân viên</th>
              <th class="py-2.5 px-3">CN Chính</th>
              <th class="py-2.5 px-3 text-center">Ca rảnh ĐK</th>
              <th class="py-2.5 px-3 text-center">Chỉ tiêu tỉ lệ</th>
              <th class="py-2.5 px-3 text-center">Đã xếp</th>
              <th class="py-2.5 px-3">Tỉ lệ nhận ca</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="st in weekData.fairness_stats" :key="st.employee_id" class="hover:bg-gray-50/70">
              <td class="py-2.5 px-3 font-extrabold text-textmain">
                {{ st.full_name }}
                <span v-if="st.employment_status === 'probation'" class="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">TV</span>
              </td>
              <td class="py-2.5 px-3 font-bold text-gray-600">
                {{ branchCode(st.primary_branch_id) }}
              </td>
              <td class="py-2.5 px-3 text-center font-extrabold text-blue-600">{{ st.available_count }}</td>
              <td class="py-2.5 px-3 text-center font-bold text-gray-500">~{{ st.target_shifts }}</td>
              <td class="py-2.5 px-3 text-center font-black text-brand-600">{{ st.assigned_count }}</td>
              <td class="py-2.5 px-3 w-48">
                <div class="flex items-center gap-2">
                  <div class="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div class="h-full bg-brand-500 rounded-full" :style="{ width: `${Math.min(100, st.ratio_pct)}%` }"></div>
                  </div>
                  <span class="font-bold text-xs text-gray-600 w-10 text-right">{{ st.ratio_pct }}%</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Lưới Lịch Làm Việc Theo Chi Nhánh -->
    <div v-for="branch in weekData.branches" :key="branch.id" class="bg-white rounded-3xl p-4 sm:p-6 shadow-2xs border border-gray-100 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <span :class="['px-3 py-1 rounded-xl text-xs font-black text-white', branch.id === 1 ? 'bg-brand-500' : 'bg-indigo-600']">
            {{ branch.code }}
          </span>
          <div>
            <h3 class="font-extrabold text-base sm:text-lg text-textmain">{{ branch.name }}</h3>
            <p class="text-[11px] text-gray-400 font-semibold">Bấm vào ô để thêm nhân viên (hỗ trợ 1 hoặc 2+ nhân viên/ca)</p>
          </div>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[820px] border-collapse border border-gray-200 rounded-2xl overflow-hidden text-xs">
          <thead>
            <tr class="bg-gray-50 border-b border-gray-200">
              <th class="p-3 text-left font-extrabold text-gray-600 w-36">Ca làm việc</th>
              <th
                v-for="(d, idx) in weekData.week_dates"
                :key="d"
                class="p-2.5 text-center font-extrabold text-gray-700 border-l border-gray-200"
              >
                <div>{{ DAY_LABELS[idx] }}</div>
                <div class="text-[11px] font-bold text-gray-400">{{ d.slice(8, 10) }}/{{ d.slice(5, 7) }}</div>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200">
            <tr v-for="tpl in weekData.shift_templates" :key="tpl.id">
              <td class="p-3 bg-surface align-top">
                <div class="font-extrabold text-textmain">{{ tpl.name }}</div>
                <div class="text-[11px] text-gray-500 font-semibold">
                  {{ getShiftTimeForBranch(tpl, branch.id).start_time }} – {{ getShiftTimeForBranch(tpl, branch.id).end_time }}
                </div>
              </td>
              <td
                v-for="d in weekData.week_dates"
                :key="d"
                class="p-2 border-l border-gray-200 align-top min-h-[82px] bg-white hover:bg-gray-50/60"
              >
                <div class="space-y-1.5">
                  <div
                    v-for="item in getSlotAssignments(branch.id, d, tpl.id)"
                    :key="item.id"
                    :class="[
                      'px-2 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-1',
                      Number(item.primary_branch_id) !== Number(branch.id)
                        ? 'bg-blue-50 border-blue-200 text-blue-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    ]"
                  >
                    <span class="truncate" :title="item.employee_name">
                      {{ item.employee_name }}
                    </span>
                    <div class="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        @click="toggleLock(item)"
                        :disabled="mutatingScheduleId === item.id"
                        :title="item.is_locked ? 'Đang khóa (Auto-xếp sẽ giữ nguyên)' : 'Bấm để khóa ca'"
                        class="opacity-75 hover:opacity-100 disabled:opacity-40 p-0.5"
                      >
                        <Lock v-if="item.is_locked" class="w-3 h-3" />
                        <Unlock v-else class="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        @click="removeAssignment(item.id)"
                        :disabled="mutatingScheduleId === item.id"
                        class="text-red-500 hover:text-red-700 p-0.5 disabled:opacity-40"
                      >
                        <X class="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    @click="openAssignModal(branch, d, tpl)"
                    class="w-full py-1 rounded-lg border border-dashed border-gray-300 text-[11px] font-bold text-gray-400 hover:border-brand-400 hover:text-brand-600 transition"
                  >
                    + Xếp ({{ countFreeForSlot(d, tpl.id) }} rảnh)
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Xếp Ca Cho 1 Ô -->
    <div v-if="assignTarget" class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div class="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[85dvh] overflow-hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center bg-surface shrink-0">
          <div>
            <h3 class="font-extrabold text-base text-textmain">
              Xếp Ca: {{ assignTarget.branch.code }} · {{ assignTarget.tpl.name }}
            </h3>
            <p class="text-xs text-gray-500 font-semibold">{{ formatDateVN(assignTarget.date) }}</p>
          </div>
          <button @click="assignTarget = null" class="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-4 space-y-3 overflow-y-auto">
          <div class="text-xs font-bold text-emerald-700 uppercase inline-flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>Nhân viên đã đăng ký rảnh ca này:</span>
          </div>
          <div v-if="assignCandidates.free.length === 0" class="text-xs text-gray-400 italic py-2">
            Chưa có nhân viên nào đăng ký rảnh khung giờ này.
          </div>
          <button
            v-for="cand in assignCandidates.free"
            :key="'free-' + cand.id"
            @click="assignEmployee(cand.id)"
            class="w-full p-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100 text-left flex items-center justify-between gap-2 transition"
          >
            <div>
              <div class="font-extrabold text-sm text-textmain">{{ cand.full_name }}</div>
              <div class="text-[11px] font-semibold text-gray-600">
                CN chính: {{ branchCode(cand.primary_branch_id) }} · Đã xếp: {{ cand.assigned_count }}/{{ cand.available_count }} ca rảnh
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-xl bg-brand-500 text-white text-xs font-extrabold">+ Chọn</span>
          </button>

          <div class="pt-2 border-t border-gray-100">
            <div class="text-xs font-extrabold text-gray-400 uppercase mb-2">Nhân viên khác (Chưa ĐK rảnh ca này):</div>
            <div class="space-y-1.5">
              <button
                v-for="cand in assignCandidates.others"
                :key="'oth-' + cand.id"
                @click="assignEmployee(cand.id)"
                class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-left flex items-center justify-between text-xs font-bold"
              >
                <span>{{ cand.full_name }} ({{ branchCode(cand.primary_branch_id) }})</span>
                <span class="text-brand-600">+ Chọn</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Tùy chọn Xếp Ca Tự Động -->
    <div v-if="showAutoModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div class="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4">
        <h3 class="font-bold text-lg text-textmain inline-flex items-center gap-2">
          <Sparkles class="w-5 h-5 text-brand-600 shrink-0" />
          <span>Xếp Ca Tự Động Theo Tỉ Lệ</span>
        </h3>
        <p class="text-xs text-gray-500 leading-relaxed font-medium">
          Thuật toán sẽ giữ nguyên các ca đã khóa, ưu tiên chi nhánh chính của nhân viên, tránh trùng giờ 2 chi nhánh và chia đều số ca tỉ lệ thuận theo số ca rảnh mỗi bạn đã đăng ký.
        </p>

        <div class="space-y-2.5 bg-gray-50 p-3.5 rounded-2xl border border-gray-200/80 text-xs font-bold text-gray-700">
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" v-model="autoOpts.allow_cross_branch" />
            <span>Cho phép điều chuyển sang chi nhánh còn lại khi cần (nếu NV đồng ý)</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" v-model="autoOpts.allow_double_shift" />
            <span>Cho phép 1 nhân viên làm 2 ca trong cùng 1 ngày (khi thiếu người)</span>
          </label>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button @click="showAutoModal = false" class="px-4 py-2 rounded-xl bg-gray-100 font-bold text-sm text-gray-600">Hủy</button>
          <button @click="runAutoSchedule" :disabled="isGenerating" class="px-5 py-2 rounded-xl bg-brand-500 text-white font-extrabold text-sm">
            {{ isGenerating ? 'Đang tính toán...' : 'Chạy Xếp Ca Ngay' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Sparkles,
  Send,
  ImageDown,
  FileSpreadsheet,
  AlertTriangle,
  Scale,
  Lock,
  Unlock,
  X
} from 'lucide-vue-next'
import { getTodayVN, getWeekStartVN, addDaysStr, formatDateVN, showToast, getShiftTimeForBranch } from '../../utils/helpers'
import { adminFetch } from '../../utils/auth'
import { downloadSchedulePng } from '../../utils/imageExport'

const DAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật']

const selectedWeekStart = ref(addDaysStr(getWeekStartVN(getTodayVN()), 7))
const weekData = ref({
  week_start: selectedWeekStart.value,
  week_dates: [],
  branches: [],
  shift_templates: [],
  employees: [],
  availability: [],
  schedules: [],
  fairness_stats: [],
  is_published: false
})

const unfilledSlots = ref([])
const assignTarget = ref(null)
const showAutoModal = ref(false)
const isGenerating = ref(false)
const autoOpts = ref({
  allow_cross_branch: true,
  allow_double_shift: false
})
const isAssigning = ref(false)
const isPublishing = ref(false)
const mutatingScheduleId = ref(null)

const branchCode = (id) => {
  const b = weekData.value.branches.find(x => Number(x.id) === Number(id))
  return b ? b.code : `CN${id}`
}

const fetchWeek = async () => {
  const res = await adminFetch(`/schedule/week?week_start=${selectedWeekStart.value}`)
  if (res.ok) {
    weekData.value = await res.json()
  }
}

onMounted(fetchWeek)

const shiftWeek = (deltaDays) => {
  selectedWeekStart.value = addDaysStr(selectedWeekStart.value, deltaDays)
  unfilledSlots.value = []
  fetchWeek()
}

const goThisWeek = () => {
  selectedWeekStart.value = getWeekStartVN(getTodayVN())
  unfilledSlots.value = []
  fetchWeek()
}

const goNextWeek = () => {
  selectedWeekStart.value = addDaysStr(getWeekStartVN(getTodayVN()), 7)
  unfilledSlots.value = []
  fetchWeek()
}

const getSlotAssignments = (branchId, workDate, tplId) =>
  weekData.value.schedules.filter(
    s => Number(s.branch_id) === Number(branchId) &&
         s.work_date === workDate &&
         Number(s.shift_template_id) === Number(tplId)
  )

const countFreeForSlot = (workDate, tplId) =>
  weekData.value.availability.filter(
    a => a.work_date === workDate && Number(a.shift_template_id) === Number(tplId)
  ).length

const openAssignModal = (branch, date, tpl) => {
  assignTarget.value = { branch, date, tpl }
}

const assignCandidates = computed(() => {
  if (!assignTarget.value) return { free: [], others: [] }
  const { date, tpl } = assignTarget.value
  const freeEmpIds = new Set(
    weekData.value.availability
      .filter(a => a.work_date === date && Number(a.shift_template_id) === Number(tpl.id))
      .map(a => Number(a.employee_id))
  )
  const statMap = new Map(weekData.value.fairness_stats.map(s => [Number(s.employee_id), s]))
  const enriched = weekData.value.employees.map(e => ({
    ...e,
    assigned_count: statMap.get(Number(e.id))?.assigned_count || 0,
    available_count: statMap.get(Number(e.id))?.available_count || 0
  }))
  return {
    free: enriched.filter(e => freeEmpIds.has(Number(e.id))),
    others: enriched.filter(e => !freeEmpIds.has(Number(e.id)))
  }
})

const assignEmployee = async (employeeId) => {
  if (isAssigning.value || !assignTarget.value) return
  isAssigning.value = true
  try {
    const res = await adminFetch('/schedule/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        week_start: weekData.value.week_start,
        work_date: assignTarget.value.date,
        branch_id: assignTarget.value.branch.id,
        shift_template_id: assignTarget.value.tpl.id,
        employee_id: employeeId,
        is_locked: 1
      })
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      assignTarget.value = null
      await fetchWeek()
    } else {
      showToast(data.error || 'Không thể xếp ca', 'error')
    }
  } finally {
    isAssigning.value = false
  }
}

const removeAssignment = async (id) => {
  if (mutatingScheduleId.value) return
  mutatingScheduleId.value = id
  try {
    const res = await adminFetch(`/schedule/assign/${id}`, { method: 'DELETE' })
    if (res.ok) {
      await fetchWeek()
    }
  } finally {
    mutatingScheduleId.value = null
  }
}

const toggleLock = async (item) => {
  if (mutatingScheduleId.value) return
  mutatingScheduleId.value = item.id
  try {
    const res = await adminFetch(`/schedule/assign/${item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_locked: item.is_locked ? 0 : 1 })
    })
    if (res.ok) await fetchWeek()
  } finally {
    mutatingScheduleId.value = null
  }
}

const runAutoSchedule = async () => {
  if (isGenerating.value) return
  isGenerating.value = true
  try {
    const res = await adminFetch('/schedule/auto-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        week_start: weekData.value.week_start,
        allow_cross_branch: autoOpts.value.allow_cross_branch,
        allow_double_shift: autoOpts.value.allow_double_shift
      })
    })
    const data = await res.json()
    if (res.ok) {
      weekData.value = data
      unfilledSlots.value = data.unfilled_slots || []
      showAutoModal.value = false
      showToast(data.message || 'Đã xếp ca tự động!')
    } else {
      showToast(data.error || 'Lỗi xếp ca', 'error')
    }
  } finally {
    isGenerating.value = false
  }
}

const togglePublish = async () => {
  if (isPublishing.value) return
  isPublishing.value = true
  try {
    const res = await adminFetch('/schedule/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        week_start: weekData.value.week_start,
        is_published: !weekData.value.is_published
      })
    })
    const data = await res.json()
    if (res.ok) {
      showToast(data.message)
      await fetchWeek()
    }
  } finally {
    isPublishing.value = false
  }
}

const exportScheduleImage = () => {
  downloadSchedulePng({
    weekStart: weekData.value.week_start,
    branches: weekData.value.branches,
    shiftTemplates: weekData.value.shift_templates,
    schedules: weekData.value.schedules
  })
  showToast('Đang tải ảnh Thời khóa biểu PNG!')
}

const exportScheduleExcel = async () => {
  const res = await adminFetch(`/schedule/export-excel?week_start=${weekData.value.week_start}`)
  if (!res.ok) return showToast('Không thể xuất Excel', 'error')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Lich_Lam_Viec_EmBong_${weekData.value.week_start}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
</script>
