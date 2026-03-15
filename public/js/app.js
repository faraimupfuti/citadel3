/* ── State ───────────────────────────────────────────────────────────────── */
let fileData = null;
let fileType = null;
let fileName = null;
let fileText = null;
let history  = [];
let scanning = false;

/* ── Constants ───────────────────────────────────────────────────────────── */
const SCAN_STEPS = [
  { id: 'fc',  label: 'Financial crime  ·  AML  ·  fraud  ·  shell companies' },
  { id: 'sa',  label: 'Sanctions  ·  OFAC  ·  UN  ·  EU  ·  Zimbabwe FIU  ·  PEPs' },
  { id: 'tax', label: 'ZIMRA tax  ·  VAT  ·  withholding  ·  transfer pricing' },
  { id: 'rbz', label: 'RBZ exchange control  ·  USD/ZWG  ·  cross-border payments' },
  { id: 'reg', label: 'PRAZ  ·  ZIDA  ·  Labour  ·  POTRAZ  ·  SECZ  ·  EMA' },
  { id: 'rec', label: 'Generating recommendations  ·  risk rating' },
];

const SECTION_CONFIG = {
  'FINANCIAL CRIME':        { title: 'Financial Crime',          module: 'AML/FINCRIME' },
  'SANCTIONS & PEP':        { title: 'Sanctions & PEP',          module: 'SANCTIONS' },
  'ZIMRA / TAX':            { title: 'ZIMRA / Tax',              module: 'ZIMRA' },
  'RBZ / EXCHANGE CONTROL': { title: 'RBZ / Exchange Control',   module: 'RBZ' },
  'PRAZ / PROCUREMENT':     { title: 'PRAZ / Procurement',       module: 'PRAZ' },
  'ZIDA / INVESTMENT':      { title: 'ZIDA / Investment',        module: 'ZIDA' },
  'LABOUR / NSSA':          { title: 'Labour Act / NSSA',        module: 'LABOUR' },
  'POTRAZ / TELECOMS':      { title: 'POTRAZ / Telecoms',        module: 'POTRAZ' },
  'SECZ / SECURITIES':      { title: 'SECZ / Securities',        module: 'SECZ' },
  'EMA / ENVIRONMENT':      { title: 'EMA / Environment',        module: 'EMA' },
  'RECOMMENDATIONS':        { title: 'Recommendations',          module: 'ACTION' },
  'OVERALL RISK RATING':    { title: 'Overall Risk Rating',      module: 'RISK' },
};

/* ── Helpers ─────────────────────────────────────────────────────────────── */
const esc = t =>
  String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function getRiskClass(text) {
  const t = text.toUpperCase();
  if (t.includes('CRITICAL'))                                                          return 'critical';
  if (t.includes('HIGH') || t.includes('NON-COMPLIANT') || t.includes('FLAGGED'))    return 'high';
  if (t.includes('MEDIUM') || t.includes('REVIEW NEEDED') || t.includes('POSSIBLE')) return 'medium';
  if (t.includes('LOW') || t.includes('COMPLIANT') || t.includes('CLEAR'))           return 'low';
  return 'medium';
}

function getSeverityClass(riskClass) {
  const map = { critical: 'sev-critical', high: 'sev-high', medium: 'sev-medium', low: 'sev-low' };
  return map[riskClass] || 'sev-medium';
}

/* ── Response parser ─────────────────────────────────────────────────────── */
function parseResponse(text) {
  try {
    const j = JSON.parse(text.trim());
    if (j.offtopic) return { offtopic: true, message: j.message, scope: j.scope };
  } catch (_) {}

  const match = text.match(/\{[\s\S]*"offtopic"\s*:\s*true[\s\S]*\}/);
  if (match) {
    try {
      const j = JSON.parse(match[0]);
      if (j.offtopic) return { offtopic: true, message: j.message, scope: j.scope || [] };
    } catch (_) {}
  }

  const sections = [];
  const parts = text.split(/---([A-Z /&]+)---/);
  for (let i = 1; i < parts.length; i += 2) {
    const key  = parts[i].trim();
    const body = (parts[i + 1] || '').trim();
    if (SECTION_CONFIG[key]) sections.push({ key, body, config: SECTION_CONFIG[key] });
  }

  if (!sections.length) {
    sections.push({ key: 'ANALYSIS', body: text, config: { title: 'Analysis', module: 'OUTPUT' } });
  }

  return { offtopic: false, sections };
}

