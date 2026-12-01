import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseKey) {
  console.warn('Supabase URL or Key is missing in environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseKey);

/** Bucket Storage dùng cho ảnh vật tư và file Excel tạm. Trên project hiện tại tên là "image". */
export const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'image';
export const storage = () => supabase.storage.from(STORAGE_BUCKET);
