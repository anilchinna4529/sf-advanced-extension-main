/**
 * AI Assistant Module — Multi-Provider Agentic Salesforce Execution
 *
 * Providers: NVIDIA (GLM5/Gemma), OpenAI, Claude (Anthropic), Gemini, Perplexity
 * Config loaded from chrome.storage (Settings modal)
 *
 * Speed optimisations:
 *   1. Local intent detection  → zero AI calls for known patterns
 *   2. Stream-and-abort        → stop stream once tool_call found
 *   3. Brief summary only      → no full second AI round-trip
 */

const AIAssistant = {

    API_VERSION: 'v62.0',

    // ─── Provider Catalogue ───────────────────────────────────────────────────
    // Filled from settings at runtime; defaults shown here
    PROVIDER_CONFIG: null, // loaded in init()

    // Currently selected chip: 'auto' | provider key ('nvidia','openai','claude','gemini','perplexity')
    activeProvider: 'auto',

    conversationHistory: [],

    // Abort controller for cancelling in-flight AI requests
    _abort: null,

    // ─── Tool Registry ────────────────────────────────────────────────────────

    TOOL_DEFS: {
        runSOQL: {
            label: 'SOQL Query', icon: '🔍',
            execute: async (args) => sendMessage({ action: 'query', soql: args.query })
        },
        describeObject: {
            label: 'Describe Object', icon: '📋',
            execute: async (args) => {
                const r = await sendMessage({ action: 'describeSObject', sobject: args.objectName });
                return {
                    name: r.name, label: r.label, keyPrefix: r.keyPrefix,
                    createable: r.createable, updateable: r.updateable,
                    fields: (r.fields || []).slice(0, 100).map(f => ({
                        name: f.name, label: f.label, type: f.type,
                        required: !f.nillable && !f.defaultedOnCreate,
                        length: f.length || undefined,
                        referenceTo: f.referenceTo?.length ? f.referenceTo : undefined
                    }))
                };
            }
        },
        getFlows: {
            label: 'List Flows', icon: '🔄',
            execute: async (args) => {
                const f = args.filter ? ` AND (MasterLabel LIKE '%${args.filter.replace(/'/g, "\\'")}%' OR ApiName LIKE '%${args.filter.replace(/'/g, "\\'")}%')` : '';
                return sendMessage({ action: 'query', soql: `SELECT Id, MasterLabel, ApiName, ProcessType, Status, LastModifiedDate, LastModifiedBy.Name FROM Flow WHERE Status = 'Active'${f} ORDER BY MasterLabel LIMIT 50` });
            }
        },
        runApexTests: {
            label: 'Run Apex Tests', icon: '🧪',
            execute: async (args) => {
                const jobId = await sendMessage({
                    action: 'apiRequest', method: 'POST',
                    path: `/services/data/${AIAssistant.API_VERSION}/tooling/runTestsAsynchronous/`,
                    body: { classNames: args.className, maxFailedTests: 0 }
                });
                if (!jobId || typeof jobId !== 'string') return { error: 'Failed to enqueue', detail: JSON.stringify(jobId) };
                for (let i = 0; i < 20; i++) {
                    await new Promise(r => setTimeout(r, 3000));
                    const s = await sendMessage({ action: 'apiRequest', method: 'GET', path: `/services/data/${AIAssistant.API_VERSION}/tooling/query?q=${encodeURIComponent(`SELECT Id,Status,MethodsCompleted,MethodsFailed FROM ApexTestRunResult WHERE AsyncApexJobId='${jobId}'`)}` });
                    const run = s?.records?.[0];
                    if (run && ['Completed', 'Failed', 'Aborted'].includes(run.Status)) {
                        const m = await sendMessage({ action: 'apiRequest', method: 'GET', path: `/services/data/${AIAssistant.API_VERSION}/tooling/query?q=${encodeURIComponent(`SELECT MethodName,Outcome,Message,StackTrace FROM ApexTestResult WHERE AsyncApexJobId='${jobId}' LIMIT 100`)}` });
                        return { status: run.Status, methodsCompleted: run.MethodsCompleted, methodsFailed: run.MethodsFailed, methods: m?.records || [] };
                    }
                }
                return { error: 'Timed out. Check Setup → Apex Test Execution.' };
            }
        },
        getOrgLimits: {
            label: 'Org Limits', icon: '📊',
            execute: async () => {
                const r = await sendMessage({ action: 'apiRequest', method: 'GET', path: `/services/data/${AIAssistant.API_VERSION}/limits` });
                const keys = ['DailyApiRequests','DailyAsyncApexExecutions','DailyBulkApiRequests','DataStorageMB','FileStorageMB','HourlyAsyncReportRuns','PermissionSets','RecordTypesPerOrg'];
                const out = {};
                keys.forEach(k => { if (r[k]) out[k] = r[k]; });
                return Object.keys(out).length ? out : r;
            }
        },
        getUsers: {
            label: 'Query Users', icon: '👥',
            execute: async (args) => {
                const w = args.filter ? ` WHERE ${args.filter}` : ' WHERE IsActive = true';
                return sendMessage({ action: 'query', soql: `SELECT Id, Name, Username, Email, Profile.Name, IsActive, LastLoginDate FROM User${w} ORDER BY Name LIMIT 50` });
            }
        },
        getProfiles: {
            label: 'List Profiles', icon: '🪪',
            execute: async () => sendMessage({ action: 'query', soql: 'SELECT Id, Name, UserType FROM Profile ORDER BY Name LIMIT 100' })
        },
        getPermissionSets: {
            label: 'Permission Sets', icon: '🔐',
            execute: async () => sendMessage({ action: 'query', soql: 'SELECT Id, Name, Label, Description FROM PermissionSet WHERE IsOwnedByProfile = false ORDER BY Name LIMIT 100' })
        },
        runApex: {
            label: 'Execute Apex', icon: '⚡',
            execute: async (args) => sendMessage({ action: 'apiRequest', method: 'GET', path: `/services/data/${AIAssistant.API_VERSION}/tooling/executeAnonymous/?anonymousBody=${encodeURIComponent(args.code)}` })
        },
        getValidationRules: {
            label: 'Validation Rules', icon: '✅',
            execute: async (args) => sendMessage({ action: 'apiRequest', method: 'GET', path: `/services/data/${AIAssistant.API_VERSION}/tooling/query?q=${encodeURIComponent(`SELECT Id,Active,Description,ErrorConditionFormula,ErrorMessage,ErrorDisplayField FROM ValidationRule WHERE EntityDefinition.QualifiedApiName='${args.objectName}'`)}` })
        },
        getRecordTypes: {
            label: 'Record Types', icon: '🏷️',
            execute: async (args) => sendMessage({ action: 'query', soql: `SELECT Id, Name, DeveloperName, Description, IsActive FROM RecordType WHERE SobjectType = '${args.objectName}' ORDER BY Name` })
        },
        getRecentItems: {
            label: 'Recent Items', icon: '🕐',
            execute: async () => sendMessage({ action: 'apiRequest', method: 'GET', path: `/services/data/${AIAssistant.API_VERSION}/recent` })
        }
    },

    // ─── Provider Resolution ──────────────────────────────────────────────────

    /**
     * Load provider config from settings and return a normalised descriptor.
     * Called once per sendMessage so the user always gets the latest saved settings.
     */
    async _resolveProvider(message) {
        let cfg;
        try {
            const stored = await chrome.storage.local.get('sf_settings');
            cfg = stored?.sf_settings?.ai || {};
        } catch (_) { cfg = {}; }

        // Determine which provider to use based on activeProvider chip selection
        let targetProvider = this.activeProvider;

        if (targetProvider === 'auto') {
            // Auto mode: pick best provider across all configured ones
            targetProvider = this._autoPickProvider(message, cfg);
        }

        return this._buildProviderDescriptor(targetProvider, cfg, message);
    },

    // Auto-routing: pick the best available provider for this message
    _autoPickProvider(message, cfg) {
        const low = message.toLowerCase();

        // Helper: is a provider available?
        const has = (p) => p === 'nvidia'
            ? true
            : !!(cfg[p]?.key?.trim());

        // Perplexity → best for web/news/current events searches
        if (has('perplexity') && /\b(?:latest|current|news|today|recent|2024|2025|search|find online|web)\b/.test(low)) {
            return 'perplexity';
        }

        // Claude → best for writing, explaining, code review
        if (has('claude') && /\b(?:write|create|generate|explain|review|refactor|best practice|why|how does)\b/.test(low)) {
            return 'claude';
        }

        // Gemini → good for summarisation and multimodal-style tasks
        if (has('gemini') && /\b(?:summar|analys|compare|list|table|overview)\b/.test(low)) {
            return 'gemini';
        }

        // OpenAI → general fallback
        if (has('openai')) return 'openai';

        // NVIDIA always available
        return 'nvidia';
    },

    // Build a provider descriptor for a given provider key
    _buildProviderDescriptor(provider, cfg, message = '') {
        const provCfg = cfg[provider] || {};

        // ── NVIDIA ──────────────────────────────────────────────────────────
        if (provider === 'nvidia') {
            const key = provCfg.key || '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';
            let modelId = provCfg.model || 'z-ai/glm5';

            // Only apply smart routing when in full Auto mode (not when NVIDIA chip explicitly selected)
            if (this.activeProvider === 'auto' && message) {
                const low = message.toLowerCase();
                const gemmaSignals = [
                    /\b(?:write|create|generate|build)\b.*\b(?:apex|trigger|class|test|batch|schedule|flow)\b/,
                    /\b(?:explain|understand|what\s+is|why\s+does|how\s+does)\b/,
                    /\b(?:best\s+practice|governor\s+limit|bulkif|optimi[sz]e)\b/,
                    /\b(?:debug|fix|error|exception|stack\s+trace)\b/
                ];
                if (gemmaSignals.some(r => r.test(low)) && provCfg.model !== 'z-ai/glm5') {
                    modelId = 'google/gemma-4-31b-it';
                }
            }

            const isGlm = modelId.includes('glm');
            const isGemma = modelId.includes('gemma');
            const chatTemplateKwargs = isGlm
                ? { enable_thinking: true, clear_thinking: false }
                : isGemma
                    ? { enable_thinking: true }
                    : {};

            return {
                provider: 'nvidia',
                label: isGlm ? 'GLM5' : (isGemma ? 'Gemma' : (this.MODEL_SHORT[modelId] || modelId.split('/').pop())),
                url: 'https://integrate.api.nvidia.com/v1/chat/completions',
                key, modelId,
                reasoningField: isGlm ? 'reasoning_content' : null,
                // extraBody fields are spread at top-level in the request (not wrapped)
                extraBody: Object.keys(chatTemplateKwargs).length
                    ? { chat_template_kwargs: chatTemplateKwargs }
                    : {},
                buildMessages: (sys, hist) => [{ role: 'system', content: sys }, ...hist],
                parseStream: null
            };
        }

        // ── OpenAI ──────────────────────────────────────────────────────────
        if (provider === 'openai') {
            const key = provCfg.key || '';
            if (!key) throw new Error('OpenAI API key not configured. Go to Settings → AI Assistant.');
            const modelId = provCfg.model || 'gpt-4o';
            return {
                provider: 'openai',
                label: `OpenAI ${this.MODEL_SHORT[modelId] || modelId}`,
                url: 'https://api.openai.com/v1/chat/completions',
                key, modelId,
                reasoningField: null, extraBody: {},
                buildMessages: (sys, hist) => [{ role: 'system', content: sys }, ...hist],
                parseStream: null
            };
        }

        // ── Claude (Anthropic) ───────────────────────────────────────────────
        if (provider === 'claude') {
            const key = provCfg.key || '';
            if (!key) throw new Error('Anthropic API key not configured. Go to Settings → AI Assistant.');
            const modelId = provCfg.model || 'claude-sonnet-4-5';
            return {
                provider: 'claude',
                label: `Claude ${this.MODEL_SHORT[modelId] || modelId}`,
                url: 'https://api.anthropic.com/v1/messages',
                key, modelId,
                reasoningField: null, extraBody: {},
                buildMessages: (sys, hist) => ({ system: sys, messages: hist }),
                parseStream: 'claude'
            };
        }

        // ── Gemini ──────────────────────────────────────────────────────────
        if (provider === 'gemini') {
            const key = provCfg.key || '';
            if (!key) throw new Error('Google AI API key not configured. Go to Settings → AI Assistant.');
            const modelId = provCfg.model || 'gemini-2.0-flash';
            return {
                provider: 'gemini',
                label: `Gemini ${this.MODEL_SHORT[modelId] || modelId}`,
                url: `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:streamGenerateContent?alt=sse&key=${key}`,
                key, modelId,
                reasoningField: null, extraBody: {},
                buildMessages: (sys, hist) => ({
                    system_instruction: { parts: [{ text: sys }] },
                    contents: hist.map(m => ({
                        role: m.role === 'assistant' ? 'model' : 'user',
                        parts: [{ text: m.content }]
                    }))
                }),
                parseStream: 'gemini'
            };
        }

        // ── Perplexity ───────────────────────────────────────────────────────
        if (provider === 'perplexity') {
            const key = provCfg.key || '';
            if (!key) throw new Error('Perplexity API key not configured. Go to Settings → AI Assistant.');
            const modelId = provCfg.model || 'sonar-pro';
            return {
                provider: 'perplexity',
                label: `Perplexity ${this.MODEL_SHORT[modelId] || modelId}`,
                url: 'https://api.perplexity.ai/chat/completions',
                key, modelId,
                reasoningField: null, extraBody: {},
                buildMessages: (sys, hist) => [{ role: 'system', content: sys }, ...hist],
                parseStream: null
            };
        }

        throw new Error(`Unknown provider: ${provider}`);
    },

    // ─── Local Intent Detection (zero AI calls) ───────────────────────────────

    _detectLocalIntent(message) {
        const msg = message.trim();
        const low = msg.toLowerCase();
        let m;

        if (/^\s*SELECT\s+/i.test(msg))
            return { tool: 'runSOQL', args: { query: msg } };

        m = low.match(/^(?:describe|fields\s+(?:of|for|in)|schema\s+(?:of|for)|what\s+fields\s+(?:does|are\s+in))\s+([a-z_][a-z0-9_]*)/);
        if (!m) m = low.match(/^([a-z_][a-z0-9_]*)\s+(?:fields|schema|metadata|object\s+info)/);
        if (m) return { tool: 'describeObject', args: { objectName: m[1] } };

        m = low.match(/validation\s+rules?\s+(?:for|on|of)\s+([a-z_][a-z0-9_]*)/);
        if (m) return { tool: 'getValidationRules', args: { objectName: m[1] } };

        m = low.match(/record\s+types?\s+(?:for|on|of)\s+([a-z_][a-z0-9_]*)/);
        if (m) return { tool: 'getRecordTypes', args: { objectName: m[1] } };

        if (/(?:list|show|get|fetch|all)\s+(?:active\s+)?flows?$/.test(low) || /^flows?\s*$/.test(low))
            return { tool: 'getFlows', args: {} };

        if (/(?:org\s+)?(?:api\s+|governor\s+)?limits?$/.test(low) || /api\s+usage/.test(low))
            return { tool: 'getOrgLimits', args: {} };

        if (/(?:list|show|get|all)\s+(?:active\s+)?users?$/.test(low) || /^users?\s*$/.test(low))
            return { tool: 'getUsers', args: {} };

        m = low.match(/(?:admin|system\s+admin(?:istrator)?)\s*users?/);
        if (m) return { tool: 'getUsers', args: { filter: "Profile.Name = 'System Administrator'" } };

        if (/(?:list|show|get|all)\s+profiles?$/.test(low) || /^profiles?\s*$/.test(low))
            return { tool: 'getProfiles', args: {} };

        if (/(?:list|show|get|all)\s+(?:custom\s+)?(?:permission\s+sets?|permsets?)/.test(low) || /^(?:permission\s+sets?|permsets?)$/.test(low))
            return { tool: 'getPermissionSets', args: {} };

        m = msg.match(/\b(?:run|execute)\s+(?:test(?:\s+class)?\s+)?([A-Z]\w*(?:Test|Spec|Tests))\b/i);
        if (!m) m = msg.match(/\btest\s+class\s+([A-Z]\w+)\b/i);
        if (m) return { tool: 'runApexTests', args: { className: m[1] } };

        if (/recent(?:ly\s+viewed)?(?:\s+items?)?$/.test(low))
            return { tool: 'getRecentItems', args: {} };

        return null;
    },

    // Storage key for persisted history
    STORAGE_KEY: 'sf_ai_chat_history',

    // ─── Initialise ───────────────────────────────────────────────────────────

    async init() {
        // Build provider chips based on configured API keys
        await this._refreshProviderChips();

        // Re-build chips whenever settings are saved
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && changes.sf_settings) {
                this._refreshProviderChips();
            }
        });

        // Send / Stop toggle — same button
        document.getElementById('btn-ai-send')?.addEventListener('click', () => {
            if (this._abort) {
                this._abort.abort();
                this._abort = null;
            } else {
                this.sendMessage();
            }
        });

        document.getElementById('ai-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.sendMessage(); }
        });

        // Dynamic chip selection — event delegation on the chips container
        document.getElementById('ai-model-chips')?.addEventListener('click', (e) => {
            const chip = e.target.closest('.ai-chip');
            if (!chip) return;
            this.activeProvider = chip.dataset.provider;
            document.querySelectorAll('#ai-model-chips .ai-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
        });

        // Clear history button
        document.getElementById('btn-ai-clear')?.addEventListener('click', () => this._clearHistory());

        // Org switch — clear conversation context (org-specific data would be stale)
        document.addEventListener('orgSwitched', () => {
            this.conversationHistory = [];
            const container = document.getElementById('ai-messages');
            if (container) {
                container.innerHTML = `<div class="ai-message ai-bot">
  <div class="ai-avatar">🤖</div>
  <div class="ai-bubble"><p>Org switched. How can I help with the new org?</p></div>
</div>`;
            }
        });

        // Restore persisted chat history
        await this._restoreHistory();
    },

    // ─── Send/Stop button toggle ──────────────────────────────────────────────

    _setStreaming(on) {
        const sendBtn = document.getElementById('btn-ai-send');
        const input   = document.getElementById('ai-input');
        if (input) input.disabled = on;
        if (sendBtn) {
            sendBtn.classList.toggle('is-stop', on);
            sendBtn.title = on ? 'Stop' : 'Send';
            const iconSend = sendBtn.querySelector('.icon-send');
            const iconStop = sendBtn.querySelector('.icon-stop');
            if (iconSend) iconSend.style.display = on ? 'none' : '';
            if (iconStop) iconStop.style.display = on ? '' : 'none';
        }
    },

    // ─── Persistent Chat History ──────────────────────────────────────────────

    async _saveHistory() {
        try {
            // Save both conversation history (for AI context) and rendered HTML
            const container = document.getElementById('ai-messages');
            await chrome.storage.local.set({
                [this.STORAGE_KEY]: {
                    history: this.conversationHistory.slice(-40),
                    html: container ? container.innerHTML : ''
                }
            });
        } catch (_) {}
    },

    async _restoreHistory() {
        try {
            const result = await chrome.storage.local.get(this.STORAGE_KEY);
            const saved = result[this.STORAGE_KEY];
            if (!saved) return;

            if (saved.history?.length) {
                this.conversationHistory = saved.history;
            }
            if (saved.html) {
                const container = document.getElementById('ai-messages');
                if (container) {
                    container.innerHTML = saved.html;
                    container.scrollTop = container.scrollHeight;
                }
            }
        } catch (_) {}
    },

    async _clearHistory() {
        this.conversationHistory = [];
        try { await chrome.storage.local.remove(this.STORAGE_KEY); } catch (_) {}
        const container = document.getElementById('ai-messages');
        if (container) {
            container.innerHTML = `
<div class="ai-message ai-bot">
  <div class="ai-avatar">🤖</div>
  <div class="ai-bubble">
    <p>History cleared. How can I help you?</p>
  </div>
</div>`;
        }
    },

    // Provider display config
    PROVIDER_META: {
        nvidia:     { label: 'NVIDIA',      dot: '🟢', color: '#76b900' },
        openai:     { label: 'OpenAI',      dot: '⚫', color: '#10a37f' },
        claude:     { label: 'Claude',      dot: '🟠', color: '#d97757' },
        gemini:     { label: 'Gemini',      dot: '🔵', color: '#4285f4' },
        perplexity: { label: 'Perplexity',  dot: '🟣', color: '#7c3aed' }
    },

    // Model short names for display in chips
    MODEL_SHORT: {
        'z-ai/glm5':                     'GLM5',
        'google/gemma-4-31b-it':         'Gemma 4 31B',
        'meta/llama-3.3-70b-instruct':   'Llama 3.3',
        'mistralai/mistral-large':       'Mistral',
        'gpt-4o':                        'GPT-4o',
        'gpt-4o-mini':                   'GPT-4o Mini',
        'gpt-4-turbo':                   'GPT-4 Turbo',
        'gpt-3.5-turbo':                 'GPT-3.5',
        'claude-sonnet-4-5':             'Sonnet 4.5',
        'claude-opus-4-5':               'Opus 4.5',
        'claude-haiku-4-5':              'Haiku 4.5',
        'gemini-2.0-flash':              '2.0 Flash',
        'gemini-2.0-flash-thinking-exp': '2.0 Thinking',
        'gemini-1.5-pro':                '1.5 Pro',
        'gemini-1.5-flash':              '1.5 Flash',
        'sonar-pro':                     'Sonar Pro',
        'sonar':                         'Sonar',
        'sonar-reasoning-pro':           'Sonar Pro',
        'sonar-reasoning':               'Sonar'
    },

    // Build provider chips dynamically based on which API keys are configured
    async _refreshProviderChips() {
        const container = document.getElementById('ai-model-chips');
        if (!container) return;

        try {
            const stored = await chrome.storage.local.get('sf_settings');
            const ai = stored?.sf_settings?.ai || {};

            // Collect active providers (those with a key set, or NVIDIA which has built-in key)
            const activeProviders = [];
            const providerOrder = ['nvidia', 'openai', 'claude', 'gemini', 'perplexity'];

            for (const p of providerOrder) {
                const cfg = ai[p] || {};
                const hasKey = p === 'nvidia'
                    ? true  // always available (built-in key)
                    : !!(cfg.key?.trim());
                if (hasKey) {
                    const meta = this.PROVIDER_META[p];
                    const modelId = cfg.model || this._defaultModelFor(p);
                    const modelLabel = this.MODEL_SHORT[modelId] || modelId.split('/').pop();
                    activeProviders.push({ id: p, meta, modelId, modelLabel });
                }
            }

            // Render chips: [⚡ Auto] + one chip per active provider
            const chips = [];

            // Auto chip
            const autoActive = this.activeProvider === 'auto';
            chips.push(
                `<button class="ai-chip${autoActive ? ' active' : ''}" data-provider="auto" ` +
                `title="Smart routing across all configured providers">⚡ Auto</button>`
            );

            // Per-provider chips
            for (const p of activeProviders) {
                const isActive = this.activeProvider === p.id;
                chips.push(
                    `<button class="ai-chip${isActive ? ' active' : ''}" data-provider="${p.id}" ` +
                    `title="${p.meta.label} — ${p.modelId}" ` +
                    `style="--chip-color:${p.meta.color}">` +
                    `${p.meta.dot} ${p.meta.label} <span class="ai-chip-model">${p.modelLabel}</span></button>`
                );
            }

            container.innerHTML = chips.join('');

            // If current activeProvider is not in the list, reset to auto
            const validIds = ['auto', ...activeProviders.map(p => p.id)];
            if (!validIds.includes(this.activeProvider)) {
                this.activeProvider = 'auto';
                container.querySelector('[data-provider="auto"]')?.classList.add('active');
            }

        } catch (_) {
            container.innerHTML = '<button class="ai-chip active" data-provider="auto">⚡ Auto</button>';
        }
    },

    _defaultModelFor(provider) {
        const defaults = {
            nvidia:     'z-ai/glm5',
            openai:     'gpt-4o',
            claude:     'claude-sonnet-4-5',
            gemini:     'gemini-2.0-flash',
            perplexity: 'sonar-pro'
        };
        return defaults[provider] || '';
    },

    // ─── System Prompt ────────────────────────────────────────────────────────

    _buildSystemPrompt(contextInfo) {
        return `You are an expert Salesforce developer assistant. Execute real Salesforce operations via tools.
${contextInfo ? `\nORG: ${contextInfo}\n` : ''}
To call a tool emit EXACTLY this on its own line:
<tool_call>{"name":"TOOL","args":{...}}</tool_call>

TOOLS:
runSOQL(query) — execute SOQL
describeObject(objectName) — field metadata
getFlows(filter?) — list active flows
runApexTests(className) — run Apex test class
getOrgLimits() — API limits & usage
getUsers(filter?) — query users
getProfiles() — list profiles
getPermissionSets() — list permission sets
runApex(code) — execute anonymous Apex
getValidationRules(objectName) — validation rules
getRecordTypes(objectName) — record types
getRecentItems() — recently viewed items

RULES: Use tools for all data requests. Write valid SOQL from natural language. Never fabricate data. Wrap all code in fenced code blocks.`;
    },

    // ─── Main Send Flow ───────────────────────────────────────────────────────

    async sendMessage() {
        const input = document.getElementById('ai-input');
        const message = input.value.trim();
        if (!message) return;

        this._appendUserMessage(message);
        input.value = '';
        this._setStreaming(true);

        // Create the response bubble early so errors can reuse it
        let activeBubble = null;

        try {
            // ══ FAST PATH: local intent — zero AI calls ═══════════════════════
            const localIntent = this._detectLocalIntent(message);
            if (localIntent) {
                this._showModelBadge('⚡ Direct', '#27ae60');
                await this._runFastPath(message, localIntent);
                this._setStreaming(false);
                input.focus();
                return;
            }

            // ══ AI PATH: pick provider, stream until tool_call found ══════════
            const model = await this._resolveProvider(message);
            this._showModelBadge(model.label, '#3498db');

            let contextInfo = '';
            try {
                const org = await sendMessage({ action: 'getActiveOrg' });
                if (org && !org.error) contextInfo = `${org.userName} | ${org.orgType} | ${org.instanceUrl}`;
            } catch (_) {}

            const systemPrompt = this._buildSystemPrompt(contextInfo);
            this.conversationHistory.push({ role: 'user', content: message });

            const { bubbleEl, thinkEl } = this._createAssistantBubble();
            activeBubble = bubbleEl;
            const { content, toolCalls } = await this._streamUntilToolCall(model, systemPrompt, bubbleEl, thinkEl);

            if (toolCalls.length > 0) {
                const preText = content.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '').trim();
                if (preText) {
                    this._finalizeBubble(bubbleEl, preText);
                } else {
                    this._stopStatusAnimation();
                    bubbleEl.innerHTML = '<em style="color:var(--accent-blue);font-size:11px">⚙ Fetching from Salesforce…</em>';
                }

                const toolResults = [];
                for (const call of toolCalls) {
                    const card = this._appendToolCard(call);
                    try {
                        const result = await this.TOOL_DEFS[call.name].execute(call.args);
                        toolResults.push({ tool: call.name, result });
                        this._updateToolCard(card, result, false);
                    } catch (err) {
                        toolResults.push({ tool: call.name, result: { error: err.message } });
                        this._updateToolCard(card, { error: err.message }, true);
                    }
                }

                // Brief summary (same model, low token limit)
                this.conversationHistory.push({ role: 'assistant', content: content });
                this.conversationHistory.push({
                    role: 'user',
                    content: toolResults.map(tr =>
                        `[TOOL_RESULT: ${tr.tool}]\n${JSON.stringify(tr.result, null, 2)}\n[/TOOL_RESULT]`
                    ).join('\n\n') + '\n\nBriefly summarise key findings in 2-3 lines. Do not repeat the raw data.'
                });
                const { bubbleEl: b2, thinkEl: t2 } = this._createAssistantBubble();
                activeBubble = b2;
                const summary = await this._streamAI(model, systemPrompt, b2, t2, 300);
                this._finalizeBubble(b2, summary || '');
                if (summary) this.conversationHistory.push({ role: 'assistant', content: summary });

            } else {
                // Conversational / code-writing response — no tools needed
                this._finalizeBubble(bubbleEl, content);
                this.conversationHistory.push({ role: 'assistant', content: content });
            }

        } catch (err) {
            const stopped = err.name === 'AbortError' || err.message === 'stopped';
            if (!stopped) {
                // Reuse the existing bubble if one was created, otherwise make a new one
                const errBubble = activeBubble || this._createAssistantBubble().bubbleEl;
                this._finalizeBubble(errBubble, `**Error:** ${err.message}`);
            } else if (activeBubble) {
                // User stopped — finalize the partial content
                this._stopStatusAnimation();
                activeBubble.querySelector('.ai-cursor')?.remove();
            }
        } finally {
            this._abort = null;
            this._setStreaming(false);
            input.focus();
            // Persist history after every turn
            await this._saveHistory();
        }
    },

    // ─── Fast Path (no AI) ────────────────────────────────────────────────────

    async _runFastPath(message, intent) {
        const card = this._appendToolCard(intent);
        try {
            const result = await this.TOOL_DEFS[intent.tool].execute(intent.args);
            this._updateToolCard(card, result, false);
            const count = result?.totalSize ?? result?.records?.length ?? null;
            const summary = count !== null ? `Executed ${intent.tool} — ${count} record(s) returned.` : `Executed ${intent.tool}.`;
            this.conversationHistory.push({ role: 'user', content: message });
            this.conversationHistory.push({ role: 'assistant', content: summary });
        } catch (err) {
            this._updateToolCard(card, { error: err.message }, true);
            this.conversationHistory.push({ role: 'user', content: message });
            this.conversationHistory.push({ role: 'assistant', content: `Error running ${intent.tool}: ${err.message}` });
        }
        await this._saveHistory();
    },

    // ─── Show model badge in chat ─────────────────────────────────────────────

    _showModelBadge(label, color) {
        const container = document.getElementById('ai-messages');
        const badge = document.createElement('div');
        badge.style.cssText = `text-align:center;font-size:9px;color:${color};margin:2px 0;opacity:0.7`;
        badge.textContent = `── ${label} ──`;
        container.appendChild(badge);
    },

    // ─── SSE Chunk Parser (provider-aware) ───────────────────────────────────

    /**
     * Extract { text, thinking } from one parsed SSE JSON object.
     * Handles OpenAI-compat, Claude, and Gemini formats.
     */
    _parseChunk(json, model) {
        let text = '', thinking = '';

        if (model.parseStream === 'claude') {
            // Claude streaming events
            const type = json.type;
            if (type === 'content_block_delta') {
                const dt = json.delta;
                if (dt?.type === 'thinking_delta') thinking = dt.thinking || '';
                if (dt?.type === 'text_delta')    text    = dt.text    || '';
            }
        } else if (model.parseStream === 'gemini') {
            // Gemini SSE
            const parts = json.candidates?.[0]?.content?.parts || [];
            parts.forEach(p => { if (p.text) text += p.text; });
        } else {
            // OpenAI-compatible (NVIDIA, OpenAI, Perplexity)
            const delta = json.choices?.[0]?.delta;
            if (!delta) return { text, thinking };
            if (model.reasoningField && delta[model.reasoningField]) thinking = delta[model.reasoningField];
            if (delta.content) {
                // Gemma: reasoning inside <think> tags
                if (!model.reasoningField && delta.content.includes('<think>')) {
                    let rem = delta.content;
                    const s = rem.indexOf('<think>');
                    const e = rem.indexOf('</think>');
                    if (s !== -1 && e !== -1) {
                        thinking = rem.slice(s + 7, e);
                        text = rem.slice(0, s) + rem.slice(e + 8);
                    } else if (s !== -1) {
                        thinking = rem.slice(s + 7);
                        text = rem.slice(0, s);
                    } else {
                        text = rem;
                    }
                } else {
                    text = delta.content;
                }
            }
        }
        return { text, thinking };
    },

    // ─── Stream + Abort on First Tool Call ───────────────────────────────────

    async _streamUntilToolCall(model, systemPrompt, bubbleEl, thinkEl) {
        const response = await this._fetchStream(model, systemPrompt, 16384);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullContent = '';
        let thinkContent = '';

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();

                for (const line of lines) {
                    if (!line.startsWith('data: ')) continue;
                    const payload = line.slice(6).trim();
                    if (payload === '[DONE]') break;
                    let json;
                    try { json = JSON.parse(payload); } catch (_) { continue; }

                    const { text, thinking } = this._parseChunk(json, model);
                    if (thinking) { thinkContent += thinking; this._updateThinkBlock(thinkEl, thinkContent); }
                    if (text) {
                        fullContent += text;
                        this._updateBubbleRaw(bubbleEl, fullContent);
                        const toolCalls = this._parseToolCalls(fullContent);
                        if (toolCalls.length > 0) {
                            reader.cancel().catch(() => {});
                            return { content: fullContent, toolCalls };
                        }
                    }
                }
            }
        } catch (e) {
            const stopped = e.name === 'AbortError' || e.message === 'stopped'
                || e.message?.includes('cancel') || e.message?.includes('abort');
            if (!stopped) throw e;
        }

        return { content: fullContent, toolCalls: this._parseToolCalls(fullContent) };
    },

    // ─── Regular AI Stream ────────────────────────────────────────────────────

    async _streamAI(model, systemPrompt, bubbleEl, thinkEl, maxTokens = 16384) {
        const response = await this._fetchStream(model, systemPrompt, maxTokens);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullContent = '';
        let thinkContent = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();
            for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const payload = line.slice(6).trim();
                if (payload === '[DONE]') break;
                let json;
                try { json = JSON.parse(payload); } catch (_) { continue; }
                const { text, thinking } = this._parseChunk(json, model);
                if (thinking) { thinkContent += thinking; this._updateThinkBlock(thinkEl, thinkContent); }
                if (text) { fullContent += text; this._updateBubbleRaw(bubbleEl, fullContent); }
            }
        }
        return fullContent;
    },

    // ─── Shared Fetch ─────────────────────────────────────────────────────────

    async _fetchStream(model, systemPrompt, maxTokens) {
        this._abort = new AbortController();

        const history = this.conversationHistory.slice(-14);
        let url, headers, body;

        if (model.provider === 'claude') {
            // Anthropic Messages API
            url = model.url;
            headers = {
                'x-api-key': model.key,
                'anthropic-version': '2023-06-01',
                'content-type': 'application/json',
                'anthropic-beta': 'interleaved-thinking-2025-05-14'
            };
            body = JSON.stringify({
                model: model.modelId,
                system: systemPrompt,
                messages: history,
                max_tokens: maxTokens,
                stream: true,
                thinking: { type: 'enabled', budget_tokens: 2000 }
            });
        } else if (model.provider === 'gemini') {
            // Gemini SSE (no Authorization header — key in URL)
            url = model.url;
            headers = { 'Content-Type': 'application/json' };
            const built = model.buildMessages(systemPrompt, history);
            body = JSON.stringify({ ...built, generationConfig: { maxOutputTokens: maxTokens } });
        } else {
            // OpenAI-compatible: NVIDIA, OpenAI, Perplexity
            url = model.url;
            headers = {
                'Authorization': `Bearer ${model.key}`,
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream'
            };
            body = JSON.stringify({
                model: model.modelId,
                messages: model.buildMessages(systemPrompt, history),
                max_tokens: maxTokens,
                temperature: 1,
                top_p: 1,
                stream: true,
                // Spread extra fields (e.g. chat_template_kwargs for GLM/Gemma) at top level
                ...(model.extraBody || {})
            });
        }

        let response;
        try {
            response = await fetch(url, { method: 'POST', headers, body, signal: this._abort.signal });
        } catch (e) {
            if (e.name === 'AbortError') throw new Error('stopped');
            throw e;
        }

        if (!response.ok) {
            const errText = await response.text().catch(() => '');
            let errMsg = `API error ${response.status}`;
            try {
                const j = JSON.parse(errText);
                errMsg = j?.error?.message || j?.message || j?.detail || j?.title || errMsg;
            } catch (_) {
                if (errText) errMsg += `: ${errText.slice(0, 200)}`;
            }
            throw new Error(errMsg);
        }
        return response;
    },

    // ─── Tool Call Parsing ────────────────────────────────────────────────────

    _parseToolCalls(text) {
        const calls = [];
        const regex = /<tool_call>([\s\S]*?)<\/tool_call>/g;
        let m;
        while ((m = regex.exec(text)) !== null) {
            try {
                const parsed = JSON.parse(m[1].trim());
                if (parsed.name && this.TOOL_DEFS[parsed.name]) {
                    calls.push({ name: parsed.name, args: parsed.args || {} });
                }
            } catch (_) {}
        }
        return calls;
    },

    // ─── Tool Result Cards ────────────────────────────────────────────────────

    _appendToolCard(call) {
        const container = document.getElementById('ai-messages');
        const def = this.TOOL_DEFS[call.name] || {};
        const argsPreview = Object.values(call.args || {}).join(', ').slice(0, 70);
        const card = document.createElement('div');
        card.className = 'ai-tool-card';
        card.style.cssText = 'margin:4px 0 4px 36px;border:1px solid var(--border-color);border-radius:var(--radius-sm);overflow:hidden;font-size:11px';
        card.innerHTML = `
<div class="ai-tc-header" style="display:flex;align-items:center;gap:6px;padding:5px 8px;cursor:pointer;background:var(--bg-primary)"
     onclick="this.nextElementSibling.style.display=this.nextElementSibling.style.display==='none'?'block':'none'">
  <span>${def.icon || '⚙'}</span>
  <span style="font-weight:600;color:var(--text-primary)">${def.label || call.name}</span>
  ${argsPreview ? `<span style="color:var(--text-muted);font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px">${escapeHtml(argsPreview)}</span>` : ''}
  <span class="ai-tc-status" style="margin-left:auto;color:var(--accent-blue);font-size:10px">Running…</span>
</div>
<div class="ai-tc-body" style="display:none;padding:6px 8px;max-height:280px;overflow:auto;background:var(--bg-secondary)">
  <span style="color:var(--text-muted)">Executing…</span>
</div>`;
        container.appendChild(card);
        container.scrollTop = container.scrollHeight;
        return card;
    },

    _updateToolCard(card, result, isError) {
        const statusEl = card.querySelector('.ai-tc-status');
        const bodyEl = card.querySelector('.ai-tc-body');
        if (isError) {
            statusEl.textContent = 'Error';
            statusEl.style.color = '#e74c3c';
            bodyEl.innerHTML = `<pre style="color:#e74c3c;white-space:pre-wrap;word-break:break-word;margin:0;font-size:10px">${escapeHtml(result.error || JSON.stringify(result, null, 2))}</pre>`;
        } else {
            const count = result?.totalSize ?? result?.records?.length ?? (Array.isArray(result) ? result.length : null);
            statusEl.textContent = count !== null ? `${count} record(s)` : 'Done ✓';
            statusEl.style.color = '#27ae60';
            bodyEl.innerHTML = this._renderToolResult(result);
        }
        bodyEl.style.display = 'block';
        document.getElementById('ai-messages').scrollTop = 99999;
    },

    _renderToolResult(result) {
        if (!result) return '<em style="color:var(--text-muted)">No data returned</em>';
        if (result.records && Array.isArray(result.records)) {
            if (result.records.length === 0) return '<em style="color:var(--text-muted)">No records found</em>';
            const fields = Object.keys(result.records[0]).filter(k => k !== 'attributes');
            const tdS = 'padding:2px 6px;border:1px solid var(--border-color);word-break:break-all;max-width:180px;vertical-align:top';
            const thS = `${tdS};background:var(--bg-primary);font-weight:600;white-space:nowrap`;
            const rows = result.records.slice(0, 30).map(rec =>
                `<tr>${fields.map(f => {
                    let v = rec[f];
                    if (v && typeof v === 'object' && !Array.isArray(v)) v = Object.values(v).find(x => typeof x === 'string') ?? JSON.stringify(v);
                    return `<td style="${tdS}">${escapeHtml(String(v ?? ''))}</td>`;
                }).join('')}</tr>`
            ).join('');
            const footer = result.totalSize > 30 ? `<div style="color:var(--text-muted);margin-top:4px;font-size:10px">Showing 30 of ${result.totalSize}</div>` : '';
            return `<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:10px;width:100%"><thead><tr>${fields.map(f => `<th style="${thS}">${escapeHtml(f)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>${footer}</div>`;
        }
        if ('compiled' in result || 'success' in result) {
            const ok = result.success;
            return `<div style="color:${ok ? '#27ae60' : '#e74c3c'};font-weight:600">${ok ? '✅ Executed successfully' : '❌ Execution failed'}</div>
${result.exceptionMessage ? `<div style="color:#e74c3c;margin-top:4px">${escapeHtml(result.exceptionMessage)}</div>` : ''}
${result.compileProblem ? `<div style="color:#e74c3c;margin-top:4px">Compile error: ${escapeHtml(result.compileProblem)}</div>` : ''}
${result.line ? `<div style="color:var(--text-muted);font-size:10px">Line ${result.line}</div>` : ''}`;
        }
        if (result.methods && Array.isArray(result.methods)) {
            const pass = result.methods.filter(m => m.Outcome === 'Pass').length;
            const fail = result.methods.filter(m => m.Outcome !== 'Pass').length;
            const rows = result.methods.map(m => `<tr>
<td style="padding:2px 6px;border:1px solid var(--border-color)">${escapeHtml(m.MethodName)}</td>
<td style="padding:2px 6px;border:1px solid var(--border-color);color:${m.Outcome === 'Pass' ? '#27ae60' : '#e74c3c'}">${m.Outcome}</td>
<td style="padding:2px 6px;border:1px solid var(--border-color);max-width:200px;font-size:10px">${m.Message ? escapeHtml(m.Message) : ''}</td>
</tr>`).join('');
            return `<div style="color:${fail > 0 ? '#e74c3c' : '#27ae60'};font-weight:600;margin-bottom:4px">${result.status} — ${pass} passed, ${fail} failed</div>
<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:10px;width:100%">
<thead><tr><th style="padding:2px 6px;border:1px solid var(--border-color);background:var(--bg-primary)">Method</th><th style="padding:2px 6px;border:1px solid var(--border-color);background:var(--bg-primary)">Result</th><th style="padding:2px 6px;border:1px solid var(--border-color);background:var(--bg-primary)">Message</th></tr></thead>
<tbody>${rows}</tbody></table></div>`;
        }
        return `<pre style="white-space:pre-wrap;word-break:break-word;margin:0;font-size:10px;color:var(--text-primary)">${escapeHtml(JSON.stringify(result, null, 2))}</pre>`;
    },

    // ─── Bubble Helpers ───────────────────────────────────────────────────────

    _appendUserMessage(text) {
        const container = document.getElementById('ai-messages');
        const div = document.createElement('div');
        div.className = 'ai-message ai-user';
        div.innerHTML = `<div class="ai-avatar">👤</div><div class="ai-bubble">${escapeHtml(text).replace(/\n/g, '<br>')}</div>`;
        container.appendChild(div);
        container.scrollTop = container.scrollHeight;
    },

    // Rotating status words shown while waiting for first token
    _STATUS_WORDS: ['Thinking', 'Processing', 'Fetching', 'Analysing', 'Executing', 'Loading', 'Reasoning', 'Computing', 'Connecting', 'Working'],
    _statusTimer: null,
    _statusIdx: 0,

    _startStatusAnimation(bubbleEl) {
        this._statusIdx = 0;
        const words = this._STATUS_WORDS;
        const update = () => {
            // Stop if bubble already has real streamed content
            if (!bubbleEl.querySelector('.ai-status-word')) return;
            const el = bubbleEl.querySelector('.ai-status-word');
            if (el) el.textContent = words[this._statusIdx % words.length];
            this._statusIdx++;
        };
        // Initial word
        const statusEl = bubbleEl.querySelector('.ai-status-word');
        if (statusEl) statusEl.textContent = words[0];
        this._statusTimer = setInterval(update, 600);
    },

    _stopStatusAnimation() {
        if (this._statusTimer) {
            clearInterval(this._statusTimer);
            this._statusTimer = null;
        }
    },

    _createAssistantBubble() {
        const container = document.getElementById('ai-messages');
        const wrapper = document.createElement('div');
        wrapper.className = 'ai-message ai-bot';

        const thinkEl = document.createElement('details');
        thinkEl.style.cssText = 'display:none;margin-bottom:6px;font-size:10px;color:var(--text-muted);border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:4px 8px';
        thinkEl.innerHTML = '<summary style="cursor:pointer;font-weight:600">Reasoning…</summary><pre style="white-space:pre-wrap;word-break:break-word;margin:4px 0 0;font-size:10px"></pre>';

        const bubbleEl = document.createElement('div');
        bubbleEl.className = 'ai-bubble';
        // Start with animated status word — replaced by real content on first token
        bubbleEl.innerHTML = '<span class="ai-status-pill"><span class="ai-status-word">Thinking</span><span class="ai-status-dots"><span>.</span><span>.</span><span>.</span></span></span>';

        const inner = document.createElement('div');
        inner.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0';
        inner.appendChild(thinkEl);
        inner.appendChild(bubbleEl);
        wrapper.innerHTML = '<div class="ai-avatar">🤖</div>';
        wrapper.appendChild(inner);
        container.appendChild(wrapper);
        container.scrollTop = container.scrollHeight;

        // Start rotating words
        this._startStatusAnimation(bubbleEl);

        return { bubbleEl, thinkEl };
    },

    _updateBubbleRaw(bubbleEl, text) {
        // First real token — kill the status animation and switch to streaming text
        if (bubbleEl.querySelector('.ai-status-pill')) {
            this._stopStatusAnimation();
        }
        bubbleEl.textContent = text || '';
        const cursor = document.createElement('span');
        cursor.className = 'ai-cursor';
        cursor.textContent = '▋';
        bubbleEl.appendChild(cursor);
        document.getElementById('ai-messages').scrollTop = 99999;
    },

    _updateThinkBlock(thinkEl, text) {
        thinkEl.style.display = 'block';
        thinkEl.querySelector('pre').textContent = text;
    },

    _finalizeBubble(bubbleEl, markdown) {
        this._stopStatusAnimation();
        const cleaned = (markdown || '').replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '').trim();
        bubbleEl.innerHTML = this._renderMarkdown(cleaned || '*(no response)*');
        document.getElementById('ai-messages').scrollTop = 99999;
    },

    // ─── Markdown Renderer ────────────────────────────────────────────────────

    _renderMarkdown(text) {
        let html = text.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) =>
            `<pre style="background:var(--bg-primary);border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:8px;overflow-x:auto;margin:6px 0"><code style="font-family:var(--font-mono);font-size:11px">${escapeHtml(code.trim())}</code></pre>`
        );
        html = html.replace(/`([^`\n]+)`/g, '<code style="background:var(--bg-primary);padding:1px 5px;border-radius:3px;font-size:11px;font-family:var(--font-mono)">$1</code>');
        html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
        html = html.replace(/^### (.+)$/gm, '<h4 style="font-size:12px;font-weight:700;margin:8px 0 4px">$1</h4>');
        html = html.replace(/^## (.+)$/gm, '<h3 style="font-size:13px;font-weight:700;margin:8px 0 4px">$1</h3>');
        html = html.replace(/^[\-\*] (.+)$/gm, '<li style="margin-left:14px;list-style:disc">$1</li>');
        html = html.replace(/(<li[\s\S]*?<\/li>)/g, '<ul style="margin:4px 0;padding:0">$1</ul>');
        html = html.replace(/^\d+\. (.+)$/gm, '<li style="margin-left:18px;list-style:decimal">$1</li>');
        html = html.replace(/\n\n/g, '</p><p style="margin:6px 0">');
        html = html.replace(/\n/g, '<br>');
        return `<p style="margin:0">${html}</p>`;
    }
};

document.addEventListener('DOMContentLoaded', () => AIAssistant.init());
if (typeof window !== 'undefined') window.AIAssistant = AIAssistant;
