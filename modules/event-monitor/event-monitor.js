/**
 * Event Monitor Module
 * Browse Salesforce Event Log Files, download CSV logs, and visualise Login activity
 */

// ============================================================
// Salesforce Event Type Reference
// ============================================================

const SF_EVENT_TYPES = [
    'Login', 'Logout', 'LoginAs', 'API', 'ApexCallout', 'ApexExecution', 'ApexRestApi',
    'ApexSoap', 'ApexTrigger', 'AsyncReportRun', 'AuraRequest', 'BulkApi', 'BulkApi2',
    'ChangeSetOperation', 'ConcurrentLongRunningApexLimit', 'ContentDistribution',
    'ContentDocumentLink', 'ContentTransfer', 'CorsViolation', 'Dashboard', 'DataExport',
    'Document', 'ExternalCrossOrgCallout', 'ExternalCustomApexCallout',
    'ExternalOAuthTokenResponse', 'FlowExecution', 'IdentityProviderFirstLogin',
    'IdentityVerification', 'InsecureExternalAssets', 'InstallPackage', 'KnowledgeArticleView',
    'LightningError', 'LightningInteraction', 'LightningLogger', 'LightningPageView',
    'LightningPerformance', 'ListViewExport', 'LoginAsGrantedToPartnerBusiness',
    'MetadataApiOperation', 'MultiBlockedUsers', 'MuleSoftRequest', 'NamedCredential',
    'OneCommerceUsage', 'PackageInstall', 'PlatformEncryption', 'PostEmailSent',
    'QueuedExecution', 'RemoteAccessAuthError', 'Report', 'ReportEvent', 'RestApi',
    'SandboxEnvironmentAccess', 'SearchClick', 'Sites', 'TimeBasedWorkflow',
    'TwoFactorMethodsUsed', 'UriEvent', 'WaveChange', 'WaveInteraction', 'WavePerformance'
];

// ============================================================
// EventMonitor Object
// ============================================================

