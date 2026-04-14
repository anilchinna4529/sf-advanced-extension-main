/**
 * Tool Suite Module
 * Panel: #panel-tool-suite
 * Sub-tabs: Apex Tests, Object Limits, Flows, Validation Rules,
 *           Reports & Dashboards, Bulk Field Tools, Record Types
 */

const ToolSuite = {
    // ─────────────────────────────────────────────
    // State
    // ─────────────────────────────────────────────
    state: {
        activeSubtab: 'apex-tests',
        apiVersion: 'v62.0',
        objectList: [],
        testClasses: [],
        testJobId: null,
        testPollInterval: null,
        flows: [],
        validationRules: [],
        reports: [],
        dashboards: [],
        customFields: []
    },

    // ─────────────────────────────────────────────
    // Bootstrap
    // ─────────────────────────────────────────────
    async init() {
        try {
            const settings = await getSettings();
            if (settings.apiVersion) this.state.apiVersion = settings.apiVersion;
        } catch (_) { /* use default */ }

        this._buildPanel();
        this._bindSubtabs();
        this._bindApexTests();
        this._bindObjectLimits();
        this._bindFlows();
        this._bindValidationRules();
        this._bindReportsDashboards();
        this._bindPicklists();
        this._bindRecordTypes();
        this._bindCloneModal();
        this._switchSubtab('apex-tests');
    },

    // ─────────────────────────────────────────────
    // Panel HTML
    // ─────────────────────────────────────────────
    _buildPanel() {
        const panel = document.getElementById('panel-tool-suite');
        if (!panel) return;

        panel.innerHTML = `
<div class="panel-content" style="display:flex;flex-direction:column;height:100%;overflow:hidden">

  <!-- Sub-tab bar -->
  <div style="display:flex;gap:3px;padding:8px 10px 0;flex-shrink:0;border-bottom:1px solid var(--border-color);flex-wrap:wrap">
    <button class="btn btn-sm ts-subtab" data-subtab="apex-tests">Tests</button>
    <button class="btn btn-sm ts-subtab" data-subtab="object-limits">Limits</button>
    <button class="btn btn-sm ts-subtab" data-subtab="flows">Flows</button>
    <button class="btn btn-sm ts-subtab" data-subtab="validation-rules">Validations</button>
    <button class="btn btn-sm ts-subtab" data-subtab="reports-dashboards">Reports</button>
    <button class="btn btn-sm ts-subtab" data-subtab="picklists">Picklists</button>
    <button class="btn btn-sm ts-subtab" data-subtab="record-types">Record Types</button>
  </div>

  <!-- ═══════ Apex Tests ═══════ -->
  <div class="ts-pane" id="ts-pane-apex-tests" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <button class="btn btn-sm btn-primary" id="btn-ts-load-tests">Load Test Classes</button>
      <button class="btn btn-sm btn-secondary" id="btn-ts-run-tests" disabled>Run Selected</button>
      <input type="text" class="text-input" id="ts-test-filter" placeholder="Filter classes…" style="flex:1;font-size:11px">
      <button class="btn btn-sm btn-ghost" id="btn-ts-select-all-tests">All</button>
      <button class="btn btn-sm btn-ghost" id="btn-ts-coverage">Coverage</button>
    </div>
    <div style="display:flex;flex:1;overflow:hidden">
      <div id="ts-test-list" style="width:220px;flex-shrink:0;overflow-y:auto;border-right:1px solid var(--border-color)">
        <div class="empty-state-sm">Load test classes to begin</div>
      </div>
      <div id="ts-test-results" style="flex:1;overflow-y:auto;padding:8px">
        <div class="empty-state-sm">Run tests to see results</div>
      </div>
    </div>
  </div>

  <!-- ═══════ Object Limits ═══════ -->
  <div class="ts-pane" id="ts-pane-object-limits" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <button class="btn btn-sm btn-primary" id="btn-ts-check-limits">Check Limits</button>
      <input type="text" class="text-input" id="ts-limits-filter" placeholder="Filter limits…" style="flex:1;font-size:11px">
    </div>
    <div id="ts-limits-grid" style="flex:1;overflow-y:auto;padding:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;align-content:start">
      <div class="empty-state-sm" style="grid-column:1/-1">Click "Check Limits" to load org limits</div>
    </div>
  </div>

  <!-- ═══════ Flows ═══════ -->
  <div class="ts-pane" id="ts-pane-flows" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <button class="btn btn-sm btn-primary" id="btn-ts-load-flows">Load Flows</button>
      <input type="text" class="text-input" id="ts-flows-filter" placeholder="Filter by name or type…" style="flex:1;font-size:11px">
      <button class="btn btn-sm btn-secondary" id="btn-ts-activate-flows" disabled>Activate</button>
      <button class="btn btn-sm btn-ghost" id="btn-ts-deactivate-flows" disabled>Deactivate</button>
      <button class="btn btn-sm btn-danger" id="btn-ts-delete-flows" disabled>Delete</button>
      <button class="btn btn-sm btn-ghost" id="btn-ts-clone-flows" disabled title="Clone selected flows to another org">Clone →</button>
    </div>
    <div id="ts-flows-list" style="flex:1;overflow-y:auto;padding:8px">
      <div class="empty-state-sm">Click "Load Flows" to see flows</div>
    </div>
  </div>

  <!-- ═══════ Validation Rules ═══════ -->
  <div class="ts-pane" id="ts-pane-validation-rules" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <select class="select-input" id="ts-vr-object" style="flex:1;font-size:11px">
        <option value="">Select Object…</option>
      </select>
      <button class="btn btn-sm btn-primary" id="btn-ts-load-vr">Load Rules</button>
      <button class="btn btn-sm btn-secondary" id="btn-ts-toggle-vr" disabled>Toggle Active</button>
      <button class="btn btn-sm btn-danger" id="btn-ts-delete-vr" disabled>Delete</button>
      <button class="btn btn-sm btn-ghost" id="btn-ts-clone-vr" disabled title="Clone selected rules to another org">Clone →</button>
    </div>
    <div id="ts-vr-table" style="flex:1;overflow-y:auto;padding:8px">
      <div class="empty-state-sm">Select an object and click "Load Rules"</div>
    </div>
  </div>

  <!-- ═══════ Reports & Dashboards ═══════ -->
  <div class="ts-pane" id="ts-pane-reports-dashboards" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <button class="btn btn-sm ts-rd-tab active-rd" data-rdtab="reports" id="btn-ts-rd-reports">Reports</button>
      <button class="btn btn-sm ts-rd-tab" data-rdtab="dashboards" id="btn-ts-rd-dashboards">Dashboards</button>
      <div style="flex:1"></div>
      <button class="btn btn-sm btn-primary" id="btn-ts-load-rd">Load</button>
      <input type="text" class="text-input" id="ts-rd-filter" placeholder="Filter…" style="width:130px;font-size:11px">
      <button class="btn btn-sm btn-ghost" id="btn-ts-clone-rd" disabled title="Clone selected to another org">Clone →</button>
      <button class="btn btn-sm btn-danger" id="btn-ts-delete-rd" disabled>Delete</button>
    </div>
    <div id="ts-rd-list" style="flex:1;overflow-y:auto;padding:8px">
      <div class="empty-state-sm">Click "Load" to see records</div>
    </div>
  </div>

  <!-- ═══════ Global Picklists ═══════ -->
  <div class="ts-pane" id="ts-pane-picklists" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <button class="btn btn-sm btn-primary" id="btn-ts-load-picklists">Load Global Picklists</button>
      <button class="btn btn-sm btn-ghost" id="btn-ts-clone-picklists" disabled title="Clone selected picklists to another org">Clone →</button>
      <button class="btn btn-sm btn-ghost" id="btn-ts-export-picklists" disabled>Export JSON</button>
    </div>
    <div id="ts-picklist-table" style="flex:1;overflow-y:auto;padding:8px">
      <div class="empty-state-sm">Click "Load Global Picklists" to see all global value sets</div>
    </div>
  </div>

  <!-- ═══════ Record Types ═══════ -->
  <div class="ts-pane" id="ts-pane-record-types" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <select class="select-input" id="ts-rt-object" style="flex:1;font-size:11px">
        <option value="">Select Object…</option>
      </select>
      <button class="btn btn-sm btn-primary" id="btn-ts-load-rt">Load</button>
      <button class="btn btn-sm btn-secondary" id="btn-ts-toggle-rt" disabled>Toggle Active</button>
    </div>
    <div id="ts-rt-badges" style="padding:0 10px;flex-shrink:0"></div>
    <div id="ts-rt-table" style="flex:1;overflow-y:auto;padding:8px">
      <div class="empty-state-sm">Select an object and click "Load"</div>
    </div>
  </div>

  <!-- ═══════ Clone Modal (shared) ═══════ -->
  <div id="ts-clone-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:1000;align-items:center;justify-content:center">
    <div style="background:var(--bg-secondary);border:1px solid var(--border-color);border-radius:var(--radius-lg);padding:20px;min-width:340px;max-width:480px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
        <h4 id="ts-clone-modal-title" style="font-size:13px">Clone to Org</h4>
        <button id="btn-ts-clone-modal-close" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:16px">×</button>
      </div>
      <p style="font-size:11px;color:var(--text-secondary);margin-bottom:10px">Select the target org to clone to:</p>
      <select class="select-input" id="ts-clone-target-org" style="width:100%;margin-bottom:14px;font-size:12px">
        <option value="">Loading orgs…</option>
      </select>
      <p id="ts-clone-modal-items" style="font-size:11px;color:var(--text-muted);margin-bottom:14px"></p>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button class="btn btn-ghost btn-sm" id="btn-ts-clone-modal-cancel">Cancel</button>
        <button class="btn btn-primary btn-sm" id="btn-ts-clone-modal-confirm">Clone</button>
      </div>
      <div id="ts-clone-modal-progress" style="display:none;margin-top:10px;font-size:11px;color:var(--text-muted)"></div>
    </div>
  </div>

</div>`;
    },

    // ─────────────────────────────────────────────
    // Sub-tab switching
    // ─────────────────────────────────────────────
    _bindSubtabs() {
        document.querySelectorAll('.ts-subtab').forEach(btn => {
            btn.addEventListener('click', () => this.switchSubtab(btn.dataset.subtab));
        });
    },

    switchSubtab(name) {
        this.state.activeSubtab = name;
        document.querySelectorAll('.ts-subtab').forEach(b => {
            const active = b.dataset.subtab === name;
            b.style.background = active ? 'var(--accent-blue)' : '';
            b.style.color = active ? '#fff' : '';
        });
        document.querySelectorAll('.ts-pane').forEach(p => {
            p.style.display = p.id === `ts-pane-${name}` ? 'flex' : 'none';
        });
    },

    // ─────────────────────────────────────────────
    // Lifecycle
    // ─────────────────────────────────────────────
    async onActivate() {
        try {
            const settings = await getSettings();
            if (settings.apiVersion) this.state.apiVersion = settings.apiVersion;
        } catch (_) { /* ignore */ }
        await this._loadObjectList();
    },

    reset() {
        if (this.state.testPollInterval) {
            clearInterval(this.state.testPollInterval);
            this.state.testPollInterval = null;
        }
        // Clear state
        this.state.testClasses = [];
        this.state.flows = [];
        this.state.validationRules = [];
        this.state.objectList = [];

        // ── Apex Tests ──────────────────────────────────────────────────────
        const testList = document.getElementById('ts-test-list');
        if (testList) testList.innerHTML = '<div class="empty-state-sm">Click "Load Test Classes" to begin</div>';
        const testResults = document.getElementById('ts-test-results');
        if (testResults) testResults.innerHTML = '';
        const coverageSection = document.getElementById('ts-coverage-section');
        if (coverageSection) coverageSection.style.display = 'none';
        const btnRunTests = document.getElementById('btn-ts-run-tests');
        if (btnRunTests) btnRunTests.disabled = true;

        // ── Org Limits ──────────────────────────────────────────────────────
        const limitsGrid = document.getElementById('ts-limits-grid');
        if (limitsGrid) limitsGrid.innerHTML = '<div class="empty-state-sm">Click "Check Limits" to load</div>';

        // ── Flows ───────────────────────────────────────────────────────────
        const flowsList = document.getElementById('ts-flows-list');
        if (flowsList) flowsList.innerHTML = '<div class="empty-state-sm">Click "Load Flows" to begin</div>';
        ['btn-ts-activate-flows','btn-ts-deactivate-flows','btn-ts-delete-flows','btn-ts-clone-flows'].forEach(id => {
            const b = document.getElementById(id);
            if (b) b.disabled = true;
        });

        // ── Validation Rules ────────────────────────────────────────────────
        const vrTable = document.getElementById('ts-vr-table');
        if (vrTable) vrTable.innerHTML = '<div class="empty-state-sm">Select an object and click "Load"</div>';
        ['btn-ts-toggle-vr','btn-ts-delete-vr','btn-ts-clone-vr'].forEach(id => {
            const b = document.getElementById(id);
            if (b) b.disabled = true;
        });

        // ── Record Defaults ─────────────────────────────────────────────────
        const rdList = document.getElementById('ts-rd-list');
        if (rdList) rdList.innerHTML = '<div class="empty-state-sm">Click "Load" to see records</div>';
        ['btn-ts-delete-rd','btn-ts-clone-rd'].forEach(id => {
            const b = document.getElementById(id);
            if (b) b.disabled = true;
        });

        // ── Record Types ────────────────────────────────────────────────────
        const rtTable = document.getElementById('ts-rt-table');
        if (rtTable) rtTable.innerHTML = '<div class="empty-state-sm">Select an object and click "Load"</div>';
        const rtBadges = document.getElementById('ts-rt-badges');
        if (rtBadges) rtBadges.innerHTML = '';
        const btnToggleRt = document.getElementById('btn-ts-toggle-rt');
        if (btnToggleRt) btnToggleRt.disabled = true;

        // ── Picklists ───────────────────────────────────────────────────────
        const plTable = document.getElementById('ts-picklist-table');
        if (plTable) plTable.innerHTML = '<div class="empty-state-sm">Select an object and click "Load"</div>';
        ['btn-ts-clone-picklists','btn-ts-export-picklists'].forEach(id => {
            const b = document.getElementById(id);
            if (b) b.disabled = true;
        });

        // ── Object selectors ────────────────────────────────────────────────
        ['ts-vr-object','ts-rt-object'].forEach(id => {
            const sel = document.getElementById(id);
            if (sel) sel.innerHTML = '<option value="">Select Object…</option>';
        });
    },

    async _loadObjectList() {
        if (this.state.objectList.length > 0) return;
        try {
            const resp = await sendMessage({ action: 'describeGlobal' });
            const sobjects = resp?.sobjects || [];
            this.state.objectList = sobjects.map(o => ({ name: o.name, label: o.label }));
            this._populateObjectSelectors();
        } catch (_) { /* non-critical */ }
    },

    _populateObjectSelectors() {
        const ids = ['ts-vr-object', 'ts-rt-object'];
        const opts = this.state.objectList
            .map(o => `<option value="${escapeHtml(o.name)}">${escapeHtml(o.label)} (${escapeHtml(o.name)})</option>`)
            .join('');
        ids.forEach(id => {
            const sel = document.getElementById(id);
            if (sel) sel.innerHTML = '<option value="">Select Object…</option>' + opts;
        });
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 1: Apex Tests
    // ═══════════════════════════════════════════════

    _bindApexTests() {
        document.getElementById('btn-ts-load-tests')?.addEventListener('click', () => this._loadTestClasses());
        document.getElementById('btn-ts-run-tests')?.addEventListener('click', () => this._runSelectedTests());
        document.getElementById('btn-ts-select-all-tests')?.addEventListener('click', () => this._selectAllTests());
        document.getElementById('btn-ts-coverage')?.addEventListener('click', () => this._loadCoverage());
        document.getElementById('ts-test-filter')?.addEventListener('input', e => this._filterTestList(e.target.value));
    },

    async _loadTestClasses() {
        const list = document.getElementById('ts-test-list');
        list.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading…</div>';

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, Name FROM ApexClass WHERE Status = 'Active' AND Name LIKE '%Test%' ORDER BY Name`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            this.state.testClasses = result.records || [];
            this._renderTestList(this.state.testClasses);
            document.getElementById('btn-ts-run-tests').disabled = false;
            setStatus(`Loaded ${this.state.testClasses.length} test class(es)`);
        } catch (err) {
            list.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load test classes: ${err.message}`, 'error');
        }
    },

    _renderTestList(classes) {
        const list = document.getElementById('ts-test-list');
        if (classes.length === 0) {
            list.innerHTML = '<div class="empty-state-sm">No test classes found</div>';
            return;
        }
        list.innerHTML = classes.map(c => `
<label style="display:flex;align-items:center;gap:6px;padding:5px 8px;border-bottom:1px solid var(--border-color);cursor:pointer;font-size:11px;color:var(--text-secondary)">
  <input type="checkbox" class="ts-test-checkbox" value="${c.Id}" style="accent-color:var(--accent-blue)">
  <span>${escapeHtml(c.Name)}</span>
</label>`).join('');
    },

    _filterTestList(query) {
        const filtered = this.state.testClasses.filter(c =>
            c.Name.toLowerCase().includes(query.toLowerCase())
        );
        this._renderTestList(filtered);
    },

    _selectAllTests() {
        const checkboxes = document.querySelectorAll('.ts-test-checkbox');
        const allChecked = [...checkboxes].every(cb => cb.checked);
        checkboxes.forEach(cb => cb.checked = !allChecked);
    },

    async _runSelectedTests() {
        const checked = [...document.querySelectorAll('.ts-test-checkbox:checked')];
        if (checked.length === 0) {
            showToast('Select at least one test class', 'error');
            return;
        }

        const classIds = checked.map(cb => cb.value);
        const results = document.getElementById('ts-test-results');
        results.innerHTML = '<div class="loading-state"><div class="spinner"></div>Queuing tests…</div>';

        const btn = document.getElementById('btn-ts-run-tests');
        btn.disabled = true;
        btn.textContent = 'Running…';

        try {
            const v = this.state.apiVersion;
            const resp = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/runTestsAsynchronous`,
                method: 'POST',
                body: { classids: classIds.join(',') }
            });

            const jobId = typeof resp === 'string' ? resp : resp.id || resp.Id;
            this.state.testJobId = jobId;
            showToast(`Test job queued: ${jobId}`, 'info');
            results.innerHTML = `
<div style="padding:10px;font-size:11px;color:var(--text-muted)">
  <div>Job ID: ${escapeHtml(jobId)}</div>
  <div class="ts-poll-status" style="margin-top:4px">Polling for results…</div>
  <div style="margin-top:6px;font-size:10px;color:var(--text-muted)">
    ℹ️ Tests will run server-side. Results and code coverage will appear automatically when complete.
  </div>
</div>`;
            this._pollTestResults(jobId);
        } catch (err) {
            results.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to run tests: ${err.message}`, 'error');
            btn.disabled = false;
            btn.textContent = 'Run Selected';
        }
    },

    _pollTestResults(jobId) {
        let attempts = 0;
        const maxAttempts = 72; // 6 min at 5s intervals
        const terminalStatuses = ['Completed', 'Failed', 'Aborted'];

        this.state.testPollInterval = setInterval(async () => {
            attempts++;
            if (attempts > maxAttempts) {
                clearInterval(this.state.testPollInterval);
                this.state.testPollInterval = null;
                showToast('Test polling timed out after 6 minutes', 'warning');
                document.getElementById('btn-ts-run-tests').disabled = false;
                document.getElementById('btn-ts-run-tests').textContent = 'Run Selected';
                return;
            }

            try {
                const v = this.state.apiVersion;

                // Check job status first
                const jobQ = encodeURIComponent(`SELECT Id, Status, NumberOfErrors FROM AsyncApexJob WHERE Id = '${jobId}'`);
                const jobRes = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${jobQ}`, method: 'GET' });
                const jobStatus = jobRes.records?.[0]?.Status || '';

                // Show live progress while still running
                const resultsEl = document.getElementById('ts-test-results');
                if (!terminalStatuses.includes(jobStatus)) {
                    if (resultsEl) {
                        const dot = resultsEl.querySelector('.ts-poll-status');
                        if (dot) dot.textContent = `Job status: ${jobStatus} — attempt ${attempts}/${maxAttempts}…`;
                    }
                    return; // keep polling — don't fetch results until job is terminal
                }

                // Job is done — fetch all results
                const q = encodeURIComponent(
                    `SELECT Id, MethodName, Outcome, Message, StackTrace, ApexClass.Name ` +
                    `FROM ApexTestResult WHERE AsyncApexJobId = '${jobId}' ORDER BY Outcome`
                );
                const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
                const records = result.records || [];

                clearInterval(this.state.testPollInterval);
                this.state.testPollInterval = null;

                this._renderTestResults(records, jobStatus);

                document.getElementById('btn-ts-run-tests').disabled = false;
                document.getElementById('btn-ts-run-tests').textContent = 'Run Selected';

                // Auto-load coverage after a short delay so results are visible first
                setTimeout(() => this._loadCoverageAppended(), 800);
            } catch (_) { /* continue polling on transient errors */ }
        }, 5000);
    },

    _renderTestResults(records, jobStatus) {
        const container = document.getElementById('ts-test-results');
        if (records.length === 0) {
            container.innerHTML = `<div class="empty-state-sm">No test results found (Job status: ${escapeHtml(jobStatus)})</div>`;
            return;
        }

        const pass = records.filter(r => r.Outcome === 'Pass').length;
        const fail = records.filter(r => r.Outcome === 'Fail').length;
        const skip = records.filter(r => r.Outcome === 'Skip').length;
        const total = records.length;
        const pct = total > 0 ? Math.round((pass / total) * 100) : 0;
        const summaryColor = pct === 100 ? 'var(--accent-green)' : pct >= 75 ? 'var(--accent-orange)' : 'var(--accent-red)';

        container.innerHTML = `
<div id="ts-results-section">
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:8px 10px;margin-bottom:8px;display:flex;gap:16px;align-items:center">
  <span style="font-size:13px;font-weight:600;color:${summaryColor}">${pct}%</span>
  <span style="font-size:11px;color:var(--accent-green)">Pass: ${pass}</span>
  <span style="font-size:11px;color:var(--accent-red)">Fail: ${fail}</span>
  <span style="font-size:11px;color:var(--text-muted)">Skip: ${skip}</span>
  <span style="font-size:11px;color:var(--text-muted);margin-left:auto">Status: ${escapeHtml(jobStatus)}</span>
</div>
${records.map(r => {
    const outcomeColor = r.Outcome === 'Pass' ? 'var(--accent-green)' : r.Outcome === 'Fail' ? 'var(--accent-red)' : 'var(--text-muted)';
    return `
<div style="border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:6px 8px;margin-bottom:4px;background:var(--bg-card)">
  <div style="display:flex;align-items:center;gap:8px">
    <span style="font-size:10px;font-weight:600;color:${outcomeColor};min-width:32px">${escapeHtml(r.Outcome)}</span>
    <span style="font-size:11px;color:var(--text-primary)">${escapeHtml(r.ApexClass?.Name || '')}.<span style="color:var(--accent-cyan)">${escapeHtml(r.MethodName || '')}</span></span>
  </div>
  ${r.Message ? `<div style="font-size:10px;color:var(--accent-red);margin-top:3px;font-family:var(--font-mono)">${escapeHtml(r.Message)}</div>` : ''}
  ${r.StackTrace ? `<details style="margin-top:3px"><summary style="font-size:10px;color:var(--text-muted);cursor:pointer">Stack trace</summary><pre style="font-size:9px;color:var(--text-muted);white-space:pre-wrap;word-break:break-all;margin-top:3px">${escapeHtml(r.StackTrace)}</pre></details>` : ''}
</div>`;
}).join('')}
</div>
<div id="ts-coverage-section" style="margin-top:10px">
  <div style="font-size:11px;color:var(--text-muted);padding:6px 0">⏳ Loading code coverage…</div>
</div>`;

        setStatus(`Tests complete: ${pass}/${total} passed`);
        showToast(`Tests complete: ${pass}/${total} passed`, pass === total ? 'success' : 'warning');
    },

    async _loadCoverageAppended() {
        // Appends coverage results below test results (called automatically after tests finish)
        const coverageSection = document.getElementById('ts-coverage-section');
        if (!coverageSection) return;
        await this._renderCoverageInto(coverageSection);
    },

    async _loadCoverage() {
        // Called by the manual "Coverage" button — replaces entire results pane
        const container = document.getElementById('ts-test-results');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading coverage…</div>';
        await this._renderCoverageInto(container);
    },

    async _renderCoverageInto(targetEl) {
        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT ApexClassOrTrigger.Name, NumLinesCovered, NumLinesUncovered ` +
                `FROM ApexCodeCoverageAggregate ORDER BY NumLinesUncovered DESC`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            const records = result.records || [];

            if (records.length === 0) {
                targetEl.innerHTML = '<div class="empty-state-sm">No coverage data available. Run tests first.</div>';
                return;
            }

            const orgTotal = records.reduce((s, r) => s + (r.NumLinesCovered || 0) + (r.NumLinesUncovered || 0), 0);
            const orgCovered = records.reduce((s, r) => s + (r.NumLinesCovered || 0), 0);
            const orgPct = orgTotal > 0 ? Math.round((orgCovered / orgTotal) * 100) : 0;
            const orgColor = orgPct >= 75 ? 'var(--accent-green)' : orgPct >= 50 ? 'var(--accent-orange)' : 'var(--accent-red)';

            targetEl.innerHTML = `
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:8px 10px;margin-bottom:8px;display:flex;gap:16px;align-items:center">
  <span style="font-size:12px;font-weight:600;color:var(--text-secondary)">📊 Code Coverage</span>
  <span style="font-size:13px;font-weight:700;color:${orgColor}">${orgPct}% overall</span>
  <span style="font-size:10px;color:var(--text-muted)">${records.length} class${records.length !== 1 ? 'es' : ''}</span>
</div>
<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Class / Trigger</th>
  <th style="padding:4px 8px;text-align:right;color:var(--text-muted)">Covered</th>
  <th style="padding:4px 8px;text-align:right;color:var(--text-muted)">Uncovered</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted);min-width:100px">Coverage</th>
</tr></thead>
<tbody>
${records.map(r => {
    const total = (r.NumLinesCovered || 0) + (r.NumLinesUncovered || 0);
    const pct = total > 0 ? Math.round((r.NumLinesCovered / total) * 100) : 0;
    const barColor = pct >= 75 ? 'var(--accent-green)' : pct >= 50 ? 'var(--accent-orange)' : 'var(--accent-red)';
    const rowBg = pct < 75 ? 'background:rgba(220,50,50,0.04)' : '';
    return `<tr style="border-bottom:1px solid var(--border-color);${rowBg}">
  <td style="padding:4px 8px;color:var(--text-primary)">${escapeHtml(r.ApexClassOrTrigger?.Name || '')}</td>
  <td style="padding:4px 8px;text-align:right;color:var(--accent-green)">${r.NumLinesCovered || 0}</td>
  <td style="padding:4px 8px;text-align:right;color:var(--accent-red)">${r.NumLinesUncovered || 0}</td>
  <td style="padding:4px 8px">
    <div style="display:flex;align-items:center;gap:5px">
      <div style="flex:1;background:var(--bg-hover);border-radius:3px;height:5px;overflow:hidden">
        <div style="width:${pct}%;height:100%;background:${barColor}"></div>
      </div>
      <span style="font-size:10px;color:${barColor};min-width:30px;text-align:right">${pct}%</span>
    </div>
  </td>
</tr>`;
}).join('')}
</tbody></table>`;
        } catch (err) {
            targetEl.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">Coverage error: ${escapeHtml(err.message)}</div>`;
        }
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 2: Object Limits
    // ═══════════════════════════════════════════════

    _bindObjectLimits() {
        document.getElementById('btn-ts-check-limits')?.addEventListener('click', () => this._checkLimits());
        document.getElementById('ts-limits-filter')?.addEventListener('input', e => this._filterLimits(e.target.value));
    },

    _limitsData: [],

    async _checkLimits() {
        const grid = document.getElementById('ts-limits-grid');
        grid.innerHTML = '<div class="loading-state" style="grid-column:1/-1"><div class="spinner"></div>Loading limits…</div>';

        try {
            const v = this.state.apiVersion;
            const data = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/limits/`, method: 'GET' });

            this._limitsData = Object.entries(data)
                .filter(([, val]) => val && typeof val === 'object' && 'Max' in val)
                .map(([name, val]) => ({ name, max: val.Max, remaining: val.Remaining, used: val.Max - val.Remaining }));

            this._renderLimitsGrid(this._limitsData);
            setStatus(`Loaded ${this._limitsData.length} org limits`);
        } catch (err) {
            grid.innerHTML = `<div class="empty-state-sm" style="grid-column:1/-1;color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load limits: ${err.message}`, 'error');
        }
    },

    _filterLimits(query) {
        const filtered = this._limitsData.filter(l => l.name.toLowerCase().includes(query.toLowerCase()));
        this._renderLimitsGrid(filtered);
    },

    _renderLimitsGrid(items) {
        const grid = document.getElementById('ts-limits-grid');
        if (items.length === 0) {
            grid.innerHTML = '<div class="empty-state-sm" style="grid-column:1/-1">No limits match filter</div>';
            return;
        }
        grid.innerHTML = items.map(l => {
            const pct = l.max > 0 ? Math.round((l.used / l.max) * 100) : 0;
            const barColor = pct >= 80 ? 'var(--accent-red)' : pct >= 50 ? 'var(--accent-orange)' : 'var(--accent-green)';
            const name = l.name.replace(/([A-Z])/g, ' $1').trim();
            return `
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:8px 10px">
  <div style="font-size:10px;font-weight:600;color:var(--text-secondary);margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
  <div style="font-size:12px;font-weight:600;color:${barColor};margin-bottom:4px">${l.used.toLocaleString()} / ${l.max.toLocaleString()}</div>
  <div style="background:var(--bg-hover);border-radius:3px;height:5px;overflow:hidden">
    <div style="width:${pct}%;height:100%;background:${barColor};transition:width 0.4s"></div>
  </div>
  <div style="font-size:10px;color:${barColor};margin-top:3px">${pct}% used</div>
</div>`;
        }).join('');
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 3: Flows
    // ═══════════════════════════════════════════════

    _bindFlows() {
        document.getElementById('btn-ts-load-flows')?.addEventListener('click', () => this._loadFlows());
        document.getElementById('ts-flows-filter')?.addEventListener('input', e => this._filterFlows(e.target.value));
        document.getElementById('btn-ts-activate-flows')?.addEventListener('click', () => this._bulkFlowAction('activate'));
        document.getElementById('btn-ts-deactivate-flows')?.addEventListener('click', () => this._bulkFlowAction('deactivate'));
        document.getElementById('btn-ts-delete-flows')?.addEventListener('click', () => this._bulkFlowAction('delete'));
        document.getElementById('btn-ts-clone-flows')?.addEventListener('click', () => {
            const ids = [...document.querySelectorAll('.ts-flow-checkbox:checked')].map(c => c.value);
            const names = ids.map(id => this.state.flows.find(f => f.Id === id)?.DeveloperName || id);
            this._openCloneModal('flows', ids, names);
        });
    },

    async _loadFlows() {
        const container = document.getElementById('ts-flows-list');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading flows…</div>';

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, DeveloperName, ActiveVersion.VersionNumber, LatestVersion.VersionNumber, ` +
                `ActiveVersion.Status, Description FROM FlowDefinition ORDER BY DeveloperName`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            this.state.flows = result.records || [];
            this._renderFlowList(this.state.flows);
            this._updateFlowButtons();
            setStatus(`Loaded ${this.state.flows.length} flow(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load flows: ${err.message}`, 'error');
        }
    },

    _renderFlowList(flows) {
        const container = document.getElementById('ts-flows-list');
        if (flows.length === 0) {
            container.innerHTML = '<div class="empty-state-sm">No flows found</div>';
            return;
        }
        container.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;width:20px"></th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Name</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Status</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Version</th>
</tr></thead>
<tbody>
${flows.map(f => {
    const status = f.ActiveVersion?.Status || 'Inactive';
    const statusColor = status === 'Active' ? 'var(--accent-green)' : 'var(--text-muted)';
    const ver = f.ActiveVersion?.VersionNumber || f.LatestVersion?.VersionNumber || '—';
    return `<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px"><input type="checkbox" class="ts-flow-checkbox" value="${f.Id}" style="accent-color:var(--accent-blue)"></td>
  <td style="padding:4px 8px;color:var(--text-primary)">${escapeHtml(f.DeveloperName)}</td>
  <td style="padding:4px 8px"><span style="color:${statusColor};font-size:10px">${escapeHtml(status)}</span></td>
  <td style="padding:4px 8px;color:var(--text-muted)">${ver}</td>
</tr>`;
}).join('')}
</tbody></table>`;

        container.querySelectorAll('.ts-flow-checkbox').forEach(cb => {
            cb.addEventListener('change', () => this._updateFlowButtons());
        });
    },

    _filterFlows(query) {
        const q = query.toLowerCase();
        const filtered = this.state.flows.filter(f => f.DeveloperName.toLowerCase().includes(q));
        this._renderFlowList(filtered);
    },

    _updateFlowButtons() {
        const anyChecked = document.querySelectorAll('.ts-flow-checkbox:checked').length > 0;
        document.getElementById('btn-ts-activate-flows').disabled = !anyChecked;
        document.getElementById('btn-ts-deactivate-flows').disabled = !anyChecked;
        document.getElementById('btn-ts-delete-flows').disabled = !anyChecked;
        document.getElementById('btn-ts-clone-flows').disabled = !anyChecked;
    },

    async _bulkFlowAction(action) {
        const checked = [...document.querySelectorAll('.ts-flow-checkbox:checked')];
        if (checked.length === 0) return;

        if (action === 'delete' && !confirm(`Delete ${checked.length} flow(s)? This cannot be undone.`)) return;

        const v = this.state.apiVersion;
        let successCount = 0;
        let errorCount = 0;

        for (const cb of checked) {
            try {
                if (action === 'delete') {
                    await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/FlowDefinition/${cb.value}`, method: 'DELETE' });
                } else {
                    const status = action === 'activate' ? 'Active' : 'Inactive';
                    await sendMessage({
                        action: 'apiRequest',
                        path: `/services/data/${v}/tooling/sobjects/FlowDefinition/${cb.value}`,
                        method: 'PATCH',
                        body: { Metadata: { status } }
                    });
                }
                successCount++;
            } catch (_) { errorCount++; }
        }

        const msg = `${action}: ${successCount} success${errorCount > 0 ? `, ${errorCount} failed` : ''}`;
        showToast(msg, errorCount > 0 ? 'warning' : 'success');
        await this._loadFlows();
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 4: Validation Rules
    // ═══════════════════════════════════════════════

    _bindValidationRules() {
        document.getElementById('btn-ts-load-vr')?.addEventListener('click', () => this._loadValidationRules());
        document.getElementById('btn-ts-toggle-vr')?.addEventListener('click', () => this._toggleValidationRules());
        document.getElementById('btn-ts-delete-vr')?.addEventListener('click', () => this._deleteValidationRules());
        document.getElementById('btn-ts-clone-vr')?.addEventListener('click', () => {
            const ids = [...document.querySelectorAll('.ts-vr-checkbox:checked')].map(c => c.value);
            const names = ids.map(id => this.state.validationRules.find(r => r.Id === id)?.ValidationName || id);
            this._openCloneModal('validationRules', ids, names);
        });
        document.getElementById('ts-vr-object')?.addEventListener('change', () => {
            document.getElementById('btn-ts-toggle-vr').disabled = true;
            document.getElementById('btn-ts-delete-vr').disabled = true;
            document.getElementById('btn-ts-clone-vr').disabled = true;
        });
    },

    async _loadValidationRules() {
        const objName = document.getElementById('ts-vr-object')?.value;
        if (!objName) { showToast('Select an object first', 'error'); return; }

        const container = document.getElementById('ts-vr-table');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading…</div>';

        try {
            const v = this.state.apiVersion;
            // Get entity definition ID first
            const entQ = encodeURIComponent(`SELECT Id FROM EntityDefinition WHERE QualifiedApiName = '${objName}' LIMIT 1`);
            const entRes = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${entQ}`, method: 'GET' });
            const entityId = entRes.records?.[0]?.Id;
            if (!entityId) throw new Error(`Entity definition not found for ${objName}`);

            const q = encodeURIComponent(
                `SELECT Id, ValidationName, Active, Description, ErrorMessage, ErrorDisplayField ` +
                `FROM ValidationRule WHERE EntityDefinitionId = '${entityId}' ORDER BY ValidationName`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            this.state.validationRules = result.records || [];
            this._renderValidationRules();
            setStatus(`Loaded ${this.state.validationRules.length} validation rule(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load validation rules: ${err.message}`, 'error');
        }
    },

    _renderValidationRules() {
        const container = document.getElementById('ts-vr-table');
        const rules = this.state.validationRules;

        if (rules.length === 0) {
            container.innerHTML = '<div class="empty-state-sm">No validation rules found on this object</div>';
            return;
        }

        container.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;width:20px"></th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Rule Name</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Active</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Error Field</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Error Message</th>
</tr></thead>
<tbody>
${rules.map(r => {
    const activeColor = r.Active ? 'var(--accent-green)' : 'var(--text-muted)';
    return `<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px"><input type="checkbox" class="ts-vr-checkbox" value="${r.Id}" style="accent-color:var(--accent-blue)"></td>
  <td style="padding:4px 8px;color:var(--text-primary);font-weight:500">${escapeHtml(r.ValidationName)}</td>
  <td style="padding:4px 8px"><span style="color:${activeColor};font-size:10px">${r.Active ? 'Active' : 'Inactive'}</span></td>
  <td style="padding:4px 8px;color:var(--text-muted)">${escapeHtml(r.ErrorDisplayField || '—')}</td>
  <td style="padding:4px 8px;color:var(--text-secondary);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(r.ErrorMessage || '')}">${escapeHtml((r.ErrorMessage || '').substring(0, 60))}${(r.ErrorMessage || '').length > 60 ? '…' : ''}</td>
</tr>`;
}).join('')}
</tbody></table>`;

        container.querySelectorAll('.ts-vr-checkbox').forEach(cb => {
            cb.addEventListener('change', () => {
                const anyChecked = container.querySelectorAll('.ts-vr-checkbox:checked').length > 0;
                document.getElementById('btn-ts-toggle-vr').disabled = !anyChecked;
                document.getElementById('btn-ts-delete-vr').disabled = !anyChecked;
                document.getElementById('btn-ts-clone-vr').disabled = !anyChecked;
            });
        });
    },

    async _toggleValidationRules() {
        const checked = [...document.querySelectorAll('.ts-vr-checkbox:checked')];
        if (checked.length === 0) return;
        const v = this.state.apiVersion;
        let ok = 0, fail = 0;

        for (const cb of checked) {
            const rule = this.state.validationRules.find(r => r.Id === cb.value);
            if (!rule) continue;
            try {
                await sendMessage({
                    action: 'apiRequest',
                    path: `/services/data/${v}/tooling/sobjects/ValidationRule/${cb.value}`,
                    method: 'PATCH',
                    body: { Metadata: { active: !rule.Active } }
                });
                ok++;
            } catch (_) { fail++; }
        }
        showToast(`Toggled ${ok} rule(s)${fail > 0 ? `, ${fail} failed` : ''}`, fail > 0 ? 'warning' : 'success');
        await this._loadValidationRules();
    },

    async _deleteValidationRules() {
        const checked = [...document.querySelectorAll('.ts-vr-checkbox:checked')];
        if (checked.length === 0) return;
        if (!confirm(`Delete ${checked.length} validation rule(s)? This cannot be undone.`)) return;
        const v = this.state.apiVersion;
        let ok = 0, fail = 0;

        for (const cb of checked) {
            try {
                await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/ValidationRule/${cb.value}`, method: 'DELETE' });
                ok++;
            } catch (_) { fail++; }
        }
        showToast(`Deleted ${ok} rule(s)${fail > 0 ? `, ${fail} failed` : ''}`, fail > 0 ? 'warning' : 'success');
        await this._loadValidationRules();
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 5: Reports & Dashboards
    // ═══════════════════════════════════════════════

    _activeRdTab: 'reports',

    _bindReportsDashboards() {
        document.querySelectorAll('.ts-rd-tab').forEach(btn => {
            btn.addEventListener('click', () => this._switchRdTab(btn.dataset.rdtab));
        });
        document.getElementById('btn-ts-load-rd')?.addEventListener('click', () => this._loadRd());
        document.getElementById('ts-rd-filter')?.addEventListener('input', e => this._filterRd(e.target.value));
        document.getElementById('btn-ts-delete-rd')?.addEventListener('click', () => this._deleteRdSelected());
        document.getElementById('btn-ts-clone-rd')?.addEventListener('click', () => {
            const isReport = this._activeRdTab === 'reports';
            const ids = [...document.querySelectorAll('.ts-rd-checkbox:checked')].map(c => c.value);
            const records = isReport ? this.state.reports : this.state.dashboards;
            const names = ids.map(id => {
                const r = records.find(x => x.Id === id);
                return r ? (r.Name || r.Title) : id;
            });
            this._openCloneModal(isReport ? 'reports' : 'dashboards', ids, names);
        });
    },

    _switchRdTab(tab) {
        this._activeRdTab = tab;
        document.querySelectorAll('.ts-rd-tab').forEach(b => {
            const active = b.dataset.rdtab === tab;
            b.style.background = active ? 'var(--accent-blue)' : '';
            b.style.color = active ? '#fff' : '';
        });
        document.getElementById('ts-rd-list').innerHTML = '<div class="empty-state-sm">Click "Load" to see records</div>';
        document.getElementById('btn-ts-delete-rd').disabled = true;
    },

    async _loadRd() {
        const container = document.getElementById('ts-rd-list');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading…</div>';

        try {
            const v = this.state.apiVersion;
            let q, records;

            if (this._activeRdTab === 'reports') {
                q = encodeURIComponent(`SELECT Id, Name, FolderName, LastRunDate, Description FROM Report ORDER BY Name LIMIT 200`);
                const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/query?q=${q}`, method: 'GET' });
                records = result.records || [];
                this.state.reports = records;
                this._renderRdList(records, 'report');
            } else {
                q = encodeURIComponent(`SELECT Id, Title, FolderName, LastModifiedDate, Description FROM Dashboard ORDER BY Title LIMIT 200`);
                const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/query?q=${q}`, method: 'GET' });
                records = result.records || [];
                this.state.dashboards = records;
                this._renderRdList(records, 'dashboard');
            }
            setStatus(`Loaded ${records.length} ${this._activeRdTab}`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load: ${err.message}`, 'error');
        }
    },

    _renderRdList(records, type) {
        const container = document.getElementById('ts-rd-list');
        if (records.length === 0) {
            container.innerHTML = '<div class="empty-state-sm">No records found</div>';
            return;
        }
        container.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;width:20px"></th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">${type === 'report' ? 'Name' : 'Title'}</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Folder</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">${type === 'report' ? 'Last Run' : 'Modified'}</th>
  ${type === 'dashboard' ? '<th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Actions</th>' : ''}
</tr></thead>
<tbody>
${records.map(r => {
    const label = type === 'report' ? r.Name : r.Title;
    const date = type === 'report'
        ? (r.LastRunDate ? new Date(r.LastRunDate).toLocaleDateString() : '—')
        : (r.LastModifiedDate ? new Date(r.LastModifiedDate).toLocaleDateString() : '—');
    return `<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px"><input type="checkbox" class="ts-rd-checkbox" value="${r.Id}" style="accent-color:var(--accent-blue)"></td>
  <td style="padding:4px 8px;color:var(--text-primary)">${escapeHtml(label || '—')}</td>
  <td style="padding:4px 8px;color:var(--text-muted)">${escapeHtml(r.FolderName || '—')}</td>
  <td style="padding:4px 8px;color:var(--text-muted)">${date}</td>
  ${type === 'dashboard' ? `<td style="padding:4px 8px"><button class="btn btn-sm btn-ghost ts-refresh-dash" data-id="${r.Id}" style="font-size:10px">Refresh</button></td>` : ''}
</tr>`;
}).join('')}
</tbody></table>`;

        container.querySelectorAll('.ts-rd-checkbox').forEach(cb => {
            cb.addEventListener('change', () => {
                const anyChecked = container.querySelectorAll('.ts-rd-checkbox:checked').length > 0;
                document.getElementById('btn-ts-delete-rd').disabled = !anyChecked;
                document.getElementById('btn-ts-clone-rd').disabled = !anyChecked;
            });
        });

        if (type === 'dashboard') {
            container.querySelectorAll('.ts-refresh-dash').forEach(btn => {
                btn.addEventListener('click', () => this._refreshDashboard(btn.dataset.id));
            });
        }
    },

    _filterRd(query) {
        const q = query.toLowerCase();
        const records = this._activeRdTab === 'reports' ? this.state.reports : this.state.dashboards;
        const filtered = records.filter(r =>
            (r.Name || r.Title || '').toLowerCase().includes(q) ||
            (r.FolderName || '').toLowerCase().includes(q)
        );
        this._renderRdList(filtered, this._activeRdTab === 'reports' ? 'report' : 'dashboard');
    },

    async _deleteRdSelected() {
        const checked = [...document.querySelectorAll('.ts-rd-checkbox:checked')];
        if (checked.length === 0) return;
        if (!confirm(`Delete ${checked.length} ${this._activeRdTab}(s)? This cannot be undone.`)) return;

        const v = this.state.apiVersion;
        const objType = this._activeRdTab === 'reports' ? 'Report' : 'Dashboard';
        let ok = 0, fail = 0;

        for (const cb of checked) {
            try {
                await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/sobjects/${objType}/${cb.value}`, method: 'DELETE' });
                ok++;
            } catch (_) { fail++; }
        }
        showToast(`Deleted ${ok}${fail > 0 ? `, ${fail} failed` : ''}`, fail > 0 ? 'warning' : 'success');
        await this._loadRd();
    },

    async _refreshDashboard(id) {
        try {
            const v = this.state.apiVersion;
            await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/sobjects/Dashboard/${id}`, method: 'POST', body: {} });
            showToast('Dashboard refresh triggered', 'success');
        } catch (err) {
            showToast(`Failed to refresh dashboard: ${err.message}`, 'error');
        }
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 6: Record Types
    // ═══════════════════════════════════════════════

    _bindRecordTypes() {
        document.getElementById('btn-ts-load-rt')?.addEventListener('click', () => this._loadRecordTypes());
        document.getElementById('btn-ts-toggle-rt')?.addEventListener('click', () => this._toggleRecordTypes());
    },

    async _loadRecordTypes() {
        const objName = document.getElementById('ts-rt-object')?.value;
        if (!objName) { showToast('Select an object first', 'error'); return; }

        const container = document.getElementById('ts-rt-table');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading…</div>';

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, Name, DeveloperName, IsActive, SobjectType, Description ` +
                `FROM RecordType WHERE SobjectType = '${objName}' ORDER BY Name`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/query?q=${q}`, method: 'GET' });
            const records = result.records || [];

            // Render badges
            const activeCount = records.filter(r => r.IsActive).length;
            const inactiveCount = records.length - activeCount;
            document.getElementById('ts-rt-badges').innerHTML = records.length > 0
                ? `<div style="padding:4px 0;font-size:11px;color:var(--text-muted)">
                    <span style="color:var(--accent-green);font-weight:600">${activeCount} active</span>
                    &nbsp;·&nbsp;
                    <span style="color:var(--text-muted)">${inactiveCount} inactive</span>
                   </div>`
                : '';

            if (records.length === 0) {
                container.innerHTML = '<div class="empty-state-sm">No record types found on this object</div>';
                return;
            }

            container.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;width:20px"></th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Name</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">API Name</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Active</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Description</th>
</tr></thead>
<tbody>
${records.map(r => `<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px"><input type="checkbox" class="ts-rt-checkbox" value="${r.Id}" style="accent-color:var(--accent-blue)"></td>
  <td style="padding:4px 8px;color:var(--text-primary);font-weight:500">${escapeHtml(r.Name)}</td>
  <td style="padding:4px 8px;color:var(--accent-cyan)">${escapeHtml(r.DeveloperName)}</td>
  <td style="padding:4px 8px"><span style="color:${r.IsActive ? 'var(--accent-green)' : 'var(--text-muted)'};font-size:10px">${r.IsActive ? 'Active' : 'Inactive'}</span></td>
  <td style="padding:4px 8px;color:var(--text-muted);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r.Description || '—')}</td>
</tr>`).join('')}
</tbody></table>`;

            container.querySelectorAll('.ts-rt-checkbox').forEach(cb => {
                cb.addEventListener('change', () => {
                    document.getElementById('btn-ts-toggle-rt').disabled =
                        container.querySelectorAll('.ts-rt-checkbox:checked').length === 0;
                });
            });

            setStatus(`Loaded ${records.length} record type(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load record types: ${err.message}`, 'error');
        }
    },

    async _toggleRecordTypes() {
        const checked = [...document.querySelectorAll('.ts-rt-checkbox:checked')];
        if (checked.length === 0) return;
        const v = this.state.apiVersion;
        let ok = 0, fail = 0;

        for (const cb of checked) {
            const row = cb.closest('tr');
            const statusCell = row?.querySelector('span');
            const currentlyActive = statusCell?.textContent?.trim() === 'Active';

            try {
                await sendMessage({
                    action: 'apiRequest',
                    path: `/services/data/${v}/sobjects/RecordType/${cb.value}`,
                    method: 'PATCH',
                    body: { IsActive: !currentlyActive }
                });
                ok++;
            } catch (_) { fail++; }
        }
        showToast(`Toggled ${ok} record type(s)${fail > 0 ? `, ${fail} failed` : ''}`, fail > 0 ? 'warning' : 'success');
        await this._loadRecordTypes();
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB: Global Picklists
    // ═══════════════════════════════════════════════

    _bindPicklists() {
        document.getElementById('btn-ts-load-picklists')?.addEventListener('click', () => this._loadPicklists());
        document.getElementById('btn-ts-clone-picklists')?.addEventListener('click', () => {
            const ids = [...document.querySelectorAll('.ts-pl-checkbox:checked')].map(c => c.value);
            const names = ids.map(id => (this.state.picklists || []).find(p => p.Id === id)?.MasterLabel || id);
            this._openCloneModal('picklists', ids, names);
        });
        document.getElementById('btn-ts-export-picklists')?.addEventListener('click', () => this._exportPicklistsJSON());
    },

    async _loadPicklists() {
        const container = document.getElementById('ts-picklist-table');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading global picklists…</div>';
        document.getElementById('btn-ts-clone-picklists').disabled = true;
        document.getElementById('btn-ts-export-picklists').disabled = true;

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, DeveloperName, MasterLabel, Description FROM GlobalValueSet ORDER BY MasterLabel`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            const picklists = result.records || [];
            this.state.picklists = picklists;

            if (picklists.length === 0) {
                container.innerHTML = '<div class="empty-state-sm">No global picklists found in this org</div>';
                return;
            }

            container.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;width:20px"><input type="checkbox" id="ts-pl-select-all" style="accent-color:var(--accent-blue)"></th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Label</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Developer Name</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Description</th>
</tr></thead>
<tbody>
${picklists.map(p => `<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px"><input type="checkbox" class="ts-pl-checkbox" value="${p.Id}" style="accent-color:var(--accent-blue)"></td>
  <td style="padding:4px 8px;color:var(--text-primary);font-weight:500">${escapeHtml(p.MasterLabel)}</td>
  <td style="padding:4px 8px;color:var(--text-muted);font-family:var(--font-mono)">${escapeHtml(p.DeveloperName)}</td>
  <td style="padding:4px 8px;color:var(--text-secondary);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.Description || '—')}</td>
</tr>`).join('')}
</tbody></table>`;

            document.getElementById('ts-pl-select-all')?.addEventListener('change', e => {
                container.querySelectorAll('.ts-pl-checkbox').forEach(cb => { cb.checked = e.target.checked; });
                this._updatePicklistButtons();
            });
            container.querySelectorAll('.ts-pl-checkbox').forEach(cb => {
                cb.addEventListener('change', () => this._updatePicklistButtons());
            });
            document.getElementById('btn-ts-export-picklists').disabled = false;
            setStatus(`Loaded ${picklists.length} global picklist(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load picklists: ${err.message}`, 'error');
        }
    },

    _updatePicklistButtons() {
        const any = document.querySelectorAll('.ts-pl-checkbox:checked').length > 0;
        document.getElementById('btn-ts-clone-picklists').disabled = !any;
    },

    async _exportPicklistsJSON() {
        if (!this.state.picklists?.length) { showToast('Load picklists first', 'error'); return; }
        const v = this.state.apiVersion;
        const detailedPicklists = [];

        for (const p of this.state.picklists) {
            try {
                const detail = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/GlobalValueSet/${p.Id}`, method: 'GET' });
                detailedPicklists.push(detail);
            } catch (_) {
                detailedPicklists.push(p);
            }
        }

        const blob = new Blob([JSON.stringify(detailedPicklists, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `global_picklists_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Exported ${detailedPicklists.length} picklist(s)`, 'success');
    },

    // ═══════════════════════════════════════════════
    // CROSS-ORG CLONE MODAL & ENGINE
    // ═══════════════════════════════════════════════

    _cloneContext: null, // { type, ids, names }

    _bindCloneModal() {
        document.getElementById('btn-ts-clone-modal-close')?.addEventListener('click', () => this._closeCloneModal());
        document.getElementById('btn-ts-clone-modal-cancel')?.addEventListener('click', () => this._closeCloneModal());
        document.getElementById('btn-ts-clone-modal-confirm')?.addEventListener('click', () => this._executeClone());
    },

    async _openCloneModal(type, ids, names) {
        if (ids.length === 0) { showToast('Select items to clone first', 'error'); return; }
        this._cloneContext = { type, ids, names };

        const modal = document.getElementById('ts-clone-modal');
        const titleEl = document.getElementById('ts-clone-modal-title');
        const itemsEl = document.getElementById('ts-clone-modal-items');
        const progressEl = document.getElementById('ts-clone-modal-progress');
        const orgSelect = document.getElementById('ts-clone-target-org');
        const confirmBtn = document.getElementById('btn-ts-clone-modal-confirm');

        const typeLabel = { flows: 'Flows', validationRules: 'Validation Rules', reports: 'Reports', dashboards: 'Dashboards', picklists: 'Global Picklists' }[type] || type;
        titleEl.textContent = `Clone ${typeLabel} to Another Org`;
        itemsEl.textContent = `${ids.length} item(s) selected: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3} more` : ''}`;
        progressEl.style.display = 'none';
        progressEl.innerHTML = '';
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Clone';

        // Load orgs
        orgSelect.innerHTML = '<option value="">Loading orgs…</option>';
        try {
            const response = await chrome.runtime.sendMessage({ action: 'getOrgs' });
            const orgs = Array.isArray(response) ? response : [];
            const activeOrg = await chrome.runtime.sendMessage({ action: 'getActiveOrg' });
            const others = orgs.filter(o => o.orgId !== activeOrg?.orgId);

            if (others.length === 0) {
                orgSelect.innerHTML = '<option value="">No other orgs connected — connect a second org first</option>';
                confirmBtn.disabled = true;
            } else {
                orgSelect.innerHTML = others.map(o =>
                    `<option value="${o.orgId}">${escapeHtml(o.userName)} (${escapeHtml(o.orgType || 'Unknown')})</option>`
                ).join('');
            }
        } catch (err) {
            orgSelect.innerHTML = `<option value="">Error loading orgs: ${escapeHtml(err.message)}</option>`;
            confirmBtn.disabled = true;
        }

        modal.style.display = 'flex';
    },

    _closeCloneModal() {
        document.getElementById('ts-clone-modal').style.display = 'none';
        this._cloneContext = null;
    },

    async _executeClone() {
        const { type, ids } = this._cloneContext || {};
        if (!ids?.length) return;

        const targetOrgId = document.getElementById('ts-clone-target-org')?.value;
        if (!targetOrgId) { showToast('Select a target org', 'error'); return; }

        const progressEl = document.getElementById('ts-clone-modal-progress');
        const confirmBtn = document.getElementById('btn-ts-clone-modal-confirm');
        progressEl.style.display = 'block';
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Cloning…';

        const v = this.state.apiVersion;
        let ok = 0, fail = 0;
        const results = [];

        for (const id of ids) {
            try {
                progressEl.innerHTML = `Cloning ${ok + fail + 1} / ${ids.length}…`;
                const result = await this._cloneOneItem(type, id, targetOrgId, v);
                results.push({ id, ok: true, detail: result });
                ok++;
            } catch (err) {
                results.push({ id, ok: false, detail: err.message });
                fail++;
            }
        }

        progressEl.innerHTML = results.map((r, i) => {
            const name = this._cloneContext?.names?.[i] || r.id;
            return `<div style="color:${r.ok ? 'var(--accent-green)' : 'var(--accent-red)'};margin:2px 0">
              ${r.ok ? '✓' : '✕'} ${escapeHtml(name)}${!r.ok ? ': ' + escapeHtml(r.detail) : ''}
            </div>`;
        }).join('');

        confirmBtn.textContent = 'Done';
        confirmBtn.disabled = false;
        confirmBtn.onclick = () => this._closeCloneModal();
        showToast(`Clone complete: ${ok} success${fail > 0 ? `, ${fail} failed` : ''}`, fail > 0 ? 'warning' : 'success');
    },

    async _cloneOneItem(type, id, targetOrgId, v) {
        // Fetch source metadata, then POST to target org
        switch (type) {
            case 'flows': {
                // Fetch flow metadata
                const src = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/FlowDefinition/${id}`, method: 'GET' });
                const meta = src.Metadata || {};
                return await sendMessage({
                    action: 'apiRequestForOrg', orgId: targetOrgId,
                    path: `/services/data/${v}/tooling/sobjects/FlowDefinition`,
                    method: 'POST',
                    body: { FullName: (src.DeveloperName || 'Clone') + '_Clone', Metadata: meta }
                });
            }
            case 'validationRules': {
                const src = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/ValidationRule/${id}`, method: 'GET' });
                const meta = src.Metadata || {};
                return await sendMessage({
                    action: 'apiRequestForOrg', orgId: targetOrgId,
                    path: `/services/data/${v}/tooling/sobjects/ValidationRule`,
                    method: 'POST',
                    body: { FullName: src.EntityDefinition?.QualifiedApiName + '.' + (src.ValidationName || 'Clone') + '_Clone', Metadata: meta }
                });
            }
            case 'reports': {
                const src = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/sobjects/Report/${id}`, method: 'GET' });
                const body = { ...src };
                delete body.Id; delete body.attributes; delete body.CreatedDate; delete body.LastModifiedDate;
                body.Name = (src.Name || 'Report') + ' - Clone';
                return await sendMessage({ action: 'apiRequestForOrg', orgId: targetOrgId, path: `/services/data/${v}/sobjects/Report`, method: 'POST', body });
            }
            case 'dashboards': {
                const src = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/sobjects/Dashboard/${id}`, method: 'GET' });
                const body = { ...src };
                delete body.Id; delete body.attributes; delete body.CreatedDate; delete body.LastModifiedDate;
                body.Title = (src.Title || 'Dashboard') + ' - Clone';
                return await sendMessage({ action: 'apiRequestForOrg', orgId: targetOrgId, path: `/services/data/${v}/sobjects/Dashboard`, method: 'POST', body });
            }
            case 'picklists': {
                const src = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/GlobalValueSet/${id}`, method: 'GET' });
                const meta = src.Metadata || {};
                return await sendMessage({
                    action: 'apiRequestForOrg', orgId: targetOrgId,
                    path: `/services/data/${v}/tooling/sobjects/GlobalValueSet`,
                    method: 'POST',
                    body: { FullName: (src.DeveloperName || 'Clone') + '_Clone', Metadata: meta }
                });
            }
            default:
                throw new Error(`Unknown clone type: ${type}`);
        }
    }
};

// ─────────────────────────────────────────────
// Event Listeners
// ─────────────────────────────────────────────
document.addEventListener('tabActivated', e => {
    if (e.detail.tab === 'tool-suite') ToolSuite.onActivate();
});

document.addEventListener('orgSwitched', () => ToolSuite.reset());

document.addEventListener('DOMContentLoaded', () => ToolSuite.init());

if (typeof window !== 'undefined') {
    window.ToolSuite = ToolSuite;
}
