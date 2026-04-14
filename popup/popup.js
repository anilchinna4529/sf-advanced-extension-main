/**
 * Popup Main Controller
 * Handles navigation, initialization, and global state
 */

// ============================================
// Initialization
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
    // Full-screen mode when opened as a browser tab
    if (new URLSearchParams(window.location.search).get('mode') === 'tab') {
        document.documentElement.style.cssText = 'width:100vw;height:100vh';
        document.body.style.cssText = 'width:100vw;height:100vh';
    }

    initNavigation();
    initOrgSwitcher();
    initSettings();
    initQuickActions();
    initViewControls();
    initOAuthModal();
    await loadInitialState();
    await applyOpenContext();
});

// ============================================
// Navigation
// ============================================

function initNavigation() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const tabId = tab.dataset.tab;
            switchTab(tabId);
        });
    });
}

function switchTab(tabId) {
    // Update nav tabs
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelector(`.nav-tab[data-tab="${tabId}"]`)?.classList.add('active');

    // Update panels
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.getElementById(`panel-${tabId}`)?.classList.add('active');

    // Trigger tab-specific init
    const event = new CustomEvent('tabActivated', { detail: { tab: tabId } });
    document.dispatchEvent(event);

    setStatus(`Switched to ${tabId.replace(/-/g, ' ')}`);
}

// ============================================
// Quick Actions
// ============================================

function initQuickActions() {
    document.querySelectorAll('[data-navigate]').forEach(btn => {
        btn.addEventListener('click', () => {
            switchTab(btn.dataset.navigate);
        });
    });
}

// ============================================
// Org Switcher
// ============================================

function initOrgSwitcher() {
    const badge = document.getElementById('org-badge');
    const dropdown = document.getElementById('org-dropdown');

    badge.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('visible');
    });

    document.addEventListener('click', () => {
        dropdown.classList.remove('visible');
    });

    dropdown.addEventListener('click', (e) => {
        e.stopPropagation();
    });

    // === Connect from Tab (easiest — grabs session from open SF tab) ===
    document.getElementById('btn-connect-tab').addEventListener('click', async () => {
        try {
            setStatus('Connecting from tab...');
            showToast('Looking for Salesforce tab...', 'info');
            dropdown.classList.remove('visible');

            const response = await chrome.runtime.sendMessage({ action: 'connectFromTab' });

            if (response.error) {
                throw new Error(response.error);
            }

            showToast(`Connected to ${response.userName}`, 'success');
            setStatus(`Connected: ${response.userName}`);
            await refreshOrgList();
            await loadDashboardStats();
        } catch (error) {
            showToast(`${error.message}`, 'error');
            setStatus('Connection failed');
        }
    });

    // === Quick Connect (paste token + instance URL) ===
    document.getElementById('btn-quick-connect').addEventListener('click', () => {
        dropdown.classList.remove('visible');
        document.getElementById('quick-connect-modal').classList.add('visible');
    });

    document.getElementById('btn-close-quick-connect').addEventListener('click', closeQuickConnect);
    document.getElementById('btn-cancel-quick-connect').addEventListener('click', closeQuickConnect);

    document.getElementById('btn-submit-quick-connect').addEventListener('click', async () => {
        const instanceUrl = document.getElementById('qc-instance-url').value.trim();
        const accessToken = document.getElementById('qc-access-token').value.trim();
        const orgType = document.getElementById('qc-org-type').value;

        if (!instanceUrl) {
            showToast('Please enter the Instance URL', 'error');
            return;
        }
        if (!accessToken) {
            showToast('Please enter the Access Token', 'error');
            return;
        }

        try {
            setStatus('Connecting...');
            showToast('Verifying credentials...', 'info');

            const response = await chrome.runtime.sendMessage({
                action: 'sessionLogin',
                instanceUrl,
                accessToken,
                orgType
            });

            if (response.error) {
                throw new Error(response.error);
            }

            showToast(`Connected to ${response.userName}`, 'success');
            setStatus(`Connected: ${response.userName}`);
            closeQuickConnect();
            await refreshOrgList();
            await loadDashboardStats();
        } catch (error) {
            showToast(`Connection failed: ${error.message}`, 'error');
            setStatus('Connection failed');
        }
    });

    // === OAuth Login buttons ===
    document.getElementById('btn-login-prod').addEventListener('click', () => {
        dropdown.classList.remove('visible');
        openOAuthFlow('https://login.salesforce.com');
    });

    document.getElementById('btn-login-sandbox').addEventListener('click', () => {
        dropdown.classList.remove('visible');
        openOAuthFlow('https://test.salesforce.com');
    });
}

