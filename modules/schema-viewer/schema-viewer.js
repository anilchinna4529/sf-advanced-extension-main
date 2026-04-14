/**
 * Schema Graph Viewer Module
 * Visualises object relationships in an interactive node graph.
 * Features:
 *   - Type-ahead search dropdown
 *   - Draggable nodes — SVG connectors update in real time
 *   - Zoom (mouse wheel) and pan (right-drag / middle-drag)
 *   - Double-click child node header to drill in
 *   - Field click copies SELECT query
 */

const SchemaViewer = {
    allObjects: [],
    rootObject: null,
    nodes: [],      // { id, el, name, connections: [{targetId, type, label}] }
    scale: 1,
    panX: 0,
    panY: 0,
    isPanning: false,
    panStart: { x: 0, y: 0 },
    svgEl: null,

    init() {
        const searchInput = document.getElementById('schema-search');
        if (!searchInput) return;

        // Type-ahead input
        searchInput.addEventListener('input', (e) => this._filterDropdown(e.target.value));
        searchInput.addEventListener('focus', (e) => {
            if (this.allObjects.length === 0) {
                this._loadAllObjects().then(() => this._filterDropdown(e.target.value));
            } else {
                this._filterDropdown(e.target.value);
            }
        });
        searchInput.addEventListener('blur', () => {
            setTimeout(() => {
                const dd = document.getElementById('schema-search-dropdown');
                if (dd) dd.classList.remove('visible');
            }, 200);
        });
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const val = e.target.value.trim();
                if (val) this.loadSchema(val);
                const dd = document.getElementById('schema-search-dropdown');
                if (dd) dd.classList.remove('visible');
            }
        });

        document.getElementById('btn-load-schema')?.addEventListener('click', () => {
            const val = searchInput.value.trim();
            if (val) this.loadSchema(val);
        });

        document.getElementById('btn-reset-schema')?.addEventListener('click', () => this.resetView());

        // Load objects when tab activates
        document.addEventListener('tabActivated', (e) => {
            if (e.detail.tab === 'schema-viewer' && this.allObjects.length === 0) {
                this._loadAllObjects();
            }
        });

        document.addEventListener('orgSwitched', () => {
            this.allObjects = [];
            this.resetView();
        });

        this._initCanvasInteractions();
    },

    // ── Data loading ──────────────────────────────────────────

    async _loadAllObjects() {
        try {
            const data = await sendMessage({ action: 'describeGlobal' });
            if (data?.sobjects) {
                this.allObjects = data.sobjects
                    .filter(o => o.queryable)
                    .sort((a, b) => a.name.localeCompare(b.name));
            }
        } catch (_) { /* non-critical */ }
    },

    // ── Type-ahead dropdown ───────────────────────────────────

    _filterDropdown(query) {
        const dd = document.getElementById('schema-search-dropdown');
        if (!dd) return;

        const q = (query || '').toLowerCase();
        if (!q || this.allObjects.length === 0) {
            dd.classList.remove('visible');
            return;
        }

        const matches = this.allObjects
            .filter(o => o.name.toLowerCase().includes(q) || (o.label && o.label.toLowerCase().includes(q)))
            .slice(0, 20);

        if (!matches.length) { dd.classList.remove('visible'); return; }

        dd.innerHTML = matches.map(o => `
            <div class="search-dropdown-item" data-name="${o.name}">
                <span class="item-label">${o.label || o.name}</span>
                <span class="item-api">${o.name}</span>
            </div>`).join('');

        dd.classList.add('visible');
        dd.querySelectorAll('.search-dropdown-item').forEach(item => {
            item.addEventListener('mousedown', (e) => {
                e.preventDefault();
                document.getElementById('schema-search').value = item.dataset.name;
                dd.classList.remove('visible');
                this.loadSchema(item.dataset.name);
            });
        });
    },

    // ── Canvas zoom / pan ─────────────────────────────────────

    _initCanvasInteractions() {
        const canvas = document.getElementById('schema-canvas');
        if (!canvas) return;

        // Zoom with mouse wheel
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.1 : 0.9;
            this.scale = Math.min(3, Math.max(0.2, this.scale * factor));
            this._applyTransform();
        }, { passive: false });

        // Pan: right-click drag OR middle-click drag
        canvas.addEventListener('mousedown', (e) => {
            if (e.button === 1 || e.button === 2) {
                e.preventDefault();
                this.isPanning = true;
                this.panStart = { x: e.clientX - this.panX, y: e.clientY - this.panY };
                canvas.style.cursor = 'grabbing';
            }
        });
        document.addEventListener('mousemove', (e) => {
            if (!this.isPanning) return;
            this.panX = e.clientX - this.panStart.x;
            this.panY = e.clientY - this.panStart.y;
            this._applyTransform();
        });
        document.addEventListener('mouseup', () => {
            if (this.isPanning) {
                this.isPanning = false;
                const canvas = document.getElementById('schema-canvas');
                if (canvas) canvas.style.cursor = '';
            }
        });

        canvas.addEventListener('contextmenu', e => e.preventDefault());
    },

    _applyTransform() {
        const vp = document.getElementById('schema-viewport');
        if (vp) vp.style.transform = `translate(${this.panX}px,${this.panY}px) scale(${this.scale})`;
    },

    // ── Load & render ─────────────────────────────────────────

    async loadSchema(objectName) {
        const canvas = document.getElementById('schema-canvas');
        canvas.innerHTML = '<div class="loading-state"><div class="spinner"></div>Loading schema...</div>';
        this.rootObject = objectName;
        this.nodes = [];
        this.svgEl = null;
        this.scale = 1;
        this.panX = 0;
        this.panY = 0;

        try {
            const data = await sendMessage({ action: 'describeSObject', sobject: objectName });
            this._renderGraph(data);
            setStatus(`Schema loaded for ${objectName}`);
        } catch (error) {
            canvas.innerHTML = `<div class="empty-state"><span class="empty-icon">❌</span><p>${error.message}</p></div>`;
        }
    },

    _renderGraph(metadata) {
        const canvas = document.getElementById('schema-canvas');
        canvas.innerHTML = '';
        canvas.style.overflow = 'hidden';

        // Viewport wrapper (transformed for zoom/pan)
        const viewport = document.createElement('div');
        viewport.id = 'schema-viewport';
        viewport.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;transform-origin:0 0;';
        canvas.appendChild(viewport);

        // Single SVG layer — drawn BEFORE nodes so nodes are on top
        const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svgEl.id = 'schema-svg';
        svgEl.style.cssText = 'position:absolute;top:0;left:0;width:4000px;height:3000px;pointer-events:none;overflow:visible';
        viewport.appendChild(svgEl);
        this.svgEl = svgEl;

        const fields = metadata.fields || [];
        const childRels = (metadata.childRelationships || []).filter(r => r.relationshipName);
        const parentRefs = fields.filter(f => f.type === 'reference' && f.referenceTo?.length);

        // ── Root node (center) ──
        const rootNode = this._makeNode(metadata.name, fields.slice(0, 12), true, 300, 40);
        viewport.appendChild(rootNode.el);
        this.nodes.push(rootNode);

        // ── Parent nodes (left side) ──
        let parentY = 40;
        parentRefs.slice(0, 6).forEach((ref) => {
            const refObj = ref.referenceTo[0];
            if (!refObj || refObj === metadata.name) return; // skip self-refs
            const node = this._makeNode(refObj, [
                { name: 'Id', type: 'id' },
                { name: 'Name', type: 'string' },
            ], false, 20, parentY);
            viewport.appendChild(node.el);
            this.nodes.push(node);
            rootNode.connections.push({ targetId: node.id, type: 'parent', label: ref.relationshipName || ref.name });
            parentY += 160;
        });

        // ── Child nodes (right side) ──
        let childY = 40;
        childRels.slice(0, 10).forEach((rel) => {
            if (!rel.childSObject || rel.childSObject === metadata.name) return;
            const node = this._makeNode(rel.childSObject, [
                { name: 'Id', type: 'id' },
                { name: rel.field, type: 'reference' },
            ], false, 560, childY);
            viewport.appendChild(node.el);
            this.nodes.push(node);
            rootNode.connections.push({ targetId: node.id, type: 'child', label: rel.relationshipName });
            childY += 150;
        });

        // First connector render (after nodes are in DOM so offsetWidth/Height available)
        requestAnimationFrame(() => this._renderAllConnectors());
    },

    // ── Node creation ─────────────────────────────────────────

    _makeNode(name, fields, isRoot, x, y) {
        const id = 'sn-' + Math.random().toString(36).substr(2, 9);
        const el = document.createElement('div');
        el.className = `schema-node ${isRoot ? 'root' : 'child'}`;
        el.id = id;
        el.dataset.nodeId = id;
        el.style.cssText = `position:absolute;left:${x}px;top:${y}px`;

        el.innerHTML = `
            <div class="schema-node-header">
                <span>${escapeHtml(name)}</span>
                <span style="font-size:10px;opacity:0.7">${isRoot ? '⚡ Root' : '🔗'}</span>
            </div>
            <div class="schema-node-fields">
                ${fields.map(f => `
                    <div class="schema-field" data-field="${escapeHtml(f.name)}" title="${f.type}">
                        <span>${escapeHtml(f.name)}</span>
                        <span class="schema-field-type">${f.type}</span>
                    </div>`).join('')}
            </div>`;

        // Double-click header → drill into that object
        if (!isRoot) {
            el.querySelector('.schema-node-header').addEventListener('dblclick', () => {
                document.getElementById('schema-search').value = name;
                this.loadSchema(name);
            });
        }

        // Click field → copy query
        el.querySelectorAll('.schema-field').forEach(fEl => {
            fEl.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!isRoot) return;
                const q = `SELECT ${fEl.dataset.field} FROM ${name} LIMIT 10`;
                navigator.clipboard.writeText(q);
                showToast(`Copied: ${q}`, 'success');
            });
        });

        this._makeDraggable(el, id);

        return { id, el, name, connections: [] };
    },

    _makeDraggable(el, nodeId) {
        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            if (e.target.closest('.schema-field')) return;
            e.preventDefault();
            e.stopPropagation();

            const startMouseX = e.clientX;
            const startMouseY = e.clientY;
            const startLeft = parseInt(el.style.left) || 0;
            const startTop = parseInt(el.style.top) || 0;

            el.style.zIndex = '20';

            const onMove = (ev) => {
                // Account for canvas scale when computing delta
                const dx = (ev.clientX - startMouseX) / this.scale;
                const dy = (ev.clientY - startMouseY) / this.scale;
                el.style.left = `${startLeft + dx}px`;
                el.style.top  = `${startTop  + dy}px`;
                this._renderAllConnectors();
            };

            const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
                el.style.zIndex = '';
            };

            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    },

    // ── SVG connector rendering ───────────────────────────────

    _nodeRect(node) {
        const el = node.el;
        const x = parseFloat(el.style.left) || 0;
        const y = parseFloat(el.style.top)  || 0;
        const w = el.offsetWidth  || 200;
        const h = el.offsetHeight || 80;
        return { x, y, w, h };
    },

    _renderAllConnectors() {
        if (!this.svgEl) return;

        // Clear previous paths (keep <defs>)
        [...this.svgEl.childNodes].forEach(n => {
            if (n.nodeName !== 'defs') this.svgEl.removeChild(n);
        });

        // Ensure arrowhead marker exists
        if (!this.svgEl.querySelector('defs')) {
            const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
            ['arrow-parent', 'arrow-child'].forEach((mid, i) => {
                const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
                marker.setAttribute('id', mid);
                marker.setAttribute('markerWidth', '7');
                marker.setAttribute('markerHeight', '5');
                marker.setAttribute('refX', '7');
                marker.setAttribute('refY', '2.5');
                marker.setAttribute('orient', 'auto');
                const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
                poly.setAttribute('points', '0 0, 7 2.5, 0 5');
                poly.setAttribute('fill', i === 0 ? 'rgba(123,47,247,0.6)' : 'rgba(0,200,200,0.6)');
                marker.appendChild(poly);
                defs.appendChild(marker);
            });
            this.svgEl.insertBefore(defs, this.svgEl.firstChild);
        }

        this.nodes.forEach(srcNode => {
            const sr = this._nodeRect(srcNode);

            srcNode.connections.forEach(conn => {
                const tgtNode = this.nodes.find(n => n.id === conn.targetId);
                if (!tgtNode) return;
                const tr = this._nodeRect(tgtNode);

                let x1, y1, x2, y2;
                if (tr.x + tr.w < sr.x) {
                    // Target is left of source (parent nodes)
                    x1 = sr.x;           y1 = sr.y + sr.h / 2;
                    x2 = tr.x + tr.w;    y2 = tr.y + tr.h / 2;
                } else {
                    // Target is right (child nodes)
                    x1 = sr.x + sr.w;    y1 = sr.y + sr.h / 2;
                    x2 = tr.x;           y2 = tr.y + tr.h / 2;
                }

                const midX = (x1 + x2) / 2;
                const color = conn.type === 'parent'
                    ? 'rgba(123,47,247,0.45)'
                    : 'rgba(0,200,200,0.45)';
                const markerId = conn.type === 'parent' ? 'arrow-parent' : 'arrow-child';

                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', `M${x1},${y1} C${midX},${y1} ${midX},${y2} ${x2},${y2}`);
                path.setAttribute('stroke', color);
                path.setAttribute('stroke-width', '1.8');
                path.setAttribute('fill', 'none');
                path.setAttribute('stroke-dasharray', '5,4');
                path.setAttribute('marker-end', `url(#${markerId})`);
                this.svgEl.appendChild(path);

                // Relationship label at midpoint
                if (conn.label) {
                    const tx = (x1 + x2) / 2;
                    const ty = (y1 + y2) / 2 - 5;
                    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                    text.setAttribute('x', String(tx));
                    text.setAttribute('y', String(ty));
                    text.setAttribute('text-anchor', 'middle');
                    text.setAttribute('font-size', '9');
                    text.setAttribute('fill', 'rgba(180,180,230,0.85)');
                    text.textContent = conn.label;
                    this.svgEl.appendChild(text);
                }
            });
        });
    },

    // ── Reset ─────────────────────────────────────────────────

    resetView() {
        const canvas = document.getElementById('schema-canvas');
        if (canvas) {
            canvas.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">🌐</span>
                    <p>Search for an object to view its relationship graph</p>
                    <p style="font-size:10px;color:var(--text-muted);margin-top:4px">Scroll to zoom · Right-drag to pan · Double-click node to drill in</p>
                </div>`;
        }
        const si = document.getElementById('schema-search');
        if (si) si.value = '';
        this.nodes = [];
        this.svgEl = null;
        this.scale = 1;
        this.panX = 0;
        this.panY = 0;
    }
};

document.addEventListener('DOMContentLoaded', () => SchemaViewer.init());

if (typeof window !== 'undefined') {
    window.SchemaViewer = SchemaViewer;
}
