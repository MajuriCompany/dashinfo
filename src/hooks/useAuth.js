import { useEffect, useRef, useState } from 'react'
import { supabase } from '../services/supabaseClient'
import { initialSync, stopSync, flushPending } from '../services/cloudSync'

// status: 'loading' (verificando sessão) | 'signedOut' | 'syncing' (baixando dados) | 'ready' | 'error'
export function useAuth() {
  const [status, setStatus] = useState('loading')
  const [user, setUser]     = useState(null)
  const [error, setError]   = useState('')
  const syncedFor = useRef(null)

  async function startSession(u) {
    if (!u) { syncedFor.current = null; setUser(null); setStatus('signedOut'); return }
    if (syncedFor.current === u.id) return
    syncedFor.current = u.id
    setUser(u)
    setStatus('syncing')
    try {
      await initialSync(u.id)
      setStatus('ready')
    } catch (e) {
      syncedFor.current = null
      setError(e.message || String(e))
      setStatus('error')
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => startSession(data.session?.user ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') { syncedFor.current = null; setUser(null); setStatus('signedOut') }
      else if (event === 'SIGNED_IN' && session?.user) {
        // fora do callback: o supabase não deixa chamar outras funções dele aqui dentro
        setTimeout(() => startSession(session.user), 0)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  async function login(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return null
    if (/invalid login/i.test(error.message)) return 'E-mail ou senha incorretos.'
    if (/not confirmed/i.test(error.message)) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).'
    return error.message
  }

  async function signUp(email, password) {
    if (password.length < 6) return { error: 'A senha precisa ter ao menos 6 caracteres.' }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) return { error: /already registered/i.test(error.message) ? 'Esse e-mail já tem conta. Use "Entrar".' : error.message }
    return { needsConfirm: !data.session }
  }

  async function logout() {
    const ok = await flushPending()
    if (!ok && !window.confirm('Algumas alterações ainda não foram salvas na nuvem. Sair mesmo assim?')) return
    stopSync()
    await supabase.auth.signOut()
  }

  async function retry() {
    setError('')
    const { data } = await supabase.auth.getSession()
    startSession(data.session?.user ?? null)
  }

  return { status, user, error, login, signUp, logout, retry }
}