function closeQuickConnect() {
    document.getElementById('quick-connect-modal').classList.remove('visible');
}

// Tracks which login URL (prod vs sandbox) is pending in the OAuth modal
let _pendingOAuthLoginUrl = null;

/**
 * Entry point for OAuth login buttons.
 * Shows setup modal if no client ID is configured; otherwise kicks off the flow directly.
 */
async function openOAuthFlow(loginUrl) {
    const settings = await getSettings();
    const hasClientId = settings.clientId &&
        settings.clientId.trim() !== '' &&
        settings.clientId !== '3MVG9YOUR_CONNECTED_APP_CLIENT_ID';

    if (!hasClientId) {
        // Pre-populate the modal and show it
        _pendingOAuthLoginUrl = loginUrl;
        const clientIdInput = document.getElementById('oauth-client-id-input');
        if (clientIdInput) clientIdInput.value = '';

        // Load the redirect URL asynchronously
        chrome.runtime.sendMessage({ action: 'getRedirectUrl' }).then(r => {
            const el = document.getElementById('oauth-redirect-url-display');
            if (el) el.textContent = r.redirectUrl || '';
        });

        const oauthModal = document.getElementById('oauth-setup-modal');
        if (oauthModal) oauthModal.classList.add('visible');
        return;
    }

    await loginToOrg(loginUrl, settings.clientId);
}

async function loginToOrg(loginUrl, clientId) {
    try {
        setStatus('Logging in via OAuth...');
        showToast('Opening Salesforce login…', 'info');

        const response = await chrome.runtime.sendMessage({
            action: 'login',
            loginUrl,
            clientId
        });

        if (response.error) {
            throw new Error(response.error);
        }

        showToast(`Connected to ${response.userName}`, 'success');
        setStatus(`Connected: ${response.userName}`);
        await refreshOrgList();
        await loadDashboardStats();
    } catch (error) {
        const msg = error.message;
        // NO_CLIENT_ID should no longer occur here (caught in openOAuthFlow),
        // but handle it gracefully just in case.
        if (msg.startsWith('NO_CLIENT_ID::')) {
            const redirectUrl = msg.split('::')[1] || '';
            _pendingOAuthLoginUrl = loginUrl;
            const el = document.getElementById('oauth-redirect-url-display');
            if (el) el.textContent = redirectUrl;
            document.getElementById('oauth-setup-modal')?.classList.add('visible');
        } else {
            showToast(`Login failed: ${msg}`, 'error');
        }
        setStatus('Login failed');
    }
}

// ============================================
// OAuth Setup Modal
// ============================================

function initOAuthModal() {
    const modal = document.getElementById('oauth-setup-modal');
    if (!modal) return; // not present on all pages (e.g. fullscreen before modal is added)

    document.getElementById('btn-close-oauth-setup')?.addEventListener('click', closeOAuthSetupModal);
    document.getElementById('btn-cancel-oauth-setup')?.addEventListener('click', closeOAuthSetupModal);

    document.getElementById('btn-copy-oauth-redirect')?.addEventListener('click', () => {
        const url = document.getElementById('oauth-redirect-url-display')?.textContent || '';
        navigator.clipboard.writeText(url);
        showToast('Callback URL copied!', 'success');
    });

    // Click the code block itself also copies
    document.getElementById('oauth-redirect-url-display')?.addEventListener('click', function () {
        navigator.clipboard.writeText(this.textContent);
        showToast('Callback URL copied!', 'success');
    });

    document.getElementById('btn-proceed-oauth')?.addEventListener('click', async () => {
        const clientId = document.getElementById('oauth-client-id-input')?.value.trim() || '';
        if (!clientId) {
            showToast('Please enter your Consumer Key (Client ID)', 'error');
            return;
        }

        // Persist the client ID to settings so it survives future opens
        const settings = await getSettings();
        settings.clientId = clientId;
        await Storage.set('sf_settings', settings);

        const loginUrl = _pendingOAuthLoginUrl || 'https://login.salesforce.com';
        closeOAuthSetupModal();
        await loginToOrg(loginUrl, clientId);
    });

    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeOAuthSetupModal();
    });
}

