const USD_TO_INR = 84.5;
let currency = 'INR';
let sessionLogs = [];

const promptForm = document.getElementById('promptForm');
const apiKeyInput = document.getElementById('apiKeyInput');
const modelSelect = document.getElementById('modelSelect');
const promptInput = document.getElementById('promptInput');
const sendBtn = document.getElementById('sendBtn');
const clearBtn = document.getElementById('clearBtn');
const copyJsonBtn = document.getElementById('copyJsonBtn');
const errorBanner = document.getElementById('errorBanner');
const dbStatusBadge = document.getElementById('dbStatusBadge');
const themeToggleBtn = document.getElementById('themeToggleBtn');

const btnINR = document.getElementById('btnINR');
const btnUSD = document.getElementById('btnUSD');

const lastTokensVal = document.getElementById('lastTokensVal');
const lastSplitVal = document.getElementById('lastSplitVal');
const totalTokensVal = document.getElementById('totalTokensVal');
const requestCountVal = document.getElementById('requestCountVal');
const estimatedCostVal = document.getElementById('estimatedCostVal');
const secondaryCostVal = document.getElementById('secondaryCostVal');

const logsTableBody = document.getElementById('logsTableBody');
const replyPanel = document.getElementById('replyPanel');
const replyOutput = document.getElementById('replyOutput');
const replyLatency = document.getElementById('replyLatency');
const rawJsonOutput = document.getElementById('rawJsonOutput');

// Initialize Chart.js
const ctx = document.getElementById('telemetryChart').getContext('2d');
const telemetryChart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      {
        label: 'Total Tokens',
        data: [],
        borderColor: '#111318',
        backgroundColor: 'rgba(17, 19, 24, 0.08)',
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: '#111318',
        tension: 0.2,
        fill: true
      },
      {
        label: 'Completion Tokens',
        data: [],
        borderColor: '#6b7280',
        borderDash: [4, 4],
        borderWidth: 1.5,
        pointRadius: 2.5,
        tension: 0.2,
        fill: false
      }
    ]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#5a606d' } },
      y: { beginAtZero: true, grid: { color: '#e5e7eb' }, ticks: { color: '#5a606d' } }
    }
  }
});

// Theme Management (Light / Dark)
function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  themeToggleBtn.textContent = isDark ? 'Light Mode' : 'Dark Mode';
  localStorage.setItem('tokenlens-theme', theme);

  // Sync Chart.js colors with active theme
  const lineColor = isDark ? '#f3f4f6' : '#111318';
  const fillColor = isDark ? 'rgba(243, 244, 246, 0.08)' : 'rgba(17, 19, 24, 0.08)';
  const gridColor = isDark ? '#2a2f3a' : '#e5e7eb';
  const tickColor = isDark ? '#9ca3af' : '#5a606d';

  telemetryChart.data.datasets[0].borderColor = lineColor;
  telemetryChart.data.datasets[0].pointBackgroundColor = lineColor;
  telemetryChart.data.datasets[0].backgroundColor = fillColor;
  telemetryChart.options.scales.x.ticks.color = tickColor;
  telemetryChart.options.scales.y.ticks.color = tickColor;
  telemetryChart.options.scales.y.grid.color = gridColor;
  telemetryChart.update();
}

themeToggleBtn.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(current === 'light' ? 'dark' : 'light');
});

