/**
 * Smock-It — Salesforce Test Data Generator
 * Generates realistic test records and inserts them via Composite REST API.
 * Panel ID: panel-smock-it
 */

// ─────────────────────────────────────────────────────────────────────────────
// Data Generators
// ─────────────────────────────────────────────────────────────────────────────

const DataGenerators = {
    _firstNames: [
        'James','Mary','John','Patricia','Robert','Jennifer','Michael','Linda',
        'William','Barbara','David','Elizabeth','Richard','Susan','Joseph','Jessica',
        'Thomas','Sarah','Charles','Karen','Christopher','Lisa','Daniel','Nancy',
        'Matthew','Betty','Anthony','Margaret','Mark','Sandra','Donald','Ashley',
        'Steven','Dorothy','Paul','Kimberly','Andrew','Emily','Joshua','Donna',
        'Kenneth','Michelle','Kevin','Carol','Brian','Amanda','George','Melissa',
        'Timothy','Deborah'
    ],
    _lastNames: [
        'Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis',
        'Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson',
        'Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson','White',
        'Harris','Sanchez','Clark','Ramirez','Lewis','Robinson','Walker','Young',
        'Allen','King','Wright','Scott','Torres','Nguyen','Hill','Flores','Green',
        'Adams','Nelson','Baker','Hall','Rivera','Campbell','Mitchell','Carter','Roberts'
    ],
    _companies: [
        'Acme Corp','Globex Industries','Initech Solutions','Umbrella Technologies',
        'Stark Enterprises','Wayne Industries','Cyberdyne Systems','Weyland Corp',
        'Tyrell Corporation','Massive Dynamic','Oscorp Industries','LexCorp',
        'Soylent Corp','Nakatomi Trading','Omni Consumer Products','Pied Piper',
        'Hooli Technologies','Dunder Mifflin','Vandelay Industries','Sterling Cooper',
        'Prestige Worldwide','Wolfram & Hart','Veridian Dynamics','Momcorp','Axiom Inc',
        'Initrode','Rekall Corporation','Skynet Systems','Dharma Initiative','Aperture Science',
        'Black Mesa Research','Aperture Laboratories','Genco Pura','Frobozz Corporation',
        'Bubba Gump Shrimp','Bluth Company','Sabre Corporation','Wernham Hogg','Paddy Power','Mooby Corp'
    ],
    _cities: [
        'New York','Los Angeles','Chicago','Houston','Phoenix','Philadelphia',
        'San Antonio','San Diego','Dallas','San Jose','Austin','Jacksonville',
        'Fort Worth','Columbus','Charlotte','Indianapolis','San Francisco','Seattle',
        'Denver','Washington','Nashville','Oklahoma City','El Paso','Boston','Portland',
        'Las Vegas','Memphis','Louisville','Baltimore','Milwaukee','Albuquerque',
        'Tucson','Fresno','Sacramento','Kansas City','Mesa','Atlanta','Omaha',
        'Colorado Springs','Raleigh','Long Beach','Virginia Beach','Minneapolis','Tampa'
    ],
    _states: [
        'Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut',
        'Delaware','Florida','Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa',
        'Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts','Michigan',
        'Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire',
        'New Jersey','New Mexico','New York','North Carolina','North Dakota','Ohio',
        'Oklahoma','Oregon','Pennsylvania','Rhode Island','South Carolina','South Dakota',
        'Tennessee','Texas','Utah','Vermont','Virginia','Washington','West Virginia',
        'Wisconsin','Wyoming'
    ],
    _stateAbbrevs: [
        'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA',
        'KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
        'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT',
        'VA','WA','WV','WI','WY'
    ],
    _lorems: [
        'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
        'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
        'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
        'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.',
        'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.',
        'Nulla pariatur. Vestibulum ante ipsum primis in faucibus orci luctus.',
        'Praesent commodo cursus magna, vel scelerisque nisl consectetur.',
        'Aenean lacinia bibendum nulla sed consectetur. Cras mattis consectetur.',
        'Vivamus sagittis lacus vel augue laoreet rutrum faucibus dolor auctor.',
        'Integer posuere erat a ante venenatis dapibus posuere velit aliquet.',
        'Donec sed odio dui. Cras justo odio, dapibus ac facilisis in.',
        'Nullam id dolor id nibh ultricies vehicula ut id elit. Morbi leo risus.',
    ],

    firstName(i) {
        return this._firstNames[i % this._firstNames.length];
    },
    lastName(i) {
        return this._lastNames[i % this._lastNames.length];
    },
    fullName(i) {
        return `${this.firstName(i)} ${this.lastName(i)}`;
    },
    company(i) {
        return this._companies[i % this._companies.length];
    },
    email(i) {
        const fn = this.firstName(i).toLowerCase();
        const ln = this.lastName(i).toLowerCase();
        return `${fn}.${ln}${i}@example.com`;
    },
    phone(i) {
        const area = 200 + (i * 13) % 800;
        const mid  = String(100 + (i * 37) % 900).padStart(3, '0');
        const last = String(1000 + (i * 97) % 9000).padStart(4, '0');
        return `+1-${area}-${mid}-${last}`;
    },
    address(i) {
        const num = 100 + (i * 17) % 9900;
        const streets = ['Main St','Oak Ave','Maple Dr','Cedar Blvd','Pine Rd',
                         'Elm St','Park Ave','Lake Dr','Hill Rd','River Ln'];
        return `${num} ${streets[i % streets.length]}`;
    },
    city(i) {
        return this._cities[i % this._cities.length];
    },
    state(i) {
        return this._states[i % this._states.length];
    },
    stateAbbrev(i) {
        return this._stateAbbrevs[i % this._stateAbbrevs.length];
    },
    zip(i) {
        return String(10000 + (i * 7919) % 89999).padStart(5, '0');
    },
    country() {
        return 'United States';
    },
    url(i) {
        return `https://www.example${i}.com`;
    },
    loremIpsum(i) {
        const start = (i * 3) % this._lorems.length;
        const sentences = [];
        for (let s = 0; s < 3; s++) {
            sentences.push(this._lorems[(start + s) % this._lorems.length]);
        }
        return sentences.join(' ');
    },
    randomString(len = 10) {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let result = '';
        for (let c = 0; c < len; c++) {
            result += chars[Math.floor(Math.random() * chars.length)];
        }
        return result;
    },
    numberInRange(min, max, i) {
        const range = max - min + 1;
        if (range <= 0) return min;
        return min + (i * 37) % range;
    },
    date(from, to, i) {
        const fromMs = new Date(from || '2020-01-01').getTime();
        const toMs   = new Date(to   || '2025-12-31').getTime();
        const range  = toMs - fromMs;
        const offset = range > 0 ? (i * 86400000 * 13) % range : 0;
        return new Date(fromMs + offset).toISOString().split('T')[0];
    },
    dateTime(from, to, i) {
        const fromMs = new Date(from || '2020-01-01').getTime();
        const toMs   = new Date(to   || '2025-12-31').getTime();
        const range  = toMs - fromMs;
        const offset = range > 0 ? (i * 3600000 * 7) % range : 0;
        return new Date(fromMs + offset).toISOString();
    },
    boolean(mode, i) {
        if (mode === 'always_true')  return true;
        if (mode === 'always_false') return false;
        return i % 2 === 0;
    },
    picklistValue(values, i) {
        if (!values || values.length === 0) return '';
        return values[i % values.length];
    },
};

