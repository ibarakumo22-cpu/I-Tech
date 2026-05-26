const BACKEND_URL = 'http://127.0.0.1:5000/api';
const KEY_SESSION = 'itech_session';
const KEY_CACHE = 'itech_cache';

const appState = {
  user: JSON.parse(localStorage.getItem(KEY_SESSION)) || null,
  token: localStorage.getItem(`${KEY_SESSION}_token`) || null,
  items: [],
  history: [],
  faulty: [],
  selectedIds: [],
  mode: 'sign-out',
  inventorySearch: '',
  isBackendOnline: true,
  admin: {
    users: [],
    selectedEmail: null,
    selectedItemIds: [],
    inventory: [],
  },
  adminMode: false,
};

let canvas;
let ctx;
let isDrawing = false;

window.addEventListener('DOMContentLoaded', init);

function init() {
  console.log('🚀 App initializing...');
  canvas = document.getElementById('signCanvas');
  ctx = canvas?.getContext('2d');
  setupCanvas();
  
  // Setup event listeners
  const loginBtn = document.getElementById('loginButton');
  const registerBtn = document.getElementById('registerButton');
  
  if (loginBtn) loginBtn.addEventListener('click', performLogin);
  if (registerBtn) registerBtn.addEventListener('click', performRegister);
  
  document.getElementById('historySearch')?.addEventListener('input', renderHistory);
  document.getElementById('historyDate')?.addEventListener('change', renderHistory);
  
  // Check if user is already logged in
  if (appState.user && appState.token) {
    console.log('✓ User already logged in:', appState.user.email);
    showApp();
    loadData();
  } else {
    console.log('→ No session found, showing login');
    showLogin();
  }
  
  render();
  document.body.addEventListener('keydown', handleKeyboardShortcuts);
}

function setupCanvas() {
  if (!canvas || !ctx) return;
  canvas.width = 560;
  canvas.height = 220;
  ctx.strokeStyle = '#101827';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const start = (x, y) => {
    isDrawing = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (x, y) => {
    if (!isDrawing) return;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stop = () => {
    isDrawing = false;
  };

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    start(event.clientX - rect.left, event.clientY - rect.top);
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    draw(event.clientX - rect.left, event.clientY - rect.top);
  });

  window.addEventListener('pointerup', stop);
}

function handleKeyboardShortcuts(event) {
  if (event.ctrlKey && event.shiftKey && event.code === 'KeyN') {
    document.getElementById('newEquipmentName')?.focus();
  }
  if (event.ctrlKey && event.shiftKey && event.code === 'KeyS') {
    event.preventDefault();
    submitSign();
  }
  if (event.ctrlKey && event.shiftKey && event.code === 'KeyH') {
    document.getElementById('historySearch')?.focus();
  }
}

function showLogin() {
  const loginPage = document.getElementById('loginPage');
  const appPage = document.getElementById('app');
  
  if (loginPage) {
    loginPage.classList.remove('hidden');
    loginPage.classList.add('active');
  }
  if (appPage) {
    appPage.classList.add('hidden');
  }
  
  console.log('→ Login page shown');
}

function showApp() {
  const loginPage = document.getElementById('loginPage');
  const appPage = document.getElementById('app');
  
  if (loginPage) {
    loginPage.classList.add('hidden');
  }
  if (appPage) {
    appPage.classList.remove('hidden');
  }
  
  console.log('→ App page shown');
  updateAppHeader();
}

function setSession(user, token) {
  appState.user = user;
  appState.token = token;
  localStorage.setItem(KEY_SESSION, JSON.stringify(user));
  localStorage.setItem(`${KEY_SESSION}_token`, token);
  console.log('✓ Session saved:', user.email);
}

function clearSession() {
  appState.user = null;
  appState.token = null;
  localStorage.removeItem(KEY_SESSION);
  localStorage.removeItem(`${KEY_SESSION}_token`);
  console.log('✓ Session cleared');
}

