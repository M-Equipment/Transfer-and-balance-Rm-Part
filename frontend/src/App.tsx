import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
import Login from './pages/Login'
import InternalLot from './pages/InternalLot'
import Center from './pages/center'
import ConsumablePart from './pages/ConsumablePart'
import History from './pages/History' // 1. นำเข้าหน้า History
import EmployeeUser from './pages/EmployeeUser'
import Sidebar from './components/Sidebar'

// Component ป้องกันผู้ใช้ที่ยังไม่ได้ล็อกอินเข้าใช้งาน (Protected Route)
function ProtectedLayout() {
  const savedUser = sessionStorage.getItem('app_user')
  if (!savedUser) {
    return <Navigate to="/login" replace />
  }

  let currentUser
  try {
    currentUser = JSON.parse(savedUser)
  } catch {
    sessionStorage.removeItem('app_user')
    return <Navigate to="/login" replace />
  }

  return (
    <div className="flex h-screen overflow-hidden font-['Sarabun'] bg-[#f8fafc]">
      <Sidebar currentUser={currentUser} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Outlet context={{ currentUser }} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      {/* 🔓 หน้า Login */}
      <Route path="/login" element={<Login />} />

      {/* 🔒 หน้าที่ต้องล็อกอินก่อนเข้าถึง */}
      <Route element={<ProtectedLayout />}>
        <Route path="/internal" element={<InternalLot />} />
        <Route path="/center" element={<Center />} />
        <Route path="/consumable-part" element={<ConsumablePart />} />
        <Route path="/history" element={<History />} /> {/* 2. เพิ่ม Route ตรงนี้ */}
        <Route path="/user" element={<EmployeeUser />} />
      </Route>

      {/* Route ตัวแถม: ถ้าเข้า URL อื่นๆ ให้เด้งไป /internal หรือ /login */}
      <Route path="*" element={<Navigate to="/internal" replace />} />
    </Routes>
  )
}