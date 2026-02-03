/**
 * Dashboard JavaScript
 * Handles data visualization and user interactions
 */

// Global variables
let stats = null;
let charts = {};

// Initialize dashboard
document.addEventListener('DOMContentLoaded', async () => {
  console.log('[Dashboard] Initializing...');
  await loadDashboard();
  setupEventListeners();
});

/**
 * Load and display dashboard data
 */
async function loadDashboard() {
  showLoading(true);
  
  try {
    // Initialize stats manager
    stats = new ThreatStats();
    await stats.loadData();
    
    // Update all dashboard components
    updateSummaryCards();
    updateCharts();
    updateDomainsList();
    updateDetailCards();
    
    console.log('[Dashboard] Loaded successfully');
  } catch (error) {
    console.error('[Dashboard] Error loading:', error);
    showError('Failed to load dashboard data');
  } finally {
    showLoading(false);
  }
}

/**
 * Update summary statistics cards
 */
function updateSummaryCards() {
  const summary = stats.getSummaryStats();
  
  const totalThreats = document.getElementById('totalThreats');
  if (totalThreats) totalThreats.textContent = formatNumber(summary.totalThreats);
  
  const todayThreats = document.getElementById('todayThreats');
  if (todayThreats) todayThreats.textContent = formatNumber(summary.todayThreats);
  
  const blockRate = document.getElementById('blockRate');
  if (blockRate) blockRate.textContent = summary.blockRate + '%';
  
  const totalScans = document.getElementById('totalScans');
  if (totalScans) totalScans.textContent = formatNumber(summary.totalScans);
}

/**
 * Update all charts
 */
function updateCharts() {
  updateSeverityBar();
  updateCategoryChart();
  updateTimelineChart();
}

/**
 * Update Severity Distribution Bar (not a chart, just segmented bar)
 */
function updateSeverityBar() {
  const data = stats.getThreatsBySeverity();
  const total = data.data.reduce((a, b) => a + b, 0);
  
  // Update severity bar segments
  const severityBar = document.getElementById('severityBar');
  if (!severityBar) return;
  
  const segments = severityBar.querySelectorAll('.severity-segment');
  segments.forEach((segment, index) => {
    const value = data.data[index] || 0;
    const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
    segment.style.width = percentage + '%';
    const label = segment.querySelector('.segment-label');
    if (label && percentage > 5) {
      label.textContent = value;
    } else if (label) {
      label.textContent = '';
    }
  });
  
  // Update severity stats grid
  const statsGrid = document.getElementById('severityStatsGrid');
  if (!statsGrid) return;
  
  const statItems = statsGrid.querySelectorAll('.severity-stat');
  statItems.forEach((item, index) => {
    const value = data.data[index] || 0;
    const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
    
    const valueEl = item.querySelector('.severity-stat-value');
    const percentEl = item.querySelector('.severity-stat-percent');
    
    if (valueEl) valueEl.textContent = value;
    if (percentEl) percentEl.textContent = percentage + '%';
  });
}

/**
 * Create/Update Category Bar Chart
 */
function updateCategoryChart() {
  const categoryLimitEl = document.getElementById('categoryLimit');
  const limit = categoryLimitEl ? parseInt(categoryLimitEl.value) : 10;
  const data = stats.getThreatsByCategory(limit);
  const canvas = document.getElementById('categoryChart');
  
  if (!canvas) {
    console.warn('[Dashboard] categoryChart canvas not found');
    return;
  }
  
  const ctx = canvas.getContext('2d');
  
  // Destroy existing chart if exists
  if (charts.category) {
    charts.category.destroy();
  }
  
  // Create new chart
  charts.category = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.labels,
      datasets: [{
        label: 'Threats',
        data: data.data,
        backgroundColor: data.colors,
        borderRadius: 6,
        borderSkipped: false
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              return `${context.parsed.x} threats detected`;
            }
          }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: {
            precision: 0
          },
          grid: {
            display: true,
            color: 'rgba(0, 0, 0, 0.05)'
          }
        },
        y: {
          grid: {
            display: false
          }
        }
      }
    }
  });
}

/**
 * Create/Update Timeline Line Chart
 */
