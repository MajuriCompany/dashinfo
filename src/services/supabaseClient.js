import { createClient } from '@supabase/supabase-js'

// Projeto Supabase "DRE-PJ" (o dash usa só a tabela public.dash_state).
// A chave publicável é pública por natureza: o acesso aos dados é protegido pelas regras (RLS) da tabela.
const SUPABASE_URL = 'https://oxfkrwvmumorhpietlpu.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_-1b7brW7Jm1_J4GdBn52xA_8dUMolTy'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'dashinfo-auth' },
})
