import { useState, useEffect, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'

interface WithdrawHistoryData {
  index_history: number
  widthdraw_date: string
  batch: string | number
  invoice: string | number
  material_code: string | number
  item_code: string
  external_lot: string
  widthdraw_qty: number
  unit: string
  withdraw_user_name: string     // ชื่อพนักงานที่ดึงมาจาก employee
  withdraw_user_id?: string      // รหัสพนักงาน
  withdraw_user_section?: string // แผนกของผู้เบิก
  fk_section?: string            // history.fk_section
}

export default function History() {
  const outletContext = useOutletContext<{ currentUser?: any }>()
  const currentUser = outletContext?.currentUser || (() => {
    try {
      return JSON.parse(sessionStorage.getItem('app_user') || '{}')
    } catch {
      return {}
    }
  })()

  const [historyRows, setHistoryRows] = useState<WithdrawHistoryData[]>([])
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(25)

  const [searchTerm, setSearchTerm] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // ตรวจสอบว่าเป็น Section 20 หรือไม่
  const isSection20 = useMemo(() => {
    const secStr = String(currentUser?.fk_section ?? '')
    const sections = secStr.split(',').map(s => s.trim()).filter(Boolean)
    return sections.includes('20')
  }, [currentUser])

  // รายการ section ของ user
  const userSections = useMemo(() => {
    const secStr = String(currentUser?.fk_section ?? '')
    return secStr.split(',').map(s => s.trim()).filter(Boolean)
  }, [currentUser])

  useEffect(() => {
    fetchHistoryData()
  }, [currentUser?.emp_id])

  async function fetchHistoryData() {
    setLoading(true)
    try {
      const empIdParam = currentUser?.emp_id ? `&emp_id=${encodeURIComponent(currentUser.emp_id)}` : ''
      const res = await fetch(`${API_BASE_URL}/api/withdraw-history?t=${Date.now()}${empIdParam}`, {
        cache: 'no-store'
      })

      const contentType = res.headers.get('content-type')
      let data: any

      if (contentType && contentType.includes('application/json')) {
        data = await res.json()
      } else {
        const text = await res.text()
        throw new Error(`Server Response Error (${res.status}): ${text}`)
      }

      if (!res.ok) {
        const detailedError = data.sqlMessage || data.error || data.message || JSON.stringify(data)
        alert(`❌ Database Error (${res.status}):\n${detailedError}`)
        console.error('API Error Response:', data)
        return
      }

      setHistoryRows(Array.isArray(data) ? data : [])
    } catch (err: any) {
      console.error('Failed to fetch withdraw history:', err)
      alert(`การเชื่อมต่อล้มเหลว: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, startDate, endDate, itemsPerPage])

  const handleResetFilters = () => {
    setSearchTerm('')
    setStartDate('')
    setEndDate('')
  }

  const filteredRows = useMemo(() => {
    let list = historyRows

    // ถ้า fk_section = 20 ให้เป็นแบบนี้ไม่ต้องแก้อะไร
    // ถ้าไม่ใช่ ให้แสดงเฉพาะรายการที่อยู่ใน fk_section ที่ user นั้นดูแล
    if (!isSection20) {
      list = list.filter(row => {
        const secVal = row.fk_section || row.withdraw_user_section
        if (!secVal) return false
        const rowSecs = String(secVal).split(',').map(s => s.trim()).filter(Boolean)
        return rowSecs.some(sec => userSections.includes(sec))
      })
    }

    const cleanSearchTerm = searchTerm.trim().toLowerCase()

    return list.filter(row => {
      const searchTargets = [
        row.batch,
        row.invoice,
        row.material_code,
        row.item_code,
        row.external_lot,
        row.withdraw_user_name,
        row.withdraw_user_id,
        row.unit
      ]

      const matchesSearch =
        cleanSearchTerm === '' ||
        searchTargets.some(val =>
          String(val ?? '').toLowerCase().includes(cleanSearchTerm)
        )

      let matchesDate = true
      if (row.widthdraw_date) {
        const rowDate = String(row.widthdraw_date).substring(0, 10)
        if (startDate && rowDate < startDate) matchesDate = false
        if (endDate && rowDate > endDate) matchesDate = false
      }

      return matchesSearch && matchesDate
    })
  }, [historyRows, searchTerm, startDate, endDate, isSection20, userSections])

  const handleExportCSV = () => {
    if (filteredRows.length === 0) {
      alert('ไม่มีข้อมูลสำหรับ Export')
      return
    }

    const headers = [
      'ลำดับ (No.)',
      'วันที่เบิก',
      'Batch',
      'Invoice',
      'Material Code',
      'Item Code',
      'External Lot',
      'จำนวนที่เบิก',
      'หน่วย (Unit)',
      'ผู้เบิก'
    ]

    const csvRows = filteredRows.map((row, index) => [
      index + 1,
      `"${row.widthdraw_date ? new Date(row.widthdraw_date.replace(' ', 'T')).toLocaleString('th-TH') : '-'}"`,
      `"${row.batch ?? '-'}"`,
      `"${row.invoice ?? '-'}"`,
      `"${row.material_code ?? '-'}"`,
      `"${String(row.item_code ?? '-').replace(/"/g, '""')}"`,
      `"${row.external_lot ?? '-'}"`,
      Number(row.widthdraw_qty || 0),
      `"${row.unit ?? '-'}"`,
      `"${row.withdraw_user_name || row.withdraw_user_id || '-'}"`
    ].join(','))

    const csvContent = '\uFEFF' + [headers.join(','), ...csvRows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const dateStr = new Date().toISOString().split('T')[0]

    link.href = url
    link.setAttribute('download', `withdraw_history_${dateStr}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const totalPages = Math.ceil(filteredRows.length / itemsPerPage) || 1
  const indexOfLastItem = currentPage * itemsPerPage
  const indexOfFirstItem = indexOfLastItem - itemsPerPage
  const displayRows = filteredRows.slice(indexOfFirstItem, indexOfLastItem)

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#f8fafc]">
      <div className="bg-white px-6 py-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-normal text-slate-900">History</h1>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              {searchTerm || startDate || endDate
                ? `พบประวัติ ${filteredRows.length.toLocaleString()} รายการ (จากการค้นหา)`
                : `พบประวัติทั้งหมด ${filteredRows.length.toLocaleString()} รายการ`}
            </span>
            <button
              onClick={handleExportCSV}
              disabled={filteredRows.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed shadow-xs"
            >
              <span>📊</span>
              <span>Export to CSV/Excel</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            placeholder="Search (Batch, Invoice, Material, ผู้เบิก)..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-72 border border-slate-300 rounded px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-500 bg-slate-50"
          />

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded px-2 py-1">
            <span className="text-slate-500">ตั้งแต่:</span>
            <input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              className="bg-transparent focus:outline-none cursor-pointer"
            />
            <span className="text-slate-500">ถึง:</span>
            <input
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
              className="bg-transparent focus:outline-none cursor-pointer"
            />
          </div>

          {(searchTerm || startDate || endDate) && (
            <button
              onClick={handleResetFilters}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded border border-slate-300 transition-colors font-medium cursor-pointer"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-white">
        <table className="w-full border-collapse text-sm min-w-[1100px]">
          <thead>
            <tr className="bg-[#2d3f52] text-white sticky top-0 z-10">
              <th className="px-3 py-3 text-center font-semibold text-xs w-12">No.</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">วันที่เบิก</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">batch</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">invoice</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">material_code</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">item_code</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">external_lot</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">จำนวนที่เบิก</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">unit</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">ผู้เบิก</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="text-center py-12 text-sm text-slate-500 bg-white">
                  กำลังโหลดประวัติการเบิกสินค้า...
                </td>
              </tr>
            ) : displayRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="text-center py-12 text-sm text-slate-500 bg-white">
                  ไม่พบข้อมูลประวัติการเบิก
                </td>
              </tr>
            ) : (
              displayRows.map((row, idx) => (
                <tr
                  key={row.index_history ? `${row.index_history}-${idx}` : idx}
                  className="bg-[#fff9c4] border-b border-[#f0e68c] hover:brightness-95"
                >
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00]">
                    {indexOfFirstItem + idx + 1}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00]">
                    {row.widthdraw_date ? new Date(row.widthdraw_date.replace(' ', 'T')).toLocaleString('th-TH') : '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00] font-mono">
                    {row.batch ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#1a5276] font-mono">
                    {row.invoice ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00] font-mono">
                    {row.material_code ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#1a5276] max-w-[220px] truncate">
                    {row.item_code ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00] font-mono">
                    {row.external_lot ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs font-bold text-red-600 font-mono">
                    {Number(row.widthdraw_qty || 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00]">
                    {row.unit ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-slate-800 font-medium">
                    {row.withdraw_user_name || row.withdraw_user_id || '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-6 py-2.5 bg-white flex items-center justify-between border-t border-slate-200 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <span>
            แสดง {filteredRows.length > 0 ? indexOfFirstItem + 1 : 0} ถึง {Math.min(indexOfLastItem, filteredRows.length)} จากทั้งหมด {filteredRows.length.toLocaleString()} รายการ
          </span>
          <div className="flex items-center gap-1.5">
            <span>แสดงหน้าละ:</span>
            <select
              value={itemsPerPage}
              onChange={e => {
                setItemsPerPage(Number(e.target.value))
                setCurrentPage(1)
              }}
              className="border border-slate-300 rounded px-1.5 py-0.5 bg-slate-50 cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1 || filteredRows.length === 0}
            className="px-2 py-1 border rounded disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed"
          >
            «
          </button>
          <button
            onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
            disabled={currentPage === 1 || filteredRows.length === 0}
            className="px-2.5 py-1 border rounded disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed"
          >
            ‹ ย้อนกลับ
          </button>
          <span className="px-3 py-1 font-semibold">
            หน้า {filteredRows.length === 0 ? 0 : currentPage} / {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
            disabled={currentPage === totalPages || filteredRows.length === 0}
            className="px-2.5 py-1 border rounded disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed"
          >
            ถัดไป ›
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages || filteredRows.length === 0}
            className="px-2.5 py-1 border rounded disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed"
          >
            »
          </button>
        </div>
      </div>
    </div>
  )
}