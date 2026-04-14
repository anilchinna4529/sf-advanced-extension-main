/**
 * Bulk Manager Module
 * Dedicated tab for bulk operations:
 *   - Bulk Fields  (create many fields on any object, delete custom fields)
 *   - Bulk Objects (create custom objects with full config form, delete)
 */

const BulkManager = {

    // ─── State ────────────────────────────────────────────────
    state: {
        activeTab: 'bulk-fields',
        apiVersion: 'v62.0',
        objectList: [],
        customFields: [],
        customObjects: [],
        activeBfMode: 'create',  // 'create' | 'delete'
        activeObjMode: 'create', // 'create' | 'delete'
    },

    // ─── Init ─────────────────────────────────────────────────
    async init() {
        try {
            const settings = await getSettings();
            if (settings?.apiVersion) this.state.apiVersion = settings.apiVersion;
        } catch (_) {}

        this._buildPanel();
        this._bindSubtabs();
        this._bindBulkFields();
        this._bindBulkObjects();
        this._bindObjectFormModal();
        this._switchTab('bulk-fields');

        document.addEventListener('tabActivated', (e) => {
            if (e.detail.tab === 'bulk-manager') this._onActivate();
        });
        document.addEventListener('orgSwitched', () => {
            this.state.objectList = [];
            this.state.customFields = [];
            this.state.customObjects = [];

            // Clear custom field list
            const cfList = document.getElementById('bm-custom-field-list');
            if (cfList) cfList.innerHTML = '<div class="empty-state-sm">Select an object and click "Load Custom Fields"</div>';
            const fieldObj = document.getElementById('bm-field-object');
            if (fieldObj) fieldObj.value = '';
            const fieldRows = document.getElementById('bm-field-rows');
            if (fieldRows) fieldRows.innerHTML = '';
            const delFieldsBtn = document.getElementById('bm-delete-fields');
            if (delFieldsBtn) delFieldsBtn.disabled = true;

            // Clear custom object list
            const coList = document.getElementById('bm-custom-object-list');
            if (coList) coList.innerHTML = '<div class="empty-state-sm">Click "Load Custom Objects" to begin</div>';
            const delObjBtn = document.getElementById('bm-delete-objects');
            if (delObjBtn) delObjBtn.disabled = true;
        });
    },

    async _onActivate() {
        try {
            const settings = await getSettings();
            if (settings?.apiVersion) this.state.apiVersion = settings.apiVersion;
        } catch (_) {}
        if (!this.state.objectList.length) await this._loadObjectList();
    },

    async _loadObjectList() {
        try {
            const resp = await sendMessage({ action: 'describeGlobal' });
            this.state.objectList = (resp?.sobjects || [])
                .sort((a, b) => a.name.localeCompare(b.name));
            this._populateObjectSelectors();
        } catch (_) {}
    },

    _populateObjectSelectors() {
        const opts = '<option value="">Select Object…</option>' +
            this.state.objectList.map(o =>
                `<option value="${escapeHtml(o.name)}">${escapeHtml(o.label)} (${escapeHtml(o.name)})</option>`
            ).join('');
        ['bm-field-object'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = opts;
        });
    },

    // ─── Panel HTML ───────────────────────────────────────────
    _buildPanel() {
        const panel = document.getElementById('panel-bulk-manager');
        if (!panel) return;

        panel.innerHTML = `
<div style="display:flex;flex-direction:column;height:100%;overflow:hidden">

  <!-- Sub-tab bar -->
  <div style="display:flex;gap:3px;padding:8px 10px 0;flex-shrink:0;border-bottom:1px solid var(--border-color)">
    <button class="btn btn-sm bm-subtab" data-bm-tab="bulk-fields">⚙ Bulk Fields</button>
    <button class="btn btn-sm bm-subtab" data-bm-tab="bulk-objects">📦 Bulk Objects</button>
  </div>

  <!-- ══════════════════════════ BULK FIELDS ══════════════════════════ -->
  <div class="bm-pane" id="bm-pane-bulk-fields" style="flex:1;display:flex;flex-direction:column;overflow:hidden">

    <!-- Toolbar -->
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color);flex-wrap:wrap">
      <select class="select-input" id="bm-field-object" style="flex:1;min-width:160px;font-size:11px">
        <option value="">Select Object…</option>
      </select>
      <button class="btn btn-sm bm-bf-mode ${'' /* active set by _switchBfMode */}" data-bfmode="create" id="bm-bf-tab-create">+ Create Fields</button>
      <button class="btn btn-sm bm-bf-mode" data-bfmode="delete" id="bm-bf-tab-delete">🗑 Delete Fields</button>
    </div>

    <!-- CREATE pane -->
    <div id="bm-bf-create" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
      <div style="padding:8px 10px;flex-shrink:0;display:flex;gap:6px;align-items:center;border-bottom:1px solid var(--border-color)">
        <button class="btn btn-sm btn-ghost" id="bm-add-field-row">+ Add Row</button>
        <button class="btn btn-sm btn-primary" id="bm-create-fields">🚀 Create All Fields</button>
        <span style="font-size:10px;color:var(--text-muted)">Each row = one field. API names auto-suggest from Label.</span>
      </div>
      <div id="bm-field-rows" style="flex:1;overflow-y:auto;padding:8px">
        <div class="empty-state-sm">Click "+ Add Row" to define fields to create</div>
      </div>
    </div>

    <!-- DELETE pane -->
    <div id="bm-bf-delete" style="flex:1;display:none;flex-direction:column;overflow:hidden">
      <div style="padding:8px 10px;flex-shrink:0;display:flex;gap:6px;align-items:center;border-bottom:1px solid var(--border-color)">
        <button class="btn btn-sm btn-primary" id="bm-load-custom-fields">Load Custom Fields</button>
        <button class="btn btn-sm btn-danger" id="bm-delete-fields" disabled>Delete Selected</button>
        <span style="font-size:10px;color:var(--accent-red)">⚠ Permanent — all data in deleted fields is lost</span>
      </div>
      <div id="bm-custom-field-list" style="flex:1;overflow-y:auto;padding:8px">
        <div class="empty-state-sm">Select an object then click "Load Custom Fields"</div>
      </div>
    </div>
  </div>

  <!-- ══════════════════════════ BULK OBJECTS ══════════════════════════ -->
  <div class="bm-pane" id="bm-pane-bulk-objects" style="flex:1;display:none;flex-direction:column;overflow:hidden">

    <!-- Toolbar -->
    <div style="display:flex;align-items:center;gap:6px;padding:8px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <button class="btn btn-sm bm-obj-mode" data-objmode="create" id="bm-obj-tab-create">+ Create Object</button>
      <button class="btn btn-sm bm-obj-mode" data-objmode="delete" id="bm-obj-tab-delete">🗑 Delete Objects</button>
    </div>

    <!-- CREATE pane -->
    <div id="bm-obj-create" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
      <div style="padding:8px 10px;flex-shrink:0;display:flex;gap:6px;align-items:center;border-bottom:1px solid var(--border-color)">
        <button class="btn btn-sm btn-primary" id="bm-open-obj-form">+ Create Custom Object</button>
        <span style="font-size:10px;color:var(--text-muted)">Opens a full configuration form for each new object.</span>
      </div>
      <div id="bm-obj-created-list" style="flex:1;overflow-y:auto;padding:8px">
        <div class="empty-state-sm">Created objects will appear here</div>
      </div>
    </div>

    <!-- DELETE pane -->
    <div id="bm-obj-delete" style="flex:1;display:none;flex-direction:column;overflow:hidden">
      <div style="padding:8px 10px;flex-shrink:0;display:flex;gap:6px;align-items:center;border-bottom:1px solid var(--border-color)">
        <button class="btn btn-sm btn-primary" id="bm-load-custom-objects">Load Custom Objects</button>
        <button class="btn btn-sm btn-danger" id="bm-delete-objects" disabled>Delete Selected</button>
        <span style="font-size:10px;color:var(--accent-red)">⚠ PERMANENT — all records in deleted objects are lost</span>
      </div>
      <div id="bm-custom-object-list" style="flex:1;overflow-y:auto;padding:8px">
        <div class="empty-state-sm">Click "Load Custom Objects" to see all custom objects</div>
      </div>
    </div>
  </div>

  <!-- ══════════════════════ CREATE OBJECT FORM MODAL ══════════════════════ -->
  <div id="bm-obj-form-overlay"
       style="display:none;position:absolute;inset:0;background:rgba(0,0,0,0.7);z-index:500;overflow-y:auto;padding:16px;box-sizing:border-box">
    <div style="background:var(--bg-secondary);border:1px solid var(--border-color);border-radius:var(--radius-lg);max-width:560px;margin:0 auto;padding:20px">

      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h4 style="font-size:14px;font-weight:600;color:var(--text-primary)">📦 Create Custom Object</h4>
        <button id="bm-close-obj-form" style="background:none;border:none;color:var(--text-muted);font-size:18px;cursor:pointer;line-height:1">×</button>
      </div>

      <!-- ── Basic Information ── -->
      <div style="margin-bottom:14px">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted);margin-bottom:10px">Basic Information</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
          <div>
            <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Object Label <span style="color:var(--accent-red)">*</span></label>
            <input type="text" id="bm-obj-label" class="text-input" placeholder="e.g. Invoice" style="width:100%;box-sizing:border-box">
          </div>
          <div>
            <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Plural Label <span style="color:var(--accent-red)">*</span></label>
            <input type="text" id="bm-obj-plural" class="text-input" placeholder="e.g. Invoices" style="width:100%;box-sizing:border-box">
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div>
            <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">API Name (Object Name) <span style="color:var(--accent-red)">*</span></label>
            <input type="text" id="bm-obj-apiname" class="text-input" placeholder="e.g. Invoice__c" style="width:100%;box-sizing:border-box">
            <p style="font-size:10px;color:var(--text-muted);margin:3px 0 0">Auto-suggested · must end with __c</p>
          </div>
          <div>
            <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Description</label>
            <textarea id="bm-obj-description" class="text-input" placeholder="Optional description…" rows="2" style="width:100%;box-sizing:border-box;resize:vertical;font-size:11px"></textarea>
          </div>
        </div>
      </div>

      <!-- ── Record Name ── -->
      <div style="margin-bottom:14px">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted);margin-bottom:10px">Record Name Configuration</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:8px">
          <div>
            <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Record Name Label <span style="color:var(--accent-red)">*</span></label>
            <input type="text" id="bm-obj-name-label" class="text-input" placeholder="e.g. Invoice Number" style="width:100%;box-sizing:border-box">
          </div>
          <div>
            <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Record Name Type</label>
            <select id="bm-obj-name-type" class="select-input" style="width:100%">
              <option value="Text">Text — users enter manually</option>
              <option value="AutoNumber">Auto Number — system generates</option>
            </select>
          </div>
        </div>
        <div id="bm-autonumber-config" style="display:none">
          <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Auto Number Format</label>
          <input type="text" id="bm-obj-autonumber-format" class="text-input" placeholder="e.g. INV-{0000}" value="INV-{0000}" style="width:200px">
          <p style="font-size:10px;color:var(--text-muted);margin:3px 0 0">{0000} = zero-padded counter starting from 1</p>
        </div>
      </div>

      <!-- ── Sharing Model ── -->
      <div style="margin-bottom:14px">
        <label style="display:block;font-size:11px;color:var(--text-secondary);margin-bottom:4px">Sharing Model</label>
        <select id="bm-obj-sharing" class="select-input" style="width:200px">
          <option value="ReadWrite">Public Read/Write</option>
          <option value="Read">Public Read Only</option>
          <option value="Private" selected>Private</option>
          <option value="ControlledByParent">Controlled by Parent</option>
        </select>
      </div>

      <!-- ── Feature Options ── -->
      <div style="margin-bottom:18px">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted);margin-bottom:10px">Access &amp; Feature Options</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">

          <label class="bm-feature-toggle" title="Include this object in Salesforce Reports and Dashboards">
            <input type="checkbox" id="bm-feat-reports" checked>
            <span class="bm-toggle-text">Allow Reports</span>
          </label>

          <label class="bm-feature-toggle" title="Enable Tasks and Events (Activities) on this object">
            <input type="checkbox" id="bm-feat-activities" checked>
            <span class="bm-toggle-text">Allow Activities</span>
          </label>

          <label class="bm-feature-toggle" title="Enable field history tracking for audit purposes. Leave unchecked by default unless required.">
            <input type="checkbox" id="bm-feat-history">
            <span class="bm-toggle-text">Track Field History</span>
          </label>

          <label class="bm-feature-toggle" title="Allow records of this object to be posted in Chatter Groups">
            <input type="checkbox" id="bm-feat-chatter" checked>
            <span class="bm-toggle-text">Allow in Chatter Groups</span>
          </label>

          <label class="bm-feature-toggle" title="Enable access to this object via Salesforce Bulk API v1 and v2">
            <input type="checkbox" id="bm-feat-bulk-api" checked>
            <span class="bm-toggle-text">Allow Bulk API Access</span>
          </label>

          <label class="bm-feature-toggle" title="Enable access to this object via Salesforce Streaming API (PushTopic, Change Data Capture)">
            <input type="checkbox" id="bm-feat-streaming" checked>
            <span class="bm-toggle-text">Allow Streaming API</span>
          </label>

          <label class="bm-feature-toggle" title="Make records of this object searchable via global search">
            <input type="checkbox" id="bm-feat-search" checked>
            <span class="bm-toggle-text">Allow Search</span>
          </label>

        </div>
      </div>

      <!-- Validation error -->
      <div id="bm-obj-form-error" style="display:none;padding:8px 10px;background:rgba(255,71,87,0.12);border:1px solid rgba(255,71,87,0.3);border-radius:var(--radius-sm);font-size:11px;color:var(--accent-red);margin-bottom:12px"></div>

      <!-- Footer -->
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button class="btn btn-ghost btn-sm" id="bm-cancel-obj-form">Cancel</button>
        <button class="btn btn-primary btn-sm" id="bm-submit-obj-form">📦 Create Object</button>
      </div>
    </div>
  </div>

</div>`;
    },

    // ─── Sub-tab switching ────────────────────────────────────
    _bindSubtabs() {
        document.querySelectorAll('.bm-subtab').forEach(btn => {
            btn.addEventListener('click', () => this._switchTab(btn.dataset.bmTab));
        });
    },

    _switchTab(name) {
        this.state.activeTab = name;
        document.querySelectorAll('.bm-subtab').forEach(b => {
            const active = b.dataset.bmTab === name;
            b.style.background = active ? 'var(--accent-blue)' : '';
            b.style.color = active ? '#fff' : '';
        });
        document.querySelectorAll('.bm-pane').forEach(p => {
            p.style.display = p.id === `bm-pane-${name}` ? 'flex' : 'none';
        });
    },

    // ═══════════════════════════════════════════════
    // BULK FIELDS
    // ═══════════════════════════════════════════════

    _bindBulkFields() {
        document.querySelectorAll('.bm-bf-mode').forEach(btn => {
            btn.addEventListener('click', () => this._switchBfMode(btn.dataset.bfmode));
        });
        document.getElementById('bm-add-field-row')?.addEventListener('click', () => this._addFieldRow());
        document.getElementById('bm-create-fields')?.addEventListener('click', () => this._createFields());
        document.getElementById('bm-load-custom-fields')?.addEventListener('click', () => this._loadCustomFields());
        document.getElementById('bm-delete-fields')?.addEventListener('click', () => this._deleteSelectedFields());
        // Auto-load object list when object selector is focused
        document.getElementById('bm-field-object')?.addEventListener('focus', () => {
            if (!this.state.objectList.length) this._loadObjectList();
        });
        this._switchBfMode('create');
    },

    _switchBfMode(mode) {
        this.state.activeBfMode = mode;
        document.querySelectorAll('.bm-bf-mode').forEach(b => {
            const active = b.dataset.bfmode === mode;
            b.style.background = active ? 'var(--accent-blue)' : '';
            b.style.color = active ? '#fff' : '';
        });
        document.getElementById('bm-bf-create').style.display = mode === 'create' ? 'flex' : 'none';
        document.getElementById('bm-bf-delete').style.display = mode === 'delete' ? 'flex' : 'none';
    },

    _addFieldRow() {
        const container = document.getElementById('bm-field-rows');
        const rowId = 'bm-fr-' + Date.now();
        if (container.querySelector('.empty-state-sm')) container.innerHTML = '';

        const div = document.createElement('div');
        div.id = rowId;
        div.style.cssText = 'display:flex;gap:5px;align-items:center;margin-bottom:6px;padding:6px 8px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-sm)';
        div.innerHTML = `
<input type="text" placeholder="Label *" class="text-input bm-fl-label" style="flex:2;font-size:11px">
<input type="text" placeholder="API Name *" class="text-input bm-fl-apiname" style="flex:2;font-size:11px">
<select class="select-input bm-fl-type" style="flex:1.2;font-size:11px">
  <option value="Text">Text</option>
  <option value="Number">Number</option>
  <option value="Date">Date</option>
  <option value="DateTime">DateTime</option>
  <option value="Checkbox">Checkbox</option>
  <option value="Picklist">Picklist</option>
  <option value="Lookup">Lookup</option>
  <option value="TextArea">Long Text</option>
  <option value="Email">Email</option>
  <option value="Phone">Phone</option>
  <option value="Url">URL</option>
  <option value="Currency">Currency</option>
  <option value="Percent">Percent</option>
</select>
<input type="number" placeholder="Len" class="text-input bm-fl-length" style="width:52px;font-size:11px" value="255">
<input type="checkbox" class="bm-fl-required" title="Required field" style="accent-color:var(--accent-blue)" title="Required">
<label style="font-size:10px;color:var(--text-muted)">Req</label>
<button class="btn btn-sm btn-ghost bm-remove-row" style="flex-shrink:0;color:var(--accent-red);padding:2px 6px">×</button>`;

        div.querySelector('.bm-fl-label').addEventListener('input', (e) => {
            const apiInput = div.querySelector('.bm-fl-apiname');
            if (!apiInput._manual) {
                const base = e.target.value.replace(/[^a-zA-Z0-9 _]/g, '').trim().replace(/\s+/g, '_');
                apiInput.value = base ? base + '__c' : '';
            }
        });
        div.querySelector('.bm-fl-apiname').addEventListener('input', function () { this._manual = true; });
        div.querySelector('.bm-remove-row').addEventListener('click', () => div.remove());
        container.appendChild(div);
    },

    async _createFields() {
        const objApiName = document.getElementById('bm-field-object')?.value;
        if (!objApiName) { showToast('Select an object first', 'error'); return; }

        const rows = [...document.querySelectorAll('#bm-field-rows > div[id^="bm-fr-"]')];
        if (!rows.length) { showToast('Add at least one field row', 'error'); return; }

        const btn = document.getElementById('bm-create-fields');
        btn.disabled = true; btn.textContent = 'Creating…';

        const v = this.state.apiVersion;
        let ok = 0, fail = 0, errors = [];

        for (const row of rows) {
            const label = row.querySelector('.bm-fl-label')?.value.trim();
            const apiName = row.querySelector('.bm-fl-apiname')?.value.trim();
            const type = row.querySelector('.bm-fl-type')?.value;
            const length = parseInt(row.querySelector('.bm-fl-length')?.value) || 255;
            const required = row.querySelector('.bm-fl-required')?.checked || false;

            if (!label || !apiName) { fail++; errors.push('Row missing label/API name'); continue; }
            if (!apiName.endsWith('__c')) { fail++; errors.push(`${apiName} must end with __c`); continue; }

            const metadata = { label, type };
            if (['Text', 'TextArea'].includes(type)) metadata.length = length;
            if (type === 'Number') { metadata.precision = length; metadata.scale = 0; }
            if (type === 'Currency') { metadata.precision = 18; metadata.scale = 2; }
            if (type === 'Percent') { metadata.precision = 18; metadata.scale = 2; }
            if (type === 'Checkbox') metadata.defaultValue = false;
            if (required) metadata.required = true;

            try {
                await sendMessage({
                    action: 'apiRequest',
                    path: `/services/data/${v}/tooling/sobjects/CustomField`,
                    method: 'POST',
                    body: { FullName: `${objApiName}.${apiName}`, Metadata: metadata }
                });
                ok++;
                row.style.borderColor = 'var(--accent-green)';
            } catch (err) {
                fail++;
                errors.push(`${apiName}: ${err.message}`);
                row.style.borderColor = 'var(--accent-red)';
            }
        }

        if (ok) showToast(`✓ Created ${ok} field(s)`, 'success');
        if (fail) {
            showToast(`${fail} field(s) failed`, 'error');
            const errDiv = document.createElement('div');
            errDiv.style.cssText = 'padding:6px 8px;background:rgba(255,71,87,0.1);border-radius:var(--radius-sm);font-size:10px;color:var(--accent-red);margin:6px 0';
            errDiv.textContent = errors.join(' | ');
            document.getElementById('bm-field-rows').appendChild(errDiv);
        }
        btn.disabled = false; btn.textContent = '🚀 Create All Fields';
        setStatus(`Fields: ${ok} created${fail ? `, ${fail} failed` : ''}`);
    },

    async _loadCustomFields() {
        const objApiName = document.getElementById('bm-field-object')?.value;
        if (!objApiName) { showToast('Select an object first', 'error'); return; }

        const container = document.getElementById('bm-custom-field-list');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading fields…</div>';

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, DeveloperName, Label, DataType FROM CustomField ` +
                `WHERE EntityDefinition.QualifiedApiName = '${objApiName}' ORDER BY DeveloperName`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            this.state.customFields = result.records || [];

            if (!this.state.customFields.length) {
                container.innerHTML = '<div class="empty-state-sm">No custom fields found on this object</div>';
                return;
            }

            container.innerHTML = `
<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;font-size:11px">
  <label style="display:flex;align-items:center;gap:4px;cursor:pointer">
    <input type="checkbox" id="bm-cf-select-all" style="accent-color:var(--accent-blue)">
    Select All (${this.state.customFields.length})
  </label>
</div>
<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;width:20px"></th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">API Name</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Label</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Type</th>
</tr></thead>
<tbody>
${this.state.customFields.map(f => `
<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px"><input type="checkbox" class="bm-cf-checkbox" value="${f.Id}" style="accent-color:var(--accent-blue)"></td>
  <td style="padding:4px 8px;color:var(--accent-cyan);font-family:var(--font-mono)">${escapeHtml(f.DeveloperName || '')}__c</td>
  <td style="padding:4px 8px;color:var(--text-primary)">${escapeHtml(f.Label || '')}</td>
  <td style="padding:4px 8px;color:var(--text-muted)">${escapeHtml(f.DataType || '')}</td>
</tr>`).join('')}
</tbody></table>`;

            document.getElementById('bm-cf-select-all')?.addEventListener('change', e => {
                container.querySelectorAll('.bm-cf-checkbox').forEach(cb => { cb.checked = e.target.checked; });
                document.getElementById('bm-delete-fields').disabled = !e.target.checked;
            });
            container.querySelectorAll('.bm-cf-checkbox').forEach(cb => {
                cb.addEventListener('change', () => {
                    document.getElementById('bm-delete-fields').disabled =
                        !container.querySelectorAll('.bm-cf-checkbox:checked').length;
                });
            });
            setStatus(`Loaded ${this.state.customFields.length} custom field(s) on ${objApiName}`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
        }
    },

    async _deleteSelectedFields() {
        const checked = [...document.querySelectorAll('.bm-cf-checkbox:checked')];
        if (!checked.length) return;
        if (!confirm(`Permanently delete ${checked.length} custom field(s)?\n\nAll data stored in these fields will be lost. This cannot be undone.`)) return;

        const v = this.state.apiVersion;
        let ok = 0, fail = 0;
        for (const cb of checked) {
            try {
                await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/CustomField/${cb.value}`, method: 'DELETE' });
                ok++;
            } catch (_) { fail++; }
        }
        showToast(`Deleted ${ok} field(s)${fail ? `, ${fail} failed` : ''}`, fail ? 'warning' : 'success');
        await this._loadCustomFields();
    },

    // ═══════════════════════════════════════════════
    // BULK OBJECTS
    // ═══════════════════════════════════════════════

    _bindBulkObjects() {
        document.querySelectorAll('.bm-obj-mode').forEach(btn => {
            btn.addEventListener('click', () => this._switchObjMode(btn.dataset.objmode));
        });
        document.getElementById('bm-open-obj-form')?.addEventListener('click', () => this._showObjectForm());
        document.getElementById('bm-load-custom-objects')?.addEventListener('click', () => this._loadCustomObjects());
        document.getElementById('bm-delete-objects')?.addEventListener('click', () => this._deleteCustomObjects());
        this._switchObjMode('create');
    },

    _switchObjMode(mode) {
        this.state.activeObjMode = mode;
        document.querySelectorAll('.bm-obj-mode').forEach(b => {
            const active = b.dataset.objmode === mode;
            b.style.background = active ? 'var(--accent-blue)' : '';
            b.style.color = active ? '#fff' : '';
        });
        document.getElementById('bm-obj-create').style.display = mode === 'create' ? 'flex' : 'none';
        document.getElementById('bm-obj-delete').style.display = mode === 'delete' ? 'flex' : 'none';
    },

    // ─── Create Object Form modal ─────────────────────────────

    _bindObjectFormModal() {
        // Auto-suggest plural label and API name from label
        document.getElementById('bm-obj-label')?.addEventListener('input', e => {
            const val = e.target.value;
            const pluralEl = document.getElementById('bm-obj-plural');
            const apiEl = document.getElementById('bm-obj-apiname');
            const nameLabelEl = document.getElementById('bm-obj-name-label');

            if (!pluralEl._manual) {
                pluralEl.value = val ? val.replace(/y$/, 'ies').replace(/([^aeiou])$/, (m, c) => c !== 's' ? m + 's' : m) : '';
                // Simple pluralisation: append 's' unless ends in y
                if (val && !val.endsWith('y')) pluralEl.value = val + 's';
                else if (val) pluralEl.value = val.slice(0, -1) + 'ies';
            }
            if (!apiEl._manual) {
                const base = val.replace(/[^a-zA-Z0-9 _]/g, '').trim().replace(/\s+/g, '_');
                apiEl.value = base ? base + '__c' : '';
            }
            if (!nameLabelEl._manual && val) {
                nameLabelEl.value = val + ' Name';
            }
        });

        document.getElementById('bm-obj-plural')?.addEventListener('input', function () { this._manual = true; });
        document.getElementById('bm-obj-apiname')?.addEventListener('input', function () { this._manual = true; });
        document.getElementById('bm-obj-name-label')?.addEventListener('input', function () { this._manual = true; });

        // Toggle auto-number config
        document.getElementById('bm-obj-name-type')?.addEventListener('change', e => {
            document.getElementById('bm-autonumber-config').style.display =
                e.target.value === 'AutoNumber' ? 'block' : 'none';
        });

        // Close / cancel
        document.getElementById('bm-close-obj-form')?.addEventListener('click', () => this._hideObjectForm());
        document.getElementById('bm-cancel-obj-form')?.addEventListener('click', () => this._hideObjectForm());

        // Close on backdrop click
        document.getElementById('bm-obj-form-overlay')?.addEventListener('click', e => {
            if (e.target.id === 'bm-obj-form-overlay') this._hideObjectForm();
        });

        // Submit
        document.getElementById('bm-submit-obj-form')?.addEventListener('click', () => this._submitCreateObject());
    },

    _showObjectForm(prefill = {}) {
        // Reset form
        ['bm-obj-label', 'bm-obj-plural', 'bm-obj-apiname', 'bm-obj-description',
         'bm-obj-name-label', 'bm-obj-autonumber-format'].forEach(id => {
            const el = document.getElementById(id);
            if (el) { el.value = prefill[id] || (id === 'bm-obj-autonumber-format' ? 'INV-{0000}' : ''); el._manual = false; }
        });
        document.getElementById('bm-obj-name-type').value = 'Text';
        document.getElementById('bm-autonumber-config').style.display = 'none';
        document.getElementById('bm-obj-sharing').value = 'Private';
        // Defaults per Salesforce best practices
        document.getElementById('bm-feat-reports').checked = true;
        document.getElementById('bm-feat-activities').checked = true;
        document.getElementById('bm-feat-history').checked = false;    // off by default
        document.getElementById('bm-feat-chatter').checked = true;
        document.getElementById('bm-feat-bulk-api').checked = true;
        document.getElementById('bm-feat-streaming').checked = true;
        document.getElementById('bm-feat-search').checked = true;
        document.getElementById('bm-obj-form-error').style.display = 'none';
        document.getElementById('bm-submit-obj-form').disabled = false;
        document.getElementById('bm-submit-obj-form').textContent = '📦 Create Object';

        document.getElementById('bm-obj-form-overlay').style.display = 'block';
        document.getElementById('bm-obj-label').focus();
    },

    _hideObjectForm() {
        document.getElementById('bm-obj-form-overlay').style.display = 'none';
    },

    _validateObjectForm() {
        const label    = document.getElementById('bm-obj-label')?.value.trim();
        const plural   = document.getElementById('bm-obj-plural')?.value.trim();
        const apiName  = document.getElementById('bm-obj-apiname')?.value.trim();
        const nameLabel = document.getElementById('bm-obj-name-label')?.value.trim();

        if (!label)       return 'Object Label is required.';
        if (!plural)      return 'Plural Label is required.';
        if (!apiName)     return 'API Name is required.';
        if (!apiName.endsWith('__c')) return 'API Name must end with __c (e.g. Invoice__c).';
        if (!/^[a-zA-Z][a-zA-Z0-9_]*__c$/.test(apiName)) return 'API Name must start with a letter and contain only letters, numbers, and underscores.';
        if (!nameLabel)   return 'Record Name Label is required.';
        return null;
    },

    async _submitCreateObject() {
        const errEl = document.getElementById('bm-obj-form-error');
        const validationError = this._validateObjectForm();
        if (validationError) {
            errEl.textContent = validationError;
            errEl.style.display = 'block';
            return;
        }
        errEl.style.display = 'none';

        const label      = document.getElementById('bm-obj-label').value.trim();
        const plural     = document.getElementById('bm-obj-plural').value.trim();
        const apiName    = document.getElementById('bm-obj-apiname').value.trim();
        const desc       = document.getElementById('bm-obj-description').value.trim();
        const nameLabel  = document.getElementById('bm-obj-name-label').value.trim();
        const nameType   = document.getElementById('bm-obj-name-type').value;
        const anFormat   = document.getElementById('bm-obj-autonumber-format').value.trim() || 'INV-{0000}';
        const sharing    = document.getElementById('bm-obj-sharing').value;

        const btn = document.getElementById('bm-submit-obj-form');
        btn.disabled = true;
        btn.textContent = 'Creating…';

        const nameField = nameType === 'AutoNumber'
            ? { label: nameLabel, type: 'AutoNumber', displayFormat: anFormat, startingNumber: 1 }
            : { label: nameLabel, type: 'Text', length: 80 };

        const metadata = {
            label,
            pluralLabel: plural,
            nameField,
            sharingModel: sharing,
            deploymentStatus: 'Deployed',
            // Feature flags — must use the exact Salesforce Metadata API field names
            allowReports:      document.getElementById('bm-feat-reports').checked,
            allowActivities:   document.getElementById('bm-feat-activities').checked,
            trackHistory:      document.getElementById('bm-feat-history').checked,
            chatterEnabled:    document.getElementById('bm-feat-chatter').checked,
            enableBulkApi:     document.getElementById('bm-feat-bulk-api').checked,
            enableStreamingApi: document.getElementById('bm-feat-streaming').checked,
            allowSearch:       document.getElementById('bm-feat-search').checked,
        };

        // Only include description if non-empty (avoid sending empty string)
        if (desc) metadata.description = desc;

        try {
            const v = this.state.apiVersion;
            await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/sobjects/CustomObject`,
                method: 'POST',
                body: { FullName: apiName, Metadata: metadata }
            });

            this._hideObjectForm();
            this._appendCreatedObject({ label, apiName, sharing, nameType, nameLabel });
            showToast(`✓ Object "${label}" (${apiName}) created successfully!`, 'success');
            setStatus(`Created object: ${apiName}`);

            // Offer "Create Another" via toast click – we just show a button in the list
        } catch (err) {
            errEl.textContent = `Creation failed: ${err.message}`;
            errEl.style.display = 'block';
            btn.disabled = false;
            btn.textContent = '📦 Create Object';
        }
    },

    _appendCreatedObject({ label, apiName, sharing, nameType, nameLabel }) {
        const container = document.getElementById('bm-obj-created-list');
        if (container.querySelector('.empty-state-sm')) container.innerHTML = '';

        const card = document.createElement('div');
        card.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 10px;background:var(--bg-card);border:1px solid var(--accent-green);border-radius:var(--radius-sm);margin-bottom:6px';
        card.innerHTML = `
<span style="color:var(--accent-green);font-size:14px">✓</span>
<div style="flex:1;min-width:0">
  <div style="font-size:12px;font-weight:600;color:var(--text-primary)">${escapeHtml(label)}</div>
  <div style="font-size:10px;color:var(--text-muted)">${escapeHtml(apiName)} · ${escapeHtml(sharing)} · Name: ${escapeHtml(nameLabel)} (${nameType})</div>
</div>
<button class="btn btn-sm btn-ghost bm-create-another" style="font-size:10px;flex-shrink:0">+ Create Another</button>`;
        card.querySelector('.bm-create-another').addEventListener('click', () => this._showObjectForm());
        container.insertBefore(card, container.firstChild);
    },

    async _loadCustomObjects() {
        const container = document.getElementById('bm-custom-object-list');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading custom objects…</div>';
        document.getElementById('bm-delete-objects').disabled = true;

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, QualifiedApiName, Label, DeveloperName FROM EntityDefinition ` +
                `WHERE IsCustomizable = true AND IsCustomSetting = false AND QualifiedApiName LIKE '%__c' ` +
                `ORDER BY QualifiedApiName LIMIT 200`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            const objects = result.records || [];
            this.state.customObjects = objects;

            if (!objects.length) {
                container.innerHTML = '<div class="empty-state-sm">No custom objects found</div>';
                return;
            }

            container.innerHTML = `
<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;font-size:11px">
  <label style="display:flex;align-items:center;gap:4px;cursor:pointer">
    <input type="checkbox" id="bm-obj-select-all" style="accent-color:var(--accent-blue)">
    Select All (${objects.length})
  </label>
</div>
<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;width:20px"></th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Label</th>
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">API Name</th>
</tr></thead>
<tbody>
${objects.map(o => `<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px"><input type="checkbox" class="bm-obj-checkbox" value="${o.Id}" data-name="${escapeHtml(o.QualifiedApiName)}" style="accent-color:var(--accent-blue)"></td>
  <td style="padding:4px 8px;color:var(--text-primary)">${escapeHtml(o.Label)}</td>
  <td style="padding:4px 8px;color:var(--text-muted);font-family:var(--font-mono)">${escapeHtml(o.QualifiedApiName)}</td>
</tr>`).join('')}
</tbody></table>`;

            document.getElementById('bm-obj-select-all')?.addEventListener('change', e => {
                container.querySelectorAll('.bm-obj-checkbox').forEach(cb => { cb.checked = e.target.checked; });
                document.getElementById('bm-delete-objects').disabled = !e.target.checked;
            });
            container.querySelectorAll('.bm-obj-checkbox').forEach(cb => {
                cb.addEventListener('change', () => {
                    document.getElementById('bm-delete-objects').disabled =
                        !container.querySelectorAll('.bm-obj-checkbox:checked').length;
                });
            });
            setStatus(`Loaded ${objects.length} custom object(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
        }
    },

    async _deleteCustomObjects() {
        const checked = [...document.querySelectorAll('.bm-obj-checkbox:checked')];
        if (!checked.length) return;
        const names = checked.map(c => c.dataset.name).join(', ');
        if (!confirm(`⚠ PERMANENTLY DELETE ${checked.length} custom object(s)?\n\n${names}\n\nAll records in these objects will be destroyed. This CANNOT be undone.`)) return;
        if (!confirm(`Second confirmation: Really delete these ${checked.length} object(s)?`)) return;

        const v = this.state.apiVersion;
        let ok = 0, fail = 0;
        for (const cb of checked) {
            try {
                await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/CustomObject/${cb.value}`, method: 'DELETE' });
                ok++;
            } catch (_) { fail++; }
        }
        showToast(`Deleted ${ok} object(s)${fail ? `, ${fail} failed` : ''}`, fail ? 'warning' : 'success');
        await this._loadCustomObjects();
    }
};

document.addEventListener('DOMContentLoaded', () => BulkManager.init());
if (typeof window !== 'undefined') window.BulkManager = BulkManager;
