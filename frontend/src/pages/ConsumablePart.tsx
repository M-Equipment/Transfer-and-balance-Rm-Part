import { useState, useEffect, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'

interface ConsumablePartData {
  index_lot: number
  batch: string | number
  invoice: string | number
  section_lot?: string
  post_date?: string
  material_code: string | number
  item_code: string
  external_lot: string
  quantity: number
  unit: string
  storage_location?: string
}

interface SelectedLocItem {
  name: string
  qty: number
}

export default function ConsumablePart() {
  const { currentUser } = useOutletContext<{ currentUser: any }>()
  const [rows, setRows] = useState<ConsumablePartData[]>([])
  const [loading, setLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(25)

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedLot, setSelectedLot] = useState<ConsumablePartData | null>(null)
  const [withdrawQty, setWithdrawQty] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [locationList, setLocationList] = useState<any[]>([])
  const [loadingLocation, setLoadingLocation] = useState<boolean>(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [selectedLocations, setSelectedLocations] = useState<SelectedLocItem[]>([])

  // ตรวจสอบสิทธิ์การเบิก: เฉพาะผู้ใช้งานที่มี fk_section = 20 เท่านั้นที่สามารถเบิกได้
  const canWithdraw = useMemo(() => {
    const secStr = String(currentUser?.fk_section ?? '')
    const userSections = secStr.split(',').map(s => s.trim()).filter(Boolean)
    return userSections.includes('20')
  }, [currentUser])

  const handleToggleLocation = (locName: string | null | undefined, numQty: number | null) => {
    if (!locName || locName === '-') return
    const safeLocName = locName.trim()
    const availableQty = numQty ?? 0
    if (availableQty <= 0) return

    setSelectedLocations(prev => {
      const exists = prev.some(item => item.name === safeLocName)
      if (exists) {
        return prev.filter(item => item.name !== safeLocName)
      } else {
        return [...prev, { name: safeLocName, qty: availableQty }]
      }
    })
  }

  // ดึงรายการ Location ทั้งหมดที่มีจริงของ Lot นี้ เพื่อให้ผู้ใช้สามารถคลิกเลือก Location ที่ต้องการตัดยอดได้ตามลำดับจริง
  const availableLocations = useMemo(() => {
    if (!selectedLot || locationList.length === 0) return []
    const warehouseQty = Math.max(0, Number(selectedLot.quantity) || 0)

    const result: Array<{ name: string; qty: number }> = []

    locationList.forEach(locItem => {
      const locStr = String(locItem.location_name || locItem.location || '').trim()
      if (locStr.includes('|')) {
        const parts = locStr.split('|')
        const qtyPairs = parts[1] ? parts[1].split(',') : []
        qtyPairs.forEach(pair => {
          const colonIdx = pair.lastIndexOf(':')
          const locName = colonIdx !== -1 ? pair.substring(0, colonIdx).trim() : pair.trim()
          const rawQ = colonIdx !== -1 ? (Number(pair.substring(colonIdx + 1).trim()) || 0) : 0
          if (rawQ > 0) {
            result.push({ name: locName, qty: rawQ })
          }
        })
      } else if (locStr) {
        const rawTotal = locItem.total ?? locItem.quantity ?? locItem.qty
        const rawQ = Number(rawTotal) || warehouseQty
        if (rawQ > 0) {
          result.push({ name: locStr, qty: rawQ })
        }
      }
    })

    return result
  }, [selectedLot, locationList])

  // หาก Lot มีเพียง 1 Location ให้เลือกให้อัตโนมัติ เพื่อความสะดวก
  useEffect(() => {
    if (availableLocations.length === 1 && selectedLocations.length === 0) {
      setSelectedLocations([availableLocations[0]])
    }
  }, [availableLocations, selectedLocations.length])

  const totalSelectedQty = useMemo(() => {
    return selectedLocations.reduce((sum, item) => sum + item.qty, 0)
  }, [selectedLocations])

  const locationBreakdown = useMemo(() => {
    let remainingToDeduct = Number(withdrawQty) || 0
    return selectedLocations.map((loc, idx) => {
      if (remainingToDeduct <= 0) {
        return {
          ...loc,
          order: idx + 1,
          deducted: 0,
          remaining: loc.qty,
          isUsed: false,
        }
      }
      const deductFromThis = Math.min(loc.qty, remainingToDeduct)
      remainingToDeduct -= deductFromThis
      return {
        ...loc,
        order: idx + 1,
        deducted: deductFromThis,
        remaining: loc.qty - deductFromThis,
        isUsed: deductFromThis > 0,
      }
    })
  }, [selectedLocations, withdrawQty])

  useEffect(() => {
    if (currentUser?.emp_id) {
      fetchConsumableData()
    }
  }, [currentUser])

  async function fetchConsumableData() {
    setLoading(true)
    try {
      // ดึงข้อมูลจาก /api/consumable-part หรือ fallback ไปที่ /api/internal-lot?storage_location=AS*
      // ทุก user ที่ล็อกอินจะเห็นข้อมูลทั้งหมดโดยไม่ถูกกรอง section
      let res = await fetch(`${API_BASE_URL}/api/consumable-part`)
      if (!res.ok) {
        res = await fetch(`${API_BASE_URL}/api/internal-lot?storage_location=AS*`)
      }

      if (res.ok) {
        const data = await res.json()
        // กรองความปลอดภัยเพิ่มเติมที่ฝั่ง Client ว่า storage_location ต้องขึ้นต้นด้วย AS
        const filtered = Array.isArray(data)
          ? data.filter((item: ConsumablePartData) =>
            String(item.storage_location || '').trim().toUpperCase().startsWith('AS')
          )
          : []
        setRows(filtered)
      }
    } catch (err) {
      console.error('Failed to fetch consumable part data:', err)
      // fallback หากเกิดข้อผิดพลาดในการเรียก api
      try {
        const fallbackRes = await fetch(`${API_BASE_URL}/api/internal-lot?storage_location=AS*`)
        if (fallbackRes.ok) {
          const fbData = await fallbackRes.json()
          const filtered = Array.isArray(fbData)
            ? fbData.filter((item: ConsumablePartData) =>
              String(item.storage_location || '').trim().toUpperCase().startsWith('AS')
            )
            : []
          setRows(filtered)
        }
      } catch (fallbackErr) {
        console.error('Fallback fetch consumable part failed:', fallbackErr)
      }
    } finally {
      setLoading(false)
    }
  }

  async function fetchLocationInfo(batch: string | number) {
    if (!batch) {
      setLocationList([])
      setLocationError(null)
      return
    }
    setLoadingLocation(true)
    setLocationError(null)
    try {
      const res = await fetch(`${API_BASE_URL}/api/process8/location-info?batch=${encodeURIComponent(batch)}`)
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('Backend ยังไม่ได้ Restart (Status 404): กรุณา Restart node index.js')
        }
        const errJson = await res.json().catch(() => null)
        throw new Error(errJson?.error || `เชื่อมต่อไม่สำเร็จ (${res.status})`)
      }
      const data = await res.json()
      setLocationList(Array.isArray(data) ? data : [])
    } catch (err: any) {
      console.error('Failed to fetch location info:', err)
      setLocationError(err.message || 'ไม่สามารถดึงข้อมูล location ได้')
      setLocationList([])
    } finally {
      setLoadingLocation(false)
    }
  }

  const handleOpenWithdrawModal = (row: ConsumablePartData) => {
    if (!canWithdraw) {
      alert('คุณไม่มีสิทธิ์ทำรายการเบิก (เฉพาะผู้ใช้งาน Section 20 เท่านั้น)')
      return
    }
    setSelectedLot(row)
    setWithdrawQty('')
    setSelectedLocations([])
    fetchLocationInfo(row.batch)
  }

  const handleCloseModal = () => {
    setSelectedLot(null)
    setWithdrawQty('')
    setLocationList([])
    setSelectedLocations([])
  }

  const handleSubmitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLot) return

    if (!canWithdraw) {
      alert('คุณไม่มีสิทธิ์ทำรายการเบิก (เฉพาะผู้ใช้งาน Section 20 เท่านั้น)')
      return
    }

    const qty = Number(withdrawQty)
    if (isNaN(qty) || qty <= 0) {
      alert('กรุณากรอกจำนวนที่ต้องการเบิกให้ถูกต้อง')
      return
    }

    if (qty > Number(selectedLot.quantity)) {
      alert(`ไม่สามารถเบิกเกินจำนวนที่มีอยู่ในคลัง (${Number(selectedLot.quantity).toLocaleString()} ${selectedLot.unit}) ได้`)
      return
    }

    if (locationList.length > 0 && selectedLocations.length === 0) {
      alert('กรุณาเลือก Location ที่ต้องการเบิกอย่างน้อย 1 ที่')
      return
    }

    if (selectedLocations.length > 0 && qty > totalSelectedQty) {
      alert(`ไม่สามารถเบิกเกินจำนวนรวมใน Location ที่เลือก (${totalSelectedQty.toLocaleString()} ${selectedLot.unit}) ได้`)
      return
    }

    // สรุป Location ที่ถูกหักจริงส่งไปที่ API
    const usedLocs = locationBreakdown.filter(l => l.deducted > 0)
    const locationPayload = usedLocs.length > 0
      ? usedLocs.map(l => `${l.name}:${l.deducted}`).join(', ')
      : selectedLocations.map(l => l.name).join(', ')

    setIsSubmitting(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/internal-lot/withdraw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          index_lot: selectedLot.index_lot,
          batch: selectedLot.batch,
          invoice: selectedLot.invoice,
          material_code: selectedLot.material_code,
          item_code: selectedLot.item_code,
          external_lot: selectedLot.external_lot,
          withdraw_qty: qty,
          unit: selectedLot.unit,
          location: locationPayload,
          withdraw_user: currentUser?.emp_id,
          fk_section: currentUser?.fk_section
        })
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => null)
        throw new Error(errData?.message || `เกิดข้อผิดพลาด (${res.status}): ${res.statusText}`)
      }

      await res.json()
      alert('บันทึกการเบิกและตัดยอดสำเร็จเรียบร้อย')
      handleCloseModal()
      fetchConsumableData()

    } catch (err: any) {
      console.error('Withdraw error:', err)
      alert(`ทำรายการไม่สำเร็จ: ${err.message}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, itemsPerPage])

  const handleResetFilters = () => {
    setSearchTerm('')
  }

  const filteredRows = useMemo(() => {
    const cleanSearchTerm = searchTerm.trim().toLowerCase()
    if (!cleanSearchTerm) return rows

    return rows.filter(row =>
      Object.values(row).some(val =>
        String(val ?? '').toLowerCase().includes(cleanSearchTerm)
      )
    )
  }, [rows, searchTerm])

  const totalPages = Math.ceil(filteredRows.length / itemsPerPage) || 1
  const indexOfLastItem = currentPage * itemsPerPage
  const indexOfFirstItem = indexOfLastItem - itemsPerPage
  const displayRows = filteredRows.slice(indexOfFirstItem, indexOfLastItem)

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#f8fafc] relative">
      {/* Top Header */}
      <div className="bg-white px-6 py-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-normal text-slate-900">Consumable Part</h1>
          <span className="text-xs text-slate-500">
            พบข้อมูล {filteredRows.length.toLocaleString()} จาก {rows.length.toLocaleString()} รายการ
          </span>
        </div>

        <div className="flex items-center gap-2 max-w-xl text-xs">
          <input
            type="text"
            placeholder="Search Consumable Part..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="flex-1 border border-slate-300 rounded px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-500 bg-slate-50"
          />
          {searchTerm && (
            <button
              onClick={handleResetFilters}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded border border-slate-300 transition-colors font-medium cursor-pointer"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 overflow-auto bg-white">
        <table className="w-full border-collapse text-sm min-w-[1100px]">
          <thead>
            <tr className="bg-[#2d3f52] text-white sticky top-0 z-10">
              <th className="px-3 py-3 text-center font-semibold text-xs w-12">No.</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">batch</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">invoice</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">section_lot</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">storage_location</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">post_date</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">material_code</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">item_code</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">external_lot</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">quantity</th>
              <th className="px-3 py-3 text-center font-semibold text-xs">unit</th>
              <th className="px-3 py-3 text-center font-semibold text-xs w-24">เบิกออก</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={12} className="text-center py-12 text-sm text-slate-500 bg-white">
                  กำลังโหลดข้อมูล Consumable Part...
                </td>
              </tr>
            ) : displayRows.length === 0 ? (
              <tr>
                <td colSpan={12} className="text-center py-12 text-sm text-slate-400 bg-white">
                  ไม่พบข้อมูล Consumable Part ในระบบ
                </td>
              </tr>
            ) : (
              displayRows.map((row, idx) => (
                <tr
                  key={row.index_lot ? `${row.index_lot}-${idx}` : idx}
                  className="bg-[#fff59d] border-b border-[#f9e84a] hover:brightness-95"
                >
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00]">
                    {indexOfFirstItem + idx + 1}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00] font-mono">
                    {row.batch ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#1a5276] font-mono">
                    {row.invoice ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00]">
                    {row.section_lot ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs font-semibold text-[#1a5276] font-mono">
                    {row.storage_location ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00]">
                    {row.post_date ? new Date(row.post_date).toLocaleDateString('th-TH') : '-'}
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
                  <td className="px-3 py-2.5 text-center text-xs font-semibold text-[#c0392b] font-mono">
                    {Number(row.quantity || 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-center text-xs text-[#5a4a00]">
                    {row.unit ?? '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {canWithdraw ? (
                      <button
                        onClick={() => handleOpenWithdrawModal(row)}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-medium transition-colors shadow-xs active:scale-95 cursor-pointer"
                      >
                        เบิก
                      </button>
                    ) : (
                      <button
                        disabled
                        title="เฉพาะผู้ใช้งาน Section 20 เท่านั้นที่มีสิทธิ์เบิก"
                        className="px-2.5 py-1 bg-slate-200 text-slate-400 rounded text-xs font-medium cursor-not-allowed border border-slate-300"
                      >
                        เบิก
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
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

      {/* Withdraw Modal */}
      {selectedLot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="bg-[#2d3f52] px-6 py-3.5 flex justify-between items-center text-white">
              <h2 className="font-semibold text-sm">เบิกสินค้า Consumable Part ออกจากคลัง</h2>
              <button
                onClick={handleCloseModal}
                className="text-slate-300 hover:text-white text-lg leading-none cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitWithdraw} className="p-6 space-y-4 text-sm">
              <div className="bg-slate-50 p-3.5 rounded border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Batch:</span>
                  <span className="font-mono font-semibold text-slate-800">{selectedLot.batch || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Storage Location:</span>
                  <span className="font-mono font-semibold text-[#1a5276]">{selectedLot.storage_location || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Material Code:</span>
                  <span className="font-mono text-slate-800">{selectedLot.material_code || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Item:</span>
                  <span className="font-medium text-[#1a5276] truncate max-w-[200px]">{selectedLot.item_code || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ยอดคงเหลือในคลัง:</span>
                  <span className="font-bold text-[#c0392b]">
                    {Number(selectedLot.quantity).toLocaleString()} {selectedLot.unit}
                  </span>
                </div>
              </div>

              {/* 📍 ตำแหน่งจัดเก็บ (process8 location breakdown) — เลือกได้หลาย Location ตามลำดับ */}
              <div className="bg-blue-50/80 p-3.5 rounded border border-blue-200 space-y-2 text-xs">
                <div className="font-semibold text-slate-700 flex items-center justify-between border-b border-blue-200/80 pb-1.5">
                  <span className="flex items-center gap-1">
                    <span>📍</span> เลือก Location ที่ต้องการเบิก (คลิกเลือกตามลำดับการหัก):
                  </span>
                  {loadingLocation && (
                    <span className="text-slate-400 font-normal animate-pulse">กำลังโหลด...</span>
                  )}
                </div>

                {loadingLocation ? (
                  <div className="text-slate-500 py-1 text-center">กำลังค้นหา Location...</div>
                ) : locationError ? (
                  <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-800 text-center font-medium">
                    {locationError}
                  </div>
                ) : locationList.length === 0 ? (
                  <div className="text-slate-400 py-1 text-center">
                    ไม่พบข้อมูล location ใน process8 สำหรับ Batch นี้
                  </div>
                ) : (
                  <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                    {availableLocations.map((loc, idx) => {
                      const selectedIdx = selectedLocations.findIndex(item => item.name === loc.name);
                      const isSelected = selectedIdx !== -1;
                      const orderNum = selectedIdx + 1;

                      return (
                        <div
                          key={idx}
                          onClick={() => handleToggleLocation(loc.name, loc.qty)}
                          className={`flex justify-between items-center px-3 py-1.5 rounded border text-xs transition-all select-none cursor-pointer ${
                            isSelected
                              ? 'bg-[#1a5276] border-[#1a5276] text-white shadow-sm'
                              : 'bg-white border-blue-100 hover:border-[#1a5276] hover:bg-blue-50/70 text-slate-700'
                          }`}
                        >
                          <div className="font-medium flex items-center gap-2">
                            {isSelected ? (
                              <span className="w-5 h-5 rounded-full bg-white text-[#1a5276] font-bold text-[11px] flex items-center justify-center shadow-xs">
                                #{orderNum}
                              </span>
                            ) : (
                              <span className="w-5 h-5 rounded-full border border-slate-300 text-slate-400 text-xs flex items-center justify-center font-bold">
                                +
                              </span>
                            )}
                            <span>
                              Location: <span className={`font-semibold ${isSelected ? 'text-white' : 'text-[#1a5276]'}`}>{loc.name}</span>
                              {isSelected && (
                                <span className="ml-1.5 text-[10px] text-blue-200">
                                  (ตัดลำดับที่ {orderNum})
                                </span>
                              )}
                            </span>
                          </div>
                          <span className={`font-mono font-semibold ${isSelected ? 'text-emerald-200' : 'text-emerald-700'}`}>
                            {loc.qty.toLocaleString()} {selectedLot.unit}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* สรุปลำดับ Location ที่เลือก */}
                {selectedLocations.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-blue-200/80 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">ลำดับการหัก ({selectedLocations.length} Location):</span>
                      <button
                        type="button"
                        onClick={() => setSelectedLocations([])}
                        className="text-[11px] text-red-500 hover:text-red-700 cursor-pointer underline"
                      >
                        ล้างทั้งหมด
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 items-center">
                      {selectedLocations.map((loc, idx) => (
                        <div
                          key={loc.name}
                          className="flex items-center gap-1 bg-[#1a5276] text-white px-2 py-0.5 rounded text-[11px] shadow-xs"
                        >
                          <span className="w-3.5 h-3.5 rounded-full bg-white/20 flex items-center justify-center font-bold text-[10px]">
                            {idx + 1}
                          </span>
                          <span className="font-semibold">{loc.name}</span>
                          <span className="text-emerald-200 font-mono">({loc.qty.toLocaleString()})</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleLocation(loc.name, loc.qty);
                            }}
                            className="ml-0.5 text-white/70 hover:text-white cursor-pointer font-bold leading-none"
                            title="นำ Location นี้ออก"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                      <span className="text-[11px] text-slate-500 ml-1">
                        รวมที่เลือก: <b className="text-[#1a5276] font-mono">{totalSelectedQty.toLocaleString()} {selectedLot.unit}</b>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {(() => {
                const isOverSelected = selectedLocations.length > 0 && Number(withdrawQty) > totalSelectedQty;
                const isOverWarehouse = Number(withdrawQty) > Number(selectedLot.quantity);
                const hasQtyError = isOverSelected || isOverWarehouse;
                const maxAllowedQty = selectedLocations.length > 0
                  ? Math.min(totalSelectedQty, Number(selectedLot.quantity))
                  : Number(selectedLot.quantity);

                return (
                  <>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          จำนวนที่ต้องการเบิก ({selectedLot.unit}) <span className="text-red-500">*</span>
                        </label>
                        {selectedLocations.length > 0 && (
                          <span className="text-[11px] text-blue-700 font-medium">
                            เบิกได้สูงสุดตาม Location ที่เลือก: <b>{totalSelectedQty.toLocaleString()}</b> {selectedLot.unit}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        required
                        min="1"
                        max={maxAllowedQty}
                        step="1"
                        placeholder={selectedLocations.length > 0 ? `กรอกจำนวน (สูงสุด ${totalSelectedQty.toLocaleString()} ${selectedLot.unit})...` : "กรอกจำนวนตัวเลข..."}
                        value={withdrawQty}
                        onChange={e => setWithdrawQty(e.target.value)}
                        autoFocus
                        className={`w-full border rounded px-3 py-2 focus:outline-none focus:ring-2 font-mono text-sm transition-colors ${hasQtyError
                          ? 'border-red-500 focus:ring-red-400 bg-red-50/40 text-red-700'
                          : 'border-slate-300 focus:ring-[#2d3f52]'
                          }`}
                      />
                    </div>

                    {/* ข้อความแจ้งเตือนเมื่อกรอกเกิน */}
                    {isOverSelected && (
                      <div className="p-2 rounded bg-red-50 border border-red-200 text-red-600 text-xs flex items-center gap-1.5 animate-in fade-in duration-150">
                        <span>⚠️</span>
                        <span>
                          จำนวนที่ต้องการเบิกเกินยอดรวมของ Location ที่เลือกไว้ (<b>{totalSelectedQty.toLocaleString()} {selectedLot.unit}</b>)
                        </span>
                      </div>
                    )}
                    {isOverWarehouse && !isOverSelected && (
                      <div className="p-2 rounded bg-red-50 border border-red-200 text-red-600 text-xs flex items-center gap-1.5 animate-in fade-in duration-150">
                        <span>⚠️</span>
                        <span>
                          ไม่สามารถเบิกเกินยอดคงเหลือในคลัง (<b>{Number(selectedLot.quantity).toLocaleString()} {selectedLot.unit}</b>) ได้
                        </span>
                      </div>
                    )}

                    {/* ตารางแสดงการหักยอดตามลำดับ (หักอันแรกก่อน ถ้ายังไม่หมดไม่ต้องไปอันถัดไป) */}
                    {withdrawQty && Number(withdrawQty) > 0 && !hasQtyError && selectedLocations.length > 0 && (
                      <div className="text-xs space-y-2 px-3 py-2.5 bg-blue-50/60 rounded-lg border border-blue-200">
                        <div className="font-semibold text-slate-700 flex items-center justify-between border-b border-blue-200 pb-1.5">
                          <span>📋 การตัดยอดตามลำดับ Location:</span>
                          <span className="text-blue-800 font-mono font-medium">
                            ต้องการเบิก: {Number(withdrawQty).toLocaleString()} {selectedLot.unit}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {locationBreakdown.map((item) => (
                            <div
                              key={item.name}
                              className={`flex items-center justify-between px-2.5 py-1.5 rounded border text-xs transition-colors ${item.isUsed
                                ? 'bg-white border-blue-300 shadow-2xs'
                                : 'bg-slate-100/70 border-slate-200 text-slate-400'
                                }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${item.isUsed ? 'bg-[#1a5276] text-white' : 'bg-slate-300 text-slate-600'
                                  }`}>
                                  {item.order}
                                </span>
                                <span className={`font-semibold ${item.isUsed ? 'text-slate-800' : 'text-slate-500'}`}>
                                  Location: {item.name}
                                </span>
                              </div>

                              <div className="text-right font-mono">
                                {item.isUsed ? (
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-red-600 font-semibold">
                                      - {item.deducted.toLocaleString()} {selectedLot.unit}
                                    </span>
                                    <span className="text-slate-400 text-[10px]">➔</span>
                                    <span className={`font-semibold ${item.remaining === 0 ? 'text-amber-600' : 'text-emerald-700'}`}>
                                      เหลือ {item.remaining.toLocaleString()} {selectedLot.unit}
                                      {item.remaining === 0 && ' (หมด)'}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 italic text-[11px]">
                                    ยังไม่ถูกหัก (คงเหลือ {item.remaining.toLocaleString()} {selectedLot.unit})
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex justify-between pt-1 border-t border-blue-200 text-slate-600">
                          <span>ยอดคงเหลือรวมในคลังหลังเบิก:</span>
                          <span className="font-semibold text-emerald-700 font-mono">
                            {(Number(selectedLot.quantity) - Number(withdrawQty)).toLocaleString()} {selectedLot.unit}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleCloseModal}
                        disabled={isSubmitting}
                        className="flex-1 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-medium cursor-pointer text-xs"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting || hasQtyError || !withdrawQty || Number(withdrawQty) <= 0 || (locationList.length > 0 && selectedLocations.length === 0)}
                        className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded font-medium cursor-pointer text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSubmitting ? 'กำลังบันทึก...' : 'ยืนยันการเบิก'}
                      </button>
                    </div>
                  </>
                );
              })()}
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
