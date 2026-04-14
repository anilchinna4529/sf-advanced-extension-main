/**
 * Enterprise Data Import Module
 * Supports: Insert, Update, Upsert, Delete, Hard Delete
 * APIs: Enterprise REST (Composite), Tooling API, Bulk API v2
 * Formats: CSV, Excel/TSV, JSON
 * Features: Field mapping, batch/thread control, retry, real-time status
 */

const DataLoader = {
    // ── Configuration ──────────────────────────────────────────
    apiType: 'rest',          // 'rest' | 'tooling' | 'bulk'
    action: 'insert',         // 'insert'|'update'|'upsert'|'delete'|'hardDelete'
    batchSize: 200,
    threads: 5,

    // ── Object ─────────────────────────────────────────────────
    selectedObject: null,
    allObjects: [],
    objectFields: [],         // full field metadata from describeSObject
    externalIdField: null,

    // ── Data ───────────────────────────────────────────────────
    format: 'csv',            // 'csv' | 'excel' | 'json'
    sourceMode: 'paste',      // 'paste' | 'upload'
    headers: [],              // column names from input
    rows: [],                 // array of arrays
    fieldMapping: {},         // { inputHeader: sfFieldName | '' (ignore) }

    // ── Runtime ────────────────────────────────────────────────
    isRunning: false,
    cancelRequested: false,
    lastResults: [],          // { rowNum, status, id, error }
    failedRows: [],           // rows[] that failed last run

    // ── Status ─────────────────────────────────────────────────
    counts: { queued: 0, processing: 0, succeeded: 0, failed: 0 },

    // ═══════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════

    init() {
        // API type
        document.getElementById('di-api-type').addEventListener('change', (e) => {
            this.apiType = e.target.value;
            this.syncActionOptions();
            this.syncBatchDefaults();
            this.updateRunButton();
        });

        // Action
        document.getElementById('di-action').addEventListener('change', (e) => {
            this.action = e.target.value;
            this.toggleUpsertConfig();
            this.updateRunButton();
        });

        // Batch / Threads
        document.getElementById('di-batch-size').addEventListener('change', (e) => {
            this.batchSize = Math.max(1, parseInt(e.target.value) || 200);
        });
        document.getElementById('di-threads').addEventListener('change', (e) => {
            this.threads = Math.min(10, Math.max(1, parseInt(e.target.value) || 5));
        });

        // Object search
        const objectSearch = document.getElementById('di-object-search');
        const objectDropdown = document.getElementById('di-object-dropdown');
        objectSearch.addEventListener('input', (e) => this.searchObjects(e.target.value));
        objectSearch.addEventListener('focus', () => {
            if (this.allObjects.length === 0) {
                this.loadObjects().then(() => this.searchObjects(objectSearch.value));
            } else {
                this.searchObjects(objectSearch.value);
            }
        });
        objectSearch.addEventListener('blur', () => {
            setTimeout(() => objectDropdown.classList.remove('visible'), 200);
        });

        // Format tabs
        document.querySelectorAll('.di-tab[data-format]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.di-tab[data-format]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.format = btn.dataset.format;
                this.updateFormatHint();
                this.updateFileInputAccept();
            });
        });

        // Source tabs (paste / upload)
        document.querySelectorAll('.di-src-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.di-src-tab').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.sourceMode = btn.dataset.src;
                document.getElementById('di-paste-area').style.display = this.sourceMode === 'paste' ? '' : 'none';
                document.getElementById('di-upload-area').style.display = this.sourceMode === 'upload' ? '' : 'none';
            });
        });

        // File upload
        const fileInput = document.getElementById('di-file-input');
        document.getElementById('btn-di-browse').addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => {
            if (e.target.files[0]) this.handleFile(e.target.files[0]);
        });
        const dropZone = document.getElementById('di-drop-zone');
        dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('drag-over');
            if (e.dataTransfer.files[0]) this.handleFile(e.dataTransfer.files[0]);
        });

        // Parse & Clear
        document.getElementById('btn-di-parse').addEventListener('click', () => this.parseAndPreview());
        document.getElementById('btn-di-clear').addEventListener('click', () => this.clearData());

        // Run / Cancel / Retry
        document.getElementById('btn-di-run').addEventListener('click', () => this.run());
        document.getElementById('btn-di-cancel').addEventListener('click', () => {
            this.cancelRequested = true;
            document.getElementById('btn-di-cancel').disabled = true;
            document.getElementById('btn-di-cancel').textContent = '⏳ Cancelling…';
        });
        document.getElementById('btn-di-retry').addEventListener('click', () => this.retryFailed());
        document.getElementById('btn-di-export-log').addEventListener('click', () => this.exportResultsCSV());

        // Tab / org events
        document.addEventListener('tabActivated', (e) => {
            if (e.detail.tab === 'data-loader') this.resetForNewOrg();
        });
        document.addEventListener('orgSwitched', () => this.resetForNewOrg());

        this.updateFormatHint();
    },

    // ═══════════════════════════════════════════════════════════
    // CONFIG HELPERS
    // ═══════════════════════════════════════════════════════════

    syncActionOptions() {
        const actionEl = document.getElementById('di-action');
        const current = actionEl.value;

        const allOptions = [
            { value: 'insert', label: 'Insert' },
            { value: 'update', label: 'Update' },
            { value: 'upsert', label: 'Upsert' },
            { value: 'delete', label: 'Delete' },
            { value: 'hardDelete', label: 'Hard Delete' }
        ];

        // Tooling: limited operations
        const available = this.apiType === 'tooling'
            ? allOptions.filter(o => ['insert', 'update', 'delete'].includes(o.value))
            : allOptions;

        actionEl.innerHTML = available.map(o =>
            `<option value="${o.value}" ${o.value === current ? 'selected' : ''}>${o.label}</option>`
        ).join('');

        this.action = actionEl.value;
        this.toggleUpsertConfig();
    },

    syncBatchDefaults() {
        const batchEl = document.getElementById('di-batch-size');
        const threadEl = document.getElementById('di-threads');

        if (this.apiType === 'bulk') {
            batchEl.value = 10000;
            batchEl.max = 10000;
            threadEl.value = 1;
            threadEl.disabled = true;
            this.batchSize = 10000;
            this.threads = 1;
        } else {
            batchEl.value = 200;
            batchEl.max = 200;
            threadEl.value = 5;
            threadEl.disabled = false;
            this.batchSize = 200;
            this.threads = 5;
        }
    },

    toggleUpsertConfig() {
        const show = this.action === 'upsert';
        document.getElementById('di-upsert-config').style.display = show ? '' : 'none';
    },

    updateFormatHint() {
        const hints = {
            csv: 'First row must be Salesforce field API names. Values separated by commas.',
            excel: 'Copy cells from Excel / Google Sheets (Ctrl+C) and paste. Tab-separated, first row = field API names.',
            json: 'Paste a JSON array: [{"Name":"Acme","Phone":"555"},{"Name":"Beta"}]'
        };
        document.getElementById('di-format-hint').textContent = hints[this.format] || '';
    },

    updateFileInputAccept() {
        const accepts = { csv: '.csv', excel: '.csv,.tsv,.txt', json: '.json' };
        const hintText = { csv: 'Accepts .csv files', excel: 'Accepts .csv, .tsv, .txt files', json: 'Accepts .json files' };
        document.getElementById('di-file-input').accept = accepts[this.format] || '.csv,.json';
        document.getElementById('di-file-hint').textContent = hintText[this.format] || '';
    },

    updateRunButton() {
        const labels = {
            insert: 'Insert', update: 'Update', upsert: 'Upsert',
            delete: 'Delete', hardDelete: 'Hard Delete'
        };
        const btn = document.getElementById('btn-di-run');
        btn.textContent = `🚀 Run ${labels[this.action] || this.action}`;
        btn.disabled = !(this.selectedObject && this.rows.length > 0 && !this.isRunning);
    },

    // ═══════════════════════════════════════════════════════════
    // OBJECT SELECTION
    // ═══════════════════════════════════════════════════════════

    async resetForNewOrg() {
        this.allObjects = [];
        this.selectedObject = null;
        this.objectFields = [];
        this.headers = [];
        this.rows = [];
        this.fieldMapping = {};
        this.failedRows = [];
        this.lastResults = [];
        this.isRunning = false;
        this.cancelRequested = false;

        // Reset UI
        const search = document.getElementById('di-object-search');
        if (search) search.value = '';
        document.getElementById('di-object-dropdown')?.classList.remove('visible');
        document.getElementById('di-object-info').style.display = 'none';
        document.getElementById('di-data-textarea').value = '';
        document.getElementById('di-file-input').value = '';
        document.getElementById('di-preview-section').style.display = 'none';
        document.getElementById('di-mapping-section').style.display = 'none';
        document.getElementById('di-status-section').style.display = 'none';
        document.getElementById('btn-di-retry').style.display = 'none';
        document.getElementById('btn-di-cancel').style.display = 'none';
        document.getElementById('btn-di-export-log').style.display = 'none';
        this.updateRunButton();
        await this.loadObjects();
    },

    async loadObjects() {
        try {
            const data = await sendMessage({ action: 'describeGlobal' });
            if (data?.sobjects) {
                this.allObjects = data.sobjects
                    .filter(o => o.queryable || o.createable || o.updateable || o.deletable)
                    .sort((a, b) => a.name.localeCompare(b.name));
            }
        } catch { }
    },

    searchObjects(query) {
        const dropdown = document.getElementById('di-object-dropdown');
        const q = (query || '').toLowerCase();
        const filtered = this.allObjects.filter(o =>
            o.name.toLowerCase().includes(q) || (o.label && o.label.toLowerCase().includes(q))
        ).slice(0, 25);

        if (filtered.length === 0) { dropdown.classList.remove('visible'); return; }

        dropdown.innerHTML = filtered.map(o => `
      <div class="search-dropdown-item" data-name="${o.name}">
        <span class="item-label">${o.label || o.name}</span>
        <span class="item-api">${o.name}</span>
      </div>`).join('');

        dropdown.classList.add('visible');
        dropdown.querySelectorAll('.search-dropdown-item').forEach(item => {
            item.addEventListener('mousedown', (e) => {
                e.preventDefault();
                this.selectObject(item.dataset.name);
                dropdown.classList.remove('visible');
            });
        });
    },

    async selectObject(objectName) {
        this.selectedObject = objectName;
        this.objectFields = [];
        document.getElementById('di-object-search').value = objectName;

        const infoEl = document.getElementById('di-object-info');
        infoEl.textContent = 'Loading field metadata…';
        infoEl.style.display = '';

        try {
            const data = await sendMessage({ action: 'describeSObject', sobject: objectName });
            this.objectFields = (data.fields || []).sort((a, b) => a.name.localeCompare(b.name));

            const reqCount = this.objectFields.filter(f => !f.nillable && !f.defaultedOnCreate).length;
            infoEl.textContent = `${objectName} · ${this.objectFields.length} fields · ${reqCount} required`;
            infoEl.style.display = '';

            // Populate external ID field dropdown
            const extSel = document.getElementById('di-external-id');
            const extFields = this.objectFields.filter(f => f.externalId || f.idLookup || f.name === 'Id');
            extSel.innerHTML = extFields.map(f =>
                `<option value="${f.name}">${f.name} (${f.type})</option>`
            ).join('');

            // Re-run mapping if data already loaded
            if (this.headers.length > 0) this.buildMapping();
        } catch (err) {
            infoEl.textContent = `⚠️ Could not load fields: ${err.message}`;
        }

        this.updateRunButton();
    },

    // ═══════════════════════════════════════════════════════════
    // DATA INPUT & PARSING
    // ═══════════════════════════════════════════════════════════

    handleFile(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            if (this.format === 'json' || file.name.endsWith('.json')) {
                document.getElementById('di-data-textarea').value = e.target.result;
                this.format = 'json';
            } else {
                document.getElementById('di-data-textarea').value = e.target.result;
            }
            this.parseAndPreview();
        };
        reader.readAsText(file);
    },

    parseAndPreview() {
        const raw = document.getElementById('di-data-textarea').value.trim();
        if (!raw) { this.showParseMsg('Please paste or upload some data first.', 'error'); return; }

        try {
            if (this.format === 'json') {
                this._parseJSON(raw);
            } else if (this.format === 'excel') {
                this._parseDelimited(raw, '\t');
            } else {
                // CSV — detect if it's actually tab-separated
                const firstLine = raw.split(/\r?\n/)[0];
                const delimiter = firstLine.split('\t').length > firstLine.split(',').length ? '\t' : ',';
                this._parseDelimited(raw, delimiter);
            }

            this.showPreview();
            this.buildMapping();
            this.showParseMsg(`✅ Parsed ${this.rows.length} rows × ${this.headers.length} columns`, 'ok');
        } catch (err) {
            this.showParseMsg(`❌ Parse error: ${err.message}`, 'error');
        }
    },

    _parseDelimited(text, delimiter) {
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) throw new Error('Need at least a header row + 1 data row');

        this.headers = this._splitLine(lines[0], delimiter);
        this.rows = lines.slice(1).map(l => this._splitLine(l, delimiter));
    },

    _parseJSON(text) {
        let parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) {
            if (typeof parsed === 'object' && parsed !== null) parsed = [parsed];
            else throw new Error('JSON must be an array of objects');
        }
        if (parsed.length === 0) throw new Error('JSON array is empty');

        // Extract unique headers from all objects
        const headerSet = new Set();
        parsed.forEach(row => Object.keys(row).forEach(k => headerSet.add(k)));
        this.headers = Array.from(headerSet);
        this.rows = parsed.map(obj => this.headers.map(h => {
            const val = obj[h];
            return val == null ? '' : String(val);
        }));
    },

    _splitLine(line, delimiter) {
        if (delimiter === '\t') return line.split('\t').map(c => c.trim());

        // CSV: handle quoted fields
        const result = [];
        let cur = '', inQ = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
                else inQ = !inQ;
            } else if (ch === ',' && !inQ) {
                result.push(cur.trim()); cur = '';
            } else {
                cur += ch;
            }
        }
        result.push(cur.trim());
        return result;
    },

    showParseMsg(msg, type) {
        const el = document.getElementById('di-parse-msg');
        el.textContent = msg;
        el.style.color = type === 'error' ? 'var(--accent-red)' : 'var(--accent-green)';
    },

    showPreview() {
        const section = document.getElementById('di-preview-section');
        const tableEl = document.getElementById('di-preview-table');

        document.getElementById('di-row-badge').textContent = `${this.rows.length} rows`;
        document.getElementById('di-col-badge').textContent = `${this.headers.length} cols`;

        const previewRows = this.rows.slice(0, 8);
        let html = '<table class="data-table"><thead><tr>';
        this.headers.forEach(h => { html += `<th>${escapeHtml(h)}</th>`; });
        html += '</tr></thead><tbody>';
        previewRows.forEach(row => {
            html += '<tr>';
            row.forEach(cell => { html += `<td>${escapeHtml(String(cell ?? ''))}</td>`; });
            html += '</tr>';
        });
        if (this.rows.length > 8) {
            html += `<tr><td colspan="${this.headers.length}" style="text-align:center;color:var(--text-muted)">…and ${this.rows.length - 8} more rows</td></tr>`;
        }
        html += '</tbody></table>';
        tableEl.innerHTML = html;
        section.style.display = '';
        this.updateRunButton();
    },

    clearData() {
        this.headers = [];
        this.rows = [];
        this.fieldMapping = {};
        this.failedRows = [];
        this.lastResults = [];
        document.getElementById('di-data-textarea').value = '';
        document.getElementById('di-file-input').value = '';
        document.getElementById('di-preview-section').style.display = 'none';
        document.getElementById('di-mapping-section').style.display = 'none';
        document.getElementById('di-status-section').style.display = 'none';
        document.getElementById('btn-di-retry').style.display = 'none';
        document.getElementById('btn-di-export-log').style.display = 'none';
        document.getElementById('di-parse-msg').textContent = '';
        this.updateRunButton();
    },

    // ═══════════════════════════════════════════════════════════
    // FIELD MAPPING
    // ═══════════════════════════════════════════════════════════

    buildMapping() {
        if (!this.headers.length) return;

        const sfNames = this.objectFields.map(f => f.name.toLowerCase());

        this.fieldMapping = {};
        this.headers.forEach(h => {
            // Exact case-insensitive match
            const idx = sfNames.indexOf(h.toLowerCase());
            this.fieldMapping[h] = idx >= 0 ? this.objectFields[idx].name : '';
        });

        this.renderMapping();
    },

    renderMapping() {
        const section = document.getElementById('di-mapping-section');
        const tableEl = document.getElementById('di-mapping-table');
        const warnEl = document.getElementById('di-mapping-warnings');

        if (!this.objectFields.length) {
            warnEl.innerHTML = '<div class="di-mapping-warn">Select an object first to enable field mapping.</div>';
            section.style.display = '';
            tableEl.innerHTML = '';
            return;
        }

        // Required fields check
        const required = this.objectFields.filter(f => !f.nillable && !f.defaultedOnCreate && f.createable);
        const mappedSFFields = new Set(Object.values(this.fieldMapping).filter(v => v));
        const missingRequired = required.filter(f => !mappedSFFields.has(f.name));

        warnEl.innerHTML = '';
        if (missingRequired.length > 0 && this.action === 'insert') {
            warnEl.innerHTML += `<div class="di-mapping-warn">⚠️ Required fields not mapped: ${missingRequired.map(f => f.name).join(', ')}</div>`;
        }
        const unmapped = this.headers.filter(h => !this.fieldMapping[h]);
        if (unmapped.length > 0) {
            warnEl.innerHTML += `<div class="di-mapping-warn">⚠️ Unmapped columns (will be ignored): ${unmapped.join(', ')}</div>`;
        }

        // Render mapping rows
        const fieldOptions = '<option value="">— Ignore —</option>' +
            this.objectFields.map(f =>
                `<option value="${f.name}">${f.name} (${f.type})</option>`
            ).join('');

        tableEl.innerHTML = this.headers.map(h => {
            const mapped = this.fieldMapping[h] || '';
            const statusClass = mapped ? 'ok' : 'skip';
            const statusLabel = mapped ? '✓ Mapped' : '— Skip';
            const rowClass = mapped ? 'mapped' : 'unmapped';

            return `
        <div class="di-map-row ${rowClass}" data-header="${escapeHtml(h)}">
          <span class="di-map-col-name" title="${escapeHtml(h)}">${escapeHtml(h)}</span>
          <span class="di-map-arrow">→</span>
          <select class="di-map-select ${mapped ? 'mapped' : ''}" data-col="${escapeHtml(h)}">
            ${fieldOptions.replace(`value="${mapped}"`, `value="${mapped}" selected`)}
          </select>
          <span class="di-map-status ${statusClass}">${statusLabel}</span>
        </div>`;
        }).join('');

        // Bind change events
        tableEl.querySelectorAll('.di-map-select').forEach(sel => {
            sel.addEventListener('change', (e) => {
                const col = e.target.dataset.col;
                this.fieldMapping[col] = e.target.value;
                const row = e.target.closest('.di-map-row');
                const statusEl = row.querySelector('.di-map-status');
                const isMapped = !!e.target.value;
                row.className = `di-map-row ${isMapped ? 'mapped' : 'unmapped'}`;
                e.target.className = `di-map-select ${isMapped ? 'mapped' : ''}`;
                statusEl.className = `di-map-status ${isMapped ? 'ok' : 'skip'}`;
                statusEl.textContent = isMapped ? '✓ Mapped' : '— Skip';
                this.renderMappingWarnings();
            });
        });

        section.style.display = '';
        this.updateRunButton();
    },

    renderMappingWarnings() {
        const warnEl = document.getElementById('di-mapping-warnings');
        const mappedSFFields = new Set(Object.values(this.fieldMapping).filter(v => v));
        const required = this.objectFields.filter(f => !f.nillable && !f.defaultedOnCreate && f.createable);
        const missing = required.filter(f => !mappedSFFields.has(f.name));
        const unmapped = this.headers.filter(h => !this.fieldMapping[h]);

        warnEl.innerHTML = '';
        if (missing.length > 0 && this.action === 'insert') {
            warnEl.innerHTML += `<div class="di-mapping-warn">⚠️ Required fields not mapped: ${missing.map(f => f.name).join(', ')}</div>`;
        }
        if (unmapped.length > 0) {
            warnEl.innerHTML += `<div class="di-mapping-warn">⚠️ Unmapped (ignored): ${unmapped.join(', ')}</div>`;
        }
    },

    validateBeforeRun() {
        if (!this.selectedObject) { showToast('Please select an object', 'error'); return false; }
        if (!this.rows.length) { showToast('No data to process', 'error'); return false; }

        if (this.action === 'update' || this.action === 'delete') {
            const hasId = Object.entries(this.fieldMapping).some(([, v]) => v === 'Id');
            const hasIdHeader = this.headers.some(h => h.toLowerCase() === 'id');
            if (!hasId && !hasIdHeader) {
                showToast('Update/Delete requires an "Id" column mapped to the Id field', 'error');
                return false;
            }
        }

        if (this.action === 'upsert') {
            const extField = document.getElementById('di-external-id').value;
            if (!extField) { showToast('Select an External ID field for upsert', 'error'); return false; }
            const hasExtCol = this.headers.some(h =>
                this.fieldMapping[h] === extField || h === extField
            );
            if (!hasExtCol) {
                showToast(`Column mapped to "${extField}" not found in data`, 'error');
                return false;
            }
        }

        if (this.action === 'hardDelete' && this.apiType !== 'bulk') {
            showToast('Hard Delete is only supported with Bulk API v2. Switching to Bulk API.', 'info');
            document.getElementById('di-api-type').value = 'bulk';
            this.apiType = 'bulk';
            this.syncBatchDefaults();
        }

        return true;
    },

    // ═══════════════════════════════════════════════════════════
    // RUN
    // ═══════════════════════════════════════════════════════════

    async run() {
        if (!this.validateBeforeRun()) return;
        this._startRun(this.rows, false);
    },

    async retryFailed() {
        if (!this.failedRows.length) { showToast('No failed records to retry', 'info'); return; }
        this._startRun(this.failedRows, true);
    },

    async _startRun(rowsToProcess, isRetry) {
        this.isRunning = true;
        this.cancelRequested = false;
        this.lastResults = [];
        this.failedRows = [];
        this.counts = { queued: rowsToProcess.length, processing: 0, succeeded: 0, failed: 0 };

        // Show status section
        document.getElementById('di-status-section').style.display = '';
        document.getElementById('btn-di-cancel').style.display = '';
        document.getElementById('btn-di-cancel').disabled = false;
        document.getElementById('btn-di-cancel').textContent = '⏹ Cancel Queue';
        document.getElementById('btn-di-retry').style.display = 'none';
        document.getElementById('btn-di-run').disabled = true;
        document.getElementById('btn-di-export-log').style.display = 'none';
        document.getElementById('di-results-table').innerHTML = '';
        this.updateStatusUI();

        // Fetch org info once
        let org, apiVersion;
        try {
            org = await sendMessage({ action: 'getActiveOrg' });
            const settings = await getSettings();
            apiVersion = settings.apiVersion || 'v60.0';
        } catch (err) {
            showToast(`Cannot get org info: ${err.message}`, 'error');
            this._endRun();
            return;
        }

        if (!org || org.error) {
            showToast('No connected org. Please connect first.', 'error');
            this._endRun();
            return;
        }

        try {
            if (this.apiType === 'bulk') {
                await this._runBulk(rowsToProcess, org, apiVersion);
            } else {
                await this._runBatchedREST(rowsToProcess, org, apiVersion);
            }
        } catch (err) {
            showToast(`Run failed: ${err.message}`, 'error');
        }

        this._endRun();
    },

    _endRun() {
        this.isRunning = false;
        document.getElementById('btn-di-cancel').style.display = 'none';
        document.getElementById('btn-di-retry').style.display = this.failedRows.length > 0 ? '' : 'none';
        document.getElementById('btn-di-export-log').style.display = this.lastResults.length > 0 ? '' : 'none';
        this.updateRunButton();

        const { succeeded, failed } = this.counts;
        const total = succeeded + failed;
        showToast(`Complete: ${succeeded}/${total} succeeded`, succeeded === total ? 'success' : 'error');
        setStatus(`Load complete — ${succeeded} succeeded, ${failed} failed`);
    },

    // ── REST / Tooling via Composite API ──────────────────────

    async _runBatchedREST(rows, org, apiVersion) {
        const extField = document.getElementById('di-external-id').value;
        const isTooling = this.apiType === 'tooling';
        const basePrefix = isTooling ? `/services/data/${apiVersion}/tooling` : `/services/data/${apiVersion}`;

        let processed = 0;
        const total = rows.length;

        for (let i = 0; i < total; i += this.batchSize) {
            if (this.cancelRequested) break;

            const batchRows = rows.slice(i, Math.min(i + this.batchSize, total));
            const records = batchRows.map(row => this._rowToRecord(row));

            // Dispatch in parallel thread groups
            const results = await this._dispatchBatch(records, batchRows, basePrefix, org, apiVersion, extField);

            results.forEach((r, idx) => {
                const rowNum = i + idx + 1;
                const row = batchRows[idx];
                if (r.success) {
                    this.counts.succeeded++;
                    this.lastResults.push({ rowNum, status: 'success', id: r.id, error: '' });
                } else {
                    this.counts.failed++;
                    this.failedRows.push(row);
                    this.lastResults.push({ rowNum, status: 'failed', id: '', error: r.error });
                }
                processed++;
                this.counts.queued = Math.max(0, total - processed);
            });

            this.updateStatusUI();
            this.updateProgressBar(processed, total);
            this.renderResultsTable();
        }
    },

    async _dispatchBatch(records, rawRows, basePrefix, org, apiVersion, extField) {
        // For delete, use composite sobjects delete
        if (this.action === 'delete' || this.action === 'hardDelete') {
            return this._compositeDelete(records, rawRows, basePrefix, org);
        }

        // For upsert — individual parallel requests
        if (this.action === 'upsert') {
            return this._parallelUpsert(records, rawRows, basePrefix, org, extField);
        }

        // Insert / Update — use Composite sobjects API (up to 200 at once)
        const compositeMethod = this.action === 'insert' ? 'POST' : 'PATCH';
        const compositeRecords = records.map(rec => ({
            attributes: { type: this.selectedObject },
            ...rec
        }));

        try {
            const result = await sendMessage({
                action: 'apiRequest',
                path: `${basePrefix}/composite/sobjects`,
                method: compositeMethod,
                body: { allOrNone: false, records: compositeRecords }
            });

            if (!Array.isArray(result)) {
                // Unexpected response — fall back to individual
                return this._individualRequests(records, rawRows, basePrefix, org);
            }

            return result.map(r => ({
                success: !!r.success,
                id: r.id || '',
                error: Array.isArray(r.errors) && r.errors.length
                    ? r.errors.map(e => `${e.statusCode}: ${e.message}`).join('; ')
                    : ''
            }));
        } catch (err) {
            // Composite API failed — fall back to individual requests
            return this._individualRequests(records, rawRows, basePrefix, org);
        }
    },

    async _compositeDelete(records, rawRows, basePrefix, org) {
        const ids = records.map(r => r['Id'] || r['id']).filter(Boolean);
        if (!ids.length) {
            return records.map(() => ({ success: false, error: 'Missing Id field' }));
        }

        try {
            const result = await sendMessage({
                action: 'apiRequest',
                path: `${basePrefix}/composite/sobjects?ids=${ids.join(',')}&allOrNone=false`,
                method: 'DELETE'
            });
            return (result || []).map(r => ({
                success: r.success,
                id: r.id || '',
                error: r.errors?.map(e => e.message).join('; ') || ''
            }));
        } catch (err) {
            return records.map(() => ({ success: false, error: err.message }));
        }
    },

    async _parallelUpsert(records, rawRows, basePrefix, org, extField) {
        const chunks = this._chunk(records, this.threads);
        const allResults = [];

        for (const chunk of chunks) {
            if (this.cancelRequested) {
                chunk.forEach(() => allResults.push({ success: false, error: 'Cancelled' }));
                continue;
            }
            const settled = await Promise.allSettled(chunk.map(rec => {
                const extVal = rec[extField];
                if (!extVal) return Promise.reject(new Error(`Missing ${extField} value`));
                const body = { ...rec };
                delete body[extField];
                return sendMessage({
                    action: 'apiRequest',
                    path: `${basePrefix}/sobjects/${this.selectedObject}/${extField}/${encodeURIComponent(extVal)}`,
                    method: 'PATCH',
                    body
                });
            }));

            settled.forEach(r => {
                if (r.status === 'fulfilled') {
                    allResults.push({ success: true, id: '', error: '' });
                } else {
                    allResults.push({ success: false, error: r.reason?.message || String(r.reason) });
                }
            });
        }
        return allResults;
    },

    async _individualRequests(records, rawRows, basePrefix, org) {
        const chunks = this._chunk(records, this.threads);
        const allResults = [];

        for (const chunk of chunks) {
            if (this.cancelRequested) {
                chunk.forEach(() => allResults.push({ success: false, error: 'Cancelled' }));
                continue;
            }
            const settled = await Promise.allSettled(chunk.map(rec => {
                const method = this.action === 'insert' ? 'POST' : 'PATCH';
                const path = this.action === 'insert'
                    ? `${basePrefix}/sobjects/${this.selectedObject}`
                    : `${basePrefix}/sobjects/${this.selectedObject}/${rec['Id'] || rec['id']}`;
                const body = { ...rec };
                if (this.action === 'update') { delete body['Id']; delete body['id']; }
                return sendMessage({ action: 'apiRequest', path, method, body });
            }));

            settled.forEach(r => {
                if (r.status === 'fulfilled') {
                    allResults.push({ success: true, id: r.value?.id || '', error: '' });
                } else {
                    allResults.push({ success: false, error: r.reason?.message || String(r.reason) });
                }
            });
        }
        return allResults;
    },

    // ── Bulk API v2 ───────────────────────────────────────────

    async _runBulk(rows, org, apiVersion) {
        setStatus('Creating Bulk API job…');
        const operation = this.action === 'hardDelete' ? 'hardDelete' : this.action;
        const extField = document.getElementById('di-external-id').value;

        // Build job payload
        const jobPayload = {
            object: this.selectedObject,
            operation,
            contentType: 'CSV',
            lineEnding: 'LF'
        };
        if (operation === 'upsert') jobPayload.externalIdFieldName = extField;

        // Create job
        let job;
        try {
            job = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${apiVersion}/jobs/ingest`,
                method: 'POST',
                body: jobPayload
            });
        } catch (err) {
            throw new Error(`Failed to create Bulk job: ${err.message}`);
        }

        const jobId = job.id;
        setStatus(`Bulk job created: ${jobId}. Uploading data…`);

        // Build CSV for upload
        const csvLines = [this.headers.map(h => this.fieldMapping[h] || h).join(',')];
        rows.forEach(row => {
            csvLines.push(row.map(v => {
                const s = String(v ?? '');
                return s.includes(',') || s.includes('"') || s.includes('\n')
                    ? `"${s.replace(/"/g, '""')}"` : s;
            }).join(','));
        });
        const csvBody = csvLines.join('\n');

        // Upload CSV
        try {
            await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${apiVersion}/jobs/ingest/${jobId}/batches`,
                method: 'PUT',
                rawBody: csvBody,
                contentType: 'text/csv'
            });
        } catch (err) {
            throw new Error(`Failed to upload data to Bulk job: ${err.message}`);
        }

        // Close job (start processing)
        await sendMessage({
            action: 'apiRequest',
            path: `/services/data/${apiVersion}/jobs/ingest/${jobId}`,
            method: 'PATCH',
            body: { state: 'UploadComplete' }
        });

        // Poll for completion
        setStatus('Bulk job processing…');
        let jobState = 'InProgress';
        let pollCount = 0;

        while (!['JobComplete', 'Failed', 'Aborted'].includes(jobState)) {
            if (this.cancelRequested) {
                // Abort the job
                await sendMessage({
                    action: 'apiRequest',
                    path: `/services/data/${apiVersion}/jobs/ingest/${jobId}`,
                    method: 'PATCH',
                    body: { state: 'Aborted' }
                }).catch(() => { });
                showToast('Bulk job aborted', 'info');
                return;
            }

            await new Promise(r => setTimeout(r, Math.min(2000 + pollCount * 500, 10000)));
            pollCount++;

            const status = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${apiVersion}/jobs/ingest/${jobId}`,
                method: 'GET'
            });
            jobState = status.state;

            const pct = status.numberRecordsProcessed
                ? Math.round((status.numberRecordsProcessed / rows.length) * 100)
                : 0;
            this.updateProgressBar(status.numberRecordsProcessed || 0, rows.length);
            setStatus(`Bulk job: ${jobState} — ${status.numberRecordsProcessed || 0}/${rows.length} records processed`);
        }

        // Fetch results
        const [successRes, failedRes] = await Promise.allSettled([
            sendMessage({ action: 'apiRequest', path: `/services/data/${apiVersion}/jobs/ingest/${jobId}/successfulResults`, method: 'GET' }),
            sendMessage({ action: 'apiRequest', path: `/services/data/${apiVersion}/jobs/ingest/${jobId}/failedResults`, method: 'GET' })
        ]);

        // Parse success results (CSV text response)
        if (successRes.status === 'fulfilled') {
            const successCount = typeof successRes.value === 'string'
                ? successRes.value.split('\n').length - 2  // subtract header + empty last line
                : 0;
            this.counts.succeeded = Math.max(0, successCount);
        }

        if (failedRes.status === 'fulfilled') {
            const failedText = failedRes.value;
            if (typeof failedText === 'string') {
                const failLines = failedText.split('\n').slice(1).filter(l => l.trim());
                this.counts.failed = failLines.length;
                failLines.forEach((line, idx) => {
                    const parts = line.split(',');
                    this.lastResults.push({
                        rowNum: idx + 1,
                        status: 'failed',
                        id: parts[0] || '',
                        error: parts.slice(1).join(',').replace(/"/g, '')
                    });
                });
            }
        }

        this.counts.queued = 0;
        this.counts.processing = 0;
        this.updateStatusUI();
        this.renderResultsTable();
    },

    // ═══════════════════════════════════════════════════════════
    // STATUS & RESULTS UI
    // ═══════════════════════════════════════════════════════════

    updateStatusUI() {
        document.getElementById('di-count-queued').textContent = this.counts.queued;
        document.getElementById('di-count-processing').textContent = this.counts.processing;
        document.getElementById('di-count-success').textContent = this.counts.succeeded;
        document.getElementById('di-count-failed').textContent = this.counts.failed;
    },

    updateProgressBar(done, total) {
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        document.getElementById('di-progress-fill').style.width = `${pct}%`;
        document.getElementById('di-progress-label').textContent = `${done} / ${total} records (${pct}%)`;
    },

    renderResultsTable() {
        const container = document.getElementById('di-results-table');
        const recent = this.lastResults.slice(-50); // show last 50

        container.innerHTML = recent.map(r => `
      <div class="di-result-row ${r.status}">
        <span class="di-result-row-num">#${r.rowNum}</span>
        <span class="di-result-badge ${r.status}">${r.status === 'success' ? '✓ OK' : '✗ Fail'}</span>
        <span class="di-result-detail">${r.status === 'success' ? (r.id || 'Processed') : escapeHtml(r.error || 'Unknown error')}</span>
      </div>`).join('');

        // Auto-scroll to bottom
        container.scrollTop = container.scrollHeight;
    },

    // ═══════════════════════════════════════════════════════════
    // EXPORT
    // ═══════════════════════════════════════════════════════════

    exportResultsCSV() {
        const lines = ['Row,Status,Id,Error'];
        this.lastResults.forEach(r => {
            lines.push(`${r.rowNum},${r.status},"${r.id || ''}","${(r.error || '').replace(/"/g, '""')}"`);
        });
        const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.selectedObject}_${this.action}_results_${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    },

    // ═══════════════════════════════════════════════════════════
    // UTILITIES
    // ═══════════════════════════════════════════════════════════

    _rowToRecord(row) {
        const record = {};
        this.headers.forEach((h, idx) => {
            // Use explicit mapping; if empty string, column is ignored
            const sfField = this.fieldMapping.hasOwnProperty(h)
                ? this.fieldMapping[h]
                : h; // no mapping built yet — use header as-is

            if (!sfField) return; // explicitly ignored
            if (row[idx] === undefined || row[idx] === null) return;

            const val = String(row[idx]);

            // Type coercion based on field metadata
            const fieldMeta = this.objectFields.find(f => f.name === sfField);
            if (fieldMeta) {
                const type = fieldMeta.type;
                if (val === '') return; // skip empty for typed fields
                if (type === 'boolean') {
                    record[sfField] = val.toLowerCase() === 'true' || val === '1';
                } else if (['int', 'integer', 'double', 'currency', 'percent'].includes(type)) {
                    const num = parseFloat(val.replace(/,/g, ''));
                    if (!isNaN(num)) record[sfField] = num;
                } else {
                    record[sfField] = val;
                }
            } else {
                if (val !== '') record[sfField] = val;
            }
        });
        return record;
    },

    _chunk(arr, size) {
        const chunks = [];
        for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
        return chunks;
    }
};

document.addEventListener('DOMContentLoaded', () => DataLoader.init());

if (typeof window !== 'undefined') {
    window.DataLoader = DataLoader;
}