function setAuthMode(mode) {
  console.log(`→ Auth mode: ${mode}`);
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  
  if (mode === 'login') {
    if (loginForm) loginForm.classList.remove('hidden');
    if (registerForm) registerForm.classList.add('hidden');
    document.getElementById('loginTabBtn')?.classList.add('active');
    document.getElementById('registerTabBtn')?.classList.remove('active');
    document.getElementById('loginTabBtn2')?.classList.remove('active');
    document.getElementById('registerTabBtn2')?.classList.remove('active');
  } else {
    if (loginForm) loginForm.classList.add('hidden');
    if (registerForm) registerForm.classList.remove('hidden');
    document.getElementById('loginTabBtn')?.classList.remove('active');
    document.getElementById('registerTabBtn')?.classList.add('active');
    document.getElementById('loginTabBtn2')?.classList.remove('active');
    document.getElementById('registerTabBtn2')?.classList.add('active');
  }
}

async function performLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  
  if (!email || !password) {
    showToast('Enter both email and password', 'error');
    return;
  }

  console.log('→ Login attempt:', email);
  showToast('Logging in...', 'info');

  try {
    const res = await fetch(`${BACKEND_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const error = await res.json();
      console.error('✗ Login failed:', error.message);
      showToast(error.message || 'Login failed', 'error');
      return;
    }

    const data = await res.json();
    console.log('✓ Login successful:', data.user.email);
    
    setSession(data.user, data.token);
    showApp();
    await loadData();
    showToast(`Welcome, ${data.user.name}!`, 'success');
    
    // Clear login form
    document.getElementById('loginEmail').value = '';
    document.getElementById('loginPassword').value = '';
    
  } catch (error) {
    console.error('✗ Login error:', error);
    showToast('Cannot reach backend. Make sure the server is running on http://127.0.0.1:5000', 'error');
  }
}

async function performRegister() {
  const name = document.getElementById('registerName').value.trim();
  const email = document.getElementById('registerEmail').value.trim();
  const password = document.getElementById('registerPassword').value.trim();
  const passwordConfirm = document.getElementById('registerPasswordConfirm').value.trim();
  
  if (!name || !email || !password || !passwordConfirm) {
    showToast('Please fill in all fields', 'error');
    return;
  }
  
  if (password !== passwordConfirm) {
    showToast('Passwords do not match', 'error');
    return;
  }
  
  if (password.length < 6) {
    showToast('Password must be at least 6 characters', 'error');
    return;
  }

  console.log('→ Registration attempt:', email);
  showToast('Creating account...', 'info');

  try {
    const res = await fetch(`${BACKEND_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });

    if (!res.ok) {
      const error = await res.json();
      console.error('✗ Registration failed:', error.message);
      showToast(error.message || 'Registration failed', 'error');
      return;
    }

    const data = await res.json();
    console.log('✓ Registration successful:', data.user.email);
    
    setSession(data.user, data.token);
    showApp();
    await loadData();
    showToast(data.message || 'Welcome to I-TECH!', 'success');
    
    // Clear form
    document.getElementById('registerName').value = '';
    document.getElementById('registerEmail').value = '';
    document.getElementById('registerPassword').value = '';
    document.getElementById('registerPasswordConfirm').value = '';
    
  } catch (error) {
    console.error('✗ Registration error:', error);
    showToast('Cannot reach backend. Make sure the server is running on http://127.0.0.1:5000', 'error');
  }
}

function logout() {
  if (!window.confirm('Are you sure you want to logout?')) return;
  
  console.log('→ Logging out');
  clearSession();
  showLogin();
  showToast('Logged out successfully', 'success');
}

async function api(path, options = {}) {
  if (!appState.token) {
    console.warn('⚠ No token available');
    return null;
  }
  
  try {
    const response = await fetch(`${BACKEND_URL}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${appState.token}`,
      },
      ...options,
    });
    
    const result = await response.json();
    
    if (!response.ok) {
      console.warn(`⚠ API error (${response.status}):`, result.message);
      appState.isBackendOnline = false;
      return null;
    }
    
    appState.isBackendOnline = true;
    return result;
    
  } catch (error) {
    console.error('✗ API request failed:', error);
    appState.isBackendOnline = false;
    return null;
  }
}

