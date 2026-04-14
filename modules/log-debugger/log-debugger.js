/**
 * Log Debugger Module
 * Enhanced replacement for the apex-debug module.
 * Provides: Log Viewer, Trace Flags, Debug Levels, Error Analyzer
 * Panel: #panel-apex-debug  (reuses the existing panel id)
 */

const LogDebugger = {
    // ─────────────────────────────────────────────
    // State
    // ─────────────────────────────────────────────
    state: {
        logs: [],
        tailInterval: null,
        selectedLogId: null,
        rawLogBody: '',
        apiVersion: 'v62.0',
        activeSubtab: 'log-list',
        traceFlagUsers: [],
        debugLevels: [],
        objectList: []
    },

    // ─────────────────────────────────────────────
    // Bootstrap
    // ─────────────────────────────────────────────
    async init() {
        // Resolve API version from settings
        try {
            const settings = await getSettings();
            if (settings.apiVersion) this.state.apiVersion = settings.apiVersion;
        } catch (_) { /* fallback to default */ }

        this._buildPanel();
        this._bindSubtabs();
        this._bindLogViewer();
        this._bindTraceFlags();
        this._bindDebugLevels();
        this._bindErrorAnalyzer();
        this._switchSubtab('log-list');
    },

    // ─────────────────────────────────────────────
    // Panel HTML injection
    // ─────────────────────────────────────────────
    _buildPanel() {
        const panel = document.getElementById('panel-apex-debug');
        if (!panel) return;

        panel.innerHTML = `
<div class="panel-content" style="display:flex;flex-direction:column;height:100%;overflow:hidden">

  <!-- Sub-tab bar -->
  <div style="display:flex;gap:4px;padding:10px 12px 0;flex-shrink:0;border-bottom:1px solid var(--border-color)">
    <button class="btn btn-sm ld-subtab active-subtab" data-subtab="log-list">Log Viewer</button>
    <button class="btn btn-sm ld-subtab" data-subtab="trace-flags">Trace Flags</button>
    <button class="btn btn-sm ld-subtab" data-subtab="debug-levels">Debug Levels</button>
    <button class="btn btn-sm ld-subtab" data-subtab="error-analyze">Error Analyzer</button>
  </div>

  <!-- ═══════ SUB-TAB: Log Viewer ═══════ -->
  <div class="ld-pane" id="ld-pane-log-list" style="flex:1;display:flex;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 12px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <button class="btn btn-sm btn-primary" id="btn-ld-refresh">Refresh</button>
      <button class="btn btn-sm btn-secondary" id="btn-ld-tail">Tail Logs</button>
      <select class="select-input" id="ld-filter-user" style="flex:1;max-width:140px;font-size:11px">
        <option value="">All Users</option>
      </select>
      <input type="text" class="text-input" id="ld-filter-op" placeholder="Filter operation…"
             style="flex:1;max-width:160px;font-size:11px">
    </div>

    <div style="display:flex;flex:1;overflow:hidden">
      <!-- Log list -->
      <div id="ld-log-list"
           style="width:230px;flex-shrink:0;overflow-y:auto;border-right:1px solid var(--border-color);background:var(--bg-secondary)">
        <div class="empty-state-sm">Click Refresh to load logs</div>
      </div>

      <!-- Log detail -->
      <div style="flex:1;overflow:hidden;display:flex;flex-direction:column">
        <div id="ld-log-detail-toolbar"
             style="display:none;align-items:center;gap:6px;padding:6px 10px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
          <span id="ld-log-detail-title" style="font-size:11px;color:var(--text-secondary);flex:1"></span>
          <button class="btn btn-sm btn-ghost" id="btn-ld-download">Download</button>
        </div>
        <div id="ld-log-detail"
             style="flex:1;overflow-y:auto;padding:8px;font-family:var(--font-mono);font-size:10px;line-height:1.55;background:var(--bg-primary)">
          <div class="empty-state-sm">Select a log to view details</div>
        </div>
      </div>
    </div>
  </div>

  <!-- ═══════ SUB-TAB: Trace Flags ═══════ -->
  <div class="ld-pane" id="ld-pane-trace-flags" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 12px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <span class="section-title" style="flex:1">Active Trace Flags</span>
      <button class="btn btn-sm btn-ghost" id="btn-ld-refresh-traces">Refresh</button>
    </div>
    <div id="ld-trace-table" style="flex:1;overflow-y:auto;padding:8px"></div>

    <!-- New Trace Flag form -->
    <div style="padding:10px 12px;border-top:1px solid var(--border-color);flex-shrink:0;background:var(--bg-secondary)">
      <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:8px">New Trace Flag</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:flex-end">
        <div style="flex:1;min-width:140px">
          <label style="font-size:10px;color:var(--text-muted)">User / Entity</label>
          <div style="position:relative">
            <input type="text" class="text-input" id="ld-trace-entity" placeholder="Search users…" autocomplete="off"
                   style="width:100%;font-size:11px">
            <div id="ld-trace-entity-dropdown"
                 style="display:none;position:absolute;bottom:100%;left:0;right:0;background:var(--bg-tertiary);border:1px solid var(--border-color);border-radius:var(--radius-sm);z-index:20;max-height:100px;overflow-y:auto"></div>
          </div>
          <input type="hidden" id="ld-trace-entity-id">
        </div>
        <div>
          <label style="font-size:10px;color:var(--text-muted)">Duration</label>
          <select class="select-input" id="ld-trace-duration" style="font-size:11px">
            <option value="15">15 min</option>
            <option value="30" selected>30 min</option>
            <option value="60">1 hr</option>
            <option value="240">4 hr</option>
            <option value="1440">24 hr</option>
          </select>
        </div>
        <div>
          <label style="font-size:10px;color:var(--text-muted)">Debug Level</label>
          <select class="select-input" id="ld-trace-level" style="font-size:11px">
            <option value="SFDC_DevConsole">SFDC_DevConsole</option>
            <option value="FINEST">FINEST</option>
            <option value="DEBUG">DEBUG</option>
            <option value="INFO">INFO</option>
          </select>
        </div>
        <button class="btn btn-sm btn-primary" id="btn-ld-create-trace">Create</button>
      </div>
    </div>
  </div>

  <!-- ═══════ SUB-TAB: Debug Levels ═══════ -->
  <div class="ld-pane" id="ld-pane-debug-levels" style="flex:1;display:none;flex-direction:column;overflow:hidden">
    <div style="display:flex;align-items:center;gap:6px;padding:8px 12px;flex-shrink:0;border-bottom:1px solid var(--border-color)">
      <span class="section-title" style="flex:1">Debug Levels</span>
      <button class="btn btn-sm btn-ghost" id="btn-ld-refresh-levels">Refresh</button>
      <button class="btn btn-sm btn-primary" id="btn-ld-new-level">+ New Level</button>
    </div>
    <div id="ld-levels-table" style="flex:1;overflow-y:auto;padding:8px"></div>

    <!-- New Debug Level form (hidden by default) -->
    <div id="ld-new-level-form"
         style="display:none;padding:10px 12px;border-top:1px solid var(--border-color);flex-shrink:0;background:var(--bg-secondary)">
      <div style="font-size:11px;font-weight:600;color:var(--text-secondary);margin-bottom:8px">New Debug Level</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:flex-end">
        <input type="text" class="text-input" id="ld-new-level-name" placeholder="DeveloperName" style="flex:1;min-width:120px;font-size:11px">
        <input type="text" class="text-input" id="ld-new-level-label" placeholder="Master Label" style="flex:1;min-width:120px;font-size:11px">
        <select class="select-input" id="ld-new-level-apex" style="font-size:11px" title="ApexCode">
          <option value="DEBUG" selected>ApexCode: DEBUG</option>
          <option value="FINE">FINE</option><option value="FINER">FINER</option><option value="FINEST">FINEST</option>
          <option value="INFO">INFO</option><option value="WARN">WARN</option><option value="ERROR">ERROR</option><option value="NONE">NONE</option>
        </select>
        <button class="btn btn-sm btn-primary" id="btn-ld-save-level">Save</button>
        <button class="btn btn-sm btn-ghost" id="btn-ld-cancel-level">Cancel</button>
      </div>
    </div>
  </div>

  <!-- ═══════ SUB-TAB: Error Analyzer ═══════ -->
  <div class="ld-pane" id="ld-pane-error-analyze" style="flex:1;display:none;flex-direction:column;overflow:hidden;padding:10px 12px">
    <textarea id="ld-error-input" class="text-input"
      placeholder="Paste your Apex error or stack trace here…&#10;&#10;Example:&#10;System.NullPointerException: Attempt to de-reference a null object&#10;Class.MyTriggerHandler.handleUpdate: line 87, column 1"
      style="flex:1;min-height:100px;resize:vertical;font-family:var(--font-mono);font-size:11px;margin-bottom:8px"></textarea>
    <div style="display:flex;gap:6px;margin-bottom:10px">
      <button class="btn btn-primary" id="btn-ld-analyze">Analyze Error</button>
      <button class="btn btn-ghost" id="btn-ld-clear-analysis">Clear</button>
    </div>
    <div id="ld-analysis-results" style="flex:1;overflow-y:auto"></div>
  </div>

</div>
`;
    },

    // ─────────────────────────────────────────────
    // Sub-tab switching
    // ─────────────────────────────────────────────
    _bindSubtabs() {
        document.querySelectorAll('.ld-subtab').forEach(btn => {
            btn.addEventListener('click', () => this._switchSubtab(btn.dataset.subtab));
        });
    },

    _switchSubtab(name) {
        this.state.activeSubtab = name;
        document.querySelectorAll('.ld-subtab').forEach(b => {
            b.classList.toggle('active-subtab', b.dataset.subtab === name);
            b.style.background = b.dataset.subtab === name ? 'var(--accent-blue)' : '';
            b.style.color = b.dataset.subtab === name ? '#fff' : '';
        });
        document.querySelectorAll('.ld-pane').forEach(p => {
            const show = p.id === `ld-pane-${name}`;
            p.style.display = show ? 'flex' : 'none';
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

        if (this.state.activeSubtab === 'log-list' && this.state.logs.length === 0) {
            await this.fetchLogs();
        }
    },

    reset() {
        this._stopTail();
        this.state.logs = [];
        this.state.selectedLogId = null;
        this.state.rawLogBody = '';
        const list = document.getElementById('ld-log-list');
        if (list) list.innerHTML = '<div class="empty-state-sm">Click Refresh to load logs</div>';
        const detail = document.getElementById('ld-log-detail');
        if (detail) detail.innerHTML = '<div class="empty-state-sm">Select a log to view details</div>';
        document.getElementById('ld-log-detail-toolbar').style.display = 'none';
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 1: Log Viewer
    // ═══════════════════════════════════════════════

    _bindLogViewer() {
        document.getElementById('btn-ld-refresh')?.addEventListener('click', () => this.fetchLogs());
        document.getElementById('btn-ld-tail')?.addEventListener('click', () => this._toggleTail());
        document.getElementById('btn-ld-download')?.addEventListener('click', () => this._downloadLog());
        document.getElementById('ld-filter-user')?.addEventListener('change', () => this._renderLogList());
        document.getElementById('ld-filter-op')?.addEventListener('input', () => this._renderLogList());
    },

    async fetchLogs() {
        const list = document.getElementById('ld-log-list');
        list.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading logs…</div>';

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, Application, DurationMilliseconds, Location, LogLength, LogUser.Name, ` +
                `Operation, Request, StartTime, Status FROM ApexLog ORDER BY StartTime DESC LIMIT 50`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            this.state.logs = result.records || [];
            this._populateUserFilter();
            this._renderLogList();
            setStatus(`Loaded ${this.state.logs.length} logs`);
        } catch (err) {
            list.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to fetch logs: ${err.message}`, 'error');
        }
    },

    _populateUserFilter() {
        const sel = document.getElementById('ld-filter-user');
        if (!sel) return;
        const users = [...new Set(this.state.logs.map(l => l.LogUser?.Name).filter(Boolean))];
        sel.innerHTML = '<option value="">All Users</option>' +
            users.map(u => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join('');
    },

    _renderLogList() {
        const list = document.getElementById('ld-log-list');
        if (!list) return;
        const filterUser = document.getElementById('ld-filter-user')?.value || '';
        const filterOp = (document.getElementById('ld-filter-op')?.value || '').toLowerCase();

        const filtered = this.state.logs.filter(l => {
            if (filterUser && l.LogUser?.Name !== filterUser) return false;
            if (filterOp && !(l.Operation || '').toLowerCase().includes(filterOp)) return false;
            return true;
        });

        if (filtered.length === 0) {
            list.innerHTML = '<div class="empty-state-sm">No logs match filters</div>';
            return;
        }

        list.innerHTML = filtered.map(log => {
            const sizeKb = ((log.LogLength || 0) / 1024).toFixed(1);
            const ts = log.StartTime ? new Date(log.StartTime).toLocaleString() : '';
            const isSuccess = (log.Status || '').toLowerCase() === 'success';
            const statusColor = isSuccess ? 'var(--accent-green)' : 'var(--accent-red)';
            const isSelected = log.Id === this.state.selectedLogId;
            return `
<div class="ld-log-item" data-id="${log.Id}"
     style="padding:7px 10px;border-bottom:1px solid var(--border-color);cursor:pointer;
            background:${isSelected ? 'var(--bg-hover)' : 'transparent'};transition:background 0.15s">
  <div style="display:flex;align-items:center;gap:4px;margin-bottom:3px">
    <span style="flex:1;font-size:11px;font-weight:500;color:var(--text-primary);
                 white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px"
          title="${escapeHtml(log.Operation || 'Unknown')}">${escapeHtml(log.Operation || 'Unknown')}</span>
    <span style="font-size:10px;padding:1px 5px;border-radius:3px;background:${statusColor}22;color:${statusColor}">${escapeHtml(log.Status || '?')}</span>
  </div>
  <div style="font-size:10px;color:var(--text-muted);display:flex;justify-content:space-between">
    <span>${escapeHtml(log.LogUser?.Name || 'Unknown')}</span>
    <span>${log.DurationMilliseconds || 0}ms · ${sizeKb}KB</span>
  </div>
  <div style="font-size:10px;color:var(--text-muted)">${ts}</div>
</div>`;
        }).join('');

        list.querySelectorAll('.ld-log-item').forEach(el => {
            el.addEventListener('mouseenter', () => { if (el.dataset.id !== this.state.selectedLogId) el.style.background = 'var(--bg-hover)'; });
            el.addEventListener('mouseleave', () => { if (el.dataset.id !== this.state.selectedLogId) el.style.background = ''; });
            el.addEventListener('click', () => this._loadLogBody(el.dataset.id));
        });
    },

    async _loadLogBody(logId) {
        this.state.selectedLogId = logId;
        this._renderLogList(); // re-render to highlight selection

        const detail = document.getElementById('ld-log-detail');
        const toolbar = document.getElementById('ld-log-detail-toolbar');
        detail.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading log body…</div>';
        toolbar.style.display = 'none';

        try {
            const v = this.state.apiVersion;
            const raw = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/sobjects/ApexLog/${logId}/Body`,
                method: 'GET'
            });

            // The API returns raw text (string)
            const body = typeof raw === 'string' ? raw : JSON.stringify(raw);
            this.state.rawLogBody = body;

            const log = this.state.logs.find(l => l.Id === logId);
            const sizeKb = ((log?.LogLength || body.length) / 1024).toFixed(1);
            document.getElementById('ld-log-detail-title').textContent =
                `${log?.Operation || logId}  —  ${sizeKb} KB`;
            toolbar.style.display = 'flex';

            detail.innerHTML = this._parseLogBody(body);
            this._bindCollapsibles(detail);
        } catch (err) {
            detail.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load log body: ${err.message}`, 'error');
        }
    },

    _parseLogBody(raw) {
        const lines = raw.split('\n');
        let html = '';
        let depth = 0;
        let pendingBlockLines = [];
        let inBlock = false;
        let blockHeader = '';
        const govLimitLines = [];

        const flush = () => {
            if (!inBlock) return;
            const id = 'blk-' + Math.random().toString(36).slice(2);
            html += `<div class="ld-block" style="margin:2px 0">
<div class="ld-block-header" data-target="${id}"
     style="cursor:pointer;padding:2px 6px;background:var(--bg-tertiary);border-radius:3px;
            color:var(--accent-cyan);font-size:10px;display:flex;align-items:center;gap:4px">
  <span class="ld-caret" style="display:inline-block;transform:rotate(90deg);transition:transform 0.15s">▶</span>
  <span>${escapeHtml(blockHeader)}</span>
</div>
<div id="${id}" style="padding-left:14px;border-left:2px solid var(--bg-tertiary);margin-left:6px">
${pendingBlockLines.map(l => this._renderLogLine(l)).join('')}
</div></div>`;
            pendingBlockLines = [];
            inBlock = false;
            blockHeader = '';
        };

        for (const line of lines) {
            if (!line.trim()) continue;

            if (line.includes('|CODE_UNIT_STARTED|')) {
                flush();
                depth++;
                inBlock = true;
                blockHeader = line;
                continue;
            }
            if (line.includes('|CODE_UNIT_FINISHED|')) {
                flush();
                depth = Math.max(0, depth - 1);
                continue;
            }
            if (line.includes('|LIMIT_USAGE_FOR_NS|')) {
                govLimitLines.push(line);
                continue;
            }

            if (inBlock) {
                pendingBlockLines.push(line);
            } else {
                html += this._renderLogLine(line);
            }
        }
        flush(); // flush any remaining block

        // Governor limits table
        if (govLimitLines.length > 0) {
            html = this._renderGovLimitsTable(govLimitLines) + html;
        }

        return html || `<pre style="color:var(--text-muted);font-size:10px">${escapeHtml(raw.slice(0, 10000))}</pre>`;
    },

    _renderLogLine(line) {
        let color = 'var(--text-secondary)';
        let bg = 'transparent';

        if (line.includes('|EXCEPTION_THROWN|')) {
            color = 'var(--accent-red)';
            bg = 'rgba(255,71,87,0.08)';
        } else if (line.includes('|DML_BEGIN|') || line.includes('|DML_END|')) {
            color = 'var(--accent-blue)';
            bg = 'rgba(0,112,210,0.08)';
        } else if (line.includes('|SOQL_EXECUTE_BEGIN|') || line.includes('|SOQL_EXECUTE_END|')) {
            color = 'var(--accent-cyan)';
            bg = 'rgba(0,212,255,0.07)';
        } else if (line.includes('|USER_DEBUG|')) {
            color = 'var(--accent-yellow)';
        } else if (line.includes('|FATAL_ERROR|')) {
            color = 'var(--accent-red)';
            bg = 'rgba(255,71,87,0.15)';
        }

        return `<div style="color:${color};background:${bg};padding:1px 4px;white-space:pre-wrap;word-break:break-all">${escapeHtml(line)}</div>`;
    },

    _renderGovLimitsTable(lines) {
        // Parse lines like: "timestamp|LIMIT_USAGE_FOR_NS|(default)|SOQL queries: 3 out of 100"
        const rows = [];
        for (const line of lines) {
            const parts = line.split('|');
            const detail = parts.slice(3).join('|');
            // "SOQL queries: 3 out of 100"
            const m = detail.match(/^([^:]+):\s*(\d+)\s+out of\s+(\d+)/i);
            if (m) {
                rows.push({ name: m[1].trim(), used: parseInt(m[2]), max: parseInt(m[3]) });
            }
        }
        if (rows.length === 0) return '';
        const rowsHtml = rows.map(r => {
            const pct = r.max > 0 ? Math.round((r.used / r.max) * 100) : 0;
            const barColor = pct >= 80 ? 'var(--accent-red)' : pct >= 50 ? 'var(--accent-orange)' : 'var(--accent-green)';
            return `<tr>
<td style="padding:2px 8px;color:var(--text-secondary)">${escapeHtml(r.name)}</td>
<td style="padding:2px 8px;color:var(--text-primary)">${r.used} / ${r.max}</td>
<td style="padding:2px 8px;width:80px">
  <div style="background:var(--bg-hover);border-radius:3px;height:6px;overflow:hidden">
    <div style="width:${pct}%;height:100%;background:${barColor}"></div>
  </div>
</td>
<td style="padding:2px 8px;font-size:10px;color:${barColor}">${pct}%</td>
</tr>`;
        }).join('');

        return `<div style="margin-bottom:10px;border:1px solid var(--border-color);border-radius:var(--radius-sm);overflow:hidden">
<div style="padding:5px 10px;background:var(--bg-tertiary);font-size:11px;font-weight:600;color:var(--accent-cyan)">Governor Limits</div>
<table style="width:100%;border-collapse:collapse;font-size:11px">${rowsHtml}</table>
</div>`;
    },

    _bindCollapsibles(container) {
        container.querySelectorAll('.ld-block-header').forEach(hdr => {
            hdr.addEventListener('click', () => {
                const target = document.getElementById(hdr.dataset.target);
                const caret = hdr.querySelector('.ld-caret');
                if (!target) return;
                const collapsed = target.style.display === 'none';
                target.style.display = collapsed ? '' : 'none';
                caret.style.transform = collapsed ? 'rotate(90deg)' : 'rotate(0deg)';
            });
        });
    },

    _downloadLog() {
        if (!this.state.rawLogBody) return;
        const blob = new Blob([this.state.rawLogBody], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `apex-log-${this.state.selectedLogId}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Log downloaded', 'success');
    },

    // ─── Tail ───
    _toggleTail() {
        const btn = document.getElementById('btn-ld-tail');
        if (this.state.tailInterval) {
            this._stopTail();
            if (btn) { btn.textContent = 'Tail Logs'; btn.classList.remove('btn-danger'); btn.classList.add('btn-secondary'); }
            showToast('Log tailing stopped', 'info');
        } else {
            this._startTail();
            if (btn) { btn.textContent = 'Stop Tail'; btn.classList.remove('btn-secondary'); btn.classList.add('btn-danger'); }
            showToast('Tailing logs every 3s…', 'info');
        }
    },

    _startTail() {
        this.state.tailInterval = setInterval(() => this._tailPoll(), 3000);
    },

    _stopTail() {
        if (this.state.tailInterval) {
            clearInterval(this.state.tailInterval);
            this.state.tailInterval = null;
        }
    },

    async _tailPoll() {
        try {
            const v = this.state.apiVersion;
            const newestTs = this.state.logs.length > 0 ? this.state.logs[0].StartTime : null;
            let q = `SELECT Id, Application, DurationMilliseconds, Location, LogLength, LogUser.Name, ` +
                `Operation, Request, StartTime, Status FROM ApexLog`;
            if (newestTs) q += ` WHERE StartTime > ${newestTs}`;
            q += ` ORDER BY StartTime DESC LIMIT 10`;

            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${encodeURIComponent(q)}`, method: 'GET' });
            const newLogs = result.records || [];
            if (newLogs.length > 0) {
                this.state.logs = [...newLogs, ...this.state.logs].slice(0, 50);
                this._populateUserFilter();
                this._renderLogList();
                showToast(`${newLogs.length} new log(s)`, 'info');
            }
        } catch (_) { /* silent in tail mode */ }
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 2: Trace Flags
    // ═══════════════════════════════════════════════

    _bindTraceFlags() {
        document.getElementById('btn-ld-refresh-traces')?.addEventListener('click', () => this._loadTraceFlags());
        document.getElementById('btn-ld-create-trace')?.addEventListener('click', () => this._createTraceFlag());

        const entityInput = document.getElementById('ld-trace-entity');
        entityInput?.addEventListener('input', () => this._searchTraceEntity(entityInput.value));
        entityInput?.addEventListener('blur', () => setTimeout(() => {
            const dd = document.getElementById('ld-trace-entity-dropdown');
            if (dd) dd.style.display = 'none';
        }, 200));
    },

    async _loadTraceFlags() {
        const container = document.getElementById('ld-trace-table');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading trace flags…</div>';

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, DebugLevelId, DebugLevel.DeveloperName, ExpirationDate, LogType, ` +
                `TracedEntityId, TracedEntity.Name FROM TraceFlag ORDER BY ExpirationDate DESC`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            const flags = result.records || [];

            if (flags.length === 0) {
                container.innerHTML = '<div class="empty-state-sm">No trace flags found</div>';
                return;
            }

            container.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:11px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:5px 8px;text-align:left;color:var(--text-muted)">Entity</th>
  <th style="padding:5px 8px;text-align:left;color:var(--text-muted)">Log Type</th>
  <th style="padding:5px 8px;text-align:left;color:var(--text-muted)">Debug Level</th>
  <th style="padding:5px 8px;text-align:left;color:var(--text-muted)">Expiration</th>
  <th style="padding:5px 8px;text-align:left;color:var(--text-muted)">Actions</th>
</tr></thead>
<tbody>
${flags.map(f => {
    const exp = f.ExpirationDate ? new Date(f.ExpirationDate) : null;
    const expired = exp && exp < new Date();
    const expColor = expired ? 'var(--accent-red)' : 'var(--accent-green)';
    const expStr = exp ? exp.toLocaleString() : 'N/A';
    return `<tr style="border-bottom:1px solid var(--border-color)">
  <td style="padding:5px 8px;color:var(--text-primary)">${escapeHtml(f.TracedEntity?.Name || f.TracedEntityId || 'Unknown')}</td>
  <td style="padding:5px 8px;color:var(--text-secondary)">${escapeHtml(f.LogType || '')}</td>
  <td style="padding:5px 8px;color:var(--accent-cyan)">${escapeHtml(f.DebugLevel?.DeveloperName || f.DebugLevelId || '')}</td>
  <td style="padding:5px 8px;color:${expColor}">${expStr}</td>
  <td style="padding:5px 8px">
    <button class="btn btn-sm btn-ghost" data-extend="${f.Id}" style="margin-right:4px" title="Extend +1hr">+1h</button>
    <button class="btn btn-sm btn-danger" data-delete-trace="${f.Id}" title="Delete">×</button>
  </td>
</tr>`;
}).join('')}
</tbody></table>`;

            container.querySelectorAll('[data-delete-trace]').forEach(btn => {
                btn.addEventListener('click', () => this._deleteTraceFlag(btn.dataset.deleteTrace));
            });
            container.querySelectorAll('[data-extend]').forEach(btn => {
                btn.addEventListener('click', () => this._extendTraceFlag(btn.dataset.extend));
            });

            setStatus(`Loaded ${flags.length} trace flag(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load trace flags: ${err.message}`, 'error');
        }
    },

    async _searchTraceEntity(q) {
        const dd = document.getElementById('ld-trace-entity-dropdown');
        if (!q || q.length < 2) { dd.style.display = 'none'; return; }

        try {
            const v = this.state.apiVersion;
            const query = encodeURIComponent(`SELECT Id, Name FROM User WHERE Name LIKE '%${q}%' LIMIT 10`);
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${query}`, method: 'GET' });
            const users = result.records || [];

            if (users.length === 0) { dd.style.display = 'none'; return; }

            dd.innerHTML = users.map(u =>
                `<div class="ld-entity-option" data-id="${u.Id}" data-name="${escapeHtml(u.Name)}"
                      style="padding:5px 8px;cursor:pointer;font-size:11px;color:var(--text-primary)">${escapeHtml(u.Name)}</div>`
            ).join('');
            dd.style.display = 'block';

            dd.querySelectorAll('.ld-entity-option').forEach(opt => {
                opt.addEventListener('mousedown', () => {
                    document.getElementById('ld-trace-entity').value = opt.dataset.name;
                    document.getElementById('ld-trace-entity-id').value = opt.dataset.id;
                    dd.style.display = 'none';
                });
            });
        } catch (_) { dd.style.display = 'none'; }
    },

    async _createTraceFlag() {
        const entityId = document.getElementById('ld-trace-entity-id').value;
        const entityName = document.getElementById('ld-trace-entity').value;
        const durationMins = parseInt(document.getElementById('ld-trace-duration').value) || 30;
        const levelName = document.getElementById('ld-trace-level').value;

        if (!entityId) {
            showToast('Please search for and select a user entity first', 'error');
            return;
        }

        const btn = document.getElementById('btn-ld-create-trace');
        btn.disabled = true;
        btn.textContent = 'Creating…';

        try {
            const v = this.state.apiVersion;

            // 1. Find or create DebugLevel
            let debugLevelId;
            const existing = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/query?q=${encodeURIComponent(`SELECT Id FROM DebugLevel WHERE DeveloperName = '${levelName}' LIMIT 1`)}`,
                method: 'GET'
            });

            if (existing.records && existing.records.length > 0) {
                debugLevelId = existing.records[0].Id;
            } else {
                // Create a new debug level
                const levelDefaults = {
                    SFDC_DevConsole: { ApexCode: 'FINEST', ApexProfiling: 'FINEST', Callout: 'INFO', Database: 'FINEST', System: 'DEBUG', Validation: 'INFO', Visualforce: 'FINER', Workflow: 'FINER' },
                    FINEST: { ApexCode: 'FINEST', ApexProfiling: 'FINEST', Callout: 'FINEST', Database: 'FINEST', System: 'FINEST', Validation: 'INFO', Visualforce: 'FINER', Workflow: 'FINEST' },
                    DEBUG: { ApexCode: 'DEBUG', ApexProfiling: 'DEBUG', Callout: 'INFO', Database: 'INFO', System: 'DEBUG', Validation: 'INFO', Visualforce: 'INFO', Workflow: 'INFO' },
                    INFO: { ApexCode: 'INFO', ApexProfiling: 'INFO', Callout: 'INFO', Database: 'INFO', System: 'INFO', Validation: 'INFO', Visualforce: 'INFO', Workflow: 'INFO' }
                };
                const cfg = levelDefaults[levelName] || levelDefaults.DEBUG;
                const newLevel = await sendMessage({
                    action: 'apiRequest',
                    path: `/services/data/${v}/tooling/sobjects/DebugLevel`,
                    method: 'POST',
                    body: { DeveloperName: levelName, MasterLabel: levelName, ...cfg }
                });
                debugLevelId = newLevel.id;
            }

            // 2. Create TraceFlag
            const expDate = new Date(Date.now() + durationMins * 60 * 1000).toISOString();
            await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/sobjects/TraceFlag`,
                method: 'POST',
                body: {
                    DebugLevelId: debugLevelId,
                    ExpirationDate: expDate,
                    LogType: 'USER_DEBUG',
                    TracedEntityId: entityId
                }
            });

            showToast(`Trace flag created for ${entityName} (${durationMins}min)`, 'success');
            document.getElementById('ld-trace-entity').value = '';
            document.getElementById('ld-trace-entity-id').value = '';
            await this._loadTraceFlags();
        } catch (err) {
            showToast(`Failed to create trace flag: ${err.message}`, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Create';
        }
    },

    async _deleteTraceFlag(id) {
        if (!confirm('Delete this trace flag?')) return;
        try {
            const v = this.state.apiVersion;
            await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/TraceFlag/${id}`, method: 'DELETE' });
            showToast('Trace flag deleted', 'success');
            await this._loadTraceFlags();
        } catch (err) {
            showToast(`Failed to delete trace flag: ${err.message}`, 'error');
        }
    },

    async _extendTraceFlag(id) {
        try {
            const v = this.state.apiVersion;
            const newExp = new Date(Date.now() + 60 * 60 * 1000).toISOString();
            await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/sobjects/TraceFlag/${id}`,
                method: 'PATCH',
                body: { ExpirationDate: newExp }
            });
            showToast('Extended trace flag by 1 hour', 'success');
            await this._loadTraceFlags();
        } catch (err) {
            showToast(`Failed to extend trace flag: ${err.message}`, 'error');
        }
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 3: Debug Levels
    // ═══════════════════════════════════════════════

    _bindDebugLevels() {
        document.getElementById('btn-ld-refresh-levels')?.addEventListener('click', () => this._loadDebugLevels());
        document.getElementById('btn-ld-new-level')?.addEventListener('click', () => {
            document.getElementById('ld-new-level-form').style.display = 'flex';
        });
        document.getElementById('btn-ld-cancel-level')?.addEventListener('click', () => {
            document.getElementById('ld-new-level-form').style.display = 'none';
        });
        document.getElementById('btn-ld-save-level')?.addEventListener('click', () => this._createDebugLevel());
    },

    async _loadDebugLevels() {
        const container = document.getElementById('ld-levels-table');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading debug levels…</div>';

        try {
            const v = this.state.apiVersion;
            const q = encodeURIComponent(
                `SELECT Id, DeveloperName, MasterLabel, ApexCode, ApexProfiling, Callout, Database, ` +
                `System, Validation, Visualforce, Wave, Nba FROM DebugLevel ORDER BY MasterLabel`
            );
            const result = await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/query?q=${q}`, method: 'GET' });
            const levels = result.records || [];
            this.state.debugLevels = levels;

            if (levels.length === 0) {
                container.innerHTML = '<div class="empty-state-sm">No debug levels found</div>';
                return;
            }

            const LEVEL_OPTIONS = ['NONE', 'ERROR', 'WARN', 'INFO', 'DEBUG', 'FINE', 'FINER', 'FINEST'];
            const CATEGORIES = ['ApexCode', 'ApexProfiling', 'Callout', 'Database', 'System', 'Validation', 'Visualforce'];

            const opts = LEVEL_OPTIONS.map(l => `<option value="${l}">${l}</option>`).join('');

            container.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:10px">
