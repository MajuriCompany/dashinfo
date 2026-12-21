import { supabase } from './supabaseClient'

// ---------------------------------------------------------------------------
// Sincroniza as configurações do dash (localStorage) com a tabela dash_state.
//
// O dash continua lendo/gravando no localStorage como sempre. Este módulo:
//  1. no login, baixa tudo da nuvem pro localStorage (ou sobe o que já existe
//     no aparelho, na primeira vez);
//  2. depois disso, toda gravação numa chave sincronizada é enviada pra nuvem.
// A leitura das planilhas (sheetsService) não passa por aqui.
// ---------------------------------------------------------------------------

export const SYNC_KEYS = [
  'dash_offers',
  'dash_settings',
  'dash_api_key',
  'dash_buyers_api_key',
  'dash_manual_entries',
  'dash_manual_offer_settings',
  'dash_monthly_goals',
  'dash_offer_history',
  'dash_offers_table',
  'dash_tasks',
  'dash_task_types',
  'dash_task_summaries',
  'dash_summary_labels',
]
const SYNC_SET  = new Set(SYNC_KEYS)
const OWNER_KEY  = 'dash_sync_owner'   // de quem são os dados deste aparelho
const BACKUP_KEY = 'dash_local_backup' // cópia do aparelho antes de ser substituído pela nuvem

const proto       = Storage.prototype
const origSet     = proto.setItem
const origRemove  = proto.removeItem
const rawGet      = k => proto.getItem.call(localStorage, k)
const rawSet      = (k, v) => origSet.call(localStorage, k, v)
const rawRemove   = k => origRemove.call(localStorage, k)

let userId   = null
let ready    = false
let lastSync = null           // maior updated_at visto na nuvem
const timers  = new Map()     // key -> timeout
const pending = new Set()     // chaves com alteração ainda não salva
const listeners = new Set()

function notify() { listeners.forEach(fn => fn(pending.size)) }
export function onPendingChange(fn) { listeners.add(fn); return () => listeners.delete(fn) }

// Intercepta gravações no localStorage (instalado uma vez)
let hooked = false
function installHook() {
  if (hooked) return
  hooked = true
  proto.setItem = function (k, v) {
    origSet.call(this, k, v)
    if (this === localStorage && SYNC_SET.has(k)) schedulePush(k)
  }
  proto.removeItem = function (k) {
    origRemove.call(this, k)
    if (this === localStorage && SYNC_SET.has(k)) schedulePush(k)
  }
}

function schedulePush(key, delay = 800) {
  if (!ready || !userId) return
  pending.add(key); notify()
  clearTimeout(timers.get(key))
  timers.set(key, setTimeout(() => push(key), delay))
}

async function push(key) {
  timers.delete(key)
  if (!ready || !userId) return
  const value = rawGet(key)
  const { error } = value == null
    ? await supabase.from('dash_state').delete().eq('user_id', userId).eq('key', key)
    : await supabase.from('dash_state').upsert({ user_id: userId, key, value }, { onConflict: 'user_id,key' })
  if (error) {
    console.warn('[NUVEM] falhou ao salvar', key, error.message)
    schedulePush(key, 5000) // tenta de novo
    return
  }
  if (!timers.has(key)) { pending.delete(key); notify() }
}

async function uploadAll(keys) {
  const rows = keys.map(key => ({ user_id: userId, key, value: rawGet(key) })).filter(r => r.value != null)
  if (!rows.length) return
  const { error } = await supabase.from('dash_state').upsert(rows, { onConflict: 'user_id,key' })
  if (error) throw new Error('Não foi possível enviar seus dados pra nuvem: ' + error.message)
}

function maxUpdated(rows) {
  return rows.reduce((m, r) => (!m || r.updated_at > m ? r.updated_at : m), lastSync)
}

// Chamado logo após o login, ANTES de montar o dash
export async function initialSync(uid) {
  installHook()
  ready = false
  userId = uid

  const { data: rows, error } = await supabase.from('dash_state').select('key, value, updated_at')
  if (error) throw new Error('Não foi possível carregar seus dados da nuvem: ' + error.message)

  const owner     = rawGet(OWNER_KEY)
  const localKeys = SYNC_KEYS.filter(k => rawGet(k) != null)

  if (!rows.length) {
    // Primeira vez nesta conta: sobe o que está neste aparelho
    // (só se os dados daqui não forem de outra conta)
    if (!owner || owner === uid) await uploadAll(localKeys)
    else SYNC_KEYS.forEach(rawRemove)
  } else if (!owner && localKeys.length) {
    // Aparelho que já tinha dados antes da nuvem existir (o PC): os dados daqui valem.
    // Sobe tudo o que tem aqui e só baixa o que este aparelho não tem.
    await uploadAll(localKeys)
    rows.forEach(r => { if (!localKeys.includes(r.key) && SYNC_SET.has(r.key) && r.value != null) rawSet(r.key, r.value) })
  } else {
    // A nuvem manda. Antes de substituir, guarda uma cópia do aparelho (se for diferente).
    const cloud = Object.fromEntries(rows.map(r => [r.key, r.value]))
    const differs = localKeys.some(k => cloud[k] !== rawGet(k))
    if (differs && (!owner || owner === uid)) {
      const snapshot = Object.fromEntries(localKeys.map(k => [k, rawGet(k)]))
      try { rawSet(BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), data: snapshot })) } catch { /* sem espaço */ }
    }
    SYNC_KEYS.forEach(k => {
      if (k in cloud) { if (cloud[k] == null) rawRemove(k); else rawSet(k, cloud[k]) }
      else rawRemove(k)
    })
  }

  rawSet(OWNER_KEY, uid)
  lastSync = rows.length ? maxUpdated(rows) : new Date().toISOString()
  ready = true
}

// Quando o dash volta a ficar visível: traz alterações feitas em outro aparelho.
// Retorna true se algo mudou (o dash precisa recarregar).
export async function pullRemoteChanges() {
  if (!ready || !userId || pending.size) return false
  let q = supabase.from('dash_state').select('key, value, updated_at')
  if (lastSync) q = q.gt('updated_at', lastSync)
  const { data: rows, error } = await q
  if (error || !rows?.length) return false
  lastSync = maxUpdated(rows)
  let changed = false
  rows.forEach(r => {
    if (!SYNC_SET.has(r.key) || rawGet(r.key) === r.value) return
    if (r.value == null) rawRemove(r.key); else rawSet(r.key, r.value)
    changed = true
  })
  return changed
}

// Envia na hora o que estiver pendente
export async function flushPending() {
  const keys = [...timers.keys()]
  keys.forEach(k => clearTimeout(timers.get(k)))
  await Promise.all(keys.map(push))
  return pending.size === 0
}

// Logout: para a sincronização e limpa os dados deste aparelho
// (chame flushPending antes, pra não perder alterações)
export function stopSync() {
  timers.forEach(t => clearTimeout(t))
  timers.clear()
  pending.clear(); notify()
  ready = false
  userId = null
  lastSync = null
  SYNC_KEYS.forEach(rawRemove)
  rawRemove(OWNER_KEY)
  rawRemove(BACKUP_KEY)
}
