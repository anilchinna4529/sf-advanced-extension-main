/**
 * SOQL Builder Module
 * Visual SOQL query builder with field selection, relationships, and filters
 */

const SOQLBuilder = {
    selectedObject: null,
    objectMetadata: null,
    selectedFields: new Set(['Id']),
    selectedRelationships: [],
    // Map of relName -> { objectName, relType, fields: [], selectedFields: Set }
    relationshipFields: new Map(),
    filters: [],
    allObjects: [],

    init() {
        const objectSearch = document.getElementById('soql-object-search');
        const objectDropdown = document.getElementById('soql-object-dropdown');
        const fieldSearch = document.getElementById('soql-field-search');
        const orderBySelect = document.getElementById('soql-orderby');
        const orderDirSelect = document.getElementById('soql-order-dir');
        const limitInput = document.getElementById('soql-limit');

        // Object search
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

        // Field search filter
        if (fieldSearch) {
            fieldSearch.addEventListener('input', (e) => this.filterFields(e.target.value));
        }

        // Add filter button
        document.getElementById('btn-add-filter').addEventListener('click', () => this.addFilter());

        // Copy query
        document.getElementById('btn-copy-query').addEventListener('click', () => {
            const query = this.generateQuery();
            navigator.clipboard.writeText(query);
            showToast('Query copied!', 'success');
        });

        // Run query from builder
        document.getElementById('btn-run-builder-query').addEventListener('click', () => {
            const query = this.generateQuery();
            document.getElementById('soql-editor').value = query;
            switchTab('query-runner');
            setTimeout(() => document.getElementById('btn-execute-query').click(), 100);
        });

        // Query options
        orderBySelect?.addEventListener('change', () => this.updateQuery());
        orderDirSelect?.addEventListener('change', () => this.updateQuery());
        limitInput?.addEventListener('input', () => this.updateQuery());

        // Load objects when tab activates
        document.addEventListener('tabActivated', (e) => {
            if (e.detail.tab === 'soql-builder') {
                this.resetForNewOrg();
            }
        });

        // Listen for org switches
        document.addEventListener('orgSwitched', () => {
            this.resetForNewOrg();
        });
    },

    async resetForNewOrg() {
        this.allObjects = [];
        this.selectedObject = null;
        this.objectMetadata = null;
        this.selectedFields = new Set(['Id']);
        this.selectedRelationships = [];
        this.relationshipFields = new Map();
        this.filters = [];

        const objectSearch = document.getElementById('soql-object-search');
        if (objectSearch) objectSearch.value = '';
        document.getElementById('soql-object-dropdown')?.classList.remove('visible');

        document.getElementById('soql-fields-section').style.display = 'none';
        document.getElementById('soql-relationships-section').style.display = 'none';
        document.getElementById('soql-rel-fields-section').style.display = 'none';
        document.getElementById('soql-filters-section').style.display = 'none';
        document.getElementById('soql-options-section').style.display = 'none';

        this.updateQuery();
        await this.loadObjects();
    },

    async loadObjects() {
        try {
            const data = await sendMessage({ action: 'describeGlobal' });
            if (data && data.sobjects) {
                this.allObjects = data.sobjects
                    .filter(o => o.queryable)
                    .sort((a, b) => a.name.localeCompare(b.name));
            }
        } catch (error) {
            console.log('Could not load objects:', error.message);
        }
    },

    searchObjects(query) {
        const dropdown = document.getElementById('soql-object-dropdown');
        const q = (query || '').toLowerCase();
        const filtered = this.allObjects.filter(o =>
            o.name.toLowerCase().includes(q) ||
            (o.label && o.label.toLowerCase().includes(q))
        ).slice(0, 20);

        if (filtered.length === 0) {
            dropdown.classList.remove('visible');
            return;
        }

        dropdown.innerHTML = filtered.map(o => `
      <div class="search-dropdown-item" data-name="${o.name}">
        <span class="item-label">${o.label || o.name}</span>
        <span class="item-api">${o.name}</span>
      </div>
    `).join('');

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
        document.getElementById('soql-object-search').value = objectName;
        this.selectedFields = new Set(['Id']);
        this.selectedRelationships = [];
        this.relationshipFields = new Map();
        this.filters = [];

        document.getElementById('soql-fields-section').style.display = '';
        document.getElementById('soql-relationships-section').style.display = '';
        document.getElementById('soql-rel-fields-section').style.display = 'none';
        document.getElementById('soql-filters-section').style.display = '';
        document.getElementById('soql-options-section').style.display = '';
        document.getElementById('rel-fields-container').innerHTML = '';

        try {
            const data = await sendMessage({ action: 'describeSObject', sobject: objectName });
            this.objectMetadata = data;
            this.renderFields(data.fields || []);
            this.renderRelationships(data);
            this.renderOrderBy(data.fields || []);
            this.updateQuery();
        } catch (error) {
            showToast(`Failed to load ${objectName}: ${error.message}`, 'error');
        }
    },

    renderFields(fields) {
        const container = document.getElementById('available-fields');
        const sortedFields = [...fields].sort((a, b) => a.name.localeCompare(b.name));

        container.innerHTML = sortedFields.map(f => `
      <div class="field-item ${this.selectedFields.has(f.name) ? 'selected' : ''}" data-field="${f.name}">
        <input type="checkbox" ${this.selectedFields.has(f.name) ? 'checked' : ''}>
        <span class="field-item-name">${f.name}</span>
        <span class="field-item-type">${f.type}</span>
      </div>
    `).join('');

        container.querySelectorAll('.field-item').forEach(item => {
            item.addEventListener('click', () => {
                const field = item.dataset.field;
                if (this.selectedFields.has(field)) {
                    this.selectedFields.delete(field);
                    item.classList.remove('selected');
                    item.querySelector('input').checked = false;
                } else {
                    this.selectedFields.add(field);
                    item.classList.add('selected');
                    item.querySelector('input').checked = true;
                }
                this.updateSelectedFieldsUI();
                this.updateQuery();
            });
        });

        this.updateSelectedFieldsUI();
    },

    updateSelectedFieldsUI() {
        const container = document.getElementById('selected-fields');
        const countBadge = document.getElementById('field-count');
        countBadge.textContent = this.selectedFields.size;

        container.innerHTML = Array.from(this.selectedFields).map(f => `
      <span class="field-chip">
        ${f}
        <span class="field-chip-remove" data-remove-field="${f}">×</span>
      </span>
    `).join('');

        container.querySelectorAll('.field-chip-remove').forEach(btn => {
            btn.addEventListener('click', () => {
                this.selectedFields.delete(btn.dataset.removeField);
                this.updateSelectedFieldsUI();
                this.renderFields(this.objectMetadata?.fields || []);
                this.updateQuery();
            });
        });
    },

    filterFields(query) {
        const q = query.toLowerCase();
        document.querySelectorAll('#available-fields .field-item').forEach(item => {
            const name = item.dataset.field.toLowerCase();
            item.style.display = name.includes(q) ? '' : 'none';
        });
    },

    renderRelationships(metadata) {
        const container = document.getElementById('relationship-list');
        const childRels = (metadata.childRelationships || []).filter(r => r.relationshipName);
        const parentRels = (metadata.fields || []).filter(f => f.type === 'reference' && f.relationshipName);

        let html = '';

        parentRels.forEach(f => {
            const relatedObj = f.referenceTo?.[0] || '';
            const isSelf = relatedObj === this.selectedObject;
            const isAlreadySelected = this.selectedRelationships.some(r => r.name === f.relationshipName);
            html += `
        <div class="relationship-item${isAlreadySelected ? ' selected' : ''}${isSelf ? ' rel-self' : ''}" data-rel-type="parent" data-rel-name="${f.relationshipName}" data-rel-object="${relatedObj}" ${isSelf ? 'title="Self-referencing — cannot select"' : ''}>
          <input type="checkbox" ${isAlreadySelected ? 'checked' : ''} ${isSelf ? 'disabled' : ''}>
          <span class="rel-direction">↑ Parent</span>
          <span class="rel-name">${f.relationshipName} → ${relatedObj}${isSelf ? ' <span style="color:var(--text-muted);font-size:9px">(self)</span>' : ''}</span>
          <span class="rel-loading" style="display:none;margin-left:auto;font-size:10px;color:var(--text-muted)">Loading...</span>
        </div>
      `;
        });

        childRels.slice(0, 15).forEach(r => {
            const isSelf = r.childSObject === this.selectedObject;
            const isAlreadySelected = this.selectedRelationships.some(rel => rel.name === r.relationshipName);
            html += `
        <div class="relationship-item${isAlreadySelected ? ' selected' : ''}${isSelf ? ' rel-self' : ''}" data-rel-type="child" data-rel-name="${r.relationshipName}" data-rel-object="${r.childSObject}" ${isSelf ? 'title="Self-referencing — cannot select"' : ''}>
          <input type="checkbox" ${isAlreadySelected ? 'checked' : ''} ${isSelf ? 'disabled' : ''}>
          <span class="rel-direction">↓ Child</span>
          <span class="rel-name">${r.relationshipName} → ${r.childSObject}${isSelf ? ' <span style="color:var(--text-muted);font-size:9px">(self)</span>' : ''}</span>
          <span class="rel-loading" style="display:none;margin-left:auto;font-size:10px;color:var(--text-muted)">Loading...</span>
        </div>
      `;
        });

        container.innerHTML = html || '<div class="empty-state-sm">No relationships found</div>';

        container.querySelectorAll('.relationship-item').forEach(item => {
            item.addEventListener('click', async (e) => {
                if (e.target.tagName === 'INPUT') return; // handled by change
                const cb = item.querySelector('input');
                cb.checked = !cb.checked;
                await this._handleRelationshipToggle(item, cb.checked);
            });

            item.querySelector('input').addEventListener('change', async (e) => {
                e.stopPropagation();
                await this._handleRelationshipToggle(item, e.target.checked);
            });
        });
    },

    async _handleRelationshipToggle(item, isChecked) {
        const relInfo = {
            type: item.dataset.relType,
            name: item.dataset.relName,
            object: item.dataset.relObject
        };

        item.classList.toggle('selected', isChecked);

        if (isChecked) {
            // Prevent duplicate: already in list
            if (this.selectedRelationships.some(r => r.name === relInfo.name)) {
                item.classList.add('selected');
                return;
            }

            // Prevent self-reference: related object is same as currently selected object
            if (relInfo.object === this.selectedObject) {
                item.classList.remove('selected');
                item.querySelector('input').checked = false;
                showToast(`Self-referencing relationship "${relInfo.name}" skipped — target is the same object`, 'info');
                return;
            }

            this.selectedRelationships.push(relInfo);

            // Load related object fields
            if (!this.relationshipFields.has(relInfo.name)) {
                const loadingEl = item.querySelector('.rel-loading');
                if (loadingEl) loadingEl.style.display = '';
                try {
                    const data = await sendMessage({ action: 'describeSObject', sobject: relInfo.object });
                    const fields = (data.fields || []).sort((a, b) => a.name.localeCompare(b.name));
                    const defaultSelected = new Set(
                        fields.filter(f => f.name === 'Id' || f.name === 'Name').map(f => f.name)
                    );
                    this.relationshipFields.set(relInfo.name, {
                        objectName: relInfo.object,
                        relType: relInfo.type,
                        fields,
                        selectedFields: defaultSelected
                    });
                } catch (err) {
                    showToast(`Could not load ${relInfo.object} fields`, 'error');
                } finally {
                    if (loadingEl) loadingEl.style.display = 'none';
                }
            }
        } else {
            this.selectedRelationships = this.selectedRelationships.filter(r => r.name !== relInfo.name);
            this.relationshipFields.delete(relInfo.name);
        }

        this.renderRelationshipFieldPanels();
        this.updateQuery();
    },

    renderRelationshipFieldPanels() {
        const section = document.getElementById('soql-rel-fields-section');
        const container = document.getElementById('rel-fields-container');

        if (this.selectedRelationships.length === 0) {
            section.style.display = 'none';
            container.innerHTML = '';
            return;
        }

        section.style.display = '';
        container.innerHTML = '';

        this.selectedRelationships.forEach(rel => {
            const relData = this.relationshipFields.get(rel.name);
            if (!relData) return;

            const panel = document.createElement('div');
            panel.className = 'rel-field-panel';
            panel.dataset.relName = rel.name;

            const selectedCount = relData.selectedFields.size;
            const dirIcon = rel.type === 'parent' ? '↑' : '↓';
            const dirLabel = rel.type === 'parent' ? 'Parent' : 'Child';

            panel.innerHTML = `
        <div class="rel-field-panel-header" data-rel="${rel.name}">
          <span class="rel-panel-icon">${dirIcon}</span>
          <span class="rel-panel-title">${rel.name} <span style="color:var(--text-muted);font-size:10px">(${relData.objectName})</span></span>
          <span class="rel-panel-badge">${selectedCount} field${selectedCount !== 1 ? 's' : ''}</span>
          <span class="rel-panel-toggle">▼</span>
        </div>
        <div class="rel-field-panel-body" id="rel-panel-body-${rel.name}">
          <input type="text" class="rel-field-search" placeholder="Search fields..." data-rel="${rel.name}" style="margin-bottom:6px;width:100%;box-sizing:border-box;background:var(--bg-input);border:1px solid var(--border-color);border-radius:var(--radius-sm);color:var(--text-primary);padding:5px 8px;font-size:11px">
          <div class="rel-field-chips" id="rel-chips-${rel.name}"></div>
          <div class="field-list rel-field-list" id="rel-field-list-${rel.name}">
            ${relData.fields.map(f => `
              <div class="field-item ${relData.selectedFields.has(f.name) ? 'selected' : ''}" data-rel="${rel.name}" data-field="${f.name}">
                <input type="checkbox" ${relData.selectedFields.has(f.name) ? 'checked' : ''}>
                <span class="field-item-name">${f.name}</span>
                <span class="field-item-type">${f.type}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;

            container.appendChild(panel);

            // Toggle collapse
            panel.querySelector('.rel-field-panel-header').addEventListener('click', () => {
                const body = panel.querySelector('.rel-field-panel-body');
                const toggle = panel.querySelector('.rel-panel-toggle');
                const isOpen = body.style.display !== 'none';
                body.style.display = isOpen ? 'none' : '';
                toggle.textContent = isOpen ? '▶' : '▼';
            });

            // Field search within this panel
            panel.querySelector('.rel-field-search').addEventListener('input', (e) => {
                const q = e.target.value.toLowerCase();
                panel.querySelectorAll('.rel-field-list .field-item').forEach(fi => {
                    fi.style.display = fi.dataset.field.toLowerCase().includes(q) ? '' : 'none';
                });
            });

            // Field selection
            panel.querySelectorAll('.rel-field-list .field-item').forEach(fieldItem => {
                fieldItem.addEventListener('click', () => {
                    const fieldName = fieldItem.dataset.field;
                    const relName = fieldItem.dataset.rel;
                    const relData = this.relationshipFields.get(relName);
                    if (!relData) return;

                    if (relData.selectedFields.has(fieldName)) {
                        relData.selectedFields.delete(fieldName);
                        fieldItem.classList.remove('selected');
                        fieldItem.querySelector('input').checked = false;
                    } else {
                        relData.selectedFields.add(fieldName);
                        fieldItem.classList.add('selected');
                        fieldItem.querySelector('input').checked = true;
                    }

                    this._updateRelPanelBadge(relName, relData.selectedFields.size);
                    this._updateRelChips(relName, relData);
                    this.updateQuery();
                });
            });

            // Render chips
            this._updateRelChips(rel.name, relData);
        });
    },

    _updateRelPanelBadge(relName, count) {
        const panel = document.querySelector(`.rel-field-panel[data-rel-name="${relName}"]`);
        if (panel) {
            const badge = panel.querySelector('.rel-panel-badge');
            if (badge) badge.textContent = `${count} field${count !== 1 ? 's' : ''}`;
        }
    },

    _updateRelChips(relName, relData) {
        const chipsEl = document.getElementById(`rel-chips-${relName}`);
        if (!chipsEl) return;
        chipsEl.innerHTML = Array.from(relData.selectedFields).map(f => `
      <span class="field-chip rel-chip">
        ${f}
        <span class="field-chip-remove" data-rel="${relName}" data-remove-rel-field="${f}">×</span>
      </span>
    `).join('');

        chipsEl.querySelectorAll('.field-chip-remove').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const relName = btn.dataset.rel;
                const fieldName = btn.dataset.removeRelField;
                const relData = this.relationshipFields.get(relName);
                if (!relData) return;

                relData.selectedFields.delete(fieldName);

                // Uncheck in list
                const listItem = document.querySelector(`.rel-field-list .field-item[data-rel="${relName}"][data-field="${fieldName}"]`);
                if (listItem) {
                    listItem.classList.remove('selected');
                    listItem.querySelector('input').checked = false;
                }

                this._updateRelPanelBadge(relName, relData.selectedFields.size);
                this._updateRelChips(relName, relData);
                this.updateQuery();
            });
        });
    },

    renderOrderBy(fields) {
        const select = document.getElementById('soql-orderby');
        select.innerHTML = '<option value="">-- None --</option>' +
            fields.filter(f => f.sortable).map(f =>
                `<option value="${f.name}">${f.name}</option>`
            ).join('');
    },

    addFilter() {
        const filterRows = document.getElementById('filter-rows');
        const fields = this.objectMetadata?.fields || [];
        const filterId = Date.now();

        const row = document.createElement('div');
        row.className = 'filter-row';
        row.dataset.filterId = filterId;
        row.innerHTML = `
      <select class="filter-field">
        ${fields.map(f => `<option value="${f.name}">${f.name}</option>`).join('')}
      </select>
      <select class="filter-operator">
        <option value="=">=</option>
        <option value="!=">!=</option>
        <option value="<"><</option>
        <option value=">">></option>
        <option value="<="><=</option>
        <option value=">=">>=</option>
        <option value="LIKE">LIKE</option>
        <option value="IN">IN</option>
        <option value="NOT IN">NOT IN</option>
      </select>
      <input type="text" class="filter-value" placeholder="Value...">
      <button class="filter-remove" data-filter-id="${filterId}">×</button>
    `;

        filterRows.appendChild(row);

        row.querySelectorAll('select, input').forEach(el => {
            el.addEventListener('change', () => this.updateQuery());
            el.addEventListener('input', () => this.updateQuery());
        });

        row.querySelector('.filter-remove').addEventListener('click', () => {
            row.remove();
            this.updateQuery();
        });

        this.updateQuery();
    },

    generateQuery() {
        if (!this.selectedObject) return 'SELECT Id FROM ...';

        let fields = Array.from(this.selectedFields);

        // Add parent relationship fields (user-selected)
        this.selectedRelationships.filter(r => r.type === 'parent').forEach(r => {
            const relData = this.relationshipFields.get(r.name);
            if (relData && relData.selectedFields.size > 0) {
                relData.selectedFields.forEach(f => fields.push(`${r.name}.${f}`));
            } else {
                // Fallback if metadata not yet loaded
                fields.push(`${r.name}.Id`);
                fields.push(`${r.name}.Name`);
            }
        });

        let query = `SELECT ${fields.join(', ')}`;

        // Add child subqueries with user-selected fields
        const childRels = this.selectedRelationships.filter(r => r.type === 'child');
        childRels.forEach(r => {
            const relData = this.relationshipFields.get(r.name);
            let subFields = ['Id', 'Name'];
            if (relData && relData.selectedFields.size > 0) {
                subFields = Array.from(relData.selectedFields);
            }
            query += `,\n  (SELECT ${subFields.join(', ')} FROM ${r.name})`;
        });

        query += `\nFROM ${this.selectedObject}`;

        // Filters
        const filterRows = document.querySelectorAll('#filter-rows .filter-row');
        const conditions = [];
        filterRows.forEach(row => {
            const field = row.querySelector('.filter-field').value;
            const operator = row.querySelector('.filter-operator').value;
            let value = row.querySelector('.filter-value').value;
            if (value) {
                if (!value.match(/^\d+(\.\d+)?$/) && !value.match(/^(true|false|null|TODAY|YESTERDAY|THIS_MONTH|THIS_YEAR|LAST_N_DAYS:\d+|LAST_N_MONTHS:\d+|NEXT_N_DAYS:\d+)$/i) && !value.startsWith('(')) {
                    value = `'${value}'`;
                }
                conditions.push(`${field} ${operator} ${value}`);
            }
        });

        if (conditions.length > 0) {
            query += `\nWHERE ${conditions.join('\nAND ')}`;
        }

        // Order by
        const orderBy = document.getElementById('soql-orderby').value;
        if (orderBy) {
            const dir = document.getElementById('soql-order-dir').value;
            query += `\nORDER BY ${orderBy} ${dir}`;
        }

        // Limit
        const limit = document.getElementById('soql-limit').value;
        if (limit) {
            query += `\nLIMIT ${limit}`;
        }

        return query;
    },

    updateQuery() {
        const preview = document.getElementById('query-preview');
        preview.textContent = this.generateQuery();
    }
};

document.addEventListener('DOMContentLoaded', () => SOQLBuilder.init());

if (typeof window !== 'undefined') {
    window.SOQLBuilder = SOQLBuilder;
}