function saveLocalCache() {
  localStorage.setItem(KEY_CACHE, JSON.stringify({ items: appState.items, history: appState.history }));
  console.log('✓ Cache saved locally');
}

function loadLocalCache() {
  const raw = localStorage.getItem(KEY_CACHE);
  if (!raw) {
    console.log('→ No local cache found');
    return;
  }
  try {
    const cache = JSON.parse(raw);
    appState.items = cache.items || [];
    appState.history = cache.history || [];
    console.log('✓ Loaded from local cache');
  } catch (error) {
    console.error('✗ Cache parse error:', error);
    appState.items = [];
    appState.history = [];
  }
}

async function loadData() {
  console.log('→ Loading data...');
  const inventory = await api('/inventory');
  const history = await api('/history');
  const faulty = await api('/faulty');
  
  if (inventory && history) {
    appState.items = inventory.items;
    appState.history = history.history;
    appState.faulty = faulty?.faulty || [];
    saveLocalCache();
    console.log(`✓ Data loaded: ${appState.items.length} items, ${appState.history.length} history, ${appState.faulty.length} faults`);
  } else {
    loadLocalCache();
    if (appState.items.length > 0) {
      showToast('Offline mode: using cached data', 'info');
    }
  }
  render();
  if (appState.user?.role === 'admin') {
    loadAdminMonitor();
  }
}

async function addEquipment() {
  const name = document.getElementById('newEquipmentName').value.trim();
  if (!name) {
    showToast('Enter a new equipment name', 'error');
    return;
  }
  
  console.log('→ Adding equipment:', name);
  const payload = { name };
  const response = await api('/inventory', { method: 'POST', body: JSON.stringify(payload) });
  
  if (response && response.item) {
    appState.items.unshift(response.item);
    console.log('✓ Equipment added');
  } else {
    appState.items.unshift({ id: Date.now(), name, status: 'available' });
  }
  
  document.getElementById('newEquipmentName').value = '';
  saveLocalCache();
  render();
  showToast('Equipment added', 'success');
}

async function renameSelected() {
  const newName = document.getElementById('renameEquipmentName').value.trim();
  if (!newName || appState.selectedIds.length === 0) {
    showToast('Enter a name and select equipment', 'error');
    return;
  }
  
  console.log('→ Renaming', appState.selectedIds.length, 'items to:', newName);
  
  for (const id of appState.selectedIds) {
    const item = appState.items.find((item) => item.id === id);
    if (!item) continue;
    
    const response = await api(`/inventory/${id}`, { 
      method: 'PATCH', 
      body: JSON.stringify({ name: newName }) 
    });
    
    if (response && response.item) {
      item.name = response.item.name;
    } else {
      item.name = newName;
    }
  }
  
  document.getElementById('renameEquipmentName').value = '';
  saveLocalCache();
  render();
  showToast('Selected items renamed', 'success');
}

async function removeSelected() {
  if (appState.selectedIds.length === 0) {
    showToast('Select equipment to remove', 'error');
    return;
  }
  
  if (!window.confirm('Remove selected equipment permanently?')) return;
  
  console.log('→ Removing', appState.selectedIds.length, 'items');
  
  for (const id of [...appState.selectedIds]) {
    await api(`/inventory/${id}`, { method: 'DELETE' });
    appState.items = appState.items.filter((item) => item.id !== id);
  }
  
  appState.selectedIds = [];
  saveLocalCache();
  render();
  showToast('Removed selected equipment', 'success');
}

async function resetInventory() {
  if (!window.confirm('Reset all item statuses to available?')) return;
  
  console.log('→ Resetting all inventory statuses');
  appState.items = appState.items.map((item) => ({ ...item, status: 'available' }));
  appState.selectedIds = [];
  saveLocalCache();
  render();
  showToast('All statuses reset', 'success');
}

function handleInventorySearch() {
  appState.inventorySearch = document.getElementById('inventorySearch').value.trim().toLowerCase();
  renderInventory();
}

function getFilteredItems() {
  const search = appState.inventorySearch;
  return appState.items.filter((item) => item.name.toLowerCase().includes(search));
}