function closeOAuthSetupModal() {
    document.getElementById('oauth-setup-modal')?.classList.remove('visible');
    _pendingOAuthLoginUrl = null;
}

async function refreshOrgList() {
    try {
        const response = await chrome.runtime.sendMessage({ action: 'getOrgs' });
        const orgs = response.error ? [] : (Array.isArray(response) ? response : []);
        const activeOrg = await chrome.runtime.sendMessage({ action: 'getActiveOrg' });

        const orgList = document.getElementById('org-list');
        const orgName = document.getElementById('org-name');
        const orgIndicator = document.getElementById('org-indicator');

        // Update stats
        document.getElementById('stat-orgs').textContent = orgs.length;

        if (activeOrg && !activeOrg.error) {
            orgName.textContent = activeOrg.userName || 'Connected';
            orgIndicator.classList.add('connected');
        } else {
            orgName.textContent = 'No Org Connected';
            orgIndicator.classList.remove('connected');
        }

        // Render org list
        orgList.innerHTML = orgs.map(org => `
      <div class="org-item ${activeOrg && activeOrg.orgId === org.orgId ? 'active' : ''}" 
           data-org-id="${org.orgId}">
        <div class="org-item-info">
          <span class="org-item-name">${org.userName || org.orgId}</span>
          <span class="org-item-type">${org.orgType || 'Unknown'} • ${org.instanceUrl}</span>
        </div>
        <button class="org-item-remove" data-remove="${org.orgId}" title="Disconnect">×</button>
      </div>
    `).join('');

        // Bind click events
        orgList.querySelectorAll('.org-item').forEach(item => {
            item.addEventListener('click', async (e) => {
                if (e.target.closest('.org-item-remove')) return;
                const orgId = item.dataset.orgId;
                const orgName = item.querySelector('.org-item-name')?.textContent?.trim() || orgId;
                await switchOrg(orgId, orgName);
            });
        });

        orgList.querySelectorAll('.org-item-remove').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const orgId = btn.dataset.remove;
                if (confirm('Disconnect this org?')) {
                    await disconnectOrg(orgId);
                }
            });
        });

        // Update org compare dropdowns
        updateOrgDropdowns(orgs);
    } catch (error) {
        console.error('Failed to refresh org list:', error);
    }
}

async function switchOrg(orgId, orgName) {
    try {
        await chrome.runtime.sendMessage({ action: 'setActiveOrg', orgId });
        const label = orgName || orgId;
        showToast(`Switched to ${label}`, 'success');
        await refreshOrgList();
        await loadDashboardStats();

        // Notify all modules that org has switched
        document.dispatchEvent(new CustomEvent('orgSwitched', { detail: { orgId, orgName: label } }));
    } catch (error) {
        showToast(`Failed to switch org: ${error.message}`, 'error');
    }
}

async function disconnectOrg(orgId) {
    try {
        await chrome.runtime.sendMessage({ action: 'logout', orgId });
        showToast('Org disconnected', 'success');
        await refreshOrgList();
    } catch (error) {
        showToast(`Failed to disconnect: ${error.message}`, 'error');
    }
}

function updateOrgDropdowns(orgs) {
    const selectors = ['compare-org-1', 'compare-org-2'];
    selectors.forEach(id => {
        const select = document.getElementById(id);
        if (!select) return;
        const currentVal = select.value;
        select.innerHTML = '<option value="">Select Org...</option>' +
            orgs.map(o => `<option value="${o.orgId}">${o.userName} (${o.orgType})</option>`).join('');
        select.value = currentVal;
    });
}