<thead><tr style="background:var(--bg-tertiary)">
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Name</th>
  ${CATEGORIES.map(c => `<th style="padding:4px 6px;text-align:center;color:var(--text-muted)">${c.replace('Apex', 'Apex ')}</th>`).join('')}
  <th style="padding:4px 8px;text-align:left;color:var(--text-muted)">Actions</th>
</tr></thead>
<tbody>
${levels.map(lvl => `
<tr data-level-id="${lvl.Id}" style="border-bottom:1px solid var(--border-color)">
  <td style="padding:4px 8px;color:var(--text-primary);font-weight:500">${escapeHtml(lvl.MasterLabel || lvl.DeveloperName)}</td>
  ${CATEGORIES.map(cat => `
  <td style="padding:2px 4px;text-align:center">
    <select class="ld-level-cell" data-level-id="${lvl.Id}" data-cat="${cat}"
            style="font-size:10px;background:var(--bg-input);border:1px solid var(--border-color);color:var(--text-primary);border-radius:3px;padding:1px">
      ${LEVEL_OPTIONS.map(o => `<option value="${o}" ${(lvl[cat] || 'NONE') === o ? 'selected' : ''}>${o}</option>`).join('')}
    </select>
  </td>`).join('')}
  <td style="padding:4px 8px">
    <button class="btn btn-sm btn-ghost" data-save-level="${lvl.Id}" style="margin-right:4px">Save</button>
    <button class="btn btn-sm btn-danger" data-delete-level="${lvl.Id}">Del</button>
  </td>
</tr>`).join('')}
</tbody></table>`;

            container.querySelectorAll('[data-save-level]').forEach(btn => {
                btn.addEventListener('click', () => this._saveDebugLevel(btn.dataset.saveLevel));
            });
            container.querySelectorAll('[data-delete-level]').forEach(btn => {
                btn.addEventListener('click', () => this._deleteDebugLevel(btn.dataset.deleteLevel));
            });

            setStatus(`Loaded ${levels.length} debug level(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">${escapeHtml(err.message)}</div>`;
            showToast(`Failed to load debug levels: ${err.message}`, 'error');
        }
    },

    async _saveDebugLevel(id) {
        const CATEGORIES = ['ApexCode', 'ApexProfiling', 'Callout', 'Database', 'System', 'Validation', 'Visualforce'];
        const body = {};
        document.querySelectorAll(`.ld-level-cell[data-level-id="${id}"]`).forEach(sel => {
            body[sel.dataset.cat] = sel.value;
        });

        try {
            const v = this.state.apiVersion;
            await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/sobjects/DebugLevel/${id}`,
                method: 'PATCH',
                body
            });
            showToast('Debug level saved', 'success');
        } catch (err) {
            showToast(`Failed to save: ${err.message}`, 'error');
        }
    },

    async _deleteDebugLevel(id) {
        const lvl = this.state.debugLevels.find(l => l.Id === id);
        if (!confirm(`Delete debug level "${lvl?.MasterLabel || id}"? This cannot be undone.`)) return;
        try {
            const v = this.state.apiVersion;
            await sendMessage({ action: 'apiRequest', path: `/services/data/${v}/tooling/sobjects/DebugLevel/${id}`, method: 'DELETE' });
            showToast('Debug level deleted', 'success');
            await this._loadDebugLevels();
        } catch (err) {
            showToast(`Failed to delete: ${err.message}`, 'error');
        }
    },

    async _createDebugLevel() {
        const name = document.getElementById('ld-new-level-name').value.trim();
        const label = document.getElementById('ld-new-level-label').value.trim();
        const apexCode = document.getElementById('ld-new-level-apex').value;

        if (!name || !label) {
            showToast('DeveloperName and MasterLabel are required', 'error');
            return;
        }
        if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)) {
            showToast('DeveloperName must be alphanumeric (start with letter)', 'error');
            return;
        }

        const btn = document.getElementById('btn-ld-save-level');
        btn.disabled = true;
        btn.textContent = 'Saving…';
        try {
            const v = this.state.apiVersion;
            await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/sobjects/DebugLevel`,
                method: 'POST',
                body: {
                    DeveloperName: name,
                    MasterLabel: label,
                    ApexCode: apexCode,
                    ApexProfiling: 'INFO',
                    Callout: 'INFO',
                    Database: 'INFO',
                    System: 'DEBUG',
                    Validation: 'INFO',
                    Visualforce: 'INFO'
                }
            });
            showToast(`Debug level "${label}" created`, 'success');
            document.getElementById('ld-new-level-form').style.display = 'none';
            document.getElementById('ld-new-level-name').value = '';
            document.getElementById('ld-new-level-label').value = '';
            await this._loadDebugLevels();
        } catch (err) {
            showToast(`Failed to create: ${err.message}`, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Save';
        }
    },

    // ═══════════════════════════════════════════════
    // SUB-TAB 4: Error Analyzer
    // ═══════════════════════════════════════════════

    _bindErrorAnalyzer() {
        document.getElementById('btn-ld-analyze')?.addEventListener('click', () => this._analyzeError());
        document.getElementById('btn-ld-clear-analysis')?.addEventListener('click', () => {
            document.getElementById('ld-error-input').value = '';
            document.getElementById('ld-analysis-results').innerHTML = '';
        });
        document.getElementById('ld-error-input')?.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') this._analyzeError();
        });
    },

    async _analyzeError() {
        const input = document.getElementById('ld-error-input');
        const errorText = input.value.trim();
        const results = document.getElementById('ld-analysis-results');

        if (!errorText) {
            showToast('Please paste an Apex error to analyze', 'error');
            return;
        }

        // Try OpenAI first
        try {
            const settings = await getSettings();
            if (settings.openaiApiKey) {
                results.innerHTML = '<div class="loading-state"><div class="spinner"></div>Analyzing with AI…</div>';
                const response = await fetch('https://api.openai.com/v1/chat/completions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.openaiApiKey}` },
                    body: JSON.stringify({
                        model: 'gpt-4o-mini',
                        messages: [
                            {
                                role: 'system',
                                content: `You are a Salesforce Apex debugging expert. Analyze the following Apex error or stack trace.
Provide:
1. **Error Type**: Identify the exception type
2. **Root Cause**: Explain the likely cause concisely
3. **Fix Suggestions**: 2-3 actionable fixes with short code examples in backticks
4. **Prevention**: How to prevent this in future code
Be specific to Salesforce/Apex. Keep it concise.`
                            },
                            { role: 'user', content: errorText }
                        ],
                        temperature: 0.4,
                        max_tokens: 900
                    })
                });
                if (response.ok) {
                    const data = await response.json();
                    const analysis = data.choices[0]?.message?.content || '';
                    this._renderAIAnalysis(analysis, results);
                    return;
                }
            }
        } catch (_) { /* fall through to pattern matching */ }

        this._patternAnalysis(errorText, results);
    },

    _renderAIAnalysis(analysis, container) {
        let html = escapeHtml(analysis);
        html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) =>
            `<pre style="background:var(--bg-primary);padding:8px;border-radius:5px;font-family:var(--font-mono);font-size:10px;color:var(--accent-cyan);margin:6px 0;overflow-x:auto">${code.trim()}</pre>`
        );
        html = html.replace(/`([^`]+)`/g, '<code style="background:var(--bg-primary);padding:1px 4px;border-radius:3px;font-size:10px;color:var(--accent-cyan)">$1</code>');
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong style="color:var(--text-primary)">$1</strong>');
        html = html.replace(/\n/g, '<br>');
        container.innerHTML = `
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:12px;margin-bottom:8px">
  <div style="font-size:11px;font-weight:600;color:var(--accent-purple);margin-bottom:8px">AI Analysis</div>
  <div style="line-height:1.7;color:var(--text-secondary);font-size:11px">${html}</div>