/* ── Renderers ───────────────────────────────────────────────────────────── */
function renderOffTopic(message, scope) {
  const tags = (scope || []).map(s => `<span class="offtopic-tag">${esc(s)}</span>`).join('');
  return `
    <div class="offtopic-card">
      <div class="offtopic-icon">⊘</div>
      <div>
        <div class="offtopic-title">Query Outside Platform Scope</div>
        <div class="offtopic-body">${esc(message || 'Citadel Analytics is scoped exclusively to Zimbabwe financial crime and regulatory compliance.')}</div>
        <div class="offtopic-scope">${tags}</div>
      </div>
    </div>`;
}

function renderSections(sections) {
  return sections.map(s => {
    const riskMatch = s.body.match(/\[(?:RISK|STATUS):\s*([^\]]+)\]/i);
    const riskText  = riskMatch ? riskMatch[1].trim() : '';
    const riskClass = getRiskClass(`${s.key} ${riskText} ${s.body}`.substring(0, 300));
    const sevClass  = getSeverityClass(riskClass);
    const body      = s.body.replace(/\[(?:RISK|STATUS):[^\]]+\]/gi, '').trim();

    return `
      <div class="result-card ${sevClass}">
        <div class="card-header">
          <div class="card-header-left">
            <span class="card-module">${esc(s.config.module)}</span>
            <span class="card-title">${esc(s.config.title)}</span>
          </div>
          ${riskText ? `<span class="risk-badge ${riskClass}">${esc(riskText)}</span>` : ''}
        </div>
        <div class="card-body">${esc(body)}</div>
      </div>`;
  }).join('');
}

function renderScanAnimation() {
  return `
    <div class="scanning-wrap">
      <div class="scanning-label">Initialising full-spectrum analysis…</div>
      <div class="scanning-items">
        ${SCAN_STEPS.map(s => `
          <div class="scan-item" id="si-${s.id}">
            <div class="scan-dot pending" id="sd-${s.id}"></div>
            <span class="scan-label">${esc(s.label)}</span>
          </div>`).join('')}
      </div>
    </div>`;
}

/* ── Scan animator ───────────────────────────────────────────────────────── */
function startScanAnimation() {
  let idx = 0;
  return setInterval(() => {
    if (idx > 0) {
      const prev = SCAN_STEPS[idx - 1];
      const pd = document.getElementById(`sd-${prev.id}`);
      const pi = document.getElementById(`si-${prev.id}`);
      if (pd) pd.className = 'scan-dot ok';
      if (pi) pi.className = 'scan-item done';
    }
    if (idx < SCAN_STEPS.length) {
      const cur = SCAN_STEPS[idx];
      const cd = document.getElementById(`sd-${cur.id}`);
      const ci = document.getElementById(`si-${cur.id}`);
      if (cd) cd.className = 'scan-dot spin';
      if (ci) ci.className = 'scan-item active';
      idx++;
    } else {
      SCAN_STEPS.forEach(s => {
        const d = document.getElementById(`sd-${s.id}`);
        const i = document.getElementById(`si-${s.id}`);
        if (d) d.className = 'scan-dot ok';
        if (i) i.className = 'scan-item done';
      });
    }
  }, 580);
}