// ============================================
// View Controls (fullscreen / new tab)
// ============================================

function getCurrentTab() {
    const active = document.querySelector('.nav-tab.active');
    return active ? active.dataset.tab : 'dashboard';
}

function initViewControls() {
    const fullscreenUrl = chrome.runtime.getURL('fullscreen/fullscreen.html');

    const btnTab = document.getElementById('btn-open-tab');
    const btnFs  = document.getElementById('btn-expand-fullscreen');

    if (btnTab) {
        btnTab.addEventListener('click', async () => {
            await Storage.set('sf_open_context', { tab: getCurrentTab() });
            sendMessage({ action: 'openInNewTab' });
        });
    }

    if (btnFs) {
        btnFs.addEventListener('click', async () => {
            await Storage.set('sf_open_context', { tab: getCurrentTab() });
            chrome.windows.create({ url: fullscreenUrl, state: 'maximized' });
        });
    }
}

// ============================================
// Settings
// ============================================

function initSettings() {
    document.getElementById('btn-settings').addEventListener('click', () => {
        document.getElementById('settings-modal').classList.add('visible');
        loadSettings();
    });

    document.getElementById('btn-close-settings').addEventListener('click', closeSettings);
    document.getElementById('btn-cancel-settings').addEventListener('click', closeSettings);

    document.getElementById('btn-save-settings').addEventListener('click', async () => {
        await saveSettings();
        closeSettings();
        showToast('Settings saved', 'success');
    });

    // Provider selector buttons
    document.querySelectorAll('.ai-provider-btn').forEach(btn => {
        btn.addEventListener('click', () => _switchProviderPanel(btn.dataset.provider));
    });

    // Show/hide password toggle
    document.querySelectorAll('.btn-eye').forEach(btn => {
        btn.addEventListener('click', () => {
            const inp = document.getElementById(btn.dataset.target);
            if (!inp) return;
            inp.type = inp.type === 'password' ? 'text' : 'password';
            btn.textContent = inp.type === 'password' ? '👁' : '🙈';
        });
    });

    // Custom model input toggle (per provider)
    ['nvidia','openai','claude','gemini','perplexity'].forEach(p => {
        const sel = document.getElementById(`setting-${p}-model`);
        const custom = document.getElementById(`setting-${p}-custom-model`);
        if (sel && custom) {
            sel.addEventListener('change', () => {
                custom.style.display = sel.value === 'custom' ? '' : 'none';
            });
        }
    });
}

function _switchProviderPanel(provider) {
    // Update active button
    document.querySelectorAll('.ai-provider-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.provider === provider);
    });
    // Show correct config panel
    document.querySelectorAll('.ai-provider-panel').forEach(p => {
        p.style.display = p.dataset.panel === provider ? '' : 'none';
    });
}

function closeSettings() {
    document.getElementById('settings-modal').classList.remove('visible');
}

async function loadSettings() {
    const settings = await getSettings();
    document.getElementById('setting-api-version').value = settings.apiVersion || 'v62.0';
    document.getElementById('setting-client-id').value = settings.clientId || '';
    document.getElementById('setting-cache-ttl').value = settings.cacheTimeout || '3600000';

    // AI provider settings
    const ai = settings.ai || {};
    const provider = ai.provider || 'nvidia';
    _switchProviderPanel(provider);

    // Fill all key + model fields
    const providers = ['nvidia','openai','claude','gemini','perplexity'];
    providers.forEach(p => {
        const keyEl   = document.getElementById(`setting-${p}-key`);
        const modelEl = document.getElementById(`setting-${p}-model`);
        const customEl = document.getElementById(`setting-${p}-custom-model`);
        if (keyEl)   keyEl.value   = ai[p]?.key   || '';
        if (modelEl) {
            const savedModel = ai[p]?.model || '';
            // Check if it matches a known option; if not, set to 'custom'
            const opts = Array.from(modelEl.options).map(o => o.value);
            if (savedModel && !opts.includes(savedModel) && savedModel !== 'custom') {
                modelEl.value = 'custom';
                if (customEl) { customEl.style.display = ''; customEl.value = savedModel; }
            } else {
                modelEl.value = savedModel || modelEl.options[0].value;
            }
        }
    });
}

