// Login gate for /admin: Supabase Auth with e-mail + password. The session is kept on the
// device until "Keluar". Only e-mails on the owner allowlist (admin_users, checked by the
// server's is_owner()) get the editor; anyone else sees a friendly message.
import type { Session } from '@supabase/supabase-js'
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { isOwner } from './lib/api.ts'
import { supabase, supabaseConfigured } from './supabase.ts'
import { Button, Field, Icon, Notice } from './ui.tsx'

const Editor = lazy(() => import('./Editor.tsx'))

type Gate = 'loading' | 'signed-out' | 'recovery' | 'checking' | 'not-owner' | 'owner' | 'offline'

/** Supabase Auth messages in plain Indonesian. */
export function authMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String((e as any)?.message || e)
  if (/invalid login credentials/i.test(m)) return 'E-mail atau kata sandi salah.'
  if (/email not confirmed/i.test(m)) return 'E-mail ini belum dikonfirmasi. Konfirmasi lewat dasbor Supabase dulu.'
  if (/rate limit|too many/i.test(m)) return 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.'
  if (/password should be at least|weak/i.test(m)) return 'Kata sandi terlalu pendek: minimal 8 huruf/angka.'
  if (/same.*password|different from the old/i.test(m)) return 'Kata sandi baru harus berbeda dari yang lama.'
  if (/failed to fetch|network|load failed/i.test(m)) return 'Tidak ada koneksi ke server. Periksa internet, lalu coba lagi.'
  return `Terjadi kesalahan: ${m}`
}

export default function AdminApp() {
  const [gate, setGate] = useState<Gate>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const recovering = useRef(false)

  useEffect(() => {
    if (!supabaseConfigured) return
    const sb = supabase()
    let alive = true
    const check = (s: Session | null) => {
      setSession(s)
      if (!s) return setGate('signed-out')
      setGate('checking')
      isOwner(sb).then(
        (ok) => alive && setGate(ok ? 'owner' : 'not-owner'),
        () => alive && setGate('offline'),
      )
    }
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') {
        recovering.current = true
        setSession(s)
        setGate('recovery')
      } else if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
        // Deferred: supabase-js must not be called from inside this callback.
        window.setTimeout(() => {
          if (alive && !recovering.current) check(s)
        }, 0)
      }
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  const logout = () => supabase().auth.signOut()

  if (!supabaseConfigured)
    return (
      <Center>
        <h1 className="gate__title">Kelola menu</h1>
        <Notice kind="warning">
          Server menu belum diatur. Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> (lihat README, “Supabase backend”), lalu buka halaman ini lagi.
        </Notice>
      </Center>
    )
  if (gate === 'loading' || gate === 'checking')
    return (
      <Center>
        <span className="spinner spinner--big" aria-label="Memuat" />
      </Center>
    )
  if (gate === 'signed-out') return <Login />
  if (gate === 'recovery') return <NewPassword onDone={() => window.location.replace(window.location.pathname)} />
  if (gate === 'offline')
    return (
      <Center>
        <h1 className="gate__title">Kelola menu</h1>
        <Notice kind="error">Tidak bisa terhubung ke server menu. Periksa internet, lalu coba lagi.</Notice>
        <Button kind="primary" block onClick={() => window.location.reload()}>
          Coba lagi
        </Button>
      </Center>
    )
  if (gate === 'not-owner')
    return (
      <Center>
        <h1 className="gate__title">Belum ada akses</h1>
        <p className="gate__text">
          Akun <strong>{session && session.user.email}</strong> sudah masuk, tetapi belum terdaftar sebagai pengelola menu.
        </p>
        <p className="gate__text">Minta pengembang menambahkan e-mail ini ke daftar pemilik, lalu masuk lagi. Tablet di kedai tetap berjalan seperti biasa.</p>
        <Button kind="primary" block icon="logout" onClick={logout}>
          Keluar
        </Button>
      </Center>
    )
  return (
    <Suspense
      fallback={
        <Center>
          <span className="spinner spinner--big" aria-label="Memuat" />
        </Center>
      }
    >
      <Editor email={(session && session.user.email) || ''} onLogout={logout} />
    </Suspense>
  )
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <main className="gate">
      <div className="gate__card">
        <p className="gate__brand">Kedai Kopi Bersahaja</p>
        {children}
      </div>
    </main>
  )
}

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setInfo('')
    setBusy(true)
    const { error: err } = await supabase().auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (err) setError(authMessage(err))
  }
  const forgot = async () => {
    setError('')
    setInfo('')
    if (!/.+@.+\..+/.test(email.trim())) return setError('Isi e-mail dulu, lalu ketuk “Lupa kata sandi?” lagi.')
    setBusy(true)
    const redirectTo = new URL('./', window.location.href).href.replace(/#.*$/, '')
    const { error: err } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo })
    setBusy(false)
    if (err) setError(authMessage(err))
    else setInfo('Jika e-mail ini terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Buka e-mailnya di perangkat ini.')
  }

  return (
    <Center>
      <h1 className="gate__title">Kelola menu</h1>
      <form className="stack" onSubmit={submit}>
        <Field label="E-mail">
          {(id) => <input id={id} className="input" type="email" autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Kata sandi">
          {(id) => (
            <div className="input-with-btn">
              <input id={id} className="input" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="input-with-btn__btn" onClick={() => setShow(!show)} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                <Icon name="eye" size={20} />
              </button>
            </div>
          )}
        </Field>
        {error ? <Notice kind="error">{error}</Notice> : null}
        {info ? <Notice kind="success">{info}</Notice> : null}
        <Button kind="primary" type="submit" block busy={busy}>
          Masuk
        </Button>
        <button type="button" className="link-btn" onClick={forgot} disabled={busy}>
          Lupa kata sandi?
        </button>
      </form>
    </Center>
  )
}

/** Shown after opening the "reset password" link from the e-mail; also used from "Lainnya". */
export function NewPassword({ onDone, embedded }: { onDone: () => void; embedded?: boolean }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (pw.length < 8) return setError('Kata sandi minimal 8 huruf/angka.')
    if (pw !== pw2) return setError('Kedua kata sandi belum sama.')
    setBusy(true)
    const { error: err } = await supabase().auth.updateUser({ password: pw })
    setBusy(false)
    if (err) setError(authMessage(err))
    else onDone()
  }
  const form = (
    <form className="stack" onSubmit={submit}>
      <Field label="Kata sandi baru" hint="Minimal 8 huruf/angka.">
        {(id) => <input id={id} className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />}
      </Field>
      <Field label="Ulangi kata sandi baru">
        {(id) => <input id={id} className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />}
      </Field>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <Button kind="primary" type="submit" block busy={busy}>
        Simpan kata sandi
      </Button>
    </form>
  )
  if (embedded) return form
  return (
    <Center>
      <h1 className="gate__title">Kata sandi baru</h1>
      {form}
    </Center>
  )
}