// ─────────────────────────────────────────────────────────────────────────────
// System fields to always exclude
// ─────────────────────────────────────────────────────────────────────────────

const SYSTEM_FIELDS = new Set([
    'Id','CreatedDate','CreatedById','LastModifiedDate','LastModifiedById',
    'SystemModstamp','LastActivityDate','LastViewedDate','LastReferencedDate',
    'IsDeleted','MasterRecordId',
]);

// Generator option lists per field type
const GENERATOR_OPTIONS = {
    string:    ['First Name','Last Name','Full Name','Company Name','Email','Phone',
                'Address','City','State','ZIP','Country','URL','Random String','Lorem Ipsum','Custom'],
    textarea:  ['Lorem Ipsum','Random String','Custom'],
    email:     ['Email','Custom'],
    phone:     ['Phone','Custom'],
    url:       ['URL','Custom'],
    number:    ['Number Range','Custom'],
    currency:  ['Number Range','Custom'],
    percent:   ['Number Range','Custom'],
    integer:   ['Number Range','Custom'],
    double:    ['Number Range','Custom'],
    date:      ['Date Range','Custom'],
    datetime:  ['DateTime Range','Custom'],
    boolean:   ['Random True/False','Always True','Always False'],
    picklist:  ['Cycle Through Values','Random From List'],
    reference: ['Use Existing Records','Custom'],
    id:        [],
    default:   ['Random String','Custom'],
};

// ─────────────────────────────────────────────────────────────────────────────
// SmockIt Module
// ─────────────────────────────────────────────────────────────────────────────

