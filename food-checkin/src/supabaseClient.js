import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://kmboayhctjkupwhssbmj.supabase.co'
const supabaseKey = 'sb_publishable_vygbeCCMdUxA4jC1Okam7A_3Zh1Qx6e'

export const supabase = createClient(supabaseUrl, supabaseKey)
