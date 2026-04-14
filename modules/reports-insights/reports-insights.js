/**
 * Reports & Insights Module
 * Profile comparison, metadata export, super user report, approval processes
 */

const ReportsInsights = {
    state: {
        profiles: [],
        activeSubtab: 'profile-compare',
        apiVersion: 'v62.0',
        compareData: null,
        approvals: [],
        exportAbortController: null
    },

    // ============================================================
    // Init & Navigation
    // ============================================================

    async init() {
        // Sub-tab navigation
        document.querySelectorAll('.ri-subtab').forEach(btn => {
            btn.addEventListener('click', () => this.switchSubtab(btn.dataset.subtab));
        });

        // Profile Compare
        document.getElementById('btn-ri-compare')?.addEventListener('click', () => this.runProfileCompare());

        // Metadata Export
        document.getElementById('btn-ri-export')?.addEventListener('click', () => this.runMetadataExport());

        // Super User
        document.getElementById('btn-ri-superuser')?.addEventListener('click', () => this.runSuperUserReport());
        document.getElementById('btn-ri-export-csv')?.addEventListener('click', () => this.exportSuperUserCSV());

        // Approvals
        document.getElementById('btn-ri-load-approvals')?.addEventListener('click', () => this.loadApprovals());

        const settings = await getSettings();
        if (settings?.apiVersion) this.state.apiVersion = settings.apiVersion;
    },

    switchSubtab(name) {
        this.state.activeSubtab = name;

        document.querySelectorAll('.ri-subtab').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.subtab === name);
        });

        document.querySelectorAll('#ri-subtab-content > .ri-subtab-panel').forEach(panel => {
            panel.style.display = panel.dataset.panel === name ? '' : 'none';
        });
    },

    async onActivate() {
        const settings = await getSettings();
        if (settings?.apiVersion) this.state.apiVersion = settings.apiVersion;

        if (this.state.profiles.length === 0) {
            await this.loadProfiles();
        }

        // Activate default subtab if none active
        this.switchSubtab(this.state.activeSubtab);
    },

    reset() {
        this.state.profiles = [];
        this.state.compareData = null;
        this.state.approvals = [];

        const compareResults = document.getElementById('ri-compare-results');
        if (compareResults) compareResults.innerHTML = '';

        const exportList = document.getElementById('ri-export-type-list');
        if (exportList) {
            exportList.querySelectorAll('.ri-type-count').forEach(el => {
                el.textContent = '';
            });
        }

        const superResults = document.getElementById('ri-superuser-results');
        if (superResults) superResults.innerHTML = '';

        const approvalsList = document.getElementById('ri-approvals-list');
        if (approvalsList) approvalsList.innerHTML = '';
    },

    // ============================================================
    // Sub-tab 1: Profile Comparison
    // ============================================================

    async loadProfiles() {
        const sel1 = document.getElementById('ri-profile-1');
        const sel2 = document.getElementById('ri-profile-2');
        if (!sel1 || !sel2) return;

        try {
            const v = this.state.apiVersion;
            const result = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent('SELECT Id, Name FROM Profile ORDER BY Name LIMIT 200'),
                method: 'GET'
            });

            const profiles = result.records || [];
            this.state.profiles = profiles;

            const opts = profiles.map(p => `<option value="${p.Id}">${escapeHtml(p.Name)}</option>`).join('');
            sel1.innerHTML = '<option value="">-- Select Profile --</option>' + opts;
            sel2.innerHTML = '<option value="">-- Select Profile --</option>' + opts;
        } catch (err) {
            showToast('Failed to load profiles: ' + err.message, 'error');
        }
    },

    async runProfileCompare() {
        const id1 = document.getElementById('ri-profile-1')?.value;
        const id2 = document.getElementById('ri-profile-2')?.value;
        const resultsEl = document.getElementById('ri-compare-results');

        if (!id1 || !id2) {
            showToast('Please select two profiles to compare', 'error');
            return;
        }
        if (id1 === id2) {
            showToast('Please select two different profiles', 'warning');
            return;
        }

        resultsEl.innerHTML = '<div class="loading-state"><div class="spinner"></div>Comparing profiles...</div>';
        setStatus('Comparing profiles...');

        try {
            const v = this.state.apiVersion;

            // Fetch system permissions for both profiles via Tooling API
            const profileQuery = `SELECT Id, Name, PermissionsViewAllData, PermissionsModifyAllData, PermissionsManageUsers, PermissionsCustomizeApplication, PermissionsViewSetup, PermissionsAuthorApex, PermissionsManageProfiles, PermissionsResetPasswords, PermissionsInstallPackaging, PermissionsManageRoles FROM Profile WHERE Id IN ('${id1}','${id2}')`;

            const profileResult = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/tooling/query?q=` + encodeURIComponent(profileQuery),
                method: 'GET'
            });

            // Fetch object permissions for both profiles
            const objPermQuery = `SELECT SobjectType, PermissionsRead, PermissionsCreate, PermissionsEdit, PermissionsDelete, PermissionsViewAllRecords, PermissionsModifyAllRecords, Parent.ProfileId FROM ObjectPermissions WHERE Parent.ProfileId IN ('${id1}','${id2}') ORDER BY SobjectType`;

            const objPermResult = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent(objPermQuery),
                method: 'GET'
            });

            const profiles = profileResult.records || [];
            if (profiles.length < 2) throw new Error('Could not load both profiles. Ensure Tooling API access.');

            const p1 = profiles.find(p => p.Id === id1) || profiles[0];
            const p2 = profiles.find(p => p.Id === id2) || profiles[1];

            const objPerms = objPermResult.records || [];
            const obj1 = objPerms.filter(o => o.Parent?.ProfileId === id1 || (objPerms.filter(x => x.Parent?.ProfileId === id1).length === 0 && profiles[0].Id === id1));
            const obj2 = objPerms.filter(o => o.Parent?.ProfileId === id2);

            this.renderProfileComparison(p1, p2, obj1, obj2, objPerms, id1, id2);
            setStatus('Profile comparison complete');
        } catch (err) {
            resultsEl.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">Error: ${escapeHtml(err.message)}</div>`;
            showToast('Comparison failed: ' + err.message, 'error');
            setStatus('Comparison failed');
        }
    },

    renderProfileComparison(p1, p2, obj1Perms, obj2Perms, allObjPerms, id1, id2) {
        const resultsEl = document.getElementById('ri-compare-results');

        const systemPermFields = [
            { key: 'PermissionsViewAllData', label: 'View All Data' },
            { key: 'PermissionsModifyAllData', label: 'Modify All Data' },
            { key: 'PermissionsManageUsers', label: 'Manage Users' },
            { key: 'PermissionsCustomizeApplication', label: 'Customize Application' },
            { key: 'PermissionsViewSetup', label: 'View Setup' },
            { key: 'PermissionsAuthorApex', label: 'Author Apex' },
            { key: 'PermissionsManageProfiles', label: 'Manage Profiles & Permission Sets' },
            { key: 'PermissionsResetPasswords', label: 'Reset User Passwords' },
            { key: 'PermissionsInstallPackaging', label: 'Install Packages' },
            { key: 'PermissionsManageRoles', label: 'Manage Roles' }
        ];

        // Build system perms table rows
        let sysRows = '';
        let sysDiffCount = 0;
        for (const perm of systemPermFields) {
            const v1 = !!p1[perm.key];
            const v2 = !!p2[perm.key];
            const isDiff = v1 !== v2;
            if (isDiff) sysDiffCount++;
            const rowStyle = isDiff ? 'background:rgba(245,158,11,0.08);' : '';
            sysRows += `
                <tr style="${rowStyle}">
                    <td style="padding:6px 10px;font-size:12px;color:var(--text-secondary)">${escapeHtml(perm.label)}</td>
                    <td style="padding:6px 10px;text-align:center">${this._permBadge(v1)}</td>
                    <td style="padding:6px 10px;text-align:center">${this._permBadge(v2)}</td>
                    ${isDiff ? '<td style="padding:6px 10px;text-align:center"><span style="color:var(--accent-yellow);font-size:11px;font-weight:600">DIFF</span></td>' : '<td></td>'}
                </tr>`;
        }

        // Build object perms comparison — index by SobjectType
        const objMap1 = {};
        const objMap2 = {};
        for (const rec of allObjPerms) {
            const pid = rec.Parent?.ProfileId;
            if (pid === id1) objMap1[rec.SobjectType] = rec;
            else if (pid === id2) objMap2[rec.SobjectType] = rec;
        }

        const allObjects = [...new Set([...Object.keys(objMap1), ...Object.keys(objMap2)])].sort();
        const objPermFields = ['PermissionsRead', 'PermissionsCreate', 'PermissionsEdit', 'PermissionsDelete', 'PermissionsViewAllRecords', 'PermissionsModifyAllRecords'];
        const objPermLabels = ['Read', 'Create', 'Edit', 'Delete', 'View All', 'Mod All'];

        let objRows = '';
        let objDiffCount = 0;
        for (const obj of allObjects) {
            const r1 = objMap1[obj];
            const r2 = objMap2[obj];
            const hasDiff = !r1 || !r2 || objPermFields.some(f => !!r1[f] !== !!r2[f]);
            if (hasDiff) objDiffCount++;
            const rowStyle = hasDiff ? 'background:rgba(245,158,11,0.08);' : '';
            const cells1 = objPermFields.map(f => this._permBadge(r1 ? !!r1[f] : false)).join('<td style="padding:4px 6px;text-align:center">');
            const cells2 = objPermFields.map(f => this._permBadge(r2 ? !!r2[f] : false)).join('<td style="padding:4px 6px;text-align:center">');

            objRows += `
                <tr style="${rowStyle}">
                    <td style="padding:4px 10px;font-size:11px;color:var(--text-secondary);white-space:nowrap">${escapeHtml(obj)}</td>
                    <td style="padding:4px 6px;text-align:center">${cells1}</td>
                    <td style="padding:4px 6px;text-align:center">${cells2}</td>
                    ${hasDiff ? '<td style="padding:4px 6px;text-align:center"><span style="color:var(--accent-yellow);font-size:10px;font-weight:600">DIFF</span></td>' : '<td></td>'}
                </tr>`;
        }

        resultsEl.innerHTML = `
            <div style="margin-bottom:16px">
                <div style="display:flex;gap:12px;margin-bottom:12px">
                    <div class="card" style="flex:1;padding:10px">
                        <div style="font-size:11px;color:var(--text-muted)">System Permission Differences</div>
                        <div style="font-size:22px;font-weight:700;color:${sysDiffCount > 0 ? 'var(--accent-yellow)' : 'var(--accent-green)'}">${sysDiffCount}</div>
                    </div>
                    <div class="card" style="flex:1;padding:10px">
                        <div style="font-size:11px;color:var(--text-muted)">Object Permission Differences</div>
                        <div style="font-size:22px;font-weight:700;color:${objDiffCount > 0 ? 'var(--accent-yellow)' : 'var(--accent-green)'}">${objDiffCount}</div>
                    </div>
                    <div class="card" style="flex:1;padding:10px">
                        <div style="font-size:11px;color:var(--text-muted)">Objects Compared</div>
                        <div style="font-size:22px;font-weight:700;color:var(--text-primary)">${allObjects.length}</div>
                    </div>
                </div>

                <div class="section-title" style="margin-bottom:8px">System Permissions</div>
                <div style="overflow-x:auto;margin-bottom:16px">
                    <table style="width:100%;border-collapse:collapse;font-size:12px">
                        <thead>
                            <tr style="border-bottom:1px solid var(--border-color)">
                                <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Permission</th>
                                <th style="padding:6px 10px;text-align:center;color:var(--accent-blue);font-weight:500;max-width:120px;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p1.Name)}</th>
                                <th style="padding:6px 10px;text-align:center;color:var(--accent-purple);font-weight:500;max-width:120px;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p2.Name)}</th>
                                <th style="padding:6px 10px;text-align:center;color:var(--text-muted);font-weight:500">Status</th>
                            </tr>
                        </thead>
                        <tbody>${sysRows}</tbody>
                    </table>
                </div>

                <div class="section-title" style="margin-bottom:8px">Object Permissions <span style="font-size:11px;color:var(--text-muted);font-weight:400">(${allObjects.length} objects — differences highlighted)</span></div>
                <div style="overflow-x:auto;max-height:300px;overflow-y:auto">
                    <table style="width:100%;border-collapse:collapse;font-size:11px">
                        <thead>
                            <tr style="border-bottom:1px solid var(--border-color);position:sticky;top:0;background:var(--bg-secondary)">
                                <th style="padding:4px 10px;text-align:left;color:var(--text-muted);font-weight:500">Object</th>
                                ${objPermLabels.map(l => `<th style="padding:4px 6px;text-align:center;color:var(--accent-blue);font-size:10px">${l}</th>`).join('')}
                                ${objPermLabels.map(l => `<th style="padding:4px 6px;text-align:center;color:var(--accent-purple);font-size:10px">${l}</th>`).join('')}
                                <th style="padding:4px 6px;text-align:center;color:var(--text-muted);font-size:10px">Status</th>
                            </tr>
                        </thead>
                        <tbody>${objRows}</tbody>
                    </table>
                </div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:8px;padding:6px 0">
                    <span style="display:inline-block;width:10px;height:10px;background:rgba(245,158,11,0.2);border-radius:2px;margin-right:4px"></span>Highlighted rows have differences
                </div>
            </div>`;
    },

    _permBadge(val) {
        return val
            ? '<span style="color:var(--accent-green);font-size:13px">&#10003;</span>'
            : '<span style="color:var(--accent-red);font-size:13px;opacity:0.4">&#10007;</span>';
    },

    // ============================================================
    // Sub-tab 2: Metadata Export
    // ============================================================

    async loadExportCounts() {
        const v = this.state.apiVersion;
        const types = [
            { key: 'ApexClass', query: 'SELECT COUNT() FROM ApexClass', tooling: true },
            { key: 'ApexTrigger', query: 'SELECT COUNT() FROM ApexTrigger', tooling: true },
            { key: 'Flow', query: 'SELECT COUNT() FROM FlowDefinition', tooling: false },
            { key: 'CustomObject', query: "SELECT COUNT() FROM EntityDefinition WHERE IsCustomizable = true AND KeyPrefix != null", tooling: false },
            { key: 'CustomField', query: "SELECT COUNT() FROM CustomField", tooling: true },
            { key: 'ValidationRule', query: 'SELECT COUNT() FROM ValidationRule', tooling: true },
            { key: 'WorkflowRule', query: 'SELECT COUNT() FROM WorkflowRule', tooling: true },
            { key: 'ApexPage', query: 'SELECT COUNT() FROM ApexPage', tooling: true },
            { key: 'AuraDefinitionBundle', query: 'SELECT COUNT() FROM AuraDefinitionBundle', tooling: true },
            { key: 'LightningComponentBundle', query: 'SELECT COUNT() FROM LightningComponentBundle', tooling: true }
        ];

        for (const t of types) {
            const badge = document.getElementById(`ri-count-${t.key}`);
            if (!badge) continue;
            try {
                const base = t.tooling ? `/services/data/${v}/tooling` : `/services/data/${v}`;
                const result = await sendMessage({
                    action: 'apiRequest',
                    path: `${base}/query?q=` + encodeURIComponent(t.query),
                    method: 'GET'
                });
                const count = result.totalSize ?? result.count ?? 0;
                badge.textContent = count;
                badge.style.display = '';
            } catch {
                badge.textContent = '?';
                badge.style.display = '';
            }
        }
    },

    async runMetadataExport() {
        const selected = [];
        document.querySelectorAll('#ri-export-type-list input[type="checkbox"]:checked').forEach(cb => {
            selected.push(cb.value);
        });

        if (selected.length === 0) {
            showToast('Please select at least one metadata type', 'error');
            return;
        }

        const btn = document.getElementById('btn-ri-export');
        const progressWrap = document.getElementById('ri-export-progress-wrap');
        const progressBar = document.getElementById('ri-export-progress-bar');
        const progressLabel = document.getElementById('ri-export-progress-label');

        btn.disabled = true;
        progressWrap.style.display = '';
        setStatus('Exporting metadata...');

        const exportData = {};
        let done = 0;

        try {
            for (const type of selected) {
                progressLabel.textContent = `Exporting ${type}... (${done + 1}/${selected.length})`;
                progressBar.style.width = `${Math.round((done / selected.length) * 100)}%`;

                try {
                    exportData[type] = await this._fetchMetadataType(type);
                } catch (err) {
                    exportData[type] = { error: err.message };
                }
                done++;
            }

            progressBar.style.width = '100%';
            progressLabel.textContent = 'Preparing download...';

            const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `sf_metadata_export_${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);

            showToast(`Exported ${selected.length} metadata type(s)!`, 'success');
            setStatus('Metadata export complete');
        } catch (err) {
            showToast('Export failed: ' + err.message, 'error');
            setStatus('Export failed');
        } finally {
            btn.disabled = false;
            setTimeout(() => {
                progressWrap.style.display = 'none';
                progressBar.style.width = '0%';
            }, 2000);
        }
    },

    async _fetchMetadataType(type) {
        const v = this.state.apiVersion;

        const queryMap = {
            ApexClass: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, Name, Body, Status, ApiVersion, LastModifiedDate FROM ApexClass ORDER BY Name'
            },
            ApexTrigger: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, Name, Body, Status, TableEnumOrId FROM ApexTrigger ORDER BY Name'
            },
            Flow: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, DeveloperName, MasterLabel, ProcessType, Status, Description, ApiVersion FROM Flow WHERE DefinitionId != null ORDER BY DeveloperName'
            },
            CustomObject: {
                path: `/services/data/${v}/tooling/query`,
                q: "SELECT Id, DeveloperName, Label, PluralLabel, DeploymentStatus, SharingModel FROM CustomObject ORDER BY DeveloperName"
            },
            CustomField: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, DeveloperName, Label, DataType, EntityDefinitionId, IsRequired, IsUnique FROM CustomField ORDER BY EntityDefinitionId, DeveloperName'
            },
            ValidationRule: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, ValidationName, Active, Description, EntityDefinitionId, ErrorMessage FROM ValidationRule ORDER BY EntityDefinitionId, ValidationName'
            },
            WorkflowRule: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, Name, TableEnumOrId, Active, Description FROM WorkflowRule ORDER BY TableEnumOrId, Name'
            },
            ApexPage: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, Name, ApiVersion, IsAvailableInTouch, MasterLabel, Description FROM ApexPage ORDER BY Name'
            },
            AuraDefinitionBundle: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, DeveloperName, ApiVersion, Description, MasterLabel FROM AuraDefinitionBundle ORDER BY DeveloperName'
            },
            LightningComponentBundle: {
                path: `/services/data/${v}/tooling/query`,
                q: 'SELECT Id, DeveloperName, ApiVersion, Description, MasterLabel FROM LightningComponentBundle ORDER BY DeveloperName'
            }
        };

        const cfg = queryMap[type];
        if (!cfg) throw new Error(`Unknown metadata type: ${type}`);

        const records = [];
        let nextUrl = `${cfg.path}?q=` + encodeURIComponent(cfg.q);

        while (nextUrl) {
            const result = await sendMessage({ action: 'apiRequest', path: nextUrl, method: 'GET' });
            records.push(...(result.records || []));
            nextUrl = result.nextRecordsUrl || null;
        }

        return { count: records.length, records };
    },

    // ============================================================
    // Sub-tab 3: Super User Report
    // ============================================================

    _superUserData: { sysAdmins: [], elevatedUsers: [] },

    async runSuperUserReport() {
        const btn = document.getElementById('btn-ri-superuser');
        const container = document.getElementById('ri-superuser-results');
        const exportBtn = document.getElementById('btn-ri-export-csv');

        btn.disabled = true;
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Generating super user report...</div>';
        exportBtn.style.display = 'none';
        setStatus('Generating super user report...');

        try {
            const v = this.state.apiVersion;

            // Query System Administrators
            const adminQuery = "SELECT Id, Name, Username, Email, IsActive, LastLoginDate, Profile.Name FROM User WHERE Profile.Name = 'System Administrator' AND IsActive = true ORDER BY LastLoginDate DESC NULLS LAST";
            const adminResult = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent(adminQuery),
                method: 'GET'
            });

            // Query elevated permission set assignments
            const psaQuery = "SELECT AssigneeId, Assignee.Name, Assignee.Username, Assignee.IsActive, PermissionSet.Name, PermissionSet.PermissionsModifyAllData, PermissionSet.PermissionsViewAllData FROM PermissionSetAssignment WHERE PermissionSet.PermissionsModifyAllData = true OR PermissionSet.PermissionsViewAllData = true ORDER BY Assignee.Name";
            const psaResult = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent(psaQuery),
                method: 'GET'
            });

            const sysAdmins = adminResult.records || [];
            const elevatedUsers = psaResult.records || [];

            this._superUserData = { sysAdmins, elevatedUsers };

            this.renderSuperUserReport(sysAdmins, elevatedUsers);
            exportBtn.style.display = '';
            setStatus(`Super user report: ${sysAdmins.length} sys admins, ${elevatedUsers.length} elevated perm assignments`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">Error: ${escapeHtml(err.message)}</div>`;
            showToast('Report failed: ' + err.message, 'error');
            setStatus('Report failed');
        } finally {
            btn.disabled = false;
        }
    },

    renderSuperUserReport(sysAdmins, elevatedUsers) {
        const container = document.getElementById('ri-superuser-results');

        // Deduplicate elevated users
        const elevatedByUser = {};
        for (const psa of elevatedUsers) {
            const uid = psa.AssigneeId;
            if (!elevatedByUser[uid]) {
                elevatedByUser[uid] = {
                    id: uid,
                    name: psa.Assignee?.Name || uid,
                    username: psa.Assignee?.Username || '',
                    isActive: psa.Assignee?.IsActive,
                    permsets: []
                };
            }
            elevatedByUser[uid].permsets.push({
                name: psa.PermissionSet?.Name || '',
                modifyAll: !!psa.PermissionSet?.PermissionsModifyAllData,
                viewAll: !!psa.PermissionSet?.PermissionsViewAllData
            });
        }

        const elevatedArr = Object.values(elevatedByUser);
        const modifyAllCount = elevatedArr.filter(u => u.permsets.some(p => p.modifyAll)).length;
        const viewAllOnlyCount = elevatedArr.filter(u => !u.permsets.some(p => p.modifyAll) && u.permsets.some(p => p.viewAll)).length;

        let adminRows = sysAdmins.map(u => {
            const lastLogin = u.LastLoginDate ? new Date(u.LastLoginDate).toLocaleDateString() : 'Never';
            const daysSince = u.LastLoginDate ? Math.floor((Date.now() - new Date(u.LastLoginDate)) / 86400000) : null;
            const loginColor = daysSince === null ? 'var(--accent-red)' : daysSince > 90 ? 'var(--accent-orange)' : 'var(--text-secondary)';
            return `
                <tr>
                    <td style="padding:6px 10px;font-size:12px">${escapeHtml(u.Name)}</td>
                    <td style="padding:6px 10px;font-size:11px;color:var(--text-muted)">${escapeHtml(u.Username)}</td>
                    <td style="padding:6px 10px;font-size:11px;color:var(--text-muted)">${escapeHtml(u.Email)}</td>
                    <td style="padding:6px 10px;font-size:11px;color:${loginColor}">${lastLogin}${daysSince !== null ? ` <span style="color:var(--text-muted)">(${daysSince}d)</span>` : ''}</td>
                    <td style="padding:6px 10px;text-align:center"><span style="background:var(--accent-red);color:#fff;font-size:10px;padding:1px 6px;border-radius:var(--radius-sm)">SYS ADMIN</span></td>
                </tr>`;
        }).join('');

        let elevatedRows = elevatedArr.map(u => {
            const highestRisk = u.permsets.some(p => p.modifyAll);
            const riskBadge = highestRisk
                ? '<span style="background:var(--accent-red);color:#fff;font-size:10px;padding:1px 6px;border-radius:var(--radius-sm)">MODIFY ALL</span>'
                : '<span style="background:var(--accent-orange);color:#fff;font-size:10px;padding:1px 6px;border-radius:var(--radius-sm)">VIEW ALL</span>';
            const psNames = u.permsets.map(p => escapeHtml(p.name)).join(', ');
            return `
                <tr>
                    <td style="padding:6px 10px;font-size:12px">${escapeHtml(u.name)}</td>
                    <td style="padding:6px 10px;font-size:11px;color:var(--text-muted)">${escapeHtml(u.username)}</td>
                    <td style="padding:6px 10px;font-size:11px;color:var(--text-muted)">${psNames}</td>
                    <td style="padding:6px 10px;text-align:center">${riskBadge}</td>
                </tr>`;
        }).join('');

        container.innerHTML = `
            <div style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap">
                <div class="card" style="padding:10px;min-width:110px">
                    <div style="font-size:11px;color:var(--text-muted)">System Admins</div>
                    <div style="font-size:24px;font-weight:700;color:var(--accent-red)">${sysAdmins.length}</div>
                </div>
                <div class="card" style="padding:10px;min-width:110px">
                    <div style="font-size:11px;color:var(--text-muted)">Modify All Users</div>
                    <div style="font-size:24px;font-weight:700;color:var(--accent-red)">${modifyAllCount}</div>
                </div>
                <div class="card" style="padding:10px;min-width:110px">
                    <div style="font-size:11px;color:var(--text-muted)">View All Only</div>
                    <div style="font-size:24px;font-weight:700;color:var(--accent-orange)">${viewAllOnlyCount}</div>
                </div>
                <div class="card" style="padding:10px;min-width:110px">
                    <div style="font-size:11px;color:var(--text-muted)">Total Elevated</div>
                    <div style="font-size:24px;font-weight:700;color:var(--accent-yellow)">${sysAdmins.length + elevatedArr.length}</div>
                </div>
            </div>

            <div class="section-title" style="margin-bottom:8px">System Administrators (${sysAdmins.length})</div>
            ${sysAdmins.length === 0 ? '<div class="empty-state-sm">No active system administrators found</div>' : `
            <div style="overflow-x:auto;margin-bottom:16px;max-height:220px;overflow-y:auto">
                <table style="width:100%;border-collapse:collapse;font-size:12px">
                    <thead>
                        <tr style="border-bottom:1px solid var(--border-color);position:sticky;top:0;background:var(--bg-secondary)">
                            <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Name</th>
                            <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Username</th>
                            <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Email</th>
                            <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Last Login</th>
                            <th style="padding:6px 10px;text-align:center;color:var(--text-muted);font-weight:500">Risk</th>
                        </tr>
                    </thead>
                    <tbody>${adminRows}</tbody>
                </table>
            </div>`}

            <div class="section-title" style="margin-bottom:8px">Elevated Permission Set Users (${elevatedArr.length})</div>
            ${elevatedArr.length === 0 ? '<div class="empty-state-sm">No users with elevated permission sets found</div>' : `
            <div style="overflow-x:auto;max-height:220px;overflow-y:auto">
                <table style="width:100%;border-collapse:collapse;font-size:12px">
                    <thead>
                        <tr style="border-bottom:1px solid var(--border-color);position:sticky;top:0;background:var(--bg-secondary)">
                            <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Name</th>
                            <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Username</th>
                            <th style="padding:6px 10px;text-align:left;color:var(--text-muted);font-weight:500">Permission Sets</th>
                            <th style="padding:6px 10px;text-align:center;color:var(--text-muted);font-weight:500">Risk Level</th>
                        </tr>
                    </thead>
                    <tbody>${elevatedRows}</tbody>
                </table>
            </div>`}`;
    },

    exportSuperUserCSV() {
        const { sysAdmins, elevatedUsers } = this._superUserData;
        if (!sysAdmins.length && !elevatedUsers.length) {
            showToast('No data to export. Run the report first.', 'error');
            return;
        }

        let csv = 'Type,Name,Username,Email,LastLoginDate,RiskLevel,Detail\n';

        for (const u of sysAdmins) {
            const lastLogin = u.LastLoginDate ? new Date(u.LastLoginDate).toISOString() : '';
            csv += `"System Admin","${(u.Name || '').replace(/"/g, '""')}","${(u.Username || '').replace(/"/g, '""')}","${(u.Email || '').replace(/"/g, '""')}","${lastLogin}","HIGH","System Administrator Profile"\n`;
        }

        const elevatedByUser = {};
        for (const psa of elevatedUsers) {
            const uid = psa.AssigneeId;
            if (!elevatedByUser[uid]) {
                elevatedByUser[uid] = {
                    name: psa.Assignee?.Name || '',
                    username: psa.Assignee?.Username || '',
                    permsets: [],
                    modifyAll: false,
                    viewAll: false
                };
            }
            elevatedByUser[uid].permsets.push(psa.PermissionSet?.Name || '');
            if (psa.PermissionSet?.PermissionsModifyAllData) elevatedByUser[uid].modifyAll = true;
            if (psa.PermissionSet?.PermissionsViewAllData) elevatedByUser[uid].viewAll = true;
        }

        for (const u of Object.values(elevatedByUser)) {
            const risk = u.modifyAll ? 'HIGH' : 'MEDIUM';
            const psStr = u.permsets.join('; ').replace(/"/g, '""');
            csv += `"Perm Set","${u.name.replace(/"/g, '""')}","${u.username.replace(/"/g, '""')}","","","${risk}","${psStr}"\n`;
        }

        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `super_user_report_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('CSV exported!', 'success');
    },

    // ============================================================
    // Sub-tab 4: Approval Processes
    // ============================================================

    async loadApprovals() {
        const btn = document.getElementById('btn-ri-load-approvals');
        const container = document.getElementById('ri-approvals-list');

        btn.disabled = true;
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading approval processes...</div>';
        setStatus('Loading approval processes...');

        try {
            const v = this.state.apiVersion;
            const query = "SELECT Id, Name, DeveloperName, SobjectType, ProcessOrder, Active, Description FROM ProcessDefinition WHERE Type = 'Approval' ORDER BY SobjectType, Name";

            const result = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent(query),
                method: 'GET'
            });

            const approvals = result.records || [];
            this.state.approvals = approvals;

            if (approvals.length === 0) {
                container.innerHTML = '<div class="empty-state-sm">No approval processes found</div>';
                setStatus('No approval processes found');
                return;
            }

            this.renderApprovals(approvals);
            setStatus(`Loaded ${approvals.length} approval process(es)`);
        } catch (err) {
            container.innerHTML = `<div class="empty-state-sm" style="color:var(--accent-red)">Error: ${escapeHtml(err.message)}</div>`;
            showToast('Failed to load approvals: ' + err.message, 'error');
            setStatus('Failed to load approvals');
        } finally {
            btn.disabled = false;
        }
    },

    renderApprovals(approvals) {
        const container = document.getElementById('ri-approvals-list');

        // Group by SobjectType
        const groups = {};
        for (const ap of approvals) {
            const obj = ap.SobjectType || 'Unknown';
            if (!groups[obj]) groups[obj] = [];
            groups[obj].push(ap);
        }

        let html = '';
        for (const [obj, list] of Object.entries(groups)) {
            html += `
                <div class="ri-approval-group" style="margin-bottom:12px">
                    <div style="font-size:11px;font-weight:600;color:var(--accent-cyan);text-transform:uppercase;letter-spacing:0.5px;padding:4px 0;border-bottom:1px solid var(--border-color);margin-bottom:6px">
                        ${escapeHtml(obj)} <span style="color:var(--text-muted);font-weight:400">(${list.length})</span>
                    </div>
                    ${list.map(ap => this._renderApprovalItem(ap)).join('')}
                </div>`;
        }

        container.innerHTML = html;

        // Attach expand/collapse and toggle listeners
        container.querySelectorAll('.ri-approval-item').forEach(item => {
            const header = item.querySelector('.ri-approval-header');
            header.addEventListener('click', () => this.toggleApprovalExpand(item, header.dataset.approvalId));
        });

        container.querySelectorAll('.ri-approval-toggle-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                await this.toggleApprovalActive(btn.dataset.approvalId, btn.dataset.active === 'true');
            });
        });
    },

    _renderApprovalItem(ap) {
        const activeStyle = ap.Active
            ? 'color:var(--accent-green)'
            : 'color:var(--text-muted)';
        const activeBadge = ap.Active
            ? '<span style="background:rgba(34,197,94,0.15);color:var(--accent-green);font-size:10px;padding:1px 6px;border-radius:var(--radius-sm)">Active</span>'
            : '<span style="background:var(--bg-tertiary);color:var(--text-muted);font-size:10px;padding:1px 6px;border-radius:var(--radius-sm)">Inactive</span>';

        return `
            <div class="ri-approval-item" style="border:1px solid var(--border-color);border-radius:var(--radius-sm);margin-bottom:4px;overflow:hidden">
                <div class="ri-approval-header" data-approval-id="${ap.Id}" style="display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:pointer;background:var(--bg-card);transition:background 0.15s">
                    <span style="color:var(--text-muted);font-size:11px;user-select:none">&#9656;</span>
                    <span style="font-size:12px;font-weight:500;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(ap.Name)}</span>
                    ${activeBadge}
                    <span style="font-size:10px;color:var(--text-muted)">Order: ${ap.ProcessOrder ?? 'N/A'}</span>
                    <button class="btn btn-sm btn-ghost ri-approval-toggle-btn" data-approval-id="${ap.Id}" data-active="${ap.Active}" style="font-size:10px;padding:2px 6px">
                        ${ap.Active ? 'Deactivate' : 'Activate'}
                    </button>
                </div>
                <div class="ri-approval-steps" data-approval-id="${ap.Id}" style="display:none;padding:8px 12px;background:var(--bg-primary);border-top:1px solid var(--border-color)">
                    <div class="loading-state" style="font-size:11px"><div class="spinner"></div>Loading steps...</div>
                </div>
                ${ap.Description ? `<div style="padding:4px 12px 6px;font-size:11px;color:var(--text-muted);font-style:italic;background:var(--bg-card)">${escapeHtml(ap.Description)}</div>` : ''}
            </div>`;
    },

    async toggleApprovalExpand(item, approvalId) {
        const stepsDiv = item.querySelector(`.ri-approval-steps[data-approval-id="${approvalId}"]`);
        const arrow = item.querySelector('.ri-approval-header span');
        const isOpen = stepsDiv.style.display !== 'none';

        if (isOpen) {
            stepsDiv.style.display = 'none';
            if (arrow) arrow.innerHTML = '&#9656;';
            return;
        }

        stepsDiv.style.display = '';
        if (arrow) arrow.innerHTML = '&#9662;';

        // Only load once
        if (stepsDiv.dataset.loaded === 'true') return;

        try {
            const v = this.state.apiVersion;
            const query = `SELECT Id, Name, DeveloperName FROM ProcessNode WHERE ProcessDefinitionId = '${approvalId}' ORDER BY Name`;
            const result = await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/query?q=` + encodeURIComponent(query),
                method: 'GET'
            });

            const steps = result.records || [];
            stepsDiv.dataset.loaded = 'true';

            if (steps.length === 0) {
                stepsDiv.innerHTML = '<div style="font-size:11px;color:var(--text-muted)">No steps defined</div>';
                return;
            }

            stepsDiv.innerHTML = `
                <div style="font-size:11px;font-weight:500;color:var(--text-secondary);margin-bottom:6px">Approval Steps (${steps.length})</div>
                ${steps.map((s, i) => `
                    <div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--border-color)">
                        <span style="background:var(--accent-blue);color:#fff;font-size:10px;width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0">${i + 1}</span>
                        <span style="font-size:11px;color:var(--text-secondary)">${escapeHtml(s.Name)}</span>
                        <span style="font-size:10px;color:var(--text-muted);margin-left:auto;font-family:var(--font-mono)">${escapeHtml(s.DeveloperName)}</span>
                    </div>`).join('')}`;
        } catch (err) {
            stepsDiv.innerHTML = `<div style="font-size:11px;color:var(--accent-red)">Failed to load steps: ${escapeHtml(err.message)}</div>`;
        }
    },

    async toggleApprovalActive(approvalId, currentActive) {
        const btn = document.querySelector(`.ri-approval-toggle-btn[data-approval-id="${approvalId}"]`);
        if (btn) btn.disabled = true;

        try {
            const v = this.state.apiVersion;
            await sendMessage({
                action: 'apiRequest',
                path: `/services/data/${v}/sobjects/ProcessDefinition/${approvalId}`,
                method: 'PATCH',
                body: { Active: !currentActive }
            });

            // Update state
            const ap = this.state.approvals.find(a => a.Id === approvalId);
            if (ap) ap.Active = !currentActive;

            showToast(`Approval process ${!currentActive ? 'activated' : 'deactivated'}`, 'success');

            // Re-render
            this.renderApprovals(this.state.approvals);
        } catch (err) {
            showToast('Failed to toggle approval: ' + err.message, 'error');
            if (btn) btn.disabled = false;
        }
    }
};

// ============================================================
// Event Listeners
// ============================================================

document.addEventListener('tabActivated', e => {
    if (e.detail.tab === 'reports-insights') ReportsInsights.onActivate();
});

document.addEventListener('orgSwitched', () => ReportsInsights.reset());

document.addEventListener('DOMContentLoaded', () => ReportsInsights.init());

window.ReportsInsights = ReportsInsights;