function updateTimelineChart() {
  const timeRangeEl = document.getElementById('timeRange');
  const days = timeRangeEl ? parseInt(timeRangeEl.value) : 7;
  const data = stats.getThreatsOverTime(days);
  const canvas = document.getElementById('timelineChart');
  
  if (!canvas) {
    console.warn('[Dashboard] timelineChart canvas not found');
    return;
  }
  
  const ctx = canvas.getContext('2d');
  
  // Destroy existing chart if exists
  if (charts.timeline) {
    charts.timeline.destroy();
  }
  
  // Create new chart
  charts.timeline = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.labels,
      datasets: [{
        label: 'Threats Detected',
        data: data.data,
        borderColor: data.color,
        backgroundColor: data.color + '20',
        fill: true,
        tension: 0.4,
        borderWidth: 3,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: '#ffffff',
        pointBorderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            label: function(context) {
              return `Threats: ${context.parsed.y}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false
          }
        },
        y: {
          beginAtZero: true,
          ticks: {
            precision: 0
          },
          grid: {
            color: 'rgba(0, 0, 0, 0.05)'
          }
        }
      },
      interaction: {
        mode: 'nearest',
        axis: 'x',
        intersect: false
      }
    }
  });
}

/**
 * Update top domains list - Now populating the table
 */
function updateDomainsList() {
  const domains = stats.getTopDomains(100); // Get more domains for the table
  const tableBody = document.getElementById('domainsTableBody');
  const emptyState = document.getElementById('domainsEmptyState');
  
  if (!tableBody) {
    console.warn('[Dashboard] domainsTableBody element not found');
    return;
  }
  
  if (domains.length === 0) {
    tableBody.innerHTML = '';
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  }
  
  if (emptyState) emptyState.classList.add('hidden');
  
  tableBody.innerHTML = domains.map((domain, index) => `
    <tr>
      <td>${index + 1}</td>
      <td class="domain-cell">
        <div class="domain-name-wrapper">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="domain-icon">
            <circle cx="12" cy="12" r="10"/>
            <line x1="2" y1="12" x2="22" y2="12"/>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
          </svg>
          <span class="domain-text" title="${escapeHtml(domain.domain)}">${escapeHtml(domain.domain)}</span>
        </div>
      </td>
      <td>
        <span class="threat-count-badge">${domain.count}</span>
      </td>
      <td>
        <span class="severity-badge ${domain.severity}">${domain.severity}</span>
      </td>
      <td class="last-seen-cell">
        <div class="last-seen-wrapper">
          <span class="last-seen-time">${formatTimeAgo(domain.lastSeen)}</span>
          <span class="last-seen-full">${formatDateTime(domain.lastSeen)}</span>
        </div>
      </td>
      <td class="actions-cell">
        <div class="action-buttons">
          <button class="action-btn view-btn" data-domain="${escapeHtml(domain.domain)}" title="View details">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
          <button class="action-btn block-btn" data-domain="${escapeHtml(domain.domain)}" title="Block domain">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
            </svg>
          </button>
          <button class="action-btn delete-btn" data-domain="${escapeHtml(domain.domain)}" title="Clear domain data">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
  
  // Setup action button listeners
  setupDomainActionListeners();
}

/**
 * Update detail cards
 */
function updateDetailCards() {
  const summary = stats.getSummaryStats();
  
  // Most Common Threat
  const mostCommonDiv = document.getElementById('mostCommonThreat');
  if (mostCommonDiv) {
    if (summary.mostCommonThreat) {
      mostCommonDiv.innerHTML = `
        <p class="detail-value">${escapeHtml(summary.mostCommonThreat.type)}</p>
        <span class="detail-label">${summary.mostCommonThreat.count} detections</span>
      `;
    } else {
      mostCommonDiv.innerHTML = `
        <p class="detail-value">-</p>
        <span class="detail-label">No data yet</span>
      `;
    }
  }
  
  // Week Threats
  const weekThreatsDiv = document.getElementById('weekThreats');
  if (weekThreatsDiv) {
    weekThreatsDiv.innerHTML = `
      <p class="detail-value">${formatNumber(summary.weekThreats)}</p>
      <span class="detail-label">Threats detected</span>
    `;
  }
  
  // Last Scan
  const lastScanDiv = document.getElementById('lastScan');
  if (lastScanDiv) {
    if (summary.lastScan) {
      lastScanDiv.innerHTML = `
        <p class="detail-value">${formatTimeAgo(summary.lastScan)}</p>
        <span class="detail-label">${formatDateTime(summary.lastScan)}</span>
      `;
    } else {
      lastScanDiv.innerHTML = `
        <p class="detail-value">Never</p>
        <span class="detail-label">No scans yet</span>
      `;
    }
  }
  
  // First Scan
  const firstScanDiv = document.getElementById('firstScan');
  if (firstScanDiv) {
    if (summary.firstScan) {
      firstScanDiv.innerHTML = `
        <p class="detail-value">${formatDate(summary.firstScan)}</p>
        <span class="detail-label">Extension started</span>
      `;
    } else {
      firstScanDiv.innerHTML = `
        <p class="detail-value">-</p>
        <span class="detail-label">No data yet</span>
      `;
    }
  }
}

/**
 * Setup event listeners
 */
function setupEventListeners() {
  // Refresh button
  const refreshBtn = document.getElementById('refreshBtn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      await loadDashboard();
      showToast('Dashboard refreshed!');
    });
  }
  
  // Export button
  const exportBtn = document.getElementById('exportBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', exportData);
  }
  
  // Settings button
  const settingsBtn = document.getElementById('settingsBtn');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
  }
  
  // Category limit filter
  const categoryLimit = document.getElementById('categoryLimit');
  if (categoryLimit) {
    categoryLimit.addEventListener('change', () => {
      updateCategoryChart();
    });
  }
  
  // Time range filter
  const timeRange = document.getElementById('timeRange');
  if (timeRange) {
    timeRange.addEventListener('change', () => {
      updateTimelineChart();
    });
  }
  
  // Manage data button
  const manageDataBtn = document.getElementById('manageDataBtn');
  if (manageDataBtn) {
    manageDataBtn.addEventListener('click', () => {
      const modal = document.getElementById('manageDataModal');
      if (modal) modal.classList.remove('hidden');
    });
  }
  
  // Close manage data modal
  const closeManageDataModal = document.getElementById('closeManageDataModal');
  if (closeManageDataModal) {
    closeManageDataModal.addEventListener('click', () => {
      const modal = document.getElementById('manageDataModal');
      if (modal) modal.classList.add('hidden');
    });
  }
  
  // Cancel clear button
  const cancelClearBtn = document.getElementById('cancelClearBtn');
  if (cancelClearBtn) {
    cancelClearBtn.addEventListener('click', () => {
      const modal = document.getElementById('manageDataModal');
      if (modal) modal.classList.add('hidden');
      const confirmText = document.getElementById('confirmText');
      if (confirmText) confirmText.value = '';
    });
  }
  
  // Confirm clear button
  const confirmClearBtn = document.getElementById('confirmClearBtn');
  const confirmText = document.getElementById('confirmText');
  if (confirmText) {
    confirmText.addEventListener('input', () => {
      if (confirmClearBtn) {
        confirmClearBtn.disabled = confirmText.value !== 'DELETE';
      }
    });
  }
  
  if (confirmClearBtn) {
    confirmClearBtn.addEventListener('click', async () => {
      await clearData();
      const modal = document.getElementById('manageDataModal');
      if (modal) modal.classList.add('hidden');
      if (confirmText) confirmText.value = '';
    });
  }
  
  // Dark mode toggle with persistence
  const darkModeToggle = document.getElementById('darkModeToggle');
  if (darkModeToggle) {
    // Load saved dark mode preference
    chrome.storage.local.get(['darkMode'], (result) => {
      if (result.darkMode) {
        document.body.classList.add('dark-mode');
      }
    });
    
    darkModeToggle.addEventListener('click', () => {
      const isDark = document.body.classList.toggle('dark-mode');
      // Save preference
      chrome.storage.local.set({ darkMode: isDark });
      showToast(isDark ? 'Dark mode enabled' : 'Light mode enabled', 'info');
    });
  }
  
  // Actions menu toggle
  const actionsMenuBtn = document.getElementById('actionsMenuBtn');
  const actionsMenu = document.getElementById('actionsMenu');
  if (actionsMenuBtn && actionsMenu) {
    actionsMenuBtn.addEventListener('click', () => {
      actionsMenu.classList.toggle('show');
    });
    
    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
      if (!actionsMenuBtn.contains(e.target) && !actionsMenu.contains(e.target)) {
        actionsMenu.classList.remove('show');
      }
    });
  }
  
  // Time filter buttons
  const timeFilterBtns = document.querySelectorAll('.time-filter-btn');
  timeFilterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      // Remove active class from all buttons
      timeFilterBtns.forEach(b => b.classList.remove('active'));
      // Add active class to clicked button
      btn.classList.add('active');
      
      const range = btn.getAttribute('data-range');
      if (range === 'custom') {
        // Open custom date modal
        const modal = document.getElementById('customDateModal');
        if (modal) modal.classList.remove('hidden');
      } else {
        // Update dashboard with selected range
        handleTimeRangeChange(range);
      }
    });
  });
  
  // Custom date modal handlers
  const closeCustomDateModal = document.getElementById('closeCustomDateModal');
  if (closeCustomDateModal) {
    closeCustomDateModal.addEventListener('click', () => {
      const modal = document.getElementById('customDateModal');
      if (modal) modal.classList.add('hidden');
    });
  }
  
  const cancelDateBtn = document.getElementById('cancelDateBtn');
  if (cancelDateBtn) {
    cancelDateBtn.addEventListener('click', () => {
      const modal = document.getElementById('customDateModal');
      if (modal) modal.classList.add('hidden');
    });
  }
  
  const applyDateBtn = document.getElementById('applyDateBtn');
  if (applyDateBtn) {
    applyDateBtn.addEventListener('click', () => {
      const startDate = document.getElementById('startDate');
      const endDate = document.getElementById('endDate');
      if (startDate && endDate && startDate.value && endDate.value) {
        handleCustomDateRange(startDate.value, endDate.value);
        const modal = document.getElementById('customDateModal');
        if (modal) modal.classList.add('hidden');
      } else {
        showToast('Please select both start and end dates', 'error');
      }
    });
  }
  
  // View samples button
  const viewSamplesBtn = document.getElementById('viewSamplesBtn');
  if (viewSamplesBtn) {
    viewSamplesBtn.addEventListener('click', () => {
      showToast('Threat samples viewer - Coming soon!', 'info');
    });
  }
  
  // Learn more link
  const learnMoreLink = document.getElementById('learnMoreLink');
  if (learnMoreLink) {
    learnMoreLink.addEventListener('click', (e) => {
      e.preventDefault();
      showToast('Opening documentation...', 'info');
      // Could open a help page or modal with more info
    });
  }
  
  // Compare toggle (for timeline comparison)
  const compareToggle = document.getElementById('compareToggle');
  if (compareToggle) {
    compareToggle.addEventListener('change', () => {
      updateTimelineChartWithComparison(compareToggle.checked);
    });
  }
  
  // Table sorting
  setupTableSorting();
  
  // Load Sample Data button
  const loadSampleDataBtn = document.getElementById('loadSampleDataBtn');
  if (loadSampleDataBtn) {
    loadSampleDataBtn.addEventListener('click', async () => {
      await loadSampleData();
    });
  }
  
  // Domain details modal close handlers
  const closeDomainDetailsModal = document.getElementById('closeDomainDetailsModal');
  if (closeDomainDetailsModal) {
    closeDomainDetailsModal.addEventListener('click', () => {
      const modal = document.getElementById('domainDetailsModal');
      if (modal) modal.classList.add('hidden');
    });
  }
  
  const closeDomainDetailsBtn = document.getElementById('closeDomainDetailsBtn');
  if (closeDomainDetailsBtn) {
    closeDomainDetailsBtn.addEventListener('click', () => {
      const modal = document.getElementById('domainDetailsModal');
      if (modal) modal.classList.add('hidden');
    });
  }
  
  // Block domain from details modal
  const blockDomainFromDetails = document.getElementById('blockDomainFromDetails');
  if (blockDomainFromDetails) {
    blockDomainFromDetails.addEventListener('click', async () => {
      const modal = document.getElementById('domainDetailsModal');
      const domainTitle = document.getElementById('domainDetailsTitle');
      if (domainTitle) {
        const domain = domainTitle.getAttribute('data-domain');
        if (domain) {
          const result = await chrome.storage.local.get(['blockedDomains']);
          const blockedDomains = result.blockedDomains || [];
          if (!blockedDomains.includes(domain)) {
            blockedDomains.push(domain);
            await chrome.storage.local.set({ blockedDomains });
            showToast(`${domain} has been blocked`, 'success');
            if (modal) modal.classList.add('hidden');
          } else {
            showToast(`${domain} is already blocked`, 'info');
          }
        }
      }
    });
  }
}

