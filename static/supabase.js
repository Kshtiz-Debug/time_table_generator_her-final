// ─── Supabase Config ─────────────────────────────────────────
// Replace these with your actual values from:
// Supabase Dashboard → Settings → API

const SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_ANON_KEY_HERE';

// ─── Supabase Client (via CDN, no npm needed) ────────────────
// Make sure to add this in index.html BEFORE app.js:
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