const SmockIt = {

    state: {
        selectedObject: null,
        allObjects: [],
        fields: [],
        fieldConfig: new Map(),   // fieldName → {generator, options, lookupRecords}
        apiVersion: 'v62.0',
        generatedData: [],
        isRunning: false,
        cancelRequested: false,
    },

    // ─── Lifecycle ───────────────────────────────────────────────────────────

    init() {
        // Object search
        const objInput = document.getElementById('smock-object-input');
        const objResults = document.getElementById('smock-object-results');
        if (objInput) {
            objInput.addEventListener('input', () => this.filterObjects(objInput.value));
            objInput.addEventListener('focus', () => {
                if (this.state.allObjects.length === 0) {
                    this.loadObjects().then(() => this.filterObjects(objInput.value));
                } else {
                    this.filterObjects(objInput.value);
                }
            });
            objInput.addEventListener('blur', () => {
                setTimeout(() => { if (objResults) objResults.classList.remove('visible'); }, 200);
            });
        }

        // Count
        const countInput = document.getElementById('smock-count');
        if (countInput) {
            countInput.value = 10;
            countInput.addEventListener('change', () => {
                let v = parseInt(countInput.value) || 10;
                if (v < 1)   v = 1;
                if (v > 200) v = 200;
                countInput.value = v;
            });
        }

        // Load Fields button
        const btnLoad = document.getElementById('btn-smock-load-fields');
        if (btnLoad) btnLoad.addEventListener('click', () => this.loadFields());

        // Preview button
        const btnPreview = document.getElementById('btn-smock-preview');
        if (btnPreview) btnPreview.addEventListener('click', () => this.previewData());

        // Format selector
        const formatSel = document.getElementById('smock-format');
        if (formatSel) {
            formatSel.addEventListener('change', () => this.onFormatChange());
        }

        // Generate & Export button
        const btnGen = document.getElementById('btn-smock-generate');
        if (btnGen) btnGen.addEventListener('click', () => this.generateAndExport());

        // Generate & Insert button
        const btnInsert = document.getElementById('btn-smock-insert');
        if (btnInsert) btnInsert.addEventListener('click', () => this.generateAndInsert());

        // Cancel button
        const btnCancel = document.getElementById('btn-smock-cancel');
        if (btnCancel) btnCancel.addEventListener('click', () => {
            this.state.cancelRequested = true;
            setStatus('Cancelling...');
        });
    },

    async onActivate() {
        const settings = await getSettings();
        this.state.apiVersion = settings.apiVersion || 'v62.0';
        if (this.state.allObjects.length === 0) {
            await this.loadObjects();
        }
    },

    reset() {
        this.state.selectedObject = null;
        this.state.fields = [];
        this.state.fieldConfig = new Map();
        this.state.generatedData = [];
        this.state.allObjects = [];

        const objInput = document.getElementById('smock-object-input');
        if (objInput) objInput.value = '';
        const selObj = document.getElementById('smock-selected-object');
        if (selObj) { selObj.textContent = ''; selObj.style.display = 'none'; }

        const fieldsPlaceholder = document.getElementById('smock-fields-placeholder');
        if (fieldsPlaceholder) fieldsPlaceholder.style.display = '';
        const fieldsSection = document.getElementById('smock-fields-section');
        if (fieldsSection) fieldsSection.style.display = 'none';
        const previewSection = document.getElementById('smock-preview-section');
        if (previewSection) previewSection.style.display = 'none';
        const actionsStep = document.getElementById('smock-actions-step');
        if (actionsStep) actionsStep.style.display = 'none';
        const relSection = document.getElementById('smock-relationship-section');
        if (relSection) relSection.style.display = 'none';
        const insertResults = document.getElementById('smock-insert-results');
        if (insertResults) insertResults.style.display = 'none';
        const insertProgress = document.getElementById('smock-insert-progress');
        if (insertProgress) insertProgress.style.display = 'none';
    },

    // ─── Object Loading ──────────────────────────────────────────────────────

    async loadObjects() {
        try {
            setStatus('Loading objects...');
            const res = await sendMessage({ action: 'describeGlobal' });
            if (res && res.sobjects) {
                this.state.allObjects = res.sobjects
                    .filter(o => o.createable)
                    .sort((a, b) => a.label.localeCompare(b.label));
            }
            setStatus('Objects loaded');
        } catch (err) {
            showToast(`Failed to load objects: ${err.message}`, 'error');
            setStatus('Error loading objects');
        }
    },

    filterObjects(query) {
        const resultsEl = document.getElementById('smock-object-results');
        if (!resultsEl) return;

        const q = (query || '').toLowerCase().trim();
        const matches = q.length === 0
            ? this.state.allObjects.slice(0, 50)
            : this.state.allObjects.filter(o =>
                o.label.toLowerCase().includes(q) || o.name.toLowerCase().includes(q)
              ).slice(0, 50);

        if (matches.length === 0) {
            resultsEl.innerHTML = '<div class="smock-result-empty">No objects found</div>';
        } else {
            resultsEl.innerHTML = matches.map(o => `
                <div class="smock-result-item" data-name="${escapeHtml(o.name)}" data-label="${escapeHtml(o.label)}">
                    <span class="smock-obj-label">${escapeHtml(o.label)}</span>
                    <span class="smock-obj-api">${escapeHtml(o.name)}</span>
                </div>
            `).join('');
            resultsEl.querySelectorAll('.smock-result-item').forEach(item => {
                item.addEventListener('click', () => {
                    this.selectObject(item.dataset.name, item.dataset.label);
                    resultsEl.classList.remove('visible');
                });
            });
        }
        resultsEl.classList.add('visible');
    },

    selectObject(apiName, label) {
        this.state.selectedObject = { name: apiName, label };
        this.state.fields = [];
        this.state.fieldConfig = new Map();

        const objInput = document.getElementById('smock-object-input');
        if (objInput) objInput.value = label;

        const selObj = document.getElementById('smock-selected-object');
        if (selObj) { selObj.textContent = `${label} (${apiName})`; selObj.style.display = ''; }

        // Hide downstream sections until fields are loaded
        const fieldsSection = document.getElementById('smock-fields-section');
        if (fieldsSection) fieldsSection.style.display = 'none';
        const previewSection = document.getElementById('smock-preview-section');
        if (previewSection) previewSection.style.display = 'none';

        const btnLoad = document.getElementById('btn-smock-load-fields');
        if (btnLoad) btnLoad.disabled = false;

        setStatus(`Selected: ${label}`);
    },

    // ─── Field Loading ───────────────────────────────────────────────────────

    async loadFields() {
        if (!this.state.selectedObject) {
            showToast('Please select an object first', 'warning');
            return;
        }
        try {
            setStatus(`Describing ${this.state.selectedObject.name}...`);
            showToast('Loading fields...', 'info');

            const res = await sendMessage({ action: 'describeSObject', sobject: this.state.selectedObject.name });
            if (!res || !res.fields) throw new Error('Invalid describe response');

            this.state.fields = res.fields.filter(f => !SYSTEM_FIELDS.has(f.name) && f.type !== 'id');

            // Build default config for each field
            this.state.fieldConfig = new Map();
            for (const field of this.state.fields) {
                const generator = this.autoSelectGenerator(field);
                const cfg = {
                    generator,
                    included: !field.nillable === false ? true : !field.nillable,
                    options: {
                        min: 0, max: 1000,
                        dateFrom: '2020-01-01', dateTo: '2025-12-31',
                        boolMode: 'random',
                        customValue: '',
                        picklistValues: (field.picklistValues || []).map(p => p.value),
                        controllerName: field.controllerName || null,
                        picklistRaw: field.picklistValues || [],
                    },
                    lookupRecords: [],
                };
                // Required (not nillable) fields are always included
                if (!field.nillable && field.type !== 'boolean') cfg.included = true;
                else cfg.included = true; // default include all
                this.state.fieldConfig.set(field.name, cfg);
            }

            // Detect dependent picklists
            const dependentFields = this.state.fields.filter(f => f.controllerName);
            const hasDependents = dependentFields.length > 0;

            this.renderFieldTable(hasDependents);

            // Handle required lookups
            await this.handleRequiredLookups();

            // Show field table and action buttons
            const fieldsPlaceholder = document.getElementById('smock-fields-placeholder');
            if (fieldsPlaceholder) fieldsPlaceholder.style.display = 'none';
            const fieldsSection = document.getElementById('smock-fields-section');
            if (fieldsSection) fieldsSection.style.display = '';
            const actionsStep = document.getElementById('smock-actions-step');
            if (actionsStep) actionsStep.style.display = '';

            // Update field count badge
            const countBadge = document.getElementById('smock-field-count');
            if (countBadge) countBadge.textContent = this.state.fields.length;

            showToast(`Loaded ${this.state.fields.length} fields`, 'success');
            setStatus(`Fields loaded for ${this.state.selectedObject.label}`);
        } catch (err) {
            showToast(`Failed to load fields: ${err.message}`, 'error');
            setStatus('Error loading fields');
        }
    },

    autoSelectGenerator(field) {
        const label = (field.label || '').toLowerCase();
        const name  = (field.name  || '').toLowerCase();
        const type  = (field.type  || '').toLowerCase();

        // Label-based smart mapping
        if (label.includes('email'))                          return 'Email';
        if (label.includes('phone') || label.includes('mobile')) return 'Phone';
        if (label.includes('first name') || label.includes('firstname') ||
            name.includes('firstname'))                       return 'First Name';
        if (label.includes('last name') || label.includes('lastname') ||
            name.includes('lastname'))                        return 'Last Name';
        if (label.includes('company') || label.includes('account name'))
                                                              return 'Company Name';
        if (label.includes('address') || label.includes('street')) return 'Address';
        if (label.includes('city'))                           return 'City';
        if (label.includes('state') || label.includes('province')) return 'State';
        if (label.includes('zip') || label.includes('postal')) return 'ZIP';
        if (label.includes('country'))                        return 'Country';
        if (label.includes('website') || label.includes('url')) return 'URL';
        if (label.includes('description') || label.includes('notes') ||
            label.includes('comment'))                        return 'Lorem Ipsum';
        if (label.includes('name') && !label.includes('user') &&
            !label.includes('account') && !label.includes('record'))
                                                              return 'Full Name';

        // Type-based fallback
        if (type === 'email')    return 'Email';
        if (type === 'phone')    return 'Phone';
        if (type === 'url')      return 'URL';
        if (type === 'textarea') return 'Lorem Ipsum';
        if (type === 'boolean')  return 'Random True/False';
        if (type === 'date')     return 'Date Range';
        if (type === 'datetime') return 'DateTime Range';
        if (type === 'currency' || type === 'double' || type === 'integer' ||
            type === 'number'   || type === 'percent')        return 'Number Range';
        if (type === 'picklist' || type === 'multipicklist')  return 'Cycle Through Values';
        if (type === 'reference')                             return 'Use Existing Records';
        if (type === 'string')                                return 'Full Name';

        return 'Random String';
    },

    generatorOptionsForType(type) {
        const t = (type || '').toLowerCase();
        return GENERATOR_OPTIONS[t] || GENERATOR_OPTIONS.default;
    },

    // ─── Field Table Rendering ───────────────────────────────────────────────

    renderFieldTable(hasDependents) {
        const tableContainer = document.getElementById('smock-fields-table');
        if (!tableContainer) return;

        let depNote = '';
        if (hasDependents) {
            depNote = `<div class="smock-dep-note info-banner">
                Dependent picklists detected — values will be automatically filtered based on controlling field values.
            </div>`;
        }

        const rows = this.state.fields.map(field => {
            const cfg = this.state.fieldConfig.get(field.name);
            const isRequired = !field.nillable && field.type !== 'boolean';
            const requiredClass = isRequired ? 'smock-required' : '';
            const checkedAttr = cfg.included ? 'checked' : '';
            const typeOpts = this.generatorOptionsForType(field.type);
            const genOptions = typeOpts.map(opt =>
                `<option value="${escapeHtml(opt)}" ${cfg.generator === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`
            ).join('');

            const extraHtml = this.renderGeneratorExtras(field, cfg);

            return `
            <tr class="smock-field-row ${requiredClass}" data-field="${escapeHtml(field.name)}">
                <td class="smock-col-check">
                    <input type="checkbox" class="smock-field-check" data-field="${escapeHtml(field.name)}" ${checkedAttr} ${isRequired ? 'title="Required field"' : ''}>
                </td>
                <td class="smock-col-label">
                    <span class="smock-field-label">${escapeHtml(field.label)}</span>
                    <span class="smock-field-api">${escapeHtml(field.name)}</span>
                    ${isRequired ? '<span class="smock-req-badge">required</span>' : ''}
                </td>
                <td class="smock-col-type">
                    <span class="smock-field-type">${escapeHtml(field.type)}${field.length ? `(${field.length})` : ''}</span>
                </td>
                <td class="smock-col-gen">
                    <select class="smock-gen-select" data-field="${escapeHtml(field.name)}">
                        ${genOptions}
                    </select>
                    <div class="smock-gen-extras" id="smock-extras-${escapeHtml(field.name)}">
                        ${extraHtml}
                    </div>
                </td>
            </tr>`;
        }).join('');

        tableContainer.innerHTML = `
            ${depNote}
            <table class="smock-table">
                <thead>
                    <tr>
                        <th><input type="checkbox" id="smock-check-all" checked title="Select all"></th>
                        <th>Field</th>
                        <th>Type</th>
                        <th>Generator</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>`;

        // Bind events
        const checkAll = tableContainer.querySelector('#smock-check-all');
        if (checkAll) {
            checkAll.addEventListener('change', () => {
                tableContainer.querySelectorAll('.smock-field-check').forEach(cb => {
                    cb.checked = checkAll.checked;
                    const fn = cb.dataset.field;
                    const c = this.state.fieldConfig.get(fn);
                    if (c) c.included = checkAll.checked;
                });
            });
        }

        tableContainer.querySelectorAll('.smock-field-check').forEach(cb => {
            cb.addEventListener('change', () => {
                const fn = cb.dataset.field;
                const c = this.state.fieldConfig.get(fn);
                if (c) c.included = cb.checked;
            });
        });

        tableContainer.querySelectorAll('.smock-gen-select').forEach(sel => {
            sel.addEventListener('change', () => {
                const fn = sel.dataset.field;
                const c = this.state.fieldConfig.get(fn);
                if (c) {
                    c.generator = sel.value;
                    const extrasEl = document.getElementById(`smock-extras-${fn}`);
                    const field = this.state.fields.find(f => f.name === fn);
                    if (extrasEl && field) {
                        extrasEl.innerHTML = this.renderGeneratorExtras(field, c);
                        this.bindExtrasEvents(fn, extrasEl);
                    }
                }
            });
            // Bind initial extras
            const fn = sel.dataset.field;
            const extrasEl = document.getElementById(`smock-extras-${fn}`);
            if (extrasEl) this.bindExtrasEvents(fn, extrasEl);
        });
    },

    renderGeneratorExtras(field, cfg) {
        const gen = cfg.generator;
        if (gen === 'Number Range') {
            return `<span class="smock-extras-inline">
                Min: <input type="number" class="smock-mini-input" data-opt="min" value="${cfg.options.min}">
                Max: <input type="number" class="smock-mini-input" data-opt="max" value="${cfg.options.max}">
            </span>`;
        }
        if (gen === 'Date Range') {
            return `<span class="smock-extras-inline">
                From: <input type="date" class="smock-mini-input" data-opt="dateFrom" value="${cfg.options.dateFrom}">
                To: <input type="date" class="smock-mini-input" data-opt="dateTo" value="${cfg.options.dateTo}">
            </span>`;
        }
        if (gen === 'DateTime Range') {
            return `<span class="smock-extras-inline">
                From: <input type="date" class="smock-mini-input" data-opt="dateFrom" value="${cfg.options.dateFrom}">
                To: <input type="date" class="smock-mini-input" data-opt="dateTo" value="${cfg.options.dateTo}">
            </span>`;
        }
        if (gen === 'Custom') {
            return `<input type="text" class="smock-custom-input" data-opt="customValue" placeholder="Custom value..." value="${escapeHtml(cfg.options.customValue || '')}">`;
        }
        if ((gen === 'Cycle Through Values' || gen === 'Random From List') && cfg.options.picklistValues.length > 0) {
            return `<span class="smock-picklist-preview">${cfg.options.picklistValues.slice(0, 5).map(v => `<span class="smock-pv-chip">${escapeHtml(v)}</span>`).join('')}${cfg.options.picklistValues.length > 5 ? `<span class="smock-pv-more">+${cfg.options.picklistValues.length - 5} more</span>` : ''}</span>`;
        }
        if (gen === 'Use Existing Records') {
            const count = cfg.lookupRecords ? cfg.lookupRecords.length : 0;
            return `<span class="smock-lookup-info">${count > 0 ? `${count} records loaded` : 'Will load on generate'}</span>`;
        }
        return '';
    },

    bindExtrasEvents(fieldName, container) {
        if (!container) return;
        container.querySelectorAll('[data-opt]').forEach(input => {
            input.addEventListener('change', () => {
                const cfg = this.state.fieldConfig.get(fieldName);
                if (!cfg) return;
                const key = input.dataset.opt;
                const val = (input.type === 'number') ? parseFloat(input.value) : input.value;
                cfg.options[key] = val;
            });
        });
    },

    // ─── Required Lookup Handling ────────────────────────────────────────────

    async handleRequiredLookups() {
        const requiredLookups = this.state.fields.filter(f =>
            f.type === 'reference' && !f.nillable && f.referenceTo && f.referenceTo.length > 0
        );

        const relSection = document.getElementById('smock-relationship-section');
        const summaryEl  = document.getElementById('smock-rel-info');

        if (requiredLookups.length === 0) {
            if (relSection) relSection.style.display = 'none';
            if (summaryEl) summaryEl.innerHTML = '';
            return;
        }

        if (relSection) relSection.style.display = '';
        if (!summaryEl) return;

        summaryEl.innerHTML = `<div class="smock-lookup-loading">Loading ${requiredLookups.length} required parent lookup(s)...</div>`;

        const results = [];
        for (const field of requiredLookups) {
            const parentObj = field.referenceTo[0];
            try {
                const qRes = await sendMessage({
                    action: 'apiRequest',
                    path: `/services/data/${this.state.apiVersion}/query?q=${encodeURIComponent(`SELECT Id, Name FROM ${parentObj} LIMIT 50`)}`,
                    method: 'GET',
                });
                const records = (qRes && qRes.records) ? qRes.records : [];
                const cfg = this.state.fieldConfig.get(field.name);
                if (cfg) cfg.lookupRecords = records;
                results.push({ field, parentObj, count: records.length });
            } catch (e) {
                results.push({ field, parentObj, count: 0, error: e.message });
            }
        }

        summaryEl.innerHTML = `
            <div class="smock-lookup-summary-box">
                <strong>${results.length} required parent lookup(s) found:</strong>
                <ul class="smock-lookup-list">
                    ${results.map(r => `
                        <li>
                            <span class="smock-lookup-field">${escapeHtml(r.field.label)}</span>
                            → <span class="smock-lookup-obj">${escapeHtml(r.parentObj)}</span>
                            ${r.error
                                ? `<span class="smock-lookup-error">Error: ${escapeHtml(r.error)}</span>`
                                : `<span class="smock-lookup-count">${r.count} existing records</span>`
                            }
                        </li>
                    `).join('')}
                </ul>
                ${results.some(r => r.count === 0 && !r.error)
                    ? `<div class="smock-lookup-warning">Some parent objects have no records. Generate parents first or insert will fail.</div>`
                    : ''
                }
            </div>`;
    },

    // ─── Data Generation ─────────────────────────────────────────────────────

    generateRecord(i, forPreview = false) {
        const record = {};
        for (const field of this.state.fields) {
            const cfg = this.state.fieldConfig.get(field.name);
            if (!cfg || !cfg.included) continue;
            try {
                const val = this.generateValue(field, cfg, i);
                if (val !== null && val !== undefined) {
                    record[field.name] = val;
                }
            } catch (e) {
                record[field.name] = null;
            }
        }
        return record;
    },

    generateValue(field, cfg, i) {
        const gen = cfg.generator;
        const opts = cfg.options;

        switch (gen) {
            case 'First Name':         return DataGenerators.firstName(i);
            case 'Last Name':          return DataGenerators.lastName(i);
            case 'Full Name':          return DataGenerators.fullName(i);
            case 'Company Name':       return DataGenerators.company(i);
            case 'Email':              return DataGenerators.email(i);
            case 'Phone':              return DataGenerators.phone(i);
            case 'Address':            return DataGenerators.address(i);
            case 'City':               return DataGenerators.city(i);
            case 'State':              return DataGenerators.state(i);
            case 'ZIP':                return DataGenerators.zip(i);
            case 'Country':            return DataGenerators.country();
            case 'URL':                return DataGenerators.url(i);
            case 'Lorem Ipsum':        return DataGenerators.loremIpsum(i);
            case 'Random String': {
                const len = field.length ? Math.min(field.length, 20) : 10;
                return DataGenerators.randomString(len);
            }
            case 'Number Range':
                return DataGenerators.numberInRange(
                    parseFloat(opts.min) || 0,
                    parseFloat(opts.max) || 1000,
                    i
                );
            case 'Date Range':
                return DataGenerators.date(opts.dateFrom, opts.dateTo, i);
            case 'DateTime Range':
                return DataGenerators.dateTime(opts.dateFrom, opts.dateTo, i);
            case 'Random True/False':  return DataGenerators.boolean('random', i);
            case 'Always True':        return true;
            case 'Always False':       return false;
            case 'Cycle Through Values':
                return this.resolvePicklistValue(field, cfg, i, 'cycle');
            case 'Random From List':
                return this.resolvePicklistValue(field, cfg, i, 'random');
            case 'Use Existing Records': {
                const recs = cfg.lookupRecords || [];
                if (recs.length === 0) return null;
                return recs[i % recs.length].Id;
            }
            case 'Custom':
                return opts.customValue || null;
            default:
                return DataGenerators.randomString(10);
        }
    },

    resolvePicklistValue(field, cfg, i, mode) {
        let values = cfg.options.picklistValues || [];

        // Dependent picklist: filter by controller value
        if (field.controllerName && cfg.options.picklistRaw && cfg.options.picklistRaw.length > 0) {
            const controllerCfg = this.state.fieldConfig.get(field.controllerName);
            if (controllerCfg) {
                const controllerField = this.state.fields.find(f => f.name === field.controllerName);
                if (controllerField) {
                    const controllerVal = this.generateValue(controllerField, controllerCfg, i);
                    const controllerValues = (controllerField.picklistValues || []);
                    const ctrlIndex = controllerValues.findIndex(v => v.value === controllerVal);
                    if (ctrlIndex >= 0) {
                        const filtered = cfg.options.picklistRaw.filter(pv => {
                            if (!pv.validFor) return true;
                            return this.checkValidFor(pv.validFor, ctrlIndex);
                        });
                        if (filtered.length > 0) values = filtered.map(pv => pv.value);
                    }
                }
            }
        }

        if (values.length === 0) return null;
        if (mode === 'random') {
            return values[Math.floor(Math.random() * values.length)];
        }
        return DataGenerators.picklistValue(values, i);
    },

    // Decode Salesforce validFor bitmap
    checkValidFor(validFor, controllerIndex) {
        if (!validFor) return true;
        try {
            const bytes = atob(validFor);
            const byteIndex = Math.floor(controllerIndex / 8);
            const bitIndex  = 7 - (controllerIndex % 8);
            if (byteIndex >= bytes.length) return false;
            return (bytes.charCodeAt(byteIndex) & (1 << bitIndex)) !== 0;
        } catch (e) {
            return true;
        }
    },

    // ─── Preview ─────────────────────────────────────────────────────────────

    async previewData() {
        if (!this.state.selectedObject || this.state.fields.length === 0) {
            showToast('Load fields first', 'warning');
            return;
        }
        const count = Math.min(parseInt(document.getElementById('smock-count')?.value || 5), 5);
        const records = [];
        for (let i = 0; i < count; i++) {
            records.push(this.generateRecord(i, true));
        }
        this.state.generatedData = records;
        this.renderPreviewTable(records);

        const previewSection = document.getElementById('smock-preview-section');
        if (previewSection) previewSection.style.display = '';
        showToast(`Preview: ${records.length} sample record(s)`, 'success');
    },

    renderPreviewTable(records) {
        const container = document.getElementById('smock-preview-table');
        if (!container || records.length === 0) return;

        const headers = Object.keys(records[0]);
        const thead = `<tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
        const tbody = records.map(r =>
            `<tr>${headers.map(h => `<td>${escapeHtml(String(r[h] ?? ''))}</td>`).join('')}</tr>`
        ).join('');

        container.innerHTML = `
            <table class="smock-preview-tbl">
                <thead>${thead}</thead>
                <tbody>${tbody}</tbody>
            </table>`;
    },

    // ─── Format Selector ─────────────────────────────────────────────────────

    onFormatChange() {
        const fmt = document.getElementById('smock-format')?.value;
        const btnInsert  = document.getElementById('btn-smock-insert');
        const btnGenerate = document.getElementById('btn-smock-generate');
        if (btnInsert)   btnInsert.style.display   = fmt === 'insert' ? '' : 'none';
        if (btnGenerate) btnGenerate.style.display  = fmt !== 'insert' ? '' : 'none';
    },

    // ─── Generate All Records ────────────────────────────────────────────────

    buildAllRecords() {
        const count = Math.min(parseInt(document.getElementById('smock-count')?.value || 10), 200);
        const records = [];
        for (let i = 0; i < count; i++) {
            records.push(this.generateRecord(i, false));
        }
        return records;
    },

    // ─── CSV Export ──────────────────────────────────────────────────────────

    exportCsv(records) {
        if (records.length === 0) return;
        const headers = Object.keys(records[0]);
        const csvRows = [
            headers.map(h => `"${h}"`).join(','),
            ...records.map(r =>
                headers.map(h => {
                    const val = r[h];
                    if (val === null || val === undefined) return '';
                    const str = String(val).replace(/"/g, '""');
                    return `"${str}"`;
                }).join(',')
            )
        ];
        const blob = new Blob([csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `smock-it-${this.state.selectedObject.name}-${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    },

    // ─── JSON Export ─────────────────────────────────────────────────────────

    exportJson(records) {
        if (records.length === 0) return;
        const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `smock-it-${this.state.selectedObject.name}-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    },

    // ─── Generate & Export ───────────────────────────────────────────────────

    generateAndExport() {
        if (!this.state.selectedObject) {
            showToast('Select an object first', 'warning');
            return;
        }
        const fmt = document.getElementById('smock-format')?.value || 'csv';
        if (fmt === 'insert') {
            showToast('Use "Generate & Insert" for Direct Insert', 'info');
            return;
        }
        const records = this.buildAllRecords();
        if (fmt === 'csv') {
            this.exportCsv(records);
            showToast(`Exported ${records.length} records as CSV`, 'success');
        } else if (fmt === 'json') {
            this.exportJson(records);
            showToast(`Exported ${records.length} records as JSON`, 'success');
        }
        setStatus(`Exported ${records.length} records`);
    },

    // ─── Generate & Insert ───────────────────────────────────────────────────

    async generateAndInsert() {
        if (!this.state.selectedObject) {
            showToast('Select an object first', 'warning');
            return;
        }
        if (this.state.isRunning) {
            showToast('Already running', 'warning');
            return;
        }

        const records = this.buildAllRecords();
        const total   = records.length;

        this.state.isRunning      = true;
        this.state.cancelRequested = false;

        // Show progress UI
        this.showProgressUI(total);

        const BATCH_SIZE = 200;
        let succeeded = 0;
        let failed    = 0;
        const allResults = [];

        try {
            for (let offset = 0; offset < total; offset += BATCH_SIZE) {
                if (this.state.cancelRequested) break;

                const batch = records.slice(offset, offset + BATCH_SIZE);
                const payload = batch.map(r => ({
                    attributes: { type: this.state.selectedObject.name },
                    ...r,
                }));

                let batchResults;
                try {
                    batchResults = await sendMessage({
                        action: 'apiRequest',
                        path: `/services/data/${this.state.apiVersion}/composite/sobjects`,
                        method: 'POST',
                        body: {
                            allOrNone: false,
                            records: payload,
                        },
                    });
                } catch (batchErr) {
                    // Entire batch failed
                    for (let b = 0; b < batch.length; b++) {
                        failed++;
                        allResults.push({ rowNum: offset + b + 1, status: 'Failed', id: '', error: batchErr.message });
                    }
                    this.updateProgressUI(succeeded, failed, total);
                    continue;
                }

                const resArray = Array.isArray(batchResults) ? batchResults : [];
                for (let b = 0; b < batch.length; b++) {
                    const r = resArray[b] || {};
                    if (r.success) {
                        succeeded++;
                        allResults.push({ rowNum: offset + b + 1, status: 'Success', id: r.id || '', error: '' });
                    } else {
                        failed++;
                        const errMsg = (r.errors && r.errors.length > 0)
                            ? r.errors.map(e => `${e.statusCode}: ${e.message}`).join('; ')
                            : 'Unknown error';
                        allResults.push({ rowNum: offset + b + 1, status: 'Failed', id: '', error: errMsg });
                    }
                }
                this.updateProgressUI(succeeded, failed, total);
            }
        } finally {
            this.state.isRunning = false;
        }

        this.renderResultsTable(allResults);
        const resultSection = document.getElementById('smock-insert-results');
        if (resultSection) resultSection.style.display = '';

        if (this.state.cancelRequested) {
            showToast(`Cancelled. Succeeded: ${succeeded}, Failed: ${failed}`, 'warning');
            setStatus('Insert cancelled');
        } else {
            showToast(`Insert complete — ${succeeded} succeeded, ${failed} failed`, succeeded > 0 ? 'success' : 'error');
            setStatus(`Insert done: ${succeeded}/${total}`);
        }
    },

    showProgressUI(total) {
        const progressSection = document.getElementById('smock-insert-progress');
        if (progressSection) progressSection.style.display = '';

        const bar = document.getElementById('smock-progress-fill');
        if (bar) { bar.style.width = '0%'; }

        this.updateProgressUI(0, 0, total);

        const resultSection = document.getElementById('smock-insert-results');
        if (resultSection) resultSection.style.display = 'none';
    },

    updateProgressUI(succeeded, failed, total) {
        const done = succeeded + failed;
        const pct  = total > 0 ? Math.round((done / total) * 100) : 0;

        const bar = document.getElementById('smock-progress-fill');
        if (bar) bar.style.width = `${pct}%`;

        const elSucc = document.getElementById('smock-cnt-ok');
        const elFail = document.getElementById('smock-cnt-fail');
        if (elSucc) elSucc.textContent = succeeded;
        if (elFail) elFail.textContent = failed;
    },

    renderResultsTable(results) {
        const container = document.getElementById('smock-results-table');
        if (!container) return;

        const rows = results.slice(0, 500).map(r => `
            <tr class="smock-result-${r.status === 'Success' ? 'ok' : 'err'}">
                <td>${r.rowNum}</td>
                <td>${escapeHtml(r.status)}</td>
                <td>${escapeHtml(r.id)}</td>
                <td>${escapeHtml(r.error)}</td>
            </tr>`
        ).join('');

        container.innerHTML = `
            <table class="smock-results-tbl">
                <thead>
                    <tr><th>#</th><th>Status</th><th>Record ID</th><th>Error</th></tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
            ${results.length > 500 ? `<div class="smock-trunc-note">Showing first 500 of ${results.length} results</div>` : ''}`;
    },
};

// ─────────────────────────────────────────────────────────────────────────────
// Event Bindings
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener('tabActivated', e => {
    if (e.detail && e.detail.tab === 'smock-it') {
        SmockIt.onActivate();
    }
});

document.addEventListener('orgSwitched', () => {
    SmockIt.reset();
});

document.addEventListener('DOMContentLoaded', () => {
    SmockIt.init();
});

window.SmockIt = SmockIt;