</div>`;
    },

    _patternAnalysis(errorText, container) {
        const patterns = [
            {
                regex: /System\.NullPointerException/i,
                type: 'NullPointerException',
                cause: 'A variable or object reference was null when a value was expected.',
                fixes: ['Add null checks: if (obj != null) { ... }', 'Use safe navigation: obj?.field', 'Initialize variables at declaration time']
            },
            {
                regex: /Too many SOQL queries/i,
                type: 'Governor Limit — Too Many SOQL Queries',
                cause: 'More than 100 SOQL queries executed in a single Apex transaction.',
                fixes: ['Move SOQL queries outside of loops', 'Cache results in Maps/Lists before iterating', 'Use relationship queries to batch field access']
            },
            {
                regex: /Too many DML statements/i,
                type: 'Governor Limit — Too Many DML Statements',
                cause: 'More than 150 DML operations in one transaction.',
                fixes: ['Collect records into Lists, then do a single DML', 'Move DML outside loops', 'Use Database.insert(records, false) for partial success']
            },
            {
                regex: /REQUIRED_FIELD_MISSING/i,
                type: 'DML Exception — Required Field Missing',
                cause: 'A required field is not populated on the record being inserted/updated.',
                fixes: ['Identify required fields from the object describe', 'Populate all required fields before DML', 'Check active validation rules that enforce conditional requirements']
            },
            {
                regex: /DUPLICATE_VALUE/i,
                type: 'DML Exception — Duplicate Value',
                cause: 'A record with the same unique field value already exists.',
                fixes: ['Query first, then upsert instead of insert', 'Add try/catch around DML to handle gracefully', 'Use Database.insert with allOrNone=false and check errors']
            },
            {
                regex: /List has no rows/i,
                type: 'QueryException — No Rows Returned',
                cause: 'A SOQL query assigned to a single sObject returned 0 records.',
                fixes: ['Use List<SObject> instead of a single sObject variable', 'Guard with: if (!result.isEmpty())', 'Verify query filters with Execute Anonymous before deploying']
            },
            {
                regex: /FIELD_INTEGRITY_EXCEPTION/i,
                type: 'Field Integrity Exception',
                cause: 'A field value violates referential integrity (e.g., invalid lookup ID, wrong picklist value for record type).',
                fixes: ['Ensure lookup IDs reference records that exist in the org', 'Validate picklist values against the record type assignments', 'Use Schema.getGlobalDescribe to validate values at runtime']
            },
            {
                regex: /INVALID_CROSS_REFERENCE_KEY/i,
                type: 'Invalid Cross-Reference Key',
                cause: 'The record ID supplied in a lookup field does not exist or belongs to the wrong object type.',
                fixes: ['Verify the target record still exists before setting the relationship', 'Check that the ID prefix matches the expected object type', 'Use a SOQL query to confirm the reference before DML']
            },
            {
                regex: /STRING_TOO_LONG/i,
                type: 'String Too Long',
                cause: 'A text value exceeds the maximum length defined on the field.',
                fixes: ['Truncate the string before assignment: value.abbreviate(255)', 'Increase the field length in Setup if possible', 'Validate input length in the UI before it reaches Apex']
            },
            {
                regex: /SELF_REFERENCE_FROM_TRIGGER/i,
                type: 'Self Reference From Trigger',
                cause: 'A trigger attempted a DML operation on the same object that fired it, creating a circular reference.',
                fixes: ['Use a static boolean flag to prevent recursive trigger execution', 'Avoid querying and updating the triggering object inside the same trigger', 'Refactor logic to a queueable job if cross-transaction updates are needed']
            },
            {
                regex: /LimitException.*CPU/i,
                type: 'Governor Limit — CPU Timeout',
                cause: 'Apex code consumed more than 10,000ms of CPU time in a synchronous transaction.',
                fixes: ['Optimize loops — avoid nested SOQL/DML inside them', 'Move heavy processing to @future or Queueable Apex', 'Profile with the Log Viewer to identify hot spots']
            },
            {
                regex: /Too many heap/i,
                type: 'Governor Limit — Heap Size',
                cause: 'The transaction exceeded the 6 MB (sync) or 12 MB (async) heap limit.',
                fixes: ['Avoid storing large query results in memory; process in chunks', 'Use Database.QueryLocator in Batch Apex for large data volumes', 'Clear collections (list.clear()) when no longer needed']
            }
        ];

        let matched = false;
        for (const p of patterns) {
            if (p.regex.test(errorText)) {
                matched = true;
                container.innerHTML = `
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:10px 12px;margin-bottom:8px">
  <div style="font-size:11px;font-weight:600;color:var(--accent-red);margin-bottom:4px">${escapeHtml(p.type)}</div>
  <div style="font-size:11px;color:var(--text-secondary)"><strong>Cause:</strong> ${escapeHtml(p.cause)}</div>