/* ── Core analyse ────────────────────────────────────────────────────────── */
async function analyse(userText, attachedFile, attachedText) {
  if (scanning) return;
  scanning = true;
  const submitBtn = document.getElementById('submit-btn');
  if (submitBtn) { submitBtn.disabled = true; submitBtn.classList.add('loading'); }

  const msgs = document.getElementById('messages');
  document.getElementById('welcome')?.remove();

  // User bubbles
  if (attachedFile) {
    const fc = document.createElement('div');
    fc.className = 'msg-user-file';
    fc.innerHTML = `
      <svg width="12" height="12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
      </svg>
      ${esc(attachedFile)}`;
    msgs.appendChild(fc);
  }

  if (userText) {
    const ub = document.createElement('div');
    ub.className = 'msg-user';
    ub.innerHTML = `<div class="msg-user-inner">${esc(userText)}</div>`;
    msgs.appendChild(ub);
  }

  // Scanning card
  const scanWrap = document.createElement('div');
  scanWrap.className = 'msg-ai';
  scanWrap.innerHTML = `
    <div class="ai-label">Citadel Analytics · Processing</div>
    ${renderScanAnimation()}`;
  msgs.appendChild(scanWrap);
  msgs.scrollTop = msgs.scrollHeight;

  const timer = startScanAnimation();

  // Build payload
  const userContent = [];

  if (fileData && fileType && fileType !== 'text') {
    if (fileType === 'application/pdf') {
      userContent.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: fileData } });
    } else {
      userContent.push({ type: 'image', source: { type: 'base64', media_type: fileType, data: fileData } });
    }
  }

  let prompt = userText || '';
  if (attachedText) prompt = (prompt ? prompt + '\n\n' : '') + 'Document contents:\n' + attachedText;
  if (!prompt && !fileData) prompt = 'Analyse all uploaded content for financial crime and regulatory compliance.';
  userContent.push({ type: 'text', text: prompt });

  history.push({ role: 'user', content: userContent });

  try {
    const res = await fetch('/api/analyse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history }),
    });

    const data = await res.json();
    clearInterval(timer);

    if (data.error) throw new Error(data.error);

    const respText = data.content.map(b => b.text || '').join('');
    history.push({ role: 'assistant', content: respText });

    const parsed = parseResponse(respText);

    setTimeout(() => {
      const aiWrap = document.createElement('div');
      aiWrap.className = 'msg-ai';

      if (parsed.offtopic) {
        aiWrap.innerHTML = `
          <div class="ai-label">Citadel Analytics · Scope enforcement</div>
          <div class="result-grid">${renderOffTopic(parsed.message, parsed.scope)}</div>`;
        history.pop();
        history.pop();
      } else {
        aiWrap.innerHTML = `
          <div class="ai-label">Citadel Analytics · Analysis complete · ${parsed.sections.length} modules</div>
          <div class="result-grid">${renderSections(parsed.sections)}</div>`;
      }

      scanWrap.replaceWith(aiWrap);
      msgs.scrollTop = msgs.scrollHeight;
    }, 400);

  } catch (err) {
    clearInterval(timer);
    scanWrap.innerHTML = `
      <div class="ai-label">Citadel Analytics · System error</div>
      <div class="result-card sev-critical">
        <div class="card-header">
          <div class="card-header-left">
            <span class="card-module">ERROR</span>
            <span class="card-title">Request Failed</span>
          </div>
        </div>
        <div class="card-body">${esc(err.message)}</div>
      </div>`;
    history.pop();
  }

  scanning = false;
  clearFile();
  const submitBtn2 = document.getElementById('submit-btn');
  if (submitBtn2) { submitBtn2.disabled = false; submitBtn2.classList.remove('loading'); }
}

/* ── Input ───────────────────────────────────────────────────────────────── */
function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    submitQuery();
  }
}

function submitQuery() {
  const txt = document.getElementById('input-box').value.trim();
  if (!txt && !fileData) return;
  document.getElementById('input-box').value = '';
  autoResize(document.getElementById('input-box'));
  analyse(txt, fileName, fileText);
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

function submitExample(text) {
  document.getElementById('welcome')?.remove();
  setTimeout(() => analyse(text, null, null), 80);
}

/* ── File handling ───────────────────────────────────────────────────────── */
function handleFileSelect(input) {
  const f = input.files[0];
  if (!f) return;
  fileName = f.name;
  const ext = f.name.split('.').pop().toLowerCase();

  if (['xlsx', 'xls', 'csv'].includes(ext)) {
    fileType = 'text';
    fileData = null;
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        let allText = '';
        wb.SheetNames.forEach(sn => {
          const ws  = wb.Sheets[sn];
          const csv = XLSX.utils.sheet_to_csv(ws, { blankrows: false });
          if (csv.trim()) allText += `Sheet: ${sn}\n${csv}\n\n`;
        });
        fileText = allText.substring(0, 18000);
        showFilePreview(f.name);
      } catch (err) {
        alert('Could not read spreadsheet: ' + err.message);
        clearFile();
      }
    };
    reader.readAsArrayBuffer(f);
  } else {
    fileText = null;
    const mimeMap = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
    fileType = mimeMap[ext] || f.type;
    const reader = new FileReader();
    reader.onload = e => {
      fileData = e.target.result.split(',')[1];
      showFilePreview(f.name);
    };
    reader.readAsDataURL(f);
  }
}

function showFilePreview(name) {
  document.getElementById('file-name').textContent = name;
  document.getElementById('file-preview').style.display = 'flex';
}

function clearFile() {
  fileData = null; fileType = null; fileName = null; fileText = null;
  document.getElementById('file-preview').style.display = 'none';
  document.getElementById('file-input').value = '';
}

/* ── Drag and drop ───────────────────────────────────────────────────────── */
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f) handleFileSelect({ files: [f] });
});