async function saveSettings() {
    const ai = { provider: null };
    const activeBtn = document.querySelector('.ai-provider-btn.active');
    ai.provider = activeBtn ? activeBtn.dataset.provider : 'nvidia';

    ['nvidia','openai','claude','gemini','perplexity'].forEach(p => {
        const keyEl    = document.getElementById(`setting-${p}-key`);
        const modelEl  = document.getElementById(`setting-${p}-model`);
        const customEl = document.getElementById(`setting-${p}-custom-model`);
        const modelVal = modelEl?.value === 'custom' ? (customEl?.value?.trim() || '') : (modelEl?.value || '');
        ai[p] = {
            key:   keyEl?.value?.trim() || '',
            model: modelVal
        };
    });

    const settings = {
        apiVersion:   document.getElementById('setting-api-version').value,
        clientId:     document.getElementById('setting-client-id').value,
        cacheTimeout: parseInt(document.getElementById('setting-cache-ttl').value),
        ai
    };
    await Storage.set('sf_settings', settings);
}

async function getSettings() {
    return (await Storage.get('sf_settings')) || {
        apiVersion: 'v62.0',
        cacheTimeout: 3600000,
        clientId: '',
        ai: {
            provider: 'nvidia',
            nvidia:      { key: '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', model: 'z-ai/glm5' },
            openai:      { key: '', model: 'gpt-4o' },
            claude:      { key: '', model: 'claude-sonnet-4-5' },
            gemini:      { key: '', model: 'gemini-2.0-flash' },
            perplexity:  { key: '', model: 'sonar-pro' }
        }
    };
}

// ============================================
// Dashboard
// ============================================

async function loadInitialState() {
    try {
        await refreshOrgList();
        await loadDashboardStats();
        loadRecentQueries();
        // Validate the stored session and silently restore if possible
        validateAndRestoreSession();
    } catch (error) {
        console.error('Init error:', error);
    }
}

/**
 * Silently validate the active org's token on popup open.
 * - If valid (or successfully refreshed) → keep connected indicator as-is.
 * - If expired and the org was a tab/session login → try to auto-reconnect
 *   from any open Salesforce tab.
 * - If expired and OAuth → show "Expired" indicator so the user knows to re-login.
 */
async function validateAndRestoreSession() {
    try {
        const activeOrg = await chrome.runtime.sendMessage({ action: 'getActiveOrg' });
        if (!activeOrg || activeOrg.error) return;

        const validation = await chrome.runtime.sendMessage({ action: 'validateSession' });

        if (validation.valid) {
            if (validation.refreshed) {
                setStatus(`Token refreshed: ${activeOrg.userName}`);
            }
            // Ensure indicator is green (it may not be if org was loaded from cache)
            document.getElementById('org-indicator').classList.add('connected');
            document.getElementById('org-indicator').classList.remove('expired');
            return;
        }

        if (validation.reason === 'network_error') {
            // Offline or SF unreachable — don't change UI
            return;
        }

        // Session is expired
        const orgIndicator = document.getElementById('org-indicator');
        orgIndicator.classList.remove('connected');
        orgIndicator.classList.add('expired');
        document.getElementById('org-name').textContent = `${activeOrg.userName} (Expired)`;

        // For tab/session logins: try silent auto-reconnect from an open SF tab
        if (activeOrg.loginMethod === 'session' || activeOrg.loginMethod === 'tab') {
            const autoResult = await chrome.runtime.sendMessage({ action: 'autoConnectFromTab' });
            if (autoResult && autoResult.autoConnected) {
                showToast('Session auto-restored from Salesforce tab', 'success');
                await refreshOrgList();
                await loadDashboardStats();
                document.getElementById('org-indicator').classList.add('connected');
                document.getElementById('org-indicator').classList.remove('expired');
            } else {
                showToast('Session expired — open Salesforce in a tab and click "Connect from Tab"', 'info');
            }
        } else {
            // OAuth org — prompt re-login
            showToast(`Session expired for ${activeOrg.userName}. Please re-login via OAuth.`, 'info');
        }
    } catch (e) {
        // Non-critical — swallow errors so startup isn't blocked
        console.log('[Auth] Session validation skipped:', e.message);
    }
}