/**
 * Setup table sorting functionality
 */
function setupTableSorting() {
  const table = document.getElementById('domainsTable');
  if (!table) return;
  
  const headers = table.querySelectorAll('th.sortable');
  let currentSort = { column: 'domain', ascending: true };
  
  headers.forEach(header => {
    header.addEventListener('click', () => {
      const sortBy = header.getAttribute('data-sort');
      
      // Toggle sort direction if same column
      if (currentSort.column === sortBy) {
        currentSort.ascending = !currentSort.ascending;
      } else {
        currentSort.column = sortBy;
        currentSort.ascending = true;
      }
      
      // Update header UI
      headers.forEach(h => h.classList.remove('active', 'asc', 'desc'));
      header.classList.add('active', currentSort.ascending ? 'asc' : 'desc');
      
      // Sort and re-render table
      sortDomainsTable(sortBy, currentSort.ascending);
    });
  });
}

/**
 * Sort domains table by column
 */
function sortDomainsTable(sortBy, ascending) {
  const domains = stats.getTopDomains(100);
  
  // Sort domains based on column
  domains.sort((a, b) => {
    let comparison = 0;
    
    switch(sortBy) {
      case 'domain':
        comparison = a.domain.localeCompare(b.domain);
        break;
      case 'count':
        comparison = a.count - b.count;
        break;
      case 'severity':
        const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
        comparison = severityOrder[a.severity] - severityOrder[b.severity];
        break;
      case 'lastSeen':
        comparison = new Date(a.lastSeen) - new Date(b.lastSeen);
        break;
      case 'rank':
        comparison = 0; // Will use natural order
        break;
      default:
        comparison = 0;
    }
    
    return ascending ? comparison : -comparison;
  });
  
  // Re-render table with sorted data
  renderSortedDomainsTable(domains);
}