</div>
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:10px 12px">
  <div style="font-size:11px;font-weight:600;color:var(--accent-green);margin-bottom:6px">Suggested Fixes</div>
  <ul style="padding-left:16px;margin:0">
    ${p.fixes.map(f => `<li style="margin:4px 0;color:var(--text-secondary);font-size:11px">${escapeHtml(f)}</li>`).join('')}
  </ul>
  <div style="margin-top:8px;font-size:10px;color:var(--text-muted)">Add an OpenAI key in Settings for deeper AI analysis.</div>
</div>`;
                break;
            }
        }

        if (!matched) {
            const lineMatch = errorText.match(/line (\d+)/i);
            const classMatch = errorText.match(/Class\.(\w+)/);
            container.innerHTML = `
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:10px 12px;margin-bottom:8px">
  <div style="font-size:11px;font-weight:600;color:var(--accent-yellow);margin-bottom:4px">Error Analysis</div>
  ${classMatch ? `<div style="font-size:11px;color:var(--text-secondary)"><strong>Class:</strong> ${escapeHtml(classMatch[1])}</div>` : ''}
  ${lineMatch ? `<div style="font-size:11px;color:var(--text-secondary)"><strong>Line:</strong> ${escapeHtml(lineMatch[1])}</div>` : ''}
  <div style="font-size:11px;color:var(--text-muted);margin-top:6px">No known pattern matched. Add an OpenAI key for AI-powered analysis.</div>