// Load saved theme or system preference
const savedTheme = localStorage.getItem('tokenlens-theme') ||
  (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
applyTheme(savedTheme);

function setDbStatus(isOnline, label) {
  dbStatusBadge.textContent = label;
  dbStatusBadge.className = `status-pill ${isOnline ? 'online' : 'offline'}`;
}

function formatCost(usdAmount) {
  return currency === 'INR'
    ? `₹${(usdAmount * USD_TO_INR).toFixed(4)}`
    : `$${usdAmount.toFixed(5)}`;
}

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.hidden = !msg;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function inspectLog(log) {
  replyOutput.textContent = log.responsePreview;
  replyLatency.textContent = `${log.latency_ms} ms · ${log.tokens_per_sec || 0} tok/s`;
  rawJsonOutput.textContent = JSON.stringify({
    model: log.model,
    usage: {
      prompt_tokens: log.prompt_tokens,
      completion_tokens: log.completion_tokens,
      total_tokens: log.total_tokens
    },
    cost: {
      inr: Number((log.estimated_cost * USD_TO_INR).toFixed(4)),
      usd: log.estimated_cost
    }
  }, null, 2);
  replyPanel.hidden = false;
}

function renderDashboard() {
  const last = sessionLogs.length ? sessionLogs[sessionLogs.length - 1] : null;
  const totalTokens = sessionLogs.reduce((sum, item) => sum + item.total_tokens, 0);
  const totalUsd = sessionLogs.reduce((sum, item) => sum + item.estimated_cost, 0);
  const totalInr = totalUsd * USD_TO_INR;
  const avgTps = sessionLogs.length
    ? sessionLogs.reduce((sum, item) => sum + (item.tokens_per_sec || 0), 0) / sessionLogs.length
    : 0;

  lastTokensVal.textContent = last ? last.total_tokens.toLocaleString('en-IN') : '0';
  lastSplitVal.textContent = last ? `${last.prompt_tokens} prompt · ${last.completion_tokens} completion` : '0 prompt · 0 completion';

  totalTokensVal.textContent = totalTokens.toLocaleString('en-IN');
  requestCountVal.textContent = `${sessionLogs.length} requests · ${avgTps.toFixed(1)} tok/s avg`;

  if (currency === 'INR') {
    estimatedCostVal.textContent = `₹${totalInr.toFixed(4)}`;
    secondaryCostVal.textContent = `≈ $${totalUsd.toFixed(5)} USD (@ ₹${USD_TO_INR}/$)`;
  } else {
    estimatedCostVal.textContent = `$${totalUsd.toFixed(5)}`;
    secondaryCostVal.textContent = `≈ ₹${totalInr.toFixed(4)} INR (@ ₹${USD_TO_INR}/$)`;
  }

  telemetryChart.data.labels = sessionLogs.map((_, idx) => `#${idx + 1}`);
  telemetryChart.data.datasets[0].data = sessionLogs.map((item) => item.total_tokens);
  telemetryChart.data.datasets[1].data = sessionLogs.map((item) => item.completion_tokens);
  telemetryChart.update();

  if (!sessionLogs.length) {
    logsTableBody.innerHTML = '<tr><td colspan="7" class="empty-row">No requests logged yet.</td></tr>';
    return;
  }

  logsTableBody.innerHTML = sessionLogs.map((log, i) => `
    <tr class="data-row" data-index="${i}">
      <td class="mono">${i + 1}</td>
      <td class="prompt-cell" title="${escapeHtml(log.prompt)}">${escapeHtml(log.prompt)}</td>
      <td class="mono">${escapeHtml(log.model)}</td>
      <td class="mono">${log.prompt_tokens} / ${log.completion_tokens}</td>
      <td class="mono"><strong>${log.total_tokens}</strong></td>
      <td class="mono">${formatCost(log.estimated_cost)}</td>
      <td class="mono">${log.latency_ms} ms</td>
    </tr>
  `).join('');

  document.querySelectorAll('.data-row').forEach((row) => {
    row.addEventListener('click', () => inspectLog(sessionLogs[Number(row.dataset.index)]));
  });
}

btnINR.addEventListener('click', () => {
  currency = 'INR';
  btnINR.classList.add('active');
  btnUSD.classList.remove('active');
  renderDashboard();
});

btnUSD.addEventListener('click', () => {
  currency = 'USD';
  btnUSD.classList.add('active');
  btnINR.classList.remove('active');
  renderDashboard();
});

async function refreshModelsForKey() {
  const key = apiKeyInput.value.trim();
  if (!key) return;
  try {
    const res = await fetch('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: key })
    });
    const models = await res.json();
    if (res.ok && Array.isArray(models) && models.length) {
      modelSelect.innerHTML = models.map((id) => `<option value="${id}">${id}</option>`).join('');
      showError('');
    } else if (!res.ok) {
      showError(models.error || 'Could not fetch models for this key.');
    }
  } catch (err) {}
}

apiKeyInput.addEventListener('change', refreshModelsForKey);
apiKeyInput.addEventListener('paste', () => setTimeout(refreshModelsForKey, 50));

promptInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    promptForm.requestSubmit();
  }
});

copyJsonBtn.addEventListener('click', () => {
  navigator.clipboard.writeText(rawJsonOutput.textContent);
  copyJsonBtn.textContent = 'Copied';
  setTimeout(() => { copyJsonBtn.textContent = 'Copy JSON'; }, 1200);
});

promptForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const prompt = promptInput.value.trim();
  if (!prompt) return;

  showError('');
  sendBtn.disabled = true;
  sendBtn.textContent = 'Sending...';

  try {
    const res = await fetch('/api/inference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        apiKey: apiKeyInput.value,
        model: modelSelect.value
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to get inference response.');

    setDbStatus(true, 'DB Connected');
    sessionLogs.push(data);
    renderDashboard();
    inspectLog(data);
    promptInput.value = '';
  } catch (err) {
    showError(err.message);
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = 'Send';
  }
});

clearBtn.addEventListener('click', async () => {
  try {
    await fetch('/api/logs', { method: 'DELETE' });
    sessionLogs = [];
    replyPanel.hidden = true;
    renderDashboard();
  } catch (err) {
    showError('Failed to clear logs.');
  }
});

(async function init() {
  try {
    const res = await fetch('/api/logs');
    const data = await res.json();
    if (res.ok && Array.isArray(data)) {
      setDbStatus(true, 'DB Connected');
      sessionLogs = data;
      renderDashboard();
      if (data.length) inspectLog(data[data.length - 1]);
    } else {
      setDbStatus(false, 'DB Error');
    }
  } catch (err) {
    setDbStatus(false, 'API Offline');
    showError('Could not connect to backend API.');
  }
})();