async function loadDashboardStats() {
    try {
        const activeOrg = await chrome.runtime.sendMessage({ action: 'getActiveOrg' });
        if (activeOrg && !activeOrg.error) {
            const globalDesc = await chrome.runtime.sendMessage({ action: 'describeGlobal' });
            if (globalDesc && !globalDesc.error && globalDesc.sobjects) {
                document.getElementById('stat-objects').textContent = globalDesc.sobjects.length;
            }
        }
    } catch (error) {
        console.log('Dashboard stats skipped:', error.message);
    }

    // Load query count from history
    const history = await Storage.get('query_history') || [];
    document.getElementById('stat-queries').textContent = history.length;
}

async function loadRecentQueries() {
    const history = await Storage.get('query_history') || [];
    const container = document.getElementById('recent-queries-list');

    if (history.length === 0) {
        container.innerHTML = '<div class="empty-state-sm">No recent queries</div>';
        return;
    }

    container.innerHTML = history.slice(0, 5).map(q => `
    <div class="recent-item" data-query="${encodeURIComponent(q.query)}">
      <span class="recent-query-text">${escapeHtml(q.query)}</span>
      <span class="recent-query-time">${formatTime(q.timestamp)}</span>
    </div>
  `).join('');

    container.querySelectorAll('.recent-item').forEach(item => {
        item.addEventListener('click', () => {
            const query = decodeURIComponent(item.dataset.query);
            document.getElementById('soql-editor').value = query;
            switchTab('query-runner');
        });
    });
}

// ============================================
// Deep link from content script / background
// ============================================

async function applyOpenContext() {
    try {
        const context = await Storage.get('sf_open_context');
        if (!context) return;

        // One-shot; don't re-apply on the next popup open.
        await Storage.remove('sf_open_context');

        if (context.tab) {
            switchTab(context.tab);
        }

        if (context.tab === 'soql-builder' && context.object && window.SOQLBuilder?.selectObject) {
            window.SOQLBuilder.selectObject(context.object);
        } else if (context.tab === 'metadata-explorer' && context.object && window.MetadataExplorer?.loadObjectDetail) {
            window.MetadataExplorer.loadObjectDetail(context.object);
        }
    } catch (e) {
        console.log('Open context skipped:', e.message);
    }
}

// ============================================
// Global Utilities
// ============================================

function setStatus(text) {
    document.getElementById('status-text').textContent = text;
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
    ${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}
    <span>${message}</span>
  `;
    container.appendChild(toast);
    const duration = message.startsWith('Switched to') ? 4500 : 3000;
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(20px)';
        toast.style.transition = 'all 0.3s';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatTime(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return date.toLocaleDateString();
}

async function saveQueryToHistory(query) {
    const history = await Storage.get('query_history') || [];
    history.unshift({ query, timestamp: Date.now() });
    // Keep last 50
    if (history.length > 50) history.splice(50);
    await Storage.set('query_history', history);
    document.getElementById('stat-queries').textContent = history.length;
}

// ============================================
// Helper: Send message to background
// ============================================

async function sendMessage(message) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(message, (response) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
            } else if (response && response.error) {
                reject(new Error(response.error));
            } else {
                resolve(response);
            }
        });
    });
}

// Make utilities globally available
window.showToast = showToast;
window.setStatus = setStatus;
window.sendMessage = sendMessage;
window.switchTab = switchTab;
window.escapeHtml = escapeHtml;
window.saveQueryToHistory = saveQueryToHistory;
window.getSettings = getSettings;
window.loadRecentQueries = loadRecentQueries;
