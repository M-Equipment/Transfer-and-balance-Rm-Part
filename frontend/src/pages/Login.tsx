import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'

export default function Login() {
  const [empId, setEmpId] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const navigate = useNavigate()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoginError('')
    setLoginLoading(true)

    try {
      const res = await fetch(`${API_BASE_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emp_id: empId, password }),
      })

      const data = await res.json()

      if (res.ok) {
        sessionStorage.setItem('app_user', JSON.stringify(data))
        navigate('/internal') // 👈 ล็อกอินผ่าน ให้เด้งไปหน้า /internal
      } else {
        setLoginError(data.error || 'การเข้าสู่ระบบล้มเหลว')
      }
    } catch (err) {
      setLoginError('ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ Backend ได้')
    } finally {
      setLoginLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center font-['Sarabun']" style={{ background: '#1e2a3a' }}>
      <div className="bg-white p-8 rounded-lg shadow-2xl w-full max-w-sm border border-slate-700">
        <div className="text-center mb-6">
          <div className="text-4xl mb-2">📦</div>
          <h2 className="text-xl font-bold" style={{ color: '#1e2a3a' }}>ระบบจัดการ Rm / Part</h2>
          <p className="text-xs text-slate-500 mt-1">กรุณาเข้าสู่ระบบด้วยรหัสพนักงาน</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          {loginError && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-red-600 rounded text-xs text-center font-medium">
              {loginError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-700">รหัสพนักงาน (emp_id)</label>
            <input
              type="text"
              required
              value={empId}
              onChange={e => setEmpId(e.target.value)}
              placeholder="กรอกรหัสพนักงาน"
              className="w-full text-sm px-3 py-2 rounded border border-slate-300 outline-none focus:border-cyan-600 bg-[#f8fafc]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-700">รหัสผ่าน (Password)</label>
            <input
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full text-sm px-3 py-2 rounded border border-slate-300 outline-none focus:border-cyan-600 bg-[#f8fafc]"
            />
          </div>

          <button
            type="submit"
            disabled={loginLoading}
            className="w-full text-sm py-2.5 rounded font-semibold text-white transition-opacity hover:opacity-90 mt-2 shadow-md disabled:opacity-50 cursor-pointer bg-[#2d3f52]"
          >
            {loginLoading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>
      </div>
    </div>
  )
}