function toggleSelect(id) {
  if (appState.selectedIds.includes(id)) {
    appState.selectedIds = appState.selectedIds.filter((itemId) => itemId !== id);
  } else {
    appState.selectedIds.push(id);
  }
  render();
}

function setSignMode(mode) {
  appState.mode = mode;
  document.getElementById('modeSignOut')?.classList.toggle('active', mode === 'sign-out');
  document.getElementById('modeSignIn')?.classList.toggle('active', mode === 'sign-in');
}

function captureSignature() {
  if (!canvas) return;
  const data = canvas.toDataURL('image/png');
  appState.currentSignature = data;
  showToast('Signature captured', 'success');
}

function clearPad() {
  if (!ctx || !canvas) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  appState.currentSignature = null;
}

function showFaultModal() {
  const modal = document.getElementById('faultModal');
  if (!modal) return;
  appState.adminMode = false;
  document.getElementById('faultModalTitle').textContent = 'Fault Report';
  document.getElementById('faultModalSubtitle').textContent = 'Enter the issue details and suggested solution, then submit to save.';
  modal.classList.remove('hidden');
}

function showAdminFaultModal() {
  if (appState.admin.selectedItemIds.length === 0) {
    showToast('Select equipment to mark faulty', 'error');
    return;
  }
  const modal = document.getElementById('faultModal');
  if (!modal) return;
  appState.adminMode = true;
  document.getElementById('faultModalTitle').textContent = 'Admin Fault Report';
  document.getElementById('faultModalSubtitle').textContent = 'Add a description and optional solution for selected user equipment.';
  modal.classList.remove('hidden');
}

function hideFaultModal() {
  const modal = document.getElementById('faultModal');
  if (!modal) return;
  modal.classList.add('hidden');
  appState.adminMode = false;
}

function buildSignatureData() {
  if (appState.currentSignature) return appState.currentSignature;
  if (!canvas) return null;
  return canvas.toDataURL('image/png');
}

async function submitSign() {
  if (appState.selectedIds.length === 0) {
    showToast('Select equipment before sign out/in', 'error');
    return;
  }
  
  const userName = document.getElementById('userName').value.trim();
  const dept = document.getElementById('dept').value.trim();
  const purpose = document.getElementById('purpose').value.trim();
  
  if (!userName || !purpose) {
    showToast('Enter the user name and purpose', 'error');
    return;
  }
  
  const signature = buildSignatureData();
  if (!signature) {
    showToast('Capture a signature before submitting', 'error');
    return;
  }

  console.log(`→ Submitting ${appState.mode}:`, userName);
  showToast('Processing...', 'info');

  const payload = {
    mode: appState.mode,
    userName,
    dept,
    purpose,
    itemIds: appState.selectedIds,
    signature,
  };
  
  const response = await api('/sign', { method: 'POST', body: JSON.stringify(payload) });
  
  if (response && response.entry) {
    appState.history.unshift(response.entry);
    response.entry.itemIds.forEach((id) => {
      const item = appState.items.find((item) => item.id === id);
      if (item && item.status !== 'faulty') {
        item.status = appState.mode === 'sign-out' ? 'signed-out' : 'available';
      }
    });
  } else {
    const action = appState.mode === 'sign-out' ? 'Sign Out' : 'Sign In';
    appState.history.unshift({
      id: Date.now(),
      action,
      itemIds: [...appState.selectedIds],
      itemNames: appState.selectedIds.map((id) => appState.items.find((item) => item.id === id)?.name || 'Unknown'),
      userName,
      dept: dept || 'N/A',
      purpose,
      signature,
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    });
  }

  saveLocalCache();
  clearPad();
  document.getElementById('userName').value = '';
  document.getElementById('dept').value = '';
  document.getElementById('purpose').value = '';
  appState.selectedIds = [];
  
  render();
  showToast(`✓ ${appState.mode === 'sign-out' ? 'Signed out' : 'Signed in'}`, 'success');
}

async function generateFaultSuggestion() {
  const suggestions = [
    'Run a full restart before next use.',
    'Check the power cable and replace if needed.',
    'Update the firmware and retest.',
    'Clean the connectors and inspect for damage.',
    'Move the device to a different network port.',
  ];
  const suggestion = suggestions[Math.floor(Math.random() * suggestions.length)];
  const solutionField = document.getElementById('faultSuggestedSolution');
  if (solutionField) solutionField.value = suggestion;
  showToast('AI suggestion generated', 'success');
}

function toggleQuickActions() {
  const container = document.getElementById('quickActions');
  if (!container) return;
  container.classList.toggle('hidden');
}

async function submitFaultModal() {
  const description = document.getElementById('faultDescForm').value.trim();
  const solution = document.getElementById('faultSuggestedSolution').value.trim();
  const itemIds = appState.adminMode ? appState.admin.selectedItemIds : appState.selectedIds;

  if (itemIds.length === 0) {
    showToast('Select equipment to report fault for', 'error');
    return;
  }

  if (!description) {
    showToast('Enter a fault description', 'error');
    return;
  }

  console.log('→ Submitting fault report');
  showToast('Submitting fault...', 'info');

  if (appState.adminMode && appState.admin.selectedEmail) {
    const response = await api(`/admin/user/${encodeURIComponent(appState.admin.selectedEmail)}/inventory`, {
      method: 'POST',
      body: JSON.stringify({ action: 'mark_faulty', itemIds, description, solution }),
    });

    if (response && response.items) {
      appState.admin.inventory = response.items;
      appState.admin.selectedItemIds = [];
      renderAdminUserActions();
    }
  } else {
    const response = await api('/fault', {
      method: 'POST',
      body: JSON.stringify({ itemIds, description, solution }),
    });

    if (response && response.entry) {
      appState.history.unshift(response.entry);
      appState.selectedIds.forEach((id) => {
        const item = appState.items.find((it) => it.id === id);
        if (item) item.status = 'faulty';
      });
      appState.faulty.unshift({
        itemIds,
        description,
        solution,
        reportedBy: appState.user?.name || 'Unknown',
        date: new Date().toISOString().slice(0, 10),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    }
  }

  document.getElementById('faultDescForm').value = '';
  document.getElementById('faultSuggestedSolution').value = '';
  appState.selectedIds = [];
  appState.adminMode = false;
  hideFaultModal();
  saveLocalCache();
  render();
  showToast('Fault submitted', 'success');
}

async function fixAllFaulty() {
  const faultyItems = appState.items.filter((item) => item.status === 'faulty');
  if (faultyItems.length === 0) {
    showToast('No faulty items found', 'info');
    return;
  }
  
  console.log('→ Fixing all faulty items');
  
  for (const item of faultyItems) {
    const response = await api(`/fix/${item.id}`, { method: 'POST' });
    if (response && response.item) {
      item.status = response.item.status;
    } else {
      item.status = 'returned';
    }
  }
  
  saveLocalCache();
  render();
  showToast('All faulty equipment marked returned', 'success');
}

async function fixFaultItem(id) {
  console.log('→ Fixing item:', id);
  const response = await api(`/fix/${id}`, { method: 'POST' });
  const item = appState.items.find((item) => item.id === id);
  if (item) item.status = response?.item?.status || 'returned';
  saveLocalCache();
  render();
  showToast('Faulty item marked returned', 'success');
}

async function resetDay() {
  const date = document.getElementById('historyDate').value;
  if (!date) {
    showToast('Choose a day to reset', 'error');
    return;
  }
  if (!window.confirm(`Reset all history entries for ${date}?`)) return;
  
  console.log('→ Resetting history for:', date);
  const response = await api('/history/reset', { method: 'POST', body: JSON.stringify({ date }) });
  
  appState.history = appState.history.filter((entry) => entry.date !== date);
  saveLocalCache();
  render();
  showToast('History reset for selected day', 'success');
}

async function exportHistory() {
  const blob = new Blob([JSON.stringify(appState.history, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'itech-history.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast('History exported', 'success');
}

function clearHistoryFilters() {
  document.getElementById('historySearch').value = '';
  document.getElementById('historyDate').value = '';
  renderHistory();
}

function render() {
  renderInventory();
  renderStats();
  renderHistory();
  renderFaultList();
  updateAdminPanel();
  updateAppHeader();
}

function updateAppHeader() {
  const header = document.querySelector('.app-header');
  if (!header) return;
  
  const h2 = header.querySelector('h2');
  const statusP = document.getElementById('headerStatus');
  
  if (appState.user) {
    if (h2) h2.textContent = `I-Tech Inventory - ${appState.user.name}`;
    if (statusP) {
      const role = appState.user.role.charAt(0).toUpperCase() + appState.user.role.slice(1);
      statusP.textContent = `${role} Account • ${appState.user.email}`;
    }
  } else {
    if (h2) h2.textContent = 'I-Tech Inventory';
    if (statusP) statusP.textContent = 'Not signed in';
  }
}

function renderInventory() {
  const list = document.getElementById('equipmentList');
  if (!list) return;
  
  list.innerHTML = '';
  const filtered = getFilteredItems();
  
  if (filtered.length === 0) {
    list.innerHTML = '<div class="item-row"><div class="item-title">No equipment found.</div></div>';
    return;
  }
  
  filtered.forEach((item) => {
    const row = document.createElement('div');
    row.className = `item-row ${appState.selectedIds.includes(item.id) ? 'active' : ''}`;
    row.onclick = () => toggleSelect(item.id);
    row.innerHTML = `
      <div class="item-title">
        <strong>${item.name}</strong>
        <span class="status-pill status-${item.status.replace(' ', '-')}">${formatStatus(item.status)}</span>
      </div>
      <div>${item.status === 'faulty' ? '⚠️' : item.status === 'signed-out' ? '🔴' : item.status === 'returned' ? '🔵' : '🟢'}</div>
    `;
    list.appendChild(row);
  });
}

function renderStats() {
  const counts = { available: 0, 'signed-out': 0, faulty: 0, returned: 0 };
  appState.items.forEach((item) => {
    if (counts[item.status] !== undefined) counts[item.status] += 1;
  });
  
  document.getElementById('countAvailable').textContent = counts.available;
  document.getElementById('countSignedOut').textContent = counts['signed-out'];
  document.getElementById('countFaulty').textContent = counts.faulty;
  document.getElementById('countReturned').textContent = counts.returned;
  document.getElementById('selectionCount').textContent = `${appState.selectedIds.length} selected`;
}

function renderHistory() {
  const container = document.getElementById('historyList');
  if (!container) return;
  
  container.innerHTML = '';
  const search = document.getElementById('historySearch').value.trim().toLowerCase();
  const dateFilter = document.getElementById('historyDate').value;
  
  renderHistoryDates();
  
  const filtered = appState.history.filter((entry) => {
    if (dateFilter && entry.date !== dateFilter) return false;
    if (!search) return true;
    const combined = `${entry.action} ${entry.userName} ${entry.dept} ${entry.purpose || entry.notes || ''} ${entry.itemNames?.join(' ') || ''}`;
    return combined.toLowerCase().includes(search);
  });
  
  if (filtered.length === 0) {
    container.innerHTML = '<div class="history-entry"><p>No activity recorded yet.</p></div>';
    return;
  }
  
  filtered.slice(0, 60).forEach((entry) => {
    const card = document.createElement('div');
    card.className = 'history-entry';
    const items = entry.itemNames ? entry.itemNames.join(', ') : (entry.items || []).join(', ');
    card.innerHTML = `
      <h4>${entry.action}</h4>
      <small>${entry.date} · ${entry.time}</small>
      <p><strong>${entry.userName}</strong> · ${entry.dept}</p>
      <p>${items}</p>
      <p class="small">${entry.purpose || entry.notes || ''}</p>
      ${entry.signature ? `<div class="sig-wrap"><img src="${entry.signature}" alt="Signature" /></div>` : ''}
    `;
    container.appendChild(card);
  });
}

function renderHistoryDates() {
  const datesEl = document.getElementById('historyDates');
  if (!datesEl) return;
  
  const grouped = {};
  appState.history.forEach((e) => { 
    grouped[e.date] = (grouped[e.date] || 0) + 1; 
  });
  
  const keys = Object.keys(grouped).sort((a, b) => (a < b ? 1 : -1));
  datesEl.innerHTML = '';
  
  keys.forEach((d) => {
    const btn = document.createElement('button');
    btn.className = 'ghost-button';
    btn.textContent = `${d} (${grouped[d]})`;
    btn.onclick = () => { 
      document.getElementById('historyDate').value = d; 
      renderHistory(); 
    };
    datesEl.appendChild(btn);
  });
}

function renderFaultList() {
  const container = document.getElementById('faultList');
  if (!container) return;
  
  container.innerHTML = '';
  if (!appState.faulty || appState.faulty.length === 0) {
    container.innerHTML = '<div class="fault-entry"><p>No faulty equipment.</p></div>';
    return;
  }
  
  appState.faulty.forEach((entry) => {
    const card = document.createElement('div');
    card.className = 'fault-entry';
    card.innerHTML = `
      <h4>${entry.itemName || entry.itemIds?.map((id) => id).join(', ')}</h4>
      <small>Reported by ${entry.reportedBy || appState.user?.name || 'Unknown'} on ${entry.date} ${entry.time}</small>
      <p>${entry.description}</p>
      ${entry.solution ? `<p><strong>Solution:</strong> ${entry.solution}</p>` : ''}
      <button class="ghost-button" onclick="fixFaultItem(${entry.itemId || (entry.itemIds?.[0] || 0)})">Mark Fixed</button>
    `;
    container.appendChild(card);
  });
}

function updateAdminPanel() {
  const adminPanel = document.getElementById('adminPanel');
  const metricsGroup = document.getElementById('equipmentMetricsGroup');
  const manageGroup = document.getElementById('inventoryManagementGroup');

  if (appState.user?.role === 'admin') {
    adminPanel.classList.remove('hidden');
    metricsGroup?.classList.add('hidden');
    manageGroup?.classList.add('hidden');
  } else {
    adminPanel.classList.add('hidden');
    metricsGroup?.classList.remove('hidden');
    manageGroup?.classList.remove('hidden');
  }
}

async function loadAdminMonitor() {
  if (appState.user?.role !== 'admin') {
    showToast('Admin access required', 'error');
    return;
  }
  
  console.log('→ Loading admin monitor');
  const response = await api('/admin/monitor');
  
  if (!response) {
    showToast('Unable to retrieve admin monitoring data', 'error');
    return;
  }

  appState.admin.users = response.users || [];
  document.getElementById('activeUserCount').textContent = response.active_users_count || 0;
  document.getElementById('totalUserCount').textContent = response.total_users || 0;
  renderAdminUserList();
  
  const feed = document.getElementById('adminFeed');
  feed.innerHTML = '';
  
  const summary = document.createElement('div');
  summary.className = 'admin-entry';
  summary.innerHTML = `
    <h4>Admin Summary</h4>
    <p>${response.users.length} accounts.</p>
    <p>${response.active_users_count || 0} active sessions.</p>
  `;
  feed.appendChild(summary);
  
  if (response.logins && response.logins.length) {
    const logs = document.createElement('div');
    logs.className = 'admin-entry';
    logs.innerHTML = `<h4>Recent Logins</h4>`;
    const list = document.createElement('ul');
    response.logins.slice(-40).reverse().forEach((l) => {
      const li = document.createElement('li');
      li.className = 'small';
      li.textContent = `${l.email} · ${new Date(l.time).toLocaleString()}`;
      list.appendChild(li);
    });
    logs.appendChild(list);
    feed.appendChild(logs);
  }
}

function renderAdminUserList() {
  const container = document.getElementById('adminUserList');
  if (!container) return;
  container.innerHTML = '';

  if (!appState.admin.users.length) {
    container.innerHTML = '<div class="small">No accounts found yet.</div>';
    return;
  }

  appState.admin.users.forEach((user) => {
    const card = document.createElement('div');
    card.className = 'admin-user-card';
    card.innerHTML = `
      <div>
        <strong>${user.name}</strong>
        <p class="small">${user.email}</p>
        <p class="small">${user.items_count} items · ${user.history_count} records</p>
      </div>
      <button class="secondary-button full" onclick="selectAdminUser('${user.email}')">Manage</button>
    `;
    container.appendChild(card);
  });
}

async function selectAdminUser(email) {
  appState.admin.selectedEmail = email;
  appState.admin.selectedItemIds = [];

  const response = await api(`/admin/user/${encodeURIComponent(email)}/inventory`);
  if (!response) {
    showToast('Unable to load user inventory', 'error');
    return;
  }

  appState.admin.inventory = response.items || [];
  renderAdminUserActions();
  showToast(`Managing ${email}`, 'success');
}

function renderAdminUserActions() {
  const container = document.getElementById('adminUserActions');
  if (!container) return;

  if (!appState.admin.selectedEmail) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  container.classList.remove('hidden');
  const email = appState.admin.selectedEmail;
  const selectedCount = appState.admin.selectedItemIds.length;

  container.innerHTML = `
    <h4>Manage ${email}</h4>
    <div class="admin-actions-row">
      <button class="secondary-button full" onclick="adminInventoryAction('sign_out')">Sign Out Selected</button>
      <button class="secondary-button full" onclick="adminInventoryAction('sign_in')">Sign In Selected</button>
      <button class="danger-button full" onclick="showAdminFaultModal()">Mark Faulty</button>
    </div>
    <p class="small">${selectedCount} item(s) selected.</p>
    <div class="admin-inventory-list"></div>
  `;

  const list = container.querySelector('.admin-inventory-list');
  if (!list) return;

  if (!appState.admin.inventory.length) {
    list.innerHTML = '<div class="small">No inventory for this account.</div>';
    return;
  }

  appState.admin.inventory.forEach((item) => {
    const row = document.createElement('div');
    row.className = `item-row ${appState.admin.selectedItemIds.includes(item.id) ? 'active' : ''}`;
    row.onclick = () => adminToggleSelect(item.id);
    row.innerHTML = `
      <div class="item-title">
        <strong>${item.name}</strong>
        <span class="status-pill status-${item.status.replace(' ', '-')}">${formatStatus(item.status)}</span>
      </div>
      <div>${item.status === 'faulty' ? '⚠️' : item.status === 'signed-out' ? '🔴' : item.status === 'returned' ? '🔵' : '🟢'}</div>
    `;
    list.appendChild(row);
  });
}

function adminToggleSelect(id) {
  if (appState.admin.selectedItemIds.includes(id)) {
    appState.admin.selectedItemIds = appState.admin.selectedItemIds.filter((itemId) => itemId !== id);
  } else {
    appState.admin.selectedItemIds.push(id);
  }
  renderAdminUserActions();
}

async function adminInventoryAction(action) {
  if (!appState.admin.selectedEmail) {
    showToast('Select a user first', 'error');
    return;
  }

  if (appState.admin.selectedItemIds.length === 0) {
    showToast('Select equipment to update', 'error');
    return;
  }

  const response = await api(`/admin/user/${encodeURIComponent(appState.admin.selectedEmail)}/inventory`, {
    method: 'POST',
    body: JSON.stringify({ action, itemIds: appState.admin.selectedItemIds }),
  });

  if (!response) {
    showToast('Action failed', 'error');
    return;
  }

  appState.admin.inventory = response.items || appState.admin.inventory;
  appState.admin.selectedItemIds = [];
  renderAdminUserActions();
  showToast(`Admin action ${action} completed`, 'success');
}

function formatStatus(status) {
  if (status === 'available') return 'Available';
  if (status === 'signed-out') return 'Signed Out';
  if (status === 'faulty') return 'Faulty';
  if (status === 'returned') return 'Returned';
  return status;
}

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  
  toast.textContent = message;
  toast.className = `toast ${type}`;
  toast.classList.remove('hidden');
  
  console.log(`[${type.toUpperCase()}] ${message}`);
  
  clearTimeout(window.toastTimeout);
  window.toastTimeout = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3200);
}

function toggleTheme() {
  document.body.classList.toggle('light');
  showToast('Theme toggled', 'info');
}
