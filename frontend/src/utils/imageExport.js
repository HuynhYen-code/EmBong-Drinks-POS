import { formatDateVN, formatMinutesHM, formatPrice, getWeekDatesStr, getShiftTimeForBranch } from './helpers'

function triggerCanvasDownload(canvas, filename) {
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }, 'image/png')
}

function drawRoundedRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
}

/**
 * Xuất Thời Khóa Biểu tuần dạng ảnh PNG sắc nét để gửi nhóm Zalo nhân viên
 */
export function downloadSchedulePng({ weekStart, branches, shiftTemplates, schedules }) {
  const weekDates = getWeekDatesStr(weekStart)
  const dayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật']
  const scale = 2
  const width = 1400
  const padding = 36
  const colShiftW = 190
  const colDayW = (width - padding * 2 - colShiftW) / 7
  const rowH = 82
  const branchHeaderH = 44
  const tableHeaderH = 46

  const activeBranches = branches.filter(b => Number(b.is_active) !== 0)
  const activeTemplates = shiftTemplates.filter(t => Number(t.is_active) !== 0)

  const headerH = 110
  const footerH = 44
  const branchBlockH = branchHeaderH + tableHeaderH + activeTemplates.length * rowH + 26
  const height = headerH + activeBranches.length * branchBlockH + footerH

  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  // Background
  ctx.fillStyle = '#FAF9F6'
  ctx.fillRect(0, 0, width, height)

  // Top Header Banner
  drawRoundedRect(ctx, padding, 24, width - padding * 2, 72, 18, '#4A6741')
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 26px Quicksand, Arial, sans-serif'
  ctx.fillText('EM BÔNG — LỊCH LÀM VIỆC TUẦN', padding + 24, 60)
  ctx.font = 'bold 16px Quicksand, Arial, sans-serif'
  ctx.fillStyle = '#E3ECE0'
  ctx.fillText(`Từ ${formatDateVN(weekDates[0])} đến ${formatDateVN(weekDates[6])}`, padding + 24, 83)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 14px Quicksand, Arial, sans-serif'
  ctx.fillText('Quán Nước & Trà Sữa Em Bông', width - padding - 24, 66)
  ctx.textAlign = 'left'

  let y = headerH + 8

  for (const br of activeBranches) {
    // Branch title pill
    drawRoundedRect(ctx, padding, y, width - padding * 2, 36, 10, '#E3ECE0')
    ctx.fillStyle = '#232F20'
    ctx.font = 'bold 16px Quicksand, Arial, sans-serif'
    ctx.fillText(`📍 ${br.name}${br.address ? ` (${br.address})` : ''}`, padding + 14, y + 23)
    y += branchHeaderH

    // Table Header
    drawRoundedRect(ctx, padding, y, width - padding * 2, tableHeaderH, 10, '#31442C')
    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 14px Quicksand, Arial, sans-serif'
    ctx.fillText('Ca / Khung giờ', padding + 14, y + 28)

    weekDates.forEach((d, idx) => {
      const cx = padding + colShiftW + idx * colDayW + colDayW / 2
      ctx.textAlign = 'center'
      ctx.fillText(`${dayNames[idx]} (${d.slice(8, 10)}/${d.slice(5, 7)})`, cx, y + 28)
    })
    ctx.textAlign = 'left'
    y += tableHeaderH

    // Rows per shift template
    activeTemplates.forEach((tpl, rIdx) => {
      const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F4F7F3'
      drawRoundedRect(ctx, padding, y, width - padding * 2, rowH, 0, bg, '#E2E8F0')

      // Shift label cell
      const bt = getShiftTimeForBranch(tpl, br.id)
      ctx.fillStyle = '#31442C'
      ctx.font = 'bold 15px Quicksand, Arial, sans-serif'
      ctx.fillText(tpl.name, padding + 14, y + 34)
      ctx.fillStyle = '#64748B'
      ctx.font = '600 13px Quicksand, Arial, sans-serif'
      ctx.fillText(`${bt.start_time} – ${bt.end_time}`, padding + 14, y + 56)

      weekDates.forEach((d, cIdx) => {
        const x = padding + colShiftW + cIdx * colDayW
        ctx.strokeStyle = '#E2E8F0'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + rowH)
        ctx.stroke()

        const assigned = schedules.filter(
          s => Number(s.branch_id) === Number(br.id) &&
               s.work_date === d &&
               Number(s.shift_template_id) === Number(tpl.id)
        )

        if (assigned.length === 0) {
          ctx.fillStyle = '#CBD5E1'
          ctx.font = 'italic 13px Quicksand, Arial, sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText('Trống', x + colDayW / 2, y + 46)
          ctx.textAlign = 'left'
        } else {
          assigned.slice(0, 2).forEach((item, aIdx) => {
            const boxY = assigned.length === 1 ? y + 18 : y + 10 + aIdx * 32
            const boxH = assigned.length === 1 ? 46 : 28
            const isCross = Number(item.primary_branch_id) !== Number(br.id)
            drawRoundedRect(
              ctx,
              x + 8,
              boxY,
              colDayW - 16,
              boxH,
              8,
              isCross ? '#EFF6FF' : '#F0FDF4',
              isCross ? '#93C5FD' : '#86EFAC'
            )
            ctx.fillStyle = isCross ? '#1D4ED8' : '#166534'
            ctx.font = `bold ${assigned.length === 1 ? 14 : 12}px Quicksand, Arial, sans-serif`
            ctx.textAlign = 'center'
            const nameText = item.employee_name.length > 16
              ? item.employee_name.slice(0, 15) + '…'
              : item.employee_name
            ctx.fillText(nameText, x + colDayW / 2, boxY + (assigned.length === 1 ? 28 : 18))
            ctx.textAlign = 'left'
          })
        }
      })

      y += rowH
    })

    y += 26
  }

  ctx.fillStyle = '#64748B'
  ctx.font = '600 13px Quicksand, Arial, sans-serif'
  ctx.fillText('* Các bạn kiểm tra kỹ chi nhánh và giờ làm. Nhớ chấm công đúng giờ đầu/cuối ca nhé!', padding, height - 18)

  triggerCanvasDownload(canvas, `Lich_Lam_Viec_EmBong_${weekStart}.png`)
}

