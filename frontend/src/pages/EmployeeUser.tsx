import { useState, useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'

interface EmployeeUserType {
  emp_id: string
  emp_name: string
  admin: number | boolean
  status: number | string
  fk_section?: number | string
}

interface SectionData {
  index_section: number | string
  name: string
}

function RedTrashIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M5 9L6.5 20C6.6 21.1 7.5 22 8.6 22H15.4C16.5 22 17.4 21.1 17.5 20L19 9H5Z" fill="#FF2A00" />
      <path d="M9 11.5V19.5M12 11.5V19.5M15 11.5V19.5" stroke="#B31200" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="3" y="6" width="18" height="3" rx="1.5" fill="#B31200" />
      <path d="M9 6V4.5C9 3.7 9.7 3 10.5 3H13.5C14.3 3 15 3.7 15 4.5V6" stroke="#B31200" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export default function EmployeeUser() {
  const { currentUser } = useOutletContext<{ currentUser: any }>()
  const [employees, setEmployees] = useState<EmployeeUserType[]>([])
  const [empLoading, setEmpLoading] = useState(false)
  const [selectedLevel, setSelectedLevel] = useState('All')
  const [search, setSearch] = useState('')
  const [deleteEmpId, setDeleteEmpId] = useState<string | null>(null)

  const [showAddEmpModal, setShowAddEmpModal] = useState(false)
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [newLevel, setNewLevel] = useState('')
  const [sectionsList, setSectionsList] = useState<SectionData[]>([])
  const [selectedSections, setSelectedSections] = useState<string[]>([])
  const [addEmpError, setAddEmpError] = useState('')
  const [addEmpLoading, setAddEmpLoading] = useState(false)
  const [alertStatus, setAlertStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(25)

  useEffect(() => {
    fetchEmployees()
    fetchSections()
  }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [search, selectedLevel])

  async function fetchEmployees() {
    setEmpLoading(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/employees`)
      if (res.ok) {
        const data = await res.json()
        setEmployees(data)
      }
    } catch (err) {
      console.error('Failed to fetch employee data:', err)
    } finally {
      setEmpLoading(false)
    }
  }

  async function fetchSections() {
    try {
      const res = await fetch(`${API_BASE_URL}/api/sections`)
      if (res.ok) {
        const data = await res.json()
        setSectionsList(data)
      }
    } catch (err) {
      console.error('Failed to fetch sections:', err)
    }
  }

  async function handleOpenAddModal() {
    setAddEmpError('')
    setNewCode('')
    setNewName('')
    setNewLevel('')

    if (sectionsList.length === 0) {
      await fetchSections()
    }

    const userSecStr = currentUser?.fk_section !== undefined && currentUser?.fk_section !== null 
      ? String(currentUser.fk_section) 
      : ''

    if (userSecStr && userSecStr !== '20') {
      const userSectionsArr = userSecStr.split(',').map(s => s.trim())
      setSelectedSections(userSectionsArr)
    } else {
      setSelectedSections([])
    }

    setShowAddEmpModal(true)
  }

  function toggleSectionSelect(sectionId: string) {
    if (String(currentUser?.fk_section) !== '20') return

    setSelectedSections(prev =>
      prev.includes(sectionId) ? prev.filter(id => id !== sectionId) : [...prev, sectionId]
    )
  }

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault()
    setAddEmpError('')

    const adminSectionStr = String(currentUser?.fk_section || '')
    const finalSections = adminSectionStr !== '20' && adminSectionStr !== '' 
      ? adminSectionStr.split(',').map(s => s.trim()) 
      : selectedSections

    if (!newCode.trim()) return setAddEmpError('กรุณากรอก Code')
    if (!newName.trim()) return setAddEmpError('กรุณากรอก Name')
    if (!newLevel) return setAddEmpError('กรุณาเลือก Level')
    if (finalSections.length === 0) return setAddEmpError('กรุณาเลือกอย่างน้อย 1 Section')

    setAddEmpLoading(true)
    try {
      const res = await fetch(`${API_BASE_URL}/api/employees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emp_id: newCode.trim(),
          emp_name: newName.trim(),
          admin: newLevel === 'Admin' ? 1 : 0,
          sections: finalSections,
        }),
      })
      
      const data = await res.json()

      if (res.ok) {
        setShowAddEmpModal(false)
        fetchEmployees()
        setAlertStatus({ type: 'success', message: data.message || 'บันทึกข้อมูลพนักงานสำเร็จเรียบร้อย!' })
        setTimeout(() => setAlertStatus(null), 3500)
      } else {
        setAddEmpError(data.error || 'ไม่สามารถบันทึกพนักงานได้')
      }
    } catch (err) {
      setAddEmpError('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์')
    } finally {
      setAddEmpLoading(false)
    }
  }

  function deleteEmployee(emp_id: string) {
    setEmployees(prev => prev.filter(e => e.emp_id !== emp_id))
    setDeleteEmpId(null)
  }

  function highlightText(text: string | number | undefined | null, query: string) {
    if (!text && text !== 0) return '-'
    const str = String(text)
    if (!query.trim()) return str

    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`(${escapedQuery})`, 'gi')
    const parts = str.split(regex)

    return parts.map((part, i) =>
      part.toLowerCase() === query.toLowerCase() ? (
        <mark key={i} className="bg-yellow-200 text-yellow-800 px-0.5 rounded font-semibold">
          {part}
        </mark>
      ) : (
        part
      )
    )
  }

  const filteredEmployees = employees.filter(e => {
    const matchStatus = Number(e.status) === 1
    const q = search.toLowerCase()
    const matchSearch = e.emp_id?.toLowerCase().includes(q) || e.emp_name?.toLowerCase().includes(q)
    
    // 3. กรองตาม Level
    let matchLevel = true
    if (selectedLevel === 'Admin') matchLevel = Number(e.admin) === 1
    if (selectedLevel === 'User') matchLevel = Number(e.admin) !== 1

    return matchStatus && matchSearch && matchLevel
  })

  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage) || 1
  const indexOfLastItem = currentPage * itemsPerPage
  const indexOfFirstItem = indexOfLastItem - itemsPerPage
  const currentEmployees = filteredEmployees.slice(indexOfFirstItem, indexOfLastItem)

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#f8fafc]">
      {alertStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 px-6 py-4 rounded-xl shadow-2xl text-sm font-semibold text-white animate-bounce border border-white/20" style={{ background: alertStatus.type === 'success' ? '#10b981' : '#ef4444' }}>
            <span>{alertStatus.type === 'success' ? '✅' : '❌'}</span>
            <span>{alertStatus.message}</span>
            <button onClick={() => setAlertStatus(null)} className="ml-3 font-bold">✕</button>
          </div>
        </div>
      )}

      <div className="bg-white px-6 py-4 border-b border-slate-200">
        <h1 className="text-2xl font-normal text-slate-900">Employee</h1>
      </div>

      <div className="bg-white px-6 py-3 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="Search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="text-xs px-3 py-1.5 rounded border border-slate-300 outline-none bg-slate-50 focus:bg-white w-40"
          />
          <select
            value={selectedLevel}
            onChange={e => setSelectedLevel(e.target.value)}
            className="text-xs px-3 py-1.5 rounded border border-blue-500 bg-white font-medium text-slate-700"
          >
            <option value="All">Level</option>
            <option value="Admin">Admin</option>
            <option value="User">User</option>
          </select>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="text-xs font-semibold px-4 py-2 rounded-lg text-white bg-[#00c897] shadow-sm hover:opacity-90"
        >
          Add Employee
        </button>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-sm min-w-[900px]">
          <thead>
            <tr className="bg-[#22303c] text-white">
              <th className="px-4 py-3 text-center font-bold text-xs border-r border-slate-600 w-24">No.</th>
              <th className="px-4 py-3 text-center font-bold text-xs border-r border-slate-600 w-56">Code</th>
              <th className="px-4 py-3 text-center font-bold text-xs border-r border-slate-600">Name</th>
              <th className="px-4 py-3 text-center font-bold text-xs border-r border-slate-600 w-56">Level</th>
              <th className="px-4 py-3 text-center font-bold text-xs w-24"></th>
            </tr>
          </thead>
          <tbody>
            {empLoading ? (
              <tr><td colSpan={5} className="text-center py-12 text-sm text-slate-500 bg-slate-50">กำลังโหลดข้อมูลพนักงาน...</td></tr>
            ) : currentEmployees.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-12 text-sm text-slate-400 bg-slate-50">ไม่พบข้อมูลพนักงาน</td></tr>
            ) : (
              currentEmployees.map((emp, idx) => (
                <tr key={emp.emp_id || idx} className="border-b border-slate-300 hover:bg-slate-200/60" style={{ background: idx % 2 === 0 ? '#f1f5f9' : '#e2e8f0' }}>
                  <td className="px-4 py-3 text-center text-xs text-slate-700 font-medium border-r border-slate-300">{indexOfFirstItem + idx + 1}</td>
                  <td className="px-4 py-3 text-center text-xs text-slate-800 font-bold border-r border-slate-300 font-mono">{highlightText(emp.emp_id, search)}</td>
                  <td className="px-4 py-3 text-center text-xs text-slate-800 font-semibold border-r border-slate-300">{highlightText(emp.emp_name, search)}</td>
                  <td className="px-4 py-3 text-center text-xs text-slate-800 font-semibold border-r border-slate-300">{Number(emp.admin) === 1 ? 'Admin' : 'User'}</td>
                  <td className="px-4 py-3 text-center">
                    <button onClick={() => setDeleteEmpId(emp.emp_id)} className="hover:scale-110 transition-transform">
                      <RedTrashIcon size={20} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="px-6 py-2.5 bg-white flex items-center justify-between border-t border-slate-200 text-xs text-slate-600">
        <div>แสดง {filteredEmployees.length > 0 ? indexOfFirstItem + 1 : 0} ถึง {Math.min(indexOfLastItem, filteredEmployees.length)} จาก {filteredEmployees.length} รายการ</div>
        <div className="flex items-center gap-1">
          <button onClick={() => setCurrentPage(1)} disabled={currentPage === 1} className="px-2 py-1 border rounded disabled:opacity-40">«</button>
          <button onClick={() => setCurrentPage(p => Math.max(p - 1, 1))} disabled={currentPage === 1} className="px-2.5 py-1 border rounded disabled:opacity-40">‹ ย้อนกลับ</button>
          <span className="px-3 py-1 font-semibold">หน้า {currentPage} / {totalPages}</span>
          <button onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))} disabled={currentPage === totalPages || totalPages === 0} className="px-2.5 py-1 border rounded disabled:opacity-40">ถัดไป ›</button>
          <button onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages || totalPages === 0} className="px-2 py-1 border rounded disabled:opacity-40">»</button>
        </div>
      </div>

      {showAddEmpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold mb-5">Add Employee</h2>
            {addEmpError && <div className="mb-4 p-2.5 bg-red-50 text-red-600 rounded-lg text-xs font-medium">⚠️ {addEmpError}</div>}
            <form onSubmit={handleAddEmployee} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Code</label>
                <input type="text" required value={newCode} onChange={e => setNewCode(e.target.value)} className="w-full text-xs px-3 py-2 rounded-lg border bg-[#f8fafc]" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Name</label>
                <input type="text" required value={newName} onChange={e => setNewName(e.target.value)} className="w-full text-xs px-3 py-2 rounded-lg border bg-[#f8fafc]" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Level</label>
                <select required value={newLevel} onChange={e => setNewLevel(e.target.value)} className="w-full text-xs px-3 py-2.5 rounded-lg border border-blue-500 bg-slate-50">
                  <option value="" disabled>Select Level</option>
                  <option value="Admin">Admin</option>
                  <option value="User">User</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Section</label>
                <div className="max-h-32 overflow-y-auto border rounded-lg p-2.5 bg-slate-50 space-y-1.5">
                  {sectionsList.map(sec => {
                    const secIdStr = String(sec.index_section)
                    const userSecStr = currentUser?.fk_section ? String(currentUser.fk_section) : ''
                    const userSections = userSecStr.split(',').map(s => s.trim())
                    const isLocked = userSecStr !== '' && userSecStr !== '20'
                    const isChecked = isLocked ? userSections.includes(secIdStr) : selectedSections.includes(secIdStr)

                    return (
                      <label key={sec.index_section} className="flex items-center gap-2 p-1 text-xs">
                        <input type="checkbox" disabled={isLocked} checked={Boolean(isChecked)} onChange={() => toggleSectionSelect(secIdStr)} />
                        <span className={isChecked ? 'font-semibold text-blue-700' : ''}>{sec.name}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
              <div className="pt-4 flex justify-center gap-3">
                <button type="submit" disabled={addEmpLoading} className="px-8 py-2.5 rounded-full text-xs font-semibold text-white bg-[#00bfff]">Add</button>
                <button type="button" onClick={() => setShowAddEmpModal(false)} className="px-8 py-2.5 rounded-full text-xs font-semibold text-white bg-[#8498b0]">Close</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteEmpId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg p-6 w-80 text-center">
            <div className="flex justify-center mb-3"><RedTrashIcon size={40} /></div>
            <div className="font-semibold text-base mb-1">ยืนยันการลบพนักงาน</div>
            <div className="text-sm text-slate-500 mb-4">คุณต้องการลบพนักงานรหัส {deleteEmpId} ใช่หรือไม่?</div>
            <div className="flex gap-3">
              <button onClick={() => setDeleteEmpId(null)} className="flex-1 text-sm py-2 rounded bg-slate-200">ยกเลิก</button>
              <button onClick={() => deleteEmployee(deleteEmpId)} className="flex-1 text-sm py-2 rounded font-semibold text-white bg-red-600">ลบ</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}