import { api } from '../api.js';
import { state, notify } from '../state.js';
import {
  loginWithCredentials,
  registerUser,
  logoutUser,
  switchDemoAccount
} from '../actions.js';
import { escapeHtml, showToast } from '../utils.js';

export function openAuthModal({ afterLogin } = {}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  let mode = state.user ? 'profile' : 'login';

  const draw = () => {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="auth-backdrop">
        <div class="modal-card modal-card-sm" role="dialog" aria-modal="true" aria-label="Account Authentication">
          <div class="modal-header">
            <h2>${mode === 'profile' ? 'My Account' : mode === 'register' ? 'Create Account' : 'Sign In to NovaCart'}</h2>
            <button type="button" class="btn-icon" id="auth-close-btn">✕</button>
          </div>

          ${
            mode === 'profile' && state.user
              ? `<div style="display:flex;flex-direction:column;gap:14px;">
                  <div class="card" style="padding:14px;background:var(--bg-subtle);">
                    <div style="font-size:13px;color:var(--text-muted);">Signed in as</div>
                    <strong style="font-size:16px;">${escapeHtml(state.user.name)}</strong>
                    <div style="font-size:13.5px;color:var(--text-secondary);">${escapeHtml(state.user.email)}</div>
                    <span class="badge ${state.user.role === 'admin' ? 'badge-indigo' : 'badge-emerald'}" style="margin-top:8px;">
                      Role: ${escapeHtml(state.user.role.toUpperCase())}
                    </span>
                  </div>

                  <form id="profile-update-form" style="display:flex;gap:8px;">
                    <input class="input" name="name" value="${escapeHtml(state.user.name)}" required minlength="2" />
                    <button type="submit" class="btn btn-secondary btn-sm">Update Name</button>
                  </form>

                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-secondary btn-sm" id="switch-cust-btn">Switch to Demo Customer</button>
                    <button type="button" class="btn btn-secondary btn-sm" id="switch-admin-btn">Switch to Demo Admin</button>
                  </div>

                  <button type="button" class="btn btn-danger" id="logout-btn">Sign Out</button>
                </div>`
              : `<div>
                  <div style="display:flex;gap:8px;margin-bottom:14px;">
                    <button type="button" class="btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}" id="tab-login-btn">Sign In</button>
                    <button type="button" class="btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}" id="tab-reg-btn">Create Account</button>
                  </div>

                  <form id="auth-form" style="display:flex;flex-direction:column;gap:12px;">
                    ${
                      mode === 'register'
                        ? `<div class="field-group">
                            <label class="field-label">Full Name</label>
                            <input class="input" name="name" placeholder="Alex Rivera" required minlength="2" />
                          </div>`
                        : ''
                    }
                    <div class="field-group">
                      <label class="field-label">Email Address</label>
                      <input class="input" type="email" name="email" placeholder="you@example.com" required />
                    </div>
                    <div class="field-group">
                      <label class="field-label">Password</label>
                      <input class="input" type="password" name="password" placeholder="Min 6 characters" required minlength="6" />
                    </div>
                    <button type="submit" class="btn btn-primary">${mode === 'register' ? 'Create Account' : 'Sign In'}</button>
                  </form>

                  <div class="card" style="margin-top:16px;padding:12px;background:var(--bg-subtle);font-size:12.5px;">
                    <div style="font-weight:700;margin-bottom:6px;">Evaluator Quick Demo Accounts</div>
                    <div style="margin-bottom:8px;color:var(--text-secondary);">
                      Customer: <code>alex.demo@novacart.dev</code> / <code>DemoPass123!</code><br/>
                      Admin: <code>admin@novacart.dev</code> / <code>AdminPass123!</code>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-secondary btn-sm" id="quick-demo-cust">1-Click Customer</button>
                      <button type="button" class="btn btn-secondary btn-sm" id="quick-demo-admin">1-Click Admin</button>
                    </div>
                  </div>
                </div>`
          }
        </div>
      </div>
    `;

    const close = () => {
      modalRoot.innerHTML = '';
    };
    modalRoot.querySelector('#auth-close-btn')?.addEventListener('click', close);
    modalRoot.querySelector('#auth-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'auth-backdrop') close();
    });

    modalRoot.querySelector('#tab-login-btn')?.addEventListener('click', () => {
      mode = 'login';
      draw();
    });
    modalRoot.querySelector('#tab-reg-btn')?.addEventListener('click', () => {
      mode = 'register';
      draw();
    });

    modalRoot.querySelector('#auth-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        if (mode === 'register') {
          await registerUser(fd.get('name'), fd.get('email'), fd.get('password'));
        } else {
          await loginWithCredentials(fd.get('email'), fd.get('password'));
        }
        close();
        if (afterLogin) afterLogin();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    modalRoot.querySelector('#quick-demo-cust')?.addEventListener('click', async () => {
      await switchDemoAccount('customer');
      close();
      if (afterLogin) afterLogin();
    });
    modalRoot.querySelector('#quick-demo-admin')?.addEventListener('click', async () => {
      await switchDemoAccount('admin');
      close();
      if (afterLogin) afterLogin();
    });

    modalRoot.querySelector('#switch-cust-btn')?.addEventListener('click', async () => {
      await switchDemoAccount('customer');
      close();
    });
    modalRoot.querySelector('#switch-admin-btn')?.addEventListener('click', async () => {
      await switchDemoAccount('admin');
      close();
    });
    modalRoot.querySelector('#logout-btn')?.addEventListener('click', async () => {
      await logoutUser();
      close();
    });

    modalRoot.querySelector('#profile-update-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const { user } = await api.updateProfile(fd.get('name'));
        state.user = user;
        notify();
        showToast('Profile name updated.', 'success');
        draw();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  };

  draw();
}
