// ─── AUTH STATE ──────────────────────────────────────────────
let currentUser = null;

// ─── Auth UI (inject into header) ───────────────────────────
function renderAuthUI() {
    const header = document.getElementById('appHeader');
    if (!header) return;

    // Remove existing auth UI if any
    const existing = document.getElementById('authContainer');
    if (existing) existing.remove();

    const authDiv = document.createElement('div');
    authDiv.id = 'authContainer';
    authDiv.style.cssText = 'margin-top: 16px; display: flex; gap: 10px; justify-content: center; align-items: center; flex-wrap: wrap;';

    if (currentUser) {
        authDiv.innerHTML = `
            <span style="color: var(--text-secondary); font-size: 0.85rem;">👤 ${currentUser.email}</span>
            <button class="btn btn-secondary btn-small" onclick="handleLogout()">Logout</button>
            <button class="btn btn-primary btn-small" onclick="openSaveModal()">💾 Save Config</button>
            <button class="btn btn-secondary btn-small" onclick="openLoadModal()">📂 Load Config</button>
        `;
    } else {
        authDiv.innerHTML = `
            <button class="btn btn-primary btn-small" onclick="openAuthModal('login')">🔐 Login</button>
            <button class="btn btn-secondary btn-small" onclick="openAuthModal('signup')">✨ Sign Up</button>
        `;
    }

    header.appendChild(authDiv);
}

// ─── Auth Modal ──────────────────────────────────────────────
function openAuthModal(mode = 'login') {
    // Remove existing modal
    const existing = document.getElementById('authModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'authModal';
    modal.className = 'modal-overlay active';
    modal.innerHTML = `
        <div class="modal-content">
            <h3>${mode === 'login' ? '🔐 Login' : '✨ Sign Up'}</h3>
            <p style="color: var(--text-secondary); margin-bottom: 16px; font-size: 0.9rem;">
                ${mode === 'login' ? 'Welcome back! Login to access your saved timetables.' : 'Create an account to save and manage your timetables.'}
            </p>
            <div class="form-group">
                <label>Email</label>
                <input type="email" class="form-input" id="authEmail" placeholder="you@example.com" />
            </div>
            <div class="form-group">
                <label>Password</label>
                <input type="password" class="form-input" id="authPassword" placeholder="••••••••" />
            </div>
            <div id="authError" style="color: #ef4444; font-size: 0.85rem; margin-bottom: 10px; display: none;"></div>
            <div class="modal-actions">
                <button class="btn btn-secondary btn-small" onclick="closeAuthModal()">Cancel</button>
                <button class="btn btn-primary btn-small" id="authSubmitBtn" onclick="handleAuth('${mode}')">
                    ${mode === 'login' ? 'Login' : 'Sign Up'}
                </button>
            </div>
            <p style="text-align:center; margin-top: 12px; font-size: 0.85rem; color: var(--text-secondary);">
                ${mode === 'login'
                    ? `Don't have an account? <a href="#" onclick="openAuthModal('signup')" style="color: var(--accent-primary)">Sign Up</a>`
                    : `Already have an account? <a href="#" onclick="openAuthModal('login')" style="color: var(--accent-primary)">Login</a>`
                }
            </p>
        </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('authEmail')?.focus(), 100);
}

function closeAuthModal() {
    const modal = document.getElementById('authModal');
    if (modal) modal.remove();
}

async function handleAuth(mode) {
    const email = document.getElementById('authEmail')?.value.trim();
    const password = document.getElementById('authPassword')?.value;
    const errorEl = document.getElementById('authError');
    const btn = document.getElementById('authSubmitBtn');

    if (!email || !password) {
        showAuthError('Please enter email and password.');
        return;
    }

    btn.disabled = true;
    btn.textContent = mode === 'login' ? 'Logging in...' : 'Signing up...';

    try {
        let result;
        if (mode === 'login') {
            result = await supabase.auth.signInWithPassword({ email, password });
        } else {
            result = await supabase.auth.signUp({ email, password });
        }

        if (result.error) throw result.error;

        currentUser = result.data.user;
        closeAuthModal();
        renderAuthUI();

        if (mode === 'signup') {
            showToast('Account created! Check your email to confirm.', 'success');
        } else {
            showToast(`Welcome back! Logged in as ${email}`, 'success');
        }
    } catch (err) {
        showAuthError(err.message || 'Authentication failed.');
        btn.disabled = false;
        btn.textContent = mode === 'login' ? 'Login' : 'Sign Up';
    }
}

function showAuthError(msg) {
    const el = document.getElementById('authError');
    if (el) {
        el.textContent = msg;
        el.style.display = 'block';
    }
}

async function handleLogout() {
    await supabase.auth.signOut();
    currentUser = null;
    renderAuthUI();
    showToast('Logged out successfully.', 'info');
}

// ─── Check session on load ───────────────────────────────────
async function initAuth() {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user) {
        currentUser = data.session.user;
    }
    renderAuthUI();

    // Listen for auth changes
    supabase.auth.onAuthStateChange((_event, session) => {
        currentUser = session?.user || null;
        renderAuthUI();
    });
}
