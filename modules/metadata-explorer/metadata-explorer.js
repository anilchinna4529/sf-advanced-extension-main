/**
 * Metadata Explorer Module
 * Browse and search Salesforce org metadata — with History Tracking column
 */

const MetadataExplorer = {
    objects: [],
    currentObject: null,
    currentFields: [],
    // Sorting state for fields table
    sortCol: 'name',
    sortDir: 1,     // 1 = asc, -1 = desc
    showHistoryOnly: false,

    init() {
        document.getElementById('metadata-search').addEventListener('input', (e) => {
            this.filterObjects(e.target.value);
        });

        document.getElementById('btn-refresh-metadata').addEventListener('click', () => {
            this.loadObjects(true);
        });

        document.addEventListener('tabActivated', (e) => {
            if (e.detail.tab === 'metadata-explorer' && this.objects.length === 0) {
                this.loadObjects();
            }
        });
    },

    async loadObjects(forceRefresh = false) {
        const container = document.getElementById('object-list');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading objects...</div>';

        try {
            let data;
            if (forceRefresh) {
                data = await sendMessage({ action: 'refreshMetadata' });
            } else {
                data = await sendMessage({ action: 'describeGlobal' });
            }

            if (data && data.sobjects) {
                this.objects = data.sobjects.sort((a, b) => a.name.localeCompare(b.name));
                this.renderObjects(this.objects);
                setStatus(`Loaded ${this.objects.length} objects`);
            }
        } catch (error) {
            container.innerHTML = `<div class="empty-state-sm">❌ ${error.message}</div>`;
        }
    },

    renderObjects(objects) {
        const container = document.getElementById('object-list');
        container.innerHTML = objects.map(obj => `
      <div class="object-item" data-object="${obj.name}" title="${obj.label}">
        <span class="object-item-name">${obj.name}</span>
        ${obj.custom ? '<span class="object-item-badge">Custom</span>' : ''}
      </div>
    `).join('');

        container.querySelectorAll('.object-item').forEach(item => {
            item.addEventListener('click', () => {
                container.querySelectorAll('.object-item').forEach(i => i.classList.remove('active'));
                item.classList.add('active');
                this.loadObjectDetail(item.dataset.object);
            });
        });
    },

    filterObjects(query) {
        if (!query) {
            this.renderObjects(this.objects);
            return;
        }
        const q = query.toLowerCase();
        const filtered = this.objects.filter(o =>
            o.name.toLowerCase().includes(q) ||
            (o.label && o.label.toLowerCase().includes(q))
        );
        this.renderObjects(filtered);
    },

    async loadObjectDetail(objectName) {
        const container = document.getElementById('object-detail');
        container.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading metadata...</div>';
        this.currentObject = objectName;
        this.sortCol = 'name';
        this.sortDir = 1;
        this.showHistoryOnly = false;

        try {
            const data = await sendMessage({ action: 'describeSObject', sobject: objectName });
            this.currentFields = data.fields || [];
            this.renderObjectDetail(data);
        } catch (error) {
            container.innerHTML = `<div class="empty-state"><p>❌ ${error.message}</p></div>`;
        }
    },

    renderObjectDetail(data) {
        const container = document.getElementById('object-detail');
        const fields = data.fields || [];
        const childRelationships = data.childRelationships || [];
        const historyCount = fields.filter(f => f.trackHistory).length;

        container.innerHTML = `
      <div class="object-detail-header">
        <h3>
          ${data.name}
          ${data.custom ? '<span class="badge">Custom</span>' : ''}
        </h3>
        <div class="object-detail-meta">
          <span>Label: ${data.label}</span>
          <span>Fields: ${fields.length}</span>
          <span>Children: ${childRelationships.length}</span>
          <span>Queryable: ${data.queryable ? '✅' : '❌'}</span>
          ${historyCount > 0 ? `<span style="color:var(--accent-cyan)">History tracked: ${historyCount}</span>` : ''}
        </div>
      </div>

      <div class="detail-tabs">
        <button class="detail-tab active" data-detail-tab="fields">Fields (${fields.length})</button>
        <button class="detail-tab" data-detail-tab="relationships">Relationships (${childRelationships.length})</button>
        <button class="detail-tab" data-detail-tab="info">Info</button>
      </div>

      <div class="detail-content" id="detail-fields">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap">
          <input type="text" id="field-filter" placeholder="Filter fields…" style="flex:1;min-width:120px">
          <label style="display:flex;align-items:center;gap:4px;font-size:11px;color:var(--text-secondary);cursor:pointer;white-space:nowrap">
            <input type="checkbox" id="field-history-only" style="accent-color:var(--accent-cyan)">
            History tracked only
          </label>
          <span style="font-size:10px;color:var(--text-muted)">Click column header to sort</span>
        </div>
        <div class="table-container">
          <table class="data-table sortable-table" id="fields-table">
            <thead>
              <tr>
                <th class="sortable-col" data-col="name" style="cursor:pointer;user-select:none">API Name <span class="sort-icon" id="sort-icon-name">↑</span></th>
                <th class="sortable-col" data-col="label" style="cursor:pointer;user-select:none">Label <span class="sort-icon" id="sort-icon-label"></span></th>
                <th class="sortable-col" data-col="type" style="cursor:pointer;user-select:none">Type <span class="sort-icon" id="sort-icon-type"></span></th>
                <th class="sortable-col" data-col="required" style="cursor:pointer;user-select:none">Required <span class="sort-icon" id="sort-icon-required"></span></th>
                <th class="sortable-col" data-col="trackHistory" style="cursor:pointer;user-select:none;color:var(--accent-cyan)">History Tracking <span class="sort-icon" id="sort-icon-trackHistory"></span></th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="fields-tbody">
            </tbody>
          </table>
        </div>
      </div>

      <div class="detail-content" id="detail-relationships" style="display:none">
        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Relationship</th>
                <th>Child Object</th>
                <th>Field</th>
              </tr>
            </thead>
            <tbody>
              ${childRelationships.filter(r => r.relationshipName).map(r => `
                <tr>
                  <td><span class="text-mono" style="font-size:11px">${r.relationshipName}</span></td>
                  <td>${r.childSObject}</td>
                  <td>${r.field}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="detail-content" id="detail-info" style="display:none">
        <div class="debug-result-card">
          <p><strong>API Name:</strong> ${data.name}</p>
          <p><strong>Label:</strong> ${data.label}</p>
          <p><strong>Key Prefix:</strong> ${data.keyPrefix || 'N/A'}</p>
          <p><strong>Custom:</strong> ${data.custom ? 'Yes' : 'No'}</p>
          <p><strong>Queryable:</strong> ${data.queryable ? 'Yes' : 'No'}</p>
          <p><strong>Createable:</strong> ${data.createable ? 'Yes' : 'No'}</p>
          <p><strong>Updateable:</strong> ${data.updateable ? 'Yes' : 'No'}</p>
          <p><strong>Deletable:</strong> ${data.deletable ? 'Yes' : 'No'}</p>
          <p><strong>Searchable:</strong> ${data.searchable ? 'Yes' : 'No'}</p>
          <p><strong>Fields with History Tracking:</strong> ${historyCount} / ${fields.length}</p>
        </div>
      </div>
    `;

        // Render initial field rows
        this._renderFieldRows();

        // Detail tab switching
        container.querySelectorAll('.detail-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                container.querySelectorAll('.detail-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                container.querySelectorAll('.detail-content').forEach(c => c.style.display = 'none');
                document.getElementById(`detail-${tab.dataset.detailTab}`).style.display = '';
            });
        });

        // Column sort
        container.querySelectorAll('.sortable-col').forEach(th => {
            th.addEventListener('click', () => {
                const col = th.dataset.col;
                if (this.sortCol === col) {
                    this.sortDir = -this.sortDir;
                } else {
                    this.sortCol = col;
                    this.sortDir = 1;
                }
                this._renderFieldRows();
                this._updateSortIcons();
            });
        });

        // Text filter
        const fieldFilter = document.getElementById('field-filter');
        if (fieldFilter) {
            fieldFilter.addEventListener('input', () => this._renderFieldRows());
        }

        // History-only toggle
        const historyOnly = document.getElementById('field-history-only');
        if (historyOnly) {
            historyOnly.addEventListener('change', (e) => {
                this.showHistoryOnly = e.target.checked;
                this._renderFieldRows();
            });
        }

        // Copy field buttons (delegated)
        container.querySelector('#detail-fields').addEventListener('click', (e) => {
            const btn = e.target.closest('.copy-field-btn');
            if (btn) {
                navigator.clipboard.writeText(btn.dataset.field);
                showToast(`Copied: ${btn.dataset.field}`, 'success');
            }
        });

        this._updateSortIcons();
    },

    _renderFieldRows() {
        const tbody = document.getElementById('fields-tbody');
        if (!tbody) return;

        const textQ = (document.getElementById('field-filter')?.value || '').toLowerCase();

        let fields = [...this.currentFields];

        // History-only filter
        if (this.showHistoryOnly) {
            fields = fields.filter(f => f.trackHistory);
        }

        // Text filter
        if (textQ) {
            fields = fields.filter(f =>
                f.name.toLowerCase().includes(textQ) ||
                (f.label || '').toLowerCase().includes(textQ)
            );
        }

        // Sort
        fields.sort((a, b) => {
            let va, vb;
            switch (this.sortCol) {
                case 'name':     va = a.name;  vb = b.name; break;
                case 'label':    va = (a.label || '').toLowerCase(); vb = (b.label || '').toLowerCase(); break;
                case 'type':     va = a.type;  vb = b.type; break;
                case 'required': va = (!a.nillable && !a.defaultedOnCreate) ? 0 : 1; vb = (!b.nillable && !b.defaultedOnCreate) ? 0 : 1; break;
                case 'trackHistory': va = a.trackHistory ? 0 : 1; vb = b.trackHistory ? 0 : 1; break;
                default:         va = a.name; vb = b.name;
            }
            if (va < vb) return -this.sortDir;
            if (va > vb) return this.sortDir;
            return 0;
        });

        tbody.innerHTML = fields.map(f => {
            const isRequired = !f.nillable && !f.defaultedOnCreate;
            const hasHistory = !!f.trackHistory;
            return `
                <tr>
                  <td><span class="text-mono" style="font-size:11px">${f.name}</span></td>
                  <td>${f.label || '-'}</td>
                  <td><span class="badge">${f.type}</span></td>
                  <td>${isRequired ? '✅' : ''}</td>
                  <td style="text-align:center">
                    ${hasHistory
                        ? '<span style="color:var(--accent-cyan);font-weight:600;font-size:11px">Yes</span>'
                        : '<span style="color:var(--text-muted);font-size:11px">No</span>'}
                  </td>
                  <td>
                    <button class="btn btn-sm btn-ghost copy-field-btn" data-field="${f.name}" title="Copy API name">📋</button>
                  </td>
                </tr>`;
        }).join('') || `<tr><td colspan="6" style="text-align:center;padding:12px;color:var(--text-muted);font-size:11px">No fields match filter</td></tr>`;
    },

    _updateSortIcons() {
        const cols = ['name', 'label', 'type', 'required', 'trackHistory'];
        cols.forEach(col => {
            const icon = document.getElementById(`sort-icon-${col}`);
            if (!icon) return;
            if (col === this.sortCol) {
                icon.textContent = this.sortDir === 1 ? '↑' : '↓';
                icon.style.color = 'var(--accent-blue)';
            } else {
                icon.textContent = '';
            }
        });
    }
};

// Auto-init
document.addEventListener('DOMContentLoaded', () => MetadataExplorer.init());

document.addEventListener('orgSwitched', () => {
    MetadataExplorer.objects = [];
    MetadataExplorer.currentObject = null;
    MetadataExplorer.currentFields = [];
    const objList = document.getElementById('object-list');
    if (objList) objList.innerHTML = '<div class="empty-state-sm">Select an org and load objects</div>';
    const fieldsPanel = document.getElementById('fields-panel');
    if (fieldsPanel) fieldsPanel.innerHTML = '';
    const metaSearch = document.getElementById('metadata-search');
    if (metaSearch) metaSearch.value = '';
    // Reload objects for the new org
    MetadataExplorer.loadObjects();
});

if (typeof window !== 'undefined') {
    window.MetadataExplorer = MetadataExplorer;
}