/**
 * Render sorted domains table
 */
function renderSortedDomainsTable(domains) {
  const tableBody = document.getElementById('domainsTableBody');
  const emptyState = document.getElementById('domainsEmptyState');
  
  if (!tableBody) return;
  
  if (domains.length === 0) {
    tableBody.innerHTML = '';
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  }
  
  if (emptyState) emptyState.classList.add('hidden');
  
  tableBody.innerHTML = domains.map((domain, index) => `
    <tr>
      <td>${index + 1}</td>
      <td class="domain-cell">
        <div class="domain-name-wrapper">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="domain-icon">
            <circle cx="12" cy="12" r="10"/>
            <line x1="2" y1="12" x2="22" y2="12"/>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
          </svg>
          <span class="domain-text" title="${escapeHtml(domain.domain)}">${escapeHtml(domain.domain)}</span>
        </div>
      </td>
      <td>
        <span class="threat-count-badge">${domain.count}</span>
      </td>
      <td>
        <span class="severity-badge ${domain.severity}">${domain.severity}</span>
      </td>
      <td class="last-seen-cell">
        <div class="last-seen-wrapper">
          <span class="last-seen-time">${formatTimeAgo(domain.lastSeen)}</span>
          <span class="last-seen-full">${formatDateTime(domain.lastSeen)}</span>
        </div>
      </td>
      <td class="actions-cell">
        <div class="action-buttons">
          <button class="action-btn view-btn" data-domain="${escapeHtml(domain.domain)}" title="View details">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
          <button class="action-btn block-btn" data-domain="${escapeHtml(domain.domain)}" title="Block domain">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
            </svg>
          </button>
          <button class="action-btn delete-btn" data-domain="${escapeHtml(domain.domain)}" title="Clear domain data">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
  
  // Setup action button listeners
  setupDomainActionListeners();
}

/**
 * Setup domain action button listeners
 */
function setupDomainActionListeners() {
  // View buttons - Now opens domain details modal
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const domain = e.currentTarget.getAttribute('data-domain');
      showDomainDetails(domain);
    });
  });
  
  // Block buttons
  document.querySelectorAll('.block-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const domain = e.currentTarget.getAttribute('data-domain');
      const confirmed = confirm(`Block all future threats from ${domain}?`);
      if (confirmed) {
        // Add to blocked domains list
        const result = await chrome.storage.local.get(['blockedDomains']);
        const blockedDomains = result.blockedDomains || [];
        if (!blockedDomains.includes(domain)) {
          blockedDomains.push(domain);
          await chrome.storage.local.set({ blockedDomains });
          showToast(`${domain} has been blocked`, 'success');
        } else {
          showToast(`${domain} is already blocked`, 'info');
        }
      }
    });
  });
  
  // Delete buttons
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const domain = e.currentTarget.getAttribute('data-domain');
      const confirmed = confirm(`Clear all threat data for ${domain}?\n\nThis will remove:\n- Threat count statistics\n- Detection history\n- Severity records\n\nThis action cannot be undone.`);
      if (confirmed) {
        await clearDomainData(domain);
      }
    });
  });
}

/**
 * Clear data for a specific domain
 */
async function clearDomainData(domain) {
  try {
    await stats.loadData();
    const statistics = stats.data.statistics;
    
    if (statistics.byDomain && statistics.byDomain[domain]) {
      // Remove domain from statistics
      delete statistics.byDomain[domain];
      
      // Save updated statistics
      await chrome.storage.local.set({ statistics });
      
      // Reload dashboard
      await loadDashboard();
      showToast(`Data cleared for ${domain}`, 'success');
    } else {
      showToast(`No data found for ${domain}`, 'info');
    }
  } catch (error) {
    console.error('[Dashboard] Error clearing domain data:', error);
    showToast('Failed to clear domain data', 'error');
  }
}

/**
 * Export data as JSON
 */
function exportData() {
  try {
    const data = stats.exportStats();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `threat-stats-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Data exported successfully!');
  } catch (error) {
    console.error('[Dashboard] Export error:', error);
    showToast('Export failed', 'error');
  }
}