const EventMonitor = {
    state: {
        selectedType: null,
        apiVersion: 'v62.0',
        eventCounts: {},
        logFiles: [],
        loginChartData: null
    },

    // ============================================================
    // Init
    // ============================================================

    async init() {
        const settings = await getSettings();
        if (settings?.apiVersion) this.state.apiVersion = settings.apiVersion;

        // Date range defaults — last 7 days
        const today = new Date();
        const week = new Date(today);
        week.setDate(week.getDate() - 7);

        const fromEl = document.getElementById('em-date-from');
        const toEl = document.getElementById('em-date-to');

        if (fromEl && !fromEl.value) fromEl.value = this._toDateInput(week);
        if (toEl && !toEl.value) toEl.value = this._toDateInput(today);

        // Load logs button
        document.getElementById('btn-em-load-logs')?.addEventListener('click', () => this.loadLogFiles());

        // Refresh event type list
        document.getElementById('btn-em-refresh-types')?.addEventListener('click', () => this.loadEventTypeCounts());
    },

    async onActivate() {
        const settings = await getSettings();
        if (settings?.apiVersion) this.state.apiVersion = settings.apiVersion;

        // Only load counts once per session
        if (Object.keys(this.state.eventCounts).length === 0) {
            await this.loadEventTypeCounts();
        }
    },

    reset() {
        this.state.selectedType = null;
        this.state.eventCounts = {};
        this.state.logFiles = [];
        this.state.loginChartData = null;

        const typeList = document.getElementById('em-event-type-list');
        if (typeList) typeList.innerHTML = '';

        const logList = document.getElementById('em-log-list');
        if (logList) logList.innerHTML = '<div class="empty-state-sm">Select an event type to load logs</div>';

        const selectedType = document.getElementById('em-selected-type');
        if (selectedType) selectedType.textContent = 'None';

        const chartWrap = document.getElementById('em-chart-wrap');
        if (chartWrap) chartWrap.style.display = 'none';

        const summaryWrap = document.getElementById('em-login-summary');
        if (summaryWrap) summaryWrap.style.display = 'none';
    },

    // ============================================================
    // Feature 1: Event Type Browser
    // ============================================================

    async loadEventTypeCounts() {
        const container = document.getElementById('em-event-type-list');
        if (!container) return;

        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading event types...</div>';
        setStatus('Loading event log types...');

        try {
            const v = this.state.apiVersion;
            const query = 'SELECT EventType, COUNT(Id) LogCount FROM EventLogFile WHERE LogDate = LAST_N_DAYS:30 GROUP BY EventType ORDER BY COUNT(Id) DESC';

            const result = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent(query),
                method: 'GET'
            });

            const records = result.records || [];

            // Store counts
            this.state.eventCounts = {};
            for (const r of records) {
                this.state.eventCounts[r.EventType] = r.LogCount;
            }

            if (records.length === 0) {
                container.innerHTML = `
                    <div class="empty-state-sm">No event logs found for the last 30 days</div>
                    <div style="margin-top:12px">
                        <div style="font-size:11px;color:var(--text-muted);margin-bottom:8px">All available event types:</div>
                        ${this._renderAllEventTypes()}
                    </div>`;
                setStatus('No event logs in last 30 days');
                return;
            }

            // Build type cards from actual data + fill in rest from constant
            const presentTypes = new Set(records.map(r => r.EventType));
            const absentTypes = SF_EVENT_TYPES.filter(t => !presentTypes.has(t));

            let html = `<div style="font-size:11px;color:var(--text-muted);margin-bottom:8px">Last 30 days — ${records.length} active type(s)</div>`;

            // Active types first
            html += records.map(r => `
                <div class="em-type-item field-item" data-event-type="${escapeHtml(r.EventType)}" style="cursor:pointer;display:flex;align-items:center;gap:8px;padding:6px 10px;margin-bottom:3px;border-radius:var(--radius-sm);transition:background 0.15s">
                    <span style="width:8px;height:8px;border-radius:50%;background:var(--accent-green);flex-shrink:0"></span>
                    <span style="font-size:12px;flex:1">${escapeHtml(r.EventType)}</span>
                    <span class="tag tag-primary" style="font-size:10px;min-width:28px;text-align:center">${r.LogCount}</span>
                </div>`).join('');

            // Inactive / absent types collapsed
            if (absentTypes.length > 0) {
                html += `
                    <div style="margin-top:10px">
                        <button class="btn btn-ghost btn-sm" id="btn-em-show-all-types" style="font-size:11px;color:var(--text-muted)">
                            + Show ${absentTypes.length} inactive types
                        </button>
                        <div id="em-absent-types" style="display:none;margin-top:6px">
                            ${absentTypes.map(t => `
                                <div class="em-type-item field-item" data-event-type="${escapeHtml(t)}" style="cursor:pointer;display:flex;align-items:center;gap:8px;padding:5px 10px;margin-bottom:2px;border-radius:var(--radius-sm);opacity:0.6">
                                    <span style="width:8px;height:8px;border-radius:50%;background:var(--text-muted);flex-shrink:0"></span>
                                    <span style="font-size:11px;flex:1">${escapeHtml(t)}</span>
                                    <span style="font-size:10px;color:var(--text-muted)">0</span>
                                </div>`).join('')}
                        </div>
                    </div>`;
            }

            container.innerHTML = html;

            // Toggle absent types
            document.getElementById('btn-em-show-all-types')?.addEventListener('click', () => {
                const div = document.getElementById('em-absent-types');
                const btn = document.getElementById('btn-em-show-all-types');
                if (div.style.display === 'none') {
                    div.style.display = '';
                    btn.textContent = `- Hide inactive types`;
                } else {
                    div.style.display = 'none';
                    btn.textContent = `+ Show ${absentTypes.length} inactive types`;
                }
            });

            // Click to select type
            container.querySelectorAll('.em-type-item[data-event-type]').forEach(item => {
                item.addEventListener('click', () => this.selectEventType(item.dataset.eventType));
            });

            setStatus(`Loaded ${records.length} active event type(s)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">Error: ${escapeHtml(err.message)}</div>`;
            showToast('Failed to load event types: ' + err.message, 'error');
            setStatus('Failed to load event types');
        }
    },

    _renderAllEventTypes() {
        return SF_EVENT_TYPES.map(t => `
            <div class="em-type-item field-item" data-event-type="${escapeHtml(t)}" style="cursor:pointer;display:flex;align-items:center;gap:8px;padding:5px 10px;margin-bottom:2px;border-radius:var(--radius-sm);opacity:0.7">
                <span style="width:6px;height:6px;border-radius:50%;background:var(--text-muted);flex-shrink:0"></span>
                <span style="font-size:11px">${escapeHtml(t)}</span>
            </div>`).join('');
    },

    selectEventType(type) {
        this.state.selectedType = type;

        // Highlight selected
        document.querySelectorAll('.em-type-item').forEach(el => {
            el.style.background = el.dataset.eventType === type ? 'var(--bg-hover)' : '';
        });

        const selEl = document.getElementById('em-selected-type');
        if (selEl) selEl.textContent = type;

        // Show chart controls only for Login
        const loginHint = document.getElementById('em-login-hint');
        if (loginHint) loginHint.style.display = type === 'Login' ? '' : 'none';

        this.loadLogFiles();
    },

    // ============================================================
    // Feature 2: Log File List
    // ============================================================

    async loadLogFiles() {
        const type = this.state.selectedType;
        const logList = document.getElementById('em-log-list');

        if (!type) {
            showToast('Select an event type first', 'warning');
            return;
        }

        const fromVal = document.getElementById('em-date-from')?.value;
        const toVal = document.getElementById('em-date-to')?.value;

        if (!fromVal || !toVal) {
            showToast('Please set a date range', 'warning');
            return;
        }

        logList.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading log files...</div>';
        setStatus(`Loading ${type} logs...`);

        try {
            const v = this.state.apiVersion;
            const query = `SELECT Id, EventType, LogDate, LogFileLength, LogFile FROM EventLogFile WHERE EventType = '${type}' AND LogDate >= ${fromVal}T00:00:00Z AND LogDate <= ${toVal}T23:59:59Z ORDER BY LogDate DESC`;

            const result = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent(query),
                method: 'GET'
            });

            const logs = result.records || [];
            this.state.logFiles = logs;

            if (logs.length === 0) {
                logList.innerHTML = `<div class="empty-state-sm">No ${escapeHtml(type)} logs found for the selected date range</div>`;
                setStatus('No logs found');
                return;
            }

            logList.innerHTML = logs.map(log => {
                const sizeKb = log.LogFileLength ? (log.LogFileLength / 1024).toFixed(1) : '?';
                const date = log.LogDate ? new Date(log.LogDate).toLocaleDateString() : 'Unknown';
                return `
                    <div class="em-log-item field-item" style="display:flex;align-items:center;gap:8px;padding:7px 10px;margin-bottom:3px;border-radius:var(--radius-sm);border:1px solid var(--border-color)">
                        <div style="flex:1;min-width:0">
                            <div style="font-size:12px;font-weight:500;color:var(--text-primary)">${escapeHtml(log.EventType)} — ${date}</div>
                            <div style="font-size:10px;color:var(--text-muted);font-family:var(--font-mono)">${log.Id}</div>
                        </div>
                        <span style="font-size:11px;color:var(--text-muted);white-space:nowrap">${sizeKb} KB</span>
                        <button class="btn btn-sm btn-secondary btn-em-download" data-log-id="${log.Id}" data-log-path="${escapeHtml(log.LogFile)}" data-event-type="${escapeHtml(log.EventType)}" data-log-date="${escapeHtml(log.LogDate || '')}">
                            Download CSV
                        </button>
                        ${type === 'Login' ? `<button class="btn btn-sm btn-ghost btn-em-parse" data-log-id="${log.Id}" data-log-path="${escapeHtml(log.LogFile)}" style="color:var(--accent-cyan)">Analyse</button>` : ''}
                    </div>`;
            }).join('');

            // Attach download handlers
            logList.querySelectorAll('.btn-em-download').forEach(btn => {
                btn.addEventListener('click', () => this.downloadLog(btn.dataset.logPath, btn.dataset.logId, btn.dataset.eventType, btn.dataset.logDate));
            });

            // Attach parse/analyse handlers (Login only)
            logList.querySelectorAll('.btn-em-parse').forEach(btn => {
                btn.addEventListener('click', () => this.analyseLoginLog(btn.dataset.logPath));
            });

            setStatus(`Loaded ${logs.length} log file(s) for ${type}`);
        } catch (err) {
            logList.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">Error: ${escapeHtml(err.message)}</div>`;
            showToast('Failed to load logs: ' + err.message, 'error');
            setStatus('Failed to load logs');
        }
    },

    // ============================================================
    // Feature 3: Download Log
    // ============================================================

    async downloadLog(logFilePath, logId, eventType, logDate) {
        const btn = document.querySelector(`.btn-em-download[data-log-id="${logId}"]`);
        if (btn) { btn.disabled = true; btn.textContent = 'Downloading...'; }

        try {
            const v = this.state.apiVersion;
            // The LogFile field contains a path like /services/data/v62.0/sobjects/EventLogFile/{id}/LogFile
            const path = logFilePath || `/services/data/${v}/sobjects/EventLogFile/${logId}/LogFile`;

            const response = await sendMessage({
                action: 'apiRequest',
                path: path,
                method: 'GET',
                responseType: 'text'
            });

            // response may be the raw CSV text if service worker handles text response
            const csvContent = typeof response === 'string' ? response : JSON.stringify(response, null, 2);

            const blob = new Blob([csvContent], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const dateStr = logDate ? logDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `${eventType}_${dateStr}_${logId.slice(-6)}.csv`;
            a.click();
            URL.revokeObjectURL(url);

            showToast('Log downloaded!', 'success');
        } catch (err) {
            showToast('Download failed: ' + err.message, 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = 'Download CSV'; }
        }
    },

    // ============================================================
    // Feature 4: Login Activity Chart
    // ============================================================

    async analyseLoginLog(logFilePath) {
        const chartWrap = document.getElementById('em-chart-wrap');
        const summaryWrap = document.getElementById('em-login-summary');

        if (chartWrap) chartWrap.innerHTML = '<div class="loading-state"><div class="spinner"></div>Parsing login log...</div>';
        if (chartWrap) chartWrap.style.display = '';
        if (summaryWrap) summaryWrap.style.display = 'none';

        setStatus('Analysing login log...');

        try {
            const v = this.state.apiVersion;
            const path = logFilePath;

            const response = await sendMessage({
                action: 'apiRequest',
                path: path,
                method: 'GET',
                responseType: 'text'
            });

            const csvText = typeof response === 'string' ? response : '';
            if (!csvText.trim()) throw new Error('Empty log file returned');

            const parsed = this._parseCSV(csvText);
            this._renderLoginChart(parsed, chartWrap, summaryWrap);

            setStatus('Login analysis complete');
        } catch (err) {
            if (chartWrap) chartWrap.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">Error: ${escapeHtml(err.message)}</div>`;
            showToast('Analysis failed: ' + err.message, 'error');
            setStatus('Analysis failed');
        }
    },

    _parseCSV(text) {
        const lines = text.split(/\r?\n/);
        if (lines.length < 2) return [];

        const headers = this._splitCSVLine(lines[0]);
        const records = [];

        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            const vals = this._splitCSVLine(lines[i]);
            const record = {};
            headers.forEach((h, idx) => { record[h] = vals[idx] ?? ''; });
            records.push(record);
        }
        return records;
    },

    _splitCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
                else inQuotes = !inQuotes;
            } else if (ch === ',' && !inQuotes) {
                result.push(current);
                current = '';
            } else {
                current += ch;
            }
        }
        result.push(current);
        return result;
    },

    _renderLoginChart(records, chartWrap, summaryWrap) {
        if (!records.length) {
            chartWrap.innerHTML = '<div class="empty-state-sm">No records in log file</div>';
            return;
        }

        // Detect field names (case-insensitive)
        const headers = Object.keys(records[0]);
        const findField = (...candidates) => headers.find(h => candidates.some(c => h.toUpperCase() === c.toUpperCase())) || null;

        const tsField = findField('TIMESTAMP', 'LOGIN_TIME', 'TIMESTAMP_DERIVED', 'EVENT_DATE');
        const userField = findField('USER_NAME', 'USERNAME', 'USER_ID');
        const statusField = findField('LOGIN_STATUS', 'STATUS', 'LOGIN_SUB_TYPE');
        const cityField = findField('LOGIN_GEO__CITY', 'CITY', 'CLIENT_IP');
        const countryField = findField('LOGIN_GEO__COUNTRY', 'COUNTRY', 'BROWSER_TYPE');

        // Logins per day
        const perDay = {};
        for (const r of records) {
            const ts = tsField ? r[tsField] : '';
            const day = ts ? ts.slice(0, 10) : 'Unknown';
            perDay[day] = (perDay[day] || 0) + 1;
        }

        const days = Object.keys(perDay).sort();
        const counts = days.map(d => perDay[d]);
        const maxCount = Math.max(...counts, 1);

        // Draw canvas chart
        const canvasId = 'em-login-canvas-' + Date.now();
        chartWrap.innerHTML = `
            <div style="margin-bottom:10px">
                <div class="section-title" style="margin-bottom:4px">Logins Per Day</div>
                <div style="font-size:11px;color:var(--text-muted)">${records.length} total login events</div>
            </div>
            <canvas id="${canvasId}" width="520" height="180" style="width:100%;height:180px;border-radius:var(--radius-sm)"></canvas>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:8px" id="em-chart-legend"></div>`;

        requestAnimationFrame(() => {
            const canvas = document.getElementById(canvasId);
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            const dpr = window.devicePixelRatio || 1;
            const W = canvas.clientWidth;
            const H = 180;
            canvas.width = W * dpr;
            canvas.height = H * dpr;
            ctx.scale(dpr, dpr);

            const padL = 36, padR = 12, padT = 16, padB = 40;
            const chartW = W - padL - padR;
            const chartH = H - padT - padB;

            // Background
            ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg-primary').trim() || '#0d1117';
            ctx.fillRect(0, 0, W, H);

            // Grid lines
            const gridSteps = 4;
            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.lineWidth = 1;
            for (let i = 0; i <= gridSteps; i++) {
                const y = padT + chartH - (i / gridSteps) * chartH;
                ctx.beginPath();
                ctx.moveTo(padL, y);
                ctx.lineTo(padL + chartW, y);
                ctx.stroke();
                // Y labels
                ctx.fillStyle = 'rgba(255,255,255,0.3)';
                ctx.font = '9px sans-serif';
                ctx.textAlign = 'right';
                ctx.fillText(Math.round((i / gridSteps) * maxCount), padL - 4, y + 3);
            }

            if (days.length === 0) return;

            const barW = Math.min(40, (chartW / days.length) * 0.7);
            const gap = chartW / days.length;

            // Accent colour
            const accentBlue = getComputedStyle(document.documentElement).getPropertyValue('--accent-blue').trim() || '#3b82f6';

            days.forEach((day, i) => {
                const x = padL + i * gap + gap / 2 - barW / 2;
                const barH = (counts[i] / maxCount) * chartH;
                const y = padT + chartH - barH;

                // Bar gradient
                const grad = ctx.createLinearGradient(0, y, 0, y + barH);
                grad.addColorStop(0, accentBlue);
                grad.addColorStop(1, accentBlue + '55');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.roundRect ? ctx.roundRect(x, y, barW, barH, [3, 3, 0, 0]) : ctx.rect(x, y, barW, barH);
                ctx.fill();

                // Count label above bar
                if (barH > 14) {
                    ctx.fillStyle = '#fff';
                    ctx.font = 'bold 10px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(counts[i], x + barW / 2, y - 3);
                }

                // X axis date label
                ctx.fillStyle = 'rgba(255,255,255,0.4)';
                ctx.font = '9px sans-serif';
                ctx.textAlign = 'center';
                ctx.save();
                ctx.translate(x + barW / 2, padT + chartH + 8);
                ctx.rotate(-Math.PI / 5);
                ctx.fillText(day.slice(5), 0, 0); // MM-DD
                ctx.restore();
            });

            // Axis line
            ctx.strokeStyle = 'rgba(255,255,255,0.15)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padL, padT + chartH);
            ctx.lineTo(padL + chartW, padT + chartH);
            ctx.stroke();
        });

        // Top users table
        const userCounts = {};
        for (const r of records) {
            const u = userField ? (r[userField] || 'Unknown') : 'Unknown';
            userCounts[u] = (userCounts[u] || 0) + 1;
        }

        const topUsers = Object.entries(userCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);

        const successCount = statusField
            ? records.filter(r => (r[statusField] || '').toLowerCase().includes('success')).length
            : records.length;

        const failCount = records.length - successCount;

        if (summaryWrap) {
            summaryWrap.style.display = '';
            summaryWrap.innerHTML = `
                <div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap">
                    <div class="card" style="padding:10px;min-width:90px">
                        <div style="font-size:10px;color:var(--text-muted)">Total Logins</div>
                        <div style="font-size:20px;font-weight:700;color:var(--text-primary)">${records.length}</div>
                    </div>
                    <div class="card" style="padding:10px;min-width:90px">
                        <div style="font-size:10px;color:var(--text-muted)">Successful</div>
                        <div style="font-size:20px;font-weight:700;color:var(--accent-green)">${successCount}</div>
                    </div>
                    <div class="card" style="padding:10px;min-width:90px">
                        <div style="font-size:10px;color:var(--text-muted)">Failed</div>
                        <div style="font-size:20px;font-weight:700;color:var(--accent-red)">${failCount}</div>
                    </div>
                    <div class="card" style="padding:10px;min-width:90px">
                        <div style="font-size:10px;color:var(--text-muted)">Unique Users</div>
                        <div style="font-size:20px;font-weight:700;color:var(--accent-blue)">${Object.keys(userCounts).length}</div>
                    </div>
                </div>

                <div class="section-title" style="margin-bottom:8px">Top 10 Users by Login Count</div>
                <div style="overflow-x:auto">
                    <table style="width:100%;border-collapse:collapse;font-size:12px">
                        <thead>
                            <tr style="border-bottom:1px solid var(--border-color)">
                                <th style="padding:5px 8px;text-align:left;color:var(--text-muted);font-weight:500">#</th>
                                <th style="padding:5px 8px;text-align:left;color:var(--text-muted);font-weight:500">Username</th>
                                <th style="padding:5px 8px;text-align:right;color:var(--text-muted);font-weight:500">Logins</th>
                                <th style="padding:5px 8px;text-align:left;color:var(--text-muted);font-weight:500">Share</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${topUsers.map(([username, count], idx) => {
                                const pct = Math.round((count / records.length) * 100);
                                const barColor = idx === 0 ? 'var(--accent-blue)' : 'var(--accent-cyan)';
                                return `
                                    <tr style="border-bottom:1px solid var(--border-color)">
                                        <td style="padding:5px 8px;color:var(--text-muted);font-size:11px">${idx + 1}</td>
                                        <td style="padding:5px 8px;font-family:var(--font-mono);font-size:11px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(username)}</td>
                                        <td style="padding:5px 8px;text-align:right;font-weight:600">${count}</td>
                                        <td style="padding:5px 8px;min-width:80px">
                                            <div style="display:flex;align-items:center;gap:6px">
                                                <div style="flex:1;height:6px;background:var(--bg-tertiary);border-radius:3px">
                                                    <div style="height:6px;border-radius:3px;background:${barColor};width:${pct}%"></div>
                                                </div>
                                                <span style="font-size:10px;color:var(--text-muted);width:28px;text-align:right">${pct}%</span>
                                            </div>
                                        </td>
                                    </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>`;
        }
    },

    // ============================================================
    // Helpers
    // ============================================================

    _toDateInput(d) {
        return d.toISOString().slice(0, 10);
    }
};

// ============================================================
// Event Listeners
// ============================================================

document.addEventListener('tabActivated', e => {
    if (e.detail.tab === 'event-monitor') EventMonitor.onActivate();
});

document.addEventListener('orgSwitched', () => EventMonitor.reset());

document.addEventListener('DOMContentLoaded', () => EventMonitor.init());

window.EventMonitor = EventMonitor;
window.SF_EVENT_TYPES = SF_EVENT_TYPES;
