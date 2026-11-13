import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'

export default function Sidebar({ currentUser }: { currentUser: any }) {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [invoiceOpen, setInvoiceOpen] = useState(true)
  const [mgmtOpen, setMgmtOpen] = useState(true)
  const [showLogoutModal, setShowLogoutModal] = useState(false)
  const navigate = useNavigate()

  function confirmLogout() {
    sessionStorage.removeItem('app_user')
    navigate('/login')
  }

  return (
    <aside
      className="flex-shrink-0 flex flex-col transition-all duration-200 bg-[#1e2a3a] text-[#c8d8e8] border-r border-[#162030]"
      style={{ width: sidebarOpen ? 240 : 60 }}
    >
      <button
        onClick={() => setSidebarOpen(v => !v)}
        className="flex items-center gap-3 px-4 py-4 hover:bg-white/5 transition-colors w-full text-left cursor-pointer border-b border-white/10"
      >
        <span className="text-lg leading-none">☰</span>
        {sidebarOpen && <span className="text-sm font-semibold">Menu</span>}
      </button>

      <nav className="flex-1 overflow-y-auto py-2">
        <button
          onClick={() => setInvoiceOpen(v => !v)}
          className="flex items-center gap-3 w-full px-4 py-3 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <span className="text-base flex-shrink-0">📋</span>
          {sidebarOpen && (
            <>
              <span className="flex-1 text-sm font-semibold text-left">Rm / Part</span>
              <span className="text-xs opacity-60">{invoiceOpen ? '▾' : '▸'}</span>
            </>
          )}
        </button>

        {sidebarOpen && invoiceOpen && (
          <div className="bg-black/15">
            {/* เมนู Internal */}
            <NavLink
              to="/internal"
              className={({ isActive }) =>
                `flex items-center gap-3 w-full px-8 py-2.5 hover:bg-white/5 text-xs transition-colors ${
                  isActive ? 'text-[#4ec9b0] font-bold' : 'text-[#94adc0]'
                }`
              }
            >
              <span>📄</span>
              <span>Internal</span>
            </NavLink>

            {/* เมนู Center */}
            <NavLink
              to="/center"
              className={({ isActive }) =>
                `flex items-center gap-3 w-full px-8 py-2.5 hover:bg-white/5 text-xs transition-colors ${
                  isActive ? 'text-[#4ec9b0] font-bold' : 'text-[#94adc0]'
                }`
              }
            >
              <span>🏢</span>
              <span>Center</span>
            </NavLink>

            {/* เมนู Consumable part */}
            <NavLink
              to="/consumable-part"
              className={({ isActive }) =>
                `flex items-center gap-3 w-full px-8 py-2.5 hover:bg-white/5 text-xs transition-colors ${
                  isActive ? 'text-[#4ec9b0] font-bold' : 'text-[#94adc0]'
                }`
              }
            >
              <span>⚙️</span>
              <span>Consumable part</span>
            </NavLink>

            {/* เมนู History */}
            <NavLink
              to="/history"
              className={({ isActive }) =>
                `flex items-center gap-3 w-full px-8 py-2.5 hover:bg-white/5 text-xs transition-colors ${
                  isActive ? 'text-[#4ec9b0] font-bold' : 'text-[#94adc0]'
                }`
              }
            >
              <span>📜</span>
              <span>History</span>
            </NavLink>
          </div>
        )}

        {/* เมนู Manage (เฉพาะ Admin) */}
        {Number(currentUser?.admin) === 1 && (
          <>
            <button
              onClick={() => setMgmtOpen(v => !v)}
              className="flex items-center gap-3 w-full px-4 py-3 hover:bg-white/5 transition-colors mt-1 cursor-pointer"
            >
              <span className="text-base flex-shrink-0">⚙️</span>
              {sidebarOpen && (
                <>
                  <span className="flex-1 text-sm font-semibold text-left">Manage</span>
                  <span className="text-xs opacity-60">{mgmtOpen ? '▾' : '▸'}</span>
                </>
              )}
            </button>

            {sidebarOpen && mgmtOpen && (
              <div className="bg-black/15">
                <NavLink
                  to="/user"
                  className={({ isActive }) =>
                    `flex items-center gap-3 w-full px-8 py-2.5 hover:bg-white/5 text-xs transition-colors ${
                      isActive ? 'text-[#4ec9b0] font-bold' : 'text-[#94adc0]'
                    }`
                  }
                >
                  <span>🆔</span>
                  <span>User</span>
                </NavLink>
              </div>
            )}
          </>
        )}
      </nav>

      {/* User Footer & Logout */}
      <div className="border-t border-white/10 px-4 py-3 flex items-center justify-between">
        {sidebarOpen && (
          <div className="text-xs text-[#6a8aaa]">
            <div className="text-[#c8d8e8] font-semibold">{currentUser?.emp_name}</div>
            <div>{Number(currentUser?.admin) === 1 ? 'ผู้ดูแลระบบ' : 'พนักงาน'}</div>
          </div>
        )}
        <button
          onClick={() => setShowLogoutModal(true)}
          className="text-xs text-red-400 hover:bg-white/10 px-2 py-1 rounded cursor-pointer"
        >
          ออก
        </button>
      </div>

      {/* Logout Confirm Modal */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 text-slate-800">
          <div className="bg-white p-6 rounded-lg w-80 text-center shadow-xl">
            <h3 className="font-bold text-base mb-2">ยืนยันการออกจากระบบ</h3>
            <p className="text-xs text-slate-500 mb-4">คุณต้องการออกจากระบบใช่หรือไม่?</p>
            <div className="flex gap-2">
              <button 
                onClick={() => setShowLogoutModal(false)} 
                className="flex-1 py-1.5 bg-slate-200 hover:bg-slate-300 rounded text-xs cursor-pointer"
              >
                ยกเลิก
              </button>
              <button 
                onClick={confirmLogout} 
                className="flex-1 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded text-xs font-bold cursor-pointer"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}