const demoChat = 'b-' + Math.random().toString(36).slice(2, 12);
const form = document.querySelector('#composer');
const input = document.querySelector('#message');
const messages = document.querySelector('#messages');
const proof = document.querySelector('#nebiusProof');
const chart = document.querySelector('#spendingChart');
const total = document.querySelector('#spendTotal');
const empty = document.querySelector('#chartEmpty');
const svg = 'http://www.w3.org/2000/svg';

function bubble(text, kind) {
  const el = document.createElement('div');
  el.className = `bubble ${kind}`;
  const span = document.createElement('span');
  span.textContent = text;
  el.append(span);
  if (kind === 'user') {
    const small = document.createElement('small');
    small.textContent = 'Delivered · simulation';
    el.append(small);
  }
  messages.insertBefore(el, messages.querySelector('.sample-label'));
  messages.scrollTop = messages.scrollHeight;
}

function svgNode(name, attrs = {}) {
  const node = document.createElementNS(svg, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function formatINR(value) {
  return `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function renderTrend(data) {
  chart.replaceChildren();
  const values = data.totals || [];
  const dates = data.dates || [];
  const sum = values.reduce((result, value) => result + value, 0);
  total.textContent = formatINR(sum);
  empty.hidden = sum > 0;
  chart.setAttribute('aria-label', `Daily simulated spending for the last seven days. Total ${formatINR(sum)}.`);

  const max = Math.max(...values, 1);
  const top = 18;
  const baseline = 143;
  const chartHeight = 100;
  const left = 32;
  const slot = 72;
  chart.append(svgNode('line', { x1: 24, y1: baseline, x2: 542, y2: baseline, class: 'chart-axis' }));

  values.forEach((value, i) => {
    const x = left + i * slot;
    const height = value ? Math.max(4, value / max * chartHeight) : 0;
    const day = dates[i]?.slice(-2) || '';
    if (height) {
      const bar = svgNode('rect', { x, y: baseline - height, width: 38, height, rx: 7, class: 'chart-bar' });
      const title = svgNode('title');
      title.textContent = `${dates[i]}: ${formatINR(value)}`;
      bar.append(title);
      chart.append(bar);
    }
    const label = svgNode('text', { x: x + 19, y: 168, class: 'chart-label', 'text-anchor': 'middle' });
    label.textContent = day;
    chart.append(label);
  });
}

async function refreshTrend() {
  try {
    const response = await fetch(`/api/demo/spending?chatId=${encodeURIComponent(demoChat)}`);
    if (response.ok) renderTrend(await response.json());
  } catch { /* Keep the demo chat useful when chart data is unavailable. */ }
}

async function send(text) {
  if (!text.trim()) return;
  bubble(text, 'user');
  input.value = '';
  try {
    const response = await fetch('/api/brain', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chatId: demoChat, text }),
    });
    const data = await response.json();
    bubble(data.reply || 'The demo could not read that message.', 'bot');
    if (data.ai) {
      const speed = data.ai.tokensPerSec == null ? 'throughput unavailable' : `${data.ai.tokensPerSec} tok/s`;
      proof.textContent = `Nebius Token Factory · ${data.ai.model} · ${data.ai.latencyMs} ms · ${speed}`;
      proof.classList.add('is-live');
    }
    await refreshTrend();
  } catch {
    bubble('The local demo server did not respond. Start it with npm start.', 'bot');
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  send(input.value);
});
document.querySelectorAll('[data-message]').forEach(button => button.addEventListener('click', () => send(button.dataset.message)));

fetch('/api/public-config').then(response => response.json()).then(config => {
  if (!config.startUrl) return;
  const link = document.querySelector('#startButton');
  link.href = config.startUrl;
  link.classList.remove('disabled');
  link.removeAttribute('aria-disabled');
  document.querySelector('#connectHint').textContent = 'Opens Messages with START prefilled. You choose whether to send it.';
}).catch(() => {});

fetch('/api/health').then(response => response.json()).then(health => {
  document.querySelector('#statusText').textContent = health.mode === 'simulation'
    ? 'Local simulation ready · real replies off'
    : 'Server real reply switch enabled';
  proof.textContent = health.nebiusConfigured
    ? 'Nebius ready · used only when a message is unclear'
    : 'Nebius setup incomplete · built-in intent checks stay active';
}).catch(() => { proof.textContent = 'Nebius status unavailable'; });

refreshTrend();
