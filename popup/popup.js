/**
 * Prompt Injection Detector - Popup Script
 * Handles UI updates and communication with background/content scripts
 */

document.addEventListener('DOMContentLoaded', async () => {
  // DOM Elements
  const elements = {
    currentUrl: document.getElementById('currentUrl'),
    statusIndicator: document.getElementById('statusIndicator'), // Badge (was statusText)
    threatCount: document.getElementById('threatCount'),
    totalScans: document.getElementById('totalScans'),
    scanTime: document.getElementById('scanTime'),
    rescanBtn: document.getElementById('rescanBtn'),
    toggleHighlightBtn: document.getElementById('toggleHighlightBtn'),
    threatsList: document.getElementById('threatsList'),
    optionsLink: document.getElementById('optionsLink')
  };

  let highlightsEnabled = true;
  let currentTab = null;

  // Initialize
  await init();

  /**
   * Initialize popup
   */
  async function init() {
    // Get current tab
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tabs[0];

    if (!currentTab) {
      showError('Unable to access current tab');
      return;
    }

    // Update URL display
    if (currentTab.url && elements.currentUrl) {
      try {
        const url = new URL(currentTab.url);
        elements.currentUrl.textContent = url.hostname + url.pathname.substring(0, 30);
        elements.currentUrl.title = currentTab.url;
      } catch (e) {
        elements.currentUrl.textContent = 'Invalid URL';
      }
    }

    // Load global stats
    await loadGlobalStats();

    // Get scan status from content script
    await refreshStatus();

    // Set up event listeners
    setupEventListeners();
  }

  /**
   * Set up event listeners
   */
  function setupEventListeners() {
    if (elements.rescanBtn) elements.rescanBtn.addEventListener('click', handleRescan);
    if (elements.toggleHighlightBtn) elements.toggleHighlightBtn.addEventListener('click', handleToggleHighlight);
    if (elements.optionsLink) {
      elements.optionsLink.addEventListener('click', (e) => {
        e.preventDefault();
        chrome.runtime.openOptionsPage();
      });
    }
  }

  /**
   * Load global statistics
   */
  async function loadGlobalStats() {
    try {
      const result = await chrome.storage.local.get('stats');
      if (result.stats) {
        elements.totalScans.textContent = result.stats.totalScans || 0;
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  }

  /**
   * Refresh status from content script
   */
  async function refreshStatus() {
    try {
      // First try to get status from content script
      const response = await chrome.tabs.sendMessage(currentTab.id, { action: 'getStatus' });
      if (response) {
        updateUI(response);
        return;
      }
    } catch (error) {
      console.log('[Popup] Content script not available, trying background script:', error);
    }

    // Fallback: Try to get data from background script
    try {
      const tabData = await chrome.runtime.sendMessage({
        action: 'getTabData',
        tabId: currentTab.id
      });

      if (tabData) {
        updateUI({
          isScanning: false,
          threatCount: tabData.threatCount || 0,
          scanCount: 0,
          lastScanTime: tabData.timestamp,
          threats: tabData.threats || [],
          url: tabData.url || currentTab.url
        });
        return;
      }
    } catch (bgError) {
      console.log('[Popup] Background script also unavailable:', bgError);
    }

    // If both fail, show unavailable
    showUnavailable();
  }

  /**
   * Update UI with scan results
   */
  function updateUI(data) {
    if (!data) {
      showUnavailable();
      return;
    }

    // Update threat count
    if (elements.threatCount) elements.threatCount.textContent = data.threatCount;

    // Update scan time
    if (data.lastScanTime && elements.scanTime) {
      const scanDate = new Date(data.lastScanTime);
      elements.scanTime.textContent = formatTime(scanDate);
    }

    // Update status indicator
    updateStatusIndicator(data);

    // Render threats list
    renderThreats(data.threats);
  }

  /**
   * Update the status indicator
   */
  function updateStatusIndicator(data) {
    const indicator = elements.statusIndicator;
    if (!indicator) return;

    // Reset classes
    indicator.className = 'status-badge';

    if (data.isScanning) {
      indicator.classList.add('info');
      indicator.innerHTML = 'SCANNING <span class="loading-dot"></span>';
    } else if (data.threatCount === 0) {
      indicator.classList.add('safe');
      indicator.textContent = 'SECURE';
    } else {
      const hasCritical = data.threats.some(t => t.severity === 'critical');
      const hasHigh = data.threats.some(t => t.severity === 'high');
      const hasMedium = data.threats.some(t => t.severity === 'medium');

      if (hasCritical) {
        indicator.classList.add('critical');
        indicator.textContent = 'CRITICAL';
      } else if (hasHigh) {
        indicator.classList.add('warning');
        indicator.textContent = 'THREAT DETECTED';
      } else if (hasMedium) {
        indicator.classList.add('warning');
        indicator.textContent = 'SUSPICIOUS';
      } else {
        indicator.classList.add('info');
        indicator.textContent = 'INFO';
      }
    }
  }

  /**
   * Render threats list
   */
  function renderThreats(threats) {
    if (!elements.threatsList) return;

    if (!threats || threats.length === 0) {
      elements.threatsList.innerHTML = `
        <div class="empty-state">
          <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          <p>System Clear</p>
        </div>`;
      return;
    }

    // Sort by severity
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    threats.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

    const html = threats.map(threat => `
      <div class="threat-item ${threat.severity}">
        <div class="threat-top">
          <span class="threat-type">${escapeHtml(threat.category || threat.type)}</span>
          <span class="threat-meta" style="margin-left:auto">${(threat.severity || 'LOW').toUpperCase()}</span>
        </div>
        <div class="threat-detail">${escapeHtml(threat.reason || 'Suspicious content detected')}</div>
        ${threat.element?.tagName ? `<span class="threat-meta">&lt;${threat.element.tagName.toLowerCase()}&gt;</span>` : ''}
      </div>
    `).join('');

    elements.threatsList.innerHTML = html;
  }

  /**
   * Handle rescan button click
   */
  async function handleRescan() {
    if (!elements.rescanBtn) return;
    elements.rescanBtn.disabled = true;
    const originalText = elements.rescanBtn.innerHTML;
    elements.rescanBtn.textContent = 'Scanning...';

    try {
      if (currentTab && currentTab.id) {
        await chrome.tabs.sendMessage(currentTab.id, { action: 'rescan' });
        // Wait a moment for scan to complete
        setTimeout(async () => {
          await refreshStatus();
          await loadGlobalStats();
          elements.rescanBtn.disabled = false;
          elements.rescanBtn.innerHTML = originalText;
        }, 1000);
      }
    } catch (error) {
      console.error('Error rescanning:', error);
      elements.rescanBtn.disabled = false;
      elements.rescanBtn.innerHTML = originalText;
    }
  }

  /**
   * Handle toggle highlight button click
   */
  async function handleToggleHighlight() {
    highlightsEnabled = !highlightsEnabled;

    try {
      if (currentTab && currentTab.id) {
        await chrome.tabs.sendMessage(currentTab.id, {
          action: 'toggleHighlights',
          enabled: highlightsEnabled
        });
      }
    } catch (error) {
      console.error('Error toggling highlights:', error);
    }
  }

  /**
   * Show unavailable state (for restricted pages)
   */
  function showUnavailable() {
    if (elements.statusIndicator) {
      elements.statusIndicator.className = 'status-badge info';
      elements.statusIndicator.textContent = 'UNAVAILABLE';
    }

    if (elements.threatCount) elements.threatCount.textContent = '-';
    if (elements.scanTime) elements.scanTime.textContent = '-';
    if (elements.rescanBtn) elements.rescanBtn.disabled = true;
    if (elements.toggleHighlightBtn) elements.toggleHighlightBtn.disabled = true;

    if (elements.threatsList) {
      elements.threatsList.innerHTML = `
        <div class="empty-state">
          <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="stroke: var(--text-secondary);">
            <circle cx="12" cy="12" r="10"/>
            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
          </svg>
          <p>Cannot scan page</p>
          <span style="font-size: 11px; opacity: 0.7;">Access restricted</span>
        </div>
      `;
    }
  }

  /**
   * Show error state
   */
  function showError(message) {
    if (elements.statusIndicator) {
      elements.statusIndicator.className = 'status-badge critical';
      elements.statusIndicator.textContent = 'ERROR';
    }

    if (elements.threatsList) {
      elements.threatsList.innerHTML = `
        <div class="empty-state">
          <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="stroke: var(--critical);">
            <circle cx="12" cy="12" r="10"/>
            <line x1="15" y1="9" x2="9" y2="15"/>
            <line x1="9" y1="9" x2="15" y2="15"/>
          </svg>
          <p>Error</p>
          <span style="font-size: 11px; opacity: 0.7;">${escapeHtml(message)}</span>
        </div>
      `;
    }
  }

  /**
   * Format time for display
   */
  function formatTime(date) {
    const now = new Date();
    const diff = now - date;

    if (diff < 60000) {
      return 'Just now';
    } else if (diff < 3600000) {
      const mins = Math.floor(diff / 60000);
      return `${mins}m ago`;
    } else {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }

  /**
   * Escape HTML to prevent XSS
   */
  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
});

// Dashboard button
const dashboardBtn = document.getElementById('dashboardBtn');
if (dashboardBtn) {
  dashboardBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html') });
    window.close();
  });
}