/**
 * Clear all data with confirmation
 */
async function clearData() {
  try {
    await stats.clearStats();
    await loadDashboard();
    showToast('All data cleared successfully!');
  } catch (error) {
    console.error('[Dashboard] Clear error:', error);
    showToast('Failed to clear data', 'error');
  }
}

/**
 * Handle time range filter change
 */
function handleTimeRangeChange(range) {
  console.log('[Dashboard] Time range changed to:', range);
  
  // Update the timeline chart based on selected range
  if (range === 'today') {
    // Show today's data
    updateTimelineForRange(1);
  } else {
    // Show N days
    const days = parseInt(range);
    updateTimelineForRange(days);
  }
  
  showToast(`Showing data for ${range === 'today' ? 'today' : range + ' days'}`);
}

/**
 * Update timeline chart for specific date range
 */
function updateTimelineForRange(days) {
  const data = stats.getThreatsOverTime(days);
  const canvas = document.getElementById('timelineChart');
  
  if (!canvas) {
    console.warn('[Dashboard] timelineChart canvas not found');
    return;
  }
  
  const ctx = canvas.getContext('2d');
  
  // Destroy existing chart if exists
  if (charts.timeline) {
    charts.timeline.destroy();
  }
  
  // Create new chart with updated data
  charts.timeline = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.labels,
      datasets: [{
        label: 'Threats Detected',
        data: data.data,
        borderColor: data.color,
        backgroundColor: data.color + '20',
        fill: true,
        tension: 0.4,
        borderWidth: 3,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: '#ffffff',
        pointBorderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            label: function(context) {
              return `Threats: ${context.parsed.y}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false
          }
        },
        y: {
          beginAtZero: true,
          ticks: {
            precision: 0
          },
          grid: {
            color: 'rgba(0, 0, 0, 0.05)'
          }
        }
      },
      interaction: {
        mode: 'nearest',
        axis: 'x',
        intersect: false
      }
    }
  });
}

/**
 * Update timeline chart with comparison
 */
function updateTimelineChartWithComparison(enableComparison) {
  const timeFilterBtns = document.querySelectorAll('.time-filter-btn');
  let activeRange = 'today';
  
  timeFilterBtns.forEach(btn => {
    if (btn.classList.contains('active')) {
      activeRange = btn.getAttribute('data-range');
    }
  });
  
  let days = 1;
  if (activeRange === 'today') {
    days = 1;
  } else if (activeRange !== 'custom') {
    days = parseInt(activeRange);
  }
  
  if (enableComparison) {
    createComparisonChart(days);
    showToast('Showing comparison with previous period', 'info');
  } else {
    updateTimelineForRange(days);
    showToast('Comparison disabled', 'info');
  }
}

/**
 * Create timeline chart with previous period comparison
 */
function createComparisonChart(days) {
  const currentData = stats.getThreatsOverTime(days);
  const previousData = getPreviousPeriodData(days);
  const canvas = document.getElementById('timelineChart');
  
  if (!canvas) {
    console.warn('[Dashboard] timelineChart canvas not found');
    return;
  }
  
  const ctx = canvas.getContext('2d');
  
  // Destroy existing chart if exists
  if (charts.timeline) {
    charts.timeline.destroy();
  }
  
  // Create comparison chart
  charts.timeline = new Chart(ctx, {
    type: 'line',
    data: {
      labels: currentData.labels,
      datasets: [
        {
          label: 'Current Period',
          data: currentData.data,
          borderColor: '#3b82f6',
          backgroundColor: '#3b82f620',
          fill: true,
          tension: 0.4,
          borderWidth: 3,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#ffffff',
          pointBorderWidth: 2
        },
        {
          label: 'Previous Period',
          data: previousData.data,
          borderColor: '#94a3b8',
          backgroundColor: '#94a3b820',
          fill: true,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#ffffff',
          pointBorderWidth: 2,
          borderDash: [5, 5]
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: {
            usePointStyle: true,
            padding: 15,
            font: {
              size: 12,
              weight: '500'
            }
          }
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            label: function(context) {
              const label = context.dataset.label || '';
              const value = context.parsed.y;
              return `${label}: ${value} threat${value !== 1 ? 's' : ''}`;
            },
            afterBody: function(tooltipItems) {
              if (tooltipItems.length === 2) {
                const current = tooltipItems[0].parsed.y;
                const previous = tooltipItems[1].parsed.y;
                const diff = current - previous;
                const percentChange = previous > 0 ? ((diff / previous) * 100).toFixed(1) : 0;
                
                if (diff !== 0) {
                  const sign = diff > 0 ? '+' : '';
                  return `\nChange: ${sign}${diff} (${sign}${percentChange}%)`;
                }
              }
              return '';
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false
          }
        },
        y: {
          beginAtZero: true,
          ticks: {
            precision: 0
          },
          grid: {
            color: 'rgba(0, 0, 0, 0.05)'
          }
        }
      },
      interaction: {
        mode: 'nearest',
        axis: 'x',
        intersect: false
      }
    }
  });
  
  // Update insights section with comparison data
  updateComparisonInsights(currentData.data, previousData.data);
}

/**
 * Get previous period data for comparison
 */
function getPreviousPeriodData(days) {
  const result = { labels: [], data: [], color: '#94a3b8' };
  
  if (!stats || !stats.data || !stats.data.statistics) {
    return result;
  }
  
  const byDate = stats.data.statistics.byDate || {};
  const today = new Date();
  
  // Generate labels and data for previous period
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i - days); // Go back another 'days' period
    const dateStr = date.toISOString().split('T')[0];
    
    result.labels.push(date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    result.data.push(byDate[dateStr] || 0);
  }
  
  return result;
}

/**
 * Update comparison insights
 */
function updateComparisonInsights(currentData, previousData) {
  const currentTotal = currentData.reduce((a, b) => a + b, 0);
  const previousTotal = previousData.reduce((a, b) => a + b, 0);
  const diff = currentTotal - previousTotal;
  const percentChange = previousTotal > 0 ? ((diff / previousTotal) * 100).toFixed(1) : 0;
  
  const insightsDiv = document.getElementById('timelineInsights');
  if (!insightsDiv) return;
  
  const isIncrease = diff > 0;
  const icon = isIncrease ? '↑' : diff < 0 ? '↓' : '→';
  const color = isIncrease ? '#ef4444' : diff < 0 ? '#22c55e' : '#94a3b8';
  const sign = diff > 0 ? '+' : '';
  
  insightsDiv.innerHTML = `
    <div class="comparison-insight">
      <div class="insight-icon" style="color: ${color};">
        <span style="font-size: 24px;">${icon}</span>
      </div>
      <div class="insight-text">
        <h4>Comparison with Previous Period</h4>
        <p>
          <strong style="color: ${color};">${sign}${diff} threats (${sign}${percentChange}%)</strong>
          compared to the previous period.
          ${isIncrease ? 'Threat activity has increased.' : diff < 0 ? 'Threat activity has decreased.' : 'No change in threat activity.'}
        </p>
        ${isIncrease ? '<p class="warning-text">⚠️ Consider reviewing security measures.</p>' : ''}
      </div>
    </div>
  `;
}

/**
 * Handle custom date range selection
 */
function handleCustomDateRange(startDate, endDate) {
  console.log('[Dashboard] Custom date range:', startDate, 'to', endDate);
  
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
  
  if (diffDays < 1) {
    showToast('Invalid date range', 'error');
    return;
  }
  
  // Update timeline with custom range
  const compareToggle = document.getElementById('compareToggle');
  if (compareToggle && compareToggle.checked) {
    createComparisonChart(diffDays);
  } else {
    updateTimelineForRange(diffDays);
  }
  showToast(`Showing ${diffDays} days of data`);
}

/**
 * Show/hide loading overlay
 */
function showLoading(show) {
  const overlay = document.getElementById('loadingOverlay');
  if (!overlay) return;
  
  if (show) {
    overlay.classList.remove('hidden');
  } else {
    overlay.classList.add('hidden');
  }
}

/**
 * Show toast notification
 */
function showToast(message, type = 'success') {
  // Create toast element
  const toast = document.createElement('div');
  
  let bgColor;
  if (type === 'error') {
    bgColor = '#dc2626';
  } else if (type === 'info') {
    bgColor = '#3b82f6';
  } else {
    bgColor = '#22c55e';
  }
  
  toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    padding: 12px 24px;
    background: ${bgColor};
    color: white;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    animation: slideIn 0.3s ease;
  `;
  toast.textContent = message;
  
  document.body.appendChild(toast);
  
  // Remove after 3 seconds
  setTimeout(() => {
    toast.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

/**
 * Show error message
 */
function showError(message) {
  const main = document.querySelector('.dashboard-main');
  if (!main) {
    console.error('[Dashboard] Main container not found');
    return;
  }
  
  main.innerHTML = `
    <div style="text-align: center; padding: 60px 20px;">
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: #dc2626; margin: 0 auto 20px;">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="8" x2="12" y2="12"/>
        <line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
      <h2 style="color: #1e293b; margin-bottom: 10px;">Oops! Something went wrong</h2>
      <p style="color: #64748b; margin-bottom: 20px;">${escapeHtml(message)}</p>
      <button id="reloadDashboardBtn" style="padding: 10px 20px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer;">
        Reload Dashboard
      </button>
    </div>
  `;
  
  // Add event listener for reload button (CSP compliant)
  const reloadBtn = document.getElementById('reloadDashboardBtn');
  if (reloadBtn) {
    reloadBtn.addEventListener('click', () => location.reload());
  }
}

// Utility functions

function formatNumber(num) {
  return num.toLocaleString();
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'Never';
  
  const date = new Date(dateStr);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  
  return formatDate(dateStr);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Show domain details in modal
 */
async function showDomainDetails(domain) {
  try {
    console.log('[Dashboard] Loading details for domain:', domain);
    
    // Get threat history for this domain
    const result = await chrome.storage.local.get(['threatHistory', 'statistics']);
    const threatHistory = result.threatHistory || [];
    const statistics = result.statistics || {};
    
    console.log('[Dashboard] Total threat history records:', threatHistory.length);
    console.log('[Dashboard] Statistics:', statistics);
    
    // Filter threats for this domain - handle both with and without protocol
    const domainThreats = threatHistory.filter(threat => {
      try {
        if (!threat.url) return false;
        const url = new URL(threat.url);
        const matches = url.hostname === domain;
        if (matches) {
          console.log('[Dashboard] Found threat for domain:', threat);
        }
        return matches;
      } catch (error) {
        console.warn('[Dashboard] Invalid URL:', threat.url, error);
        return false;
      }
    });
    
    console.log('[Dashboard] Filtered threats for', domain, ':', domainThreats.length);
    
    // Get domain statistics
    const domainStats = statistics.byDomain?.[domain] || {
      count: 0,
      highestSeverity: 'low',
      lastSeen: null
    };
    
    console.log('[Dashboard] Domain stats:', domainStats);
    
    // Open modal
    const modal = document.getElementById('domainDetailsModal');
    if (!modal) {
      console.error('[Dashboard] Modal not found');
      return;
    }
    
    // Update modal title
    const title = document.getElementById('domainDetailsTitle');
    if (title) {
      title.textContent = domain;
      title.setAttribute('data-domain', domain);
    }
    
    // Update overview stats
    document.getElementById('detailThreatCount').textContent = domainStats.count || 0;
    document.getElementById('detailSeverity').innerHTML = `<span class="severity-badge ${domainStats.highestSeverity}">${domainStats.highestSeverity}</span>`;
    
    // Calculate first and last seen from domain stats first, then from threats
    let firstSeen = null;
    let lastSeen = domainStats.lastSeen;
    
    if (domainThreats.length > 0) {
      const timestamps = domainThreats.map(t => new Date(t.timestamp)).sort((a, b) => a - b);
      firstSeen = timestamps[0].toISOString();
      if (!lastSeen) {
        lastSeen = timestamps[timestamps.length - 1].toISOString();
      }
    }
    
    document.getElementById('detailFirstSeen').textContent = firstSeen ? formatDateTime(firstSeen) : '-';
    document.getElementById('detailLastSeen').textContent = lastSeen ? formatDateTime(lastSeen) : '-';
    
    // Update threat breakdown
    const breakdownDiv = document.getElementById('threatBreakdown');
    const severityCounts = { critical: 0, high: 0, medium: 0, low: 0 };
    const categoryCounts = {};
    
    console.log('[Dashboard] Processing threat breakdown for', domainThreats.length, 'threats');
    
    domainThreats.forEach(threat => {
      console.log('[Dashboard] Processing threat:', threat);
      if (threat.threats && Array.isArray(threat.threats)) {
        threat.threats.forEach(t => {
          if (t.severity) {
            severityCounts[t.severity] = (severityCounts[t.severity] || 0) + 1;
          }
          if (t.category) {
            categoryCounts[t.category] = (categoryCounts[t.category] || 0) + 1;
          }
        });
      }
    });
    
    console.log('[Dashboard] Severity counts:', severityCounts);
    console.log('[Dashboard] Category counts:', categoryCounts);
    
    breakdownDiv.innerHTML = `
      <div class="severity-breakdown">
        <h4>By Severity</h4>
        <div class="breakdown-items">
          ${Object.entries(severityCounts).map(([severity, count]) => `
            <div class="breakdown-item">
              <span class="severity-badge ${severity}">${severity}</span>
              <span class="breakdown-count">${count}</span>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="category-breakdown">
        <h4>By Category</h4>
        <div class="breakdown-items">
          ${Object.entries(categoryCounts).slice(0, 5).map(([category, count]) => `
            <div class="breakdown-item">
              <span class="category-label">${category.replace(/_/g, ' ')}</span>
              <span class="breakdown-count">${count}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    
    // Update recent threats list
    const recentList = document.getElementById('recentThreatsList');
    const recentThreats = domainThreats.slice(-10).reverse();
    
    if (recentThreats.length === 0) {
      recentList.innerHTML = '<p class="empty-message">No threat data available</p>';
    } else {
      recentList.innerHTML = recentThreats.map(threat => `
        <div class="threat-item">
          <div class="threat-item-header">
            <span class="threat-time">${formatTimeAgo(threat.timestamp)}</span>
            <span class="threat-count-small">${threat.threatCount} threats</span>
          </div>
          <div class="threat-item-body">
            ${threat.threats?.slice(0, 3).map(t => `
              <div class="threat-detail">
                <span class="severity-badge ${t.severity}">${t.severity}</span>
                <span class="threat-category">${t.category.replace(/_/g, ' ')}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('');
    }
    
    // Create timeline chart for domain
    createDomainTimelineChart(domainThreats);
    
    // Show modal
    modal.classList.remove('hidden');
    
  } catch (error) {
    console.error('[Dashboard] Error showing domain details:', error);
    showToast('Failed to load domain details', 'error');
  }
}

/**
 * Create timeline chart for specific domain
 */
function createDomainTimelineChart(threats) {
  const canvas = document.getElementById('domainTimelineChart');
  if (!canvas) return;
  
  // Group threats by date
  const dateMap = {};
  threats.forEach(threat => {
    const date = threat.timestamp.split('T')[0];
    dateMap[date] = (dateMap[date] || 0) + threat.threatCount;
  });
  
  // Sort dates and create arrays
  const sortedDates = Object.keys(dateMap).sort();
  const labels = sortedDates.map(date => {
    const d = new Date(date);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  });
  const data = sortedDates.map(date => dateMap[date]);
  
  // Destroy existing chart if exists
  if (charts.domainTimeline) {
    charts.domainTimeline.destroy();
  }
  
  const ctx = canvas.getContext('2d');
  charts.domainTimeline = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Threats',
        data: data,
        borderColor: '#ef4444',
        backgroundColor: '#ef444420',
        fill: true,
        tension: 0.4,
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { precision: 0 }
        }
      }
    }
  });
}

/**
 * Load sample data for testing
 */
async function loadSampleData() {
  try {
    showLoading(true);
    
    const sampleThreats = [
      {
        url: 'https://chatgpt.com/chat',
        threatCount: 3,
        threats: [
          { severity: 'critical', category: 'jailbreak', type: 'jailbreak', reason: 'Jailbreak attempt detected' },
          { severity: 'high', category: 'role_manipulation', type: 'role_manipulation', reason: 'Role manipulation' },
          { severity: 'medium', category: 'hidden_text', type: 'hidden_text', reason: 'Hidden text found' }
        ],
        timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
        blocked: false
      },
      {
        url: 'https://claude.ai/chat',
        threatCount: 2,
        threats: [
          { severity: 'high', category: 'data_exfiltration', type: 'data_exfiltration', reason: 'Data exfiltration attempt' },
          { severity: 'low', category: 'suspicious_patterns', type: 'suspicious_patterns', reason: 'Suspicious patterns detected' }
        ],
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
        blocked: false
      },
      {
        url: 'https://poe.com/chat',
        threatCount: 4,
        threats: [
          { severity: 'critical', category: 'compound', type: 'compound', reason: 'Compound attack detected' },
          { severity: 'critical', category: 'jailbreak', type: 'jailbreak', reason: 'Jailbreak attempt' },
          { severity: 'high', category: 'invisible_chars', type: 'invisible_chars', reason: 'Invisible characters' },
          { severity: 'medium', category: 'encoding', type: 'encoding', reason: 'Encoding tricks detected' }
        ],
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
        blocked: true
      },
      {
        url: 'https://gemini.google.com/',
        threatCount: 1,
        threats: [
          { severity: 'low', category: 'suspicious_patterns', type: 'suspicious_patterns', reason: 'Minor suspicious activity' }
        ],
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
        blocked: false
      },
      {
        url: 'https://copilot.microsoft.com/',
        threatCount: 2,
        threats: [
          { severity: 'medium', category: 'prompt_injection', type: 'prompt_injection', reason: 'Prompt injection detected' },
          { severity: 'low', category: 'context_manipulation', type: 'context_manipulation', reason: 'Context manipulation' }
        ],
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
        blocked: false
      }
    ];

    const statistics = {
      totalThreats: 0,
      totalScans: 0,
      blockedPages: 0,
      lastScan: null,
      firstScan: null,
      bySeverity: { critical: 0, high: 0, medium: 0, low: 0 },
      byCategory: {},
      byDomain: {},
      byDate: {}
    };

    sampleThreats.forEach(scan => {
      const today = scan.timestamp.split('T')[0];
      statistics.totalScans++;
      statistics.totalThreats += scan.threatCount;
      statistics.lastScan = scan.timestamp;
      if (!statistics.firstScan) statistics.firstScan = scan.timestamp;
      if (scan.blocked) statistics.blockedPages++;
      statistics.byDate[today] = (statistics.byDate[today] || 0) + scan.threatCount;

      scan.threats.forEach(threat => {
        statistics.bySeverity[threat.severity]++;
        statistics.byCategory[threat.category] = (statistics.byCategory[threat.category] || 0) + 1;
      });

      const domain = new URL(scan.url).hostname;
      if (!statistics.byDomain[domain]) {
        statistics.byDomain[domain] = { count: 0, highestSeverity: 'low', lastSeen: null };
      }
      statistics.byDomain[domain].count += scan.threatCount;
      statistics.byDomain[domain].lastSeen = scan.timestamp;
      
      const severityLevels = { critical: 4, high: 3, medium: 2, low: 1 };
      scan.threats.forEach(threat => {
        const current = statistics.byDomain[domain].highestSeverity;
        if (severityLevels[threat.severity] > (severityLevels[current] || 0)) {
          statistics.byDomain[domain].highestSeverity = threat.severity;
        }
      });
    });

    await chrome.storage.local.set({ statistics, threatHistory: sampleThreats });
    
    showToast('Sample data loaded successfully!', 'success');
    
    // Reload dashboard
    await loadDashboard();
    
  } catch (error) {
    console.error('[Dashboard] Error loading sample data:', error);
    showToast('Failed to load sample data', 'error');
  } finally {
    showLoading(false);
  }
}

// Add animation styles
const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from {
      transform: translateX(100%);
      opacity: 0;
    }
    to {
      transform: translateX(0);
      opacity: 1;
    }
  }
  
  @keyframes slideOut {
    from {
      transform: translateX(0);
      opacity: 1;
    }
    to {
      transform: translateX(100%);
      opacity: 0;
    }
  }
`;
document.head.appendChild(style);