/**
 * Xuất Phiếu Lương cá nhân dạng ảnh PNG gửi Zalo cho từng nhân viên
 */
export function downloadPayslipPng(payslip) {
  const scale = 2
  const width = 900
  const padding = 36
  const shifts = payslip.shifts || []
  const adjs = payslip.adjustments || []

  const rowH = 38
  const baseH = 330
  const shiftsSectionH = 60 + Math.max(1, shifts.length) * rowH
  const adjsSectionH = adjs.length > 0 ? (60 + adjs.length * rowH) : 0
  const footerH = 140
  const height = baseH + shiftsSectionH + adjsSectionH + footerH

  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  ctx.fillStyle = '#FAF9F6'
  ctx.fillRect(0, 0, width, height)

  // Header
  drawRoundedRect(ctx, padding, 24, width - padding * 2, 86, 18, '#4A6741')
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 24px Quicksand, Arial, sans-serif'
  ctx.fillText('PHIẾU LƯƠNG NHÂN VIÊN — EM BÔNG', padding + 24, 60)
  ctx.fillStyle = '#E3ECE0'
  ctx.font = 'bold 15px Quicksand, Arial, sans-serif'
  ctx.fillText(`Kỳ lương: ${formatDateVN(payslip.period_start)} – ${formatDateVN(payslip.period_end)}`, padding + 24, 88)

  // Info Card
  let y = 128
  drawRoundedRect(ctx, padding, y, width - padding * 2, 108, 16, '#FFFFFF', '#E2E8F0')
  const roleLabel = payslip.role === 'manager'
    ? 'Quản lý'
    : (payslip.employment_status === 'probation' ? 'Thử việc' : 'Chính thức')

  ctx.fillStyle = '#1E293B'
  ctx.font = 'bold 20px Quicksand, Arial, sans-serif'
  ctx.fillText(payslip.full_name, padding + 20, y + 34)
  ctx.fillStyle = '#64748B'
  ctx.font = '600 14px Quicksand, Arial, sans-serif'
  ctx.fillText(`SĐT: ${payslip.phone} · Chức vụ: ${roleLabel} · CN chính: ${payslip.primary_branch_code || ''}`, padding + 20, y + 60)
  const bankInfo = payslip.bank_account_no
    ? `TK nhận lương: ${payslip.bank_short_name || ''} ${payslip.bank_account_no} (${payslip.bank_account_name || ''})`
    : 'Chưa cập nhật số tài khoản ngân hàng'
  ctx.fillText(bankInfo, padding + 20, y + 86)

  // Summary Boxes
  y += 124
  const boxW = (width - padding * 2 - 30) / 3
  const boxes = [
    { label: 'Tổng ca / Thời gian', val: `${payslip.shifts_count} ca (${formatMinutesHM(payslip.total_minutes)})`, bg: '#F8FAFC', color: '#334155' },
    { label: 'Lương theo ca', val: formatPrice(payslip.shift_pay), bg: '#F0FDF4', color: '#166534' },
    { label: 'THỰC LĨNH', val: formatPrice(payslip.net_pay), bg: '#ECFDF5', color: '#047857' }
  ]
  boxes.forEach((b, idx) => {
    const bx = padding + idx * (boxW + 15)
    drawRoundedRect(ctx, bx, y, boxW, 68, 14, b.bg, '#CBD5E1')
    ctx.fillStyle = '#64748B'
    ctx.font = 'bold 12px Quicksand, Arial, sans-serif'
    ctx.fillText(b.label.toUpperCase(), bx + 16, y + 24)
    ctx.fillStyle = b.color
    ctx.font = 'bold 19px Quicksand, Arial, sans-serif'
    ctx.fillText(b.val, bx + 16, y + 52)
  })

  // Shifts Table
  y += 88
  ctx.fillStyle = '#31442C'
  ctx.font = 'bold 15px Quicksand, Arial, sans-serif'
  ctx.fillText('CHI TIẾT CÁC CA LÀM VIỆC', padding, y + 18)
  y += 28

  drawRoundedRect(ctx, padding, y, width - padding * 2, 34, 8, '#31442C')
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 13px Quicksand, Arial, sans-serif'
  ctx.fillText('Ngày', padding + 14, y + 22)
  ctx.fillText('Chi nhánh & Ca', padding + 130, y + 22)
  ctx.fillText('Giờ vào – ra', padding + 360, y + 22)
  ctx.fillText('Thời gian', padding + 500, y + 22)
  ctx.fillText('Đơn giá/giờ', padding + 610, y + 22)
  ctx.textAlign = 'right'
  ctx.fillText('Thành tiền', width - padding - 14, y + 22)
  ctx.textAlign = 'left'
  y += 34

  if (shifts.length === 0) {
    drawRoundedRect(ctx, padding, y, width - padding * 2, rowH, 0, '#FFFFFF', '#E2E8F0')
    ctx.fillStyle = '#94A3B8'
    ctx.font = 'italic 13px Quicksand, Arial, sans-serif'
    ctx.fillText('Không có ca làm việc nào trong kỳ này', padding + 14, y + 24)
    y += rowH
  } else {
    shifts.forEach((sh, i) => {
      drawRoundedRect(ctx, padding, y, width - padding * 2, rowH, 0, i % 2 === 0 ? '#FFFFFF' : '#F8FAFC', '#E2E8F0')
      ctx.fillStyle = '#334155'
      ctx.font = '600 13px Quicksand, Arial, sans-serif'
      ctx.fillText(formatDateVN(sh.work_date), padding + 14, y + 24)
      ctx.fillText(`${sh.branch_code || ''} · ${sh.shift_name || 'Ca làm'}`, padding + 130, y + 24)
      ctx.fillText(`${sh.checkin_time || ''} – ${sh.checkout_time || ''}`, padding + 360, y + 24)
      ctx.fillText(`${sh.payable_minutes}p (${formatMinutesHM(sh.payable_minutes)})`, padding + 500, y + 24)
      ctx.fillText(formatPrice(sh.hourly_rate_snapshot), padding + 610, y + 24)
      ctx.textAlign = 'right'
      ctx.font = 'bold 13px Quicksand, Arial, sans-serif'
      ctx.fillStyle = '#166534'
      ctx.fillText(formatPrice(sh.calculated_pay), width - padding - 14, y + 24)
      ctx.textAlign = 'left'
      y += rowH
    })
  }

  // Adjustments Table
  if (adjs.length > 0) {
    y += 20
    ctx.fillStyle = '#31442C'
    ctx.font = 'bold 15px Quicksand, Arial, sans-serif'
    ctx.fillText('THƯỞNG / PHỤ CẤP / PHẠT / ỨNG LƯƠNG', padding, y + 18)
    y += 28
    const adjLabels = { bonus: 'Thưởng', allowance: 'Phụ cấp', deduction: 'Phạt / Trừ', advance: 'Ứng lương' }
    adjs.forEach((ad, i) => {
      drawRoundedRect(ctx, padding, y, width - padding * 2, rowH, 0, i % 2 === 0 ? '#FFFFFF' : '#F8FAFC', '#E2E8F0')
      const isMinus = ad.type === 'deduction' || ad.type === 'advance'
      ctx.fillStyle = '#334155'
      ctx.font = '600 13px Quicksand, Arial, sans-serif'
      ctx.fillText(formatDateVN(ad.adjustment_date), padding + 14, y + 24)
      ctx.fillText(adjLabels[ad.type] || ad.type, padding + 130, y + 24)
      ctx.fillText(ad.reason || '—', padding + 270, y + 24)
      ctx.textAlign = 'right'
      ctx.font = 'bold 13px Quicksand, Arial, sans-serif'
      ctx.fillStyle = isMinus ? '#DC2626' : '#059669'
      ctx.fillText(`${isMinus ? '-' : '+'}${formatPrice(ad.amount)}`, width - padding - 14, y + 24)
      ctx.textAlign = 'left'
      y += rowH
    })
  }

  // Final Net Pay Banner
  y += 22
  drawRoundedRect(ctx, padding, y, width - padding * 2, 62, 14, '#4A6741')
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 16px Quicksand, Arial, sans-serif'
  ctx.fillText('TỔNG LƯƠNG THỰC NHẬN:', padding + 20, y + 38)
  ctx.textAlign = 'right'
  ctx.font = 'bold 24px Quicksand, Arial, sans-serif'
  ctx.fillText(formatPrice(payslip.net_pay), width - padding - 20, y + 40)
  ctx.textAlign = 'left'

  ctx.fillStyle = '#64748B'
  ctx.font = '600 12px Quicksand, Arial, sans-serif'
  ctx.fillText('Vui lòng kiểm tra kỹ số giờ & số tiền. Nếu có thắc mắc hãy báo lại cho Chủ quán trước khi thanh toán.', padding, y + 92)

  const safeName = (payslip.full_name || 'nhanvien').replace(/\s+/g, '_')
  triggerCanvasDownload(canvas, `PhieuLuong_${safeName}_${payslip.period_start}.png`)
}