</div>
<div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:10px 12px">
  <div style="font-size:11px;font-weight:600;color:var(--accent-cyan);margin-bottom:6px">General Tips</div>
  <ul style="padding-left:16px;margin:0">
    <li style="margin:4px 0;color:var(--text-secondary);font-size:11px">Check the stack trace for the exact line and class</li>
    <li style="margin:4px 0;color:var(--text-secondary);font-size:11px">Enable debug logging and use the Log Viewer tab</li>
    <li style="margin:4px 0;color:var(--text-secondary);font-size:11px">Review null checks and object initialization</li>
    <li style="margin:4px 0;color:var(--text-secondary);font-size:11px">Check governor limit usage in the log viewer</li>
  </ul>
</div>`;
        }
    }
};

// ─────────────────────────────────────────────
// Event Listeners
// ─────────────────────────────────────────────
document.addEventListener('tabActivated', e => {
    if (e.detail.tab === 'apex-debug') LogDebugger.onActivate();
});

document.addEventListener('orgSwitched', () => LogDebugger.reset());

document.addEventListener('DOMContentLoaded', () => LogDebugger.init());

// Exports
if (typeof window !== 'undefined') {
    window.LogDebugger = LogDebugger;
    // Backward compatibility with any code referencing window.ApexDebug
    window.ApexDebug = LogDebugger;
}
