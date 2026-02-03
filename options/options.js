/**
 * Prompt Injection Detector - Options Page Script
 */

document.addEventListener('DOMContentLoaded', async () => {
  // DOM Elements
  const elements = {
    // General Settings
    enableExtension: document.getElementById('enableExtension'),
    realTimeScanning: document.getElementById('realTimeScanning'),
    highlightThreats: document.getElementById('highlightThreats'),
    showNotifications: document.getElementById('showNotifications'),

    // Detection Settings
    sensitivityLevel: document.getElementById('sensitivityLevel'),
    sensitivityValue: document.getElementById('sensitivityValue'),
    sensitivityDesc: document.getElementById('sensitivityDesc'),

    detectPatterns: document.getElementById('detectPatterns'),
    detectHiddenText: document.getElementById('detectHiddenText'),
    detectEncoding: document.getElementById('detectEncoding'),
    // detectInvisibleChars is now merged with detectEncoding for UX simplicity

    // Whitelist
    whitelistInput: document.getElementById('whitelistInput'),
    addWhitelistBtn: document.getElementById('addWhitelistBtn'),
    whitelistChips: document.getElementById('whitelistChips'),
    emptyWhitelistMsg: document.getElementById('emptyWhitelistMsg'),

    // Statistics & Status
    statsTotalScans: document.getElementById('statsTotalScans'),
    statsTotalThreats: document.getElementById('statsTotalThreats'),
    protectionStatus: document.getElementById('protectionStatus'),

    exportDataBtn: document.getElementById('exportDataBtn'),
    resetStatsBtn: document.getElementById('resetStatsBtn'),
    testNotificationBtn: document.getElementById('testNotificationBtn'),

    shareThreats: document.getElementById('shareThreats'),
    communityPatternCount: document.getElementById('communityPatternCount'),
    communityLastSync: document.getElementById('communityLastSync'),
    queuedThreatsCount: document.getElementById('queuedThreatsCount'),
    syncNowBtn: document.getElementById('syncNowBtn'),

    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage')
  };

  // Sensitivity Levels Config
  const SENSITIVITY_CONFIG = {
    0: { value: 'low', label: 'Low', desc: 'Minimal checks. Reduces false positives.' },
    1: { value: 'medium', label: 'Medium', desc: 'Balanced protection. Flags high-confidence threats.' },
    2: { value: 'high', label: 'High', desc: 'Maximum security. May flag creative writing.' }
  };

  // Load saved settings
  await loadSettings();

  // Set up event listeners
  setupEventListeners();

  /**
   * Load settings from storage
   */
  async function loadSettings() {
    try {
      const result = await chrome.storage.sync.get([
        'enabled',
        'whitelist',
        'settings'
      ]);

      const localResult = await chrome.storage.local.get([
        'stats',
        'shareThreats',
        'communityPatterns',
        'lastSyncTime',
        'threatQueue'
      ]);

      // General settings
      const isEnabled = result.enabled !== false;
      elements.enableExtension.checked = isEnabled;
      updateStatusBadge(isEnabled);

      elements.realTimeScanning.checked = result.settings?.enableRealTimeScanning !== false;
      elements.highlightThreats.checked = result.settings?.highlightThreats !== false;
      elements.showNotifications.checked = result.settings?.showNotifications !== false;

      // Detection settings
      // Map stored string value to slider index
      const sensValue = result.settings?.sensitivityLevel || 'medium';
      let sliderValue = 1; // Default Medium
      if (sensValue === 'low') sliderValue = 0;
      if (sensValue === 'high') sliderValue = 2;

      elements.sensitivityLevel.value = sliderValue;
      updateSensitivityUI(sliderValue);

      elements.detectHiddenText.checked = result.settings?.enableHiddenTextDetection !== false;
      elements.detectPatterns.checked = result.settings?.enablePatternMatching !== false;
      elements.detectEncoding.checked = result.settings?.enableEncodingDetection !== false;

      // Whitelist
      renderWhitelist(result.whitelist || []);

      // Statistics
      if (localResult.stats) {
        elements.statsTotalScans.textContent = formatNumber(localResult.stats.totalScans || 0);
        elements.statsTotalThreats.textContent = formatNumber(localResult.stats.totalThreats || 0);
      }

      if (elements.shareThreats) {
        elements.shareThreats.checked = localResult.shareThreats === true;
      }

      updateCommunitySyncStatus(localResult);
    } catch (error) {
      console.error('Error loading settings:', error);
      showToast('Error loading settings', 'error');
    }
  }

  /**
   * Set up event listeners
   */
  function setupEventListeners() {
    // General settings
    elements.enableExtension.addEventListener('change', (e) => {
      updateStatusBadge(e.target.checked);
      saveSettings();
    });

    elements.realTimeScanning.addEventListener('change', saveSettings);
    elements.highlightThreats.addEventListener('change', saveSettings);
    elements.showNotifications.addEventListener('change', saveSettings);

    // Sensitivity Slider
    elements.sensitivityLevel.addEventListener('input', (e) => {
      updateSensitivityUI(e.target.value);
      saveSettings();
    });

    // Detection settings
    elements.detectHiddenText.addEventListener('change', saveSettings);
    elements.detectPatterns.addEventListener('change', saveSettings);
    elements.detectEncoding.addEventListener('change', saveSettings);

    // Whitelist
    elements.addWhitelistBtn.addEventListener('click', addToWhitelist);
    elements.whitelistInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        addToWhitelist();
      }
    });

    // Buttons
    if (elements.exportDataBtn) elements.exportDataBtn.addEventListener('click', exportData);
    if (elements.resetStatsBtn) elements.resetStatsBtn.addEventListener('click', resetStatistics);

    if (elements.testNotificationBtn) {
      elements.testNotificationBtn.addEventListener('click', async () => {
        try {
          await chrome.runtime.sendMessage({ action: 'testNotification' });
          showToast('Test notification sent');
        } catch (error) {
          console.error('Error sending test notification:', error);
          showToast('Failed to send test (is background running?)', 'error');
        }
      });
    }

    if (elements.shareThreats) {
      elements.shareThreats.addEventListener('change', async () => {
        try {
          await chrome.storage.local.set({ shareThreats: elements.shareThreats.checked });
          showToast(elements.shareThreats.checked ? 'Threat sharing enabled' : 'Threat sharing disabled');
        } catch (error) {
          console.error('Error saving threat sharing setting:', error);
          showToast('Error updating sharing preference', 'error');
        }
      });
    }

    if (elements.syncNowBtn) {
      elements.syncNowBtn.addEventListener('click', async () => {
        try {
          elements.syncNowBtn.disabled = true;
          elements.syncNowBtn.textContent = 'Syncing...';
          await chrome.runtime.sendMessage({ action: 'syncNow' });
          const status = await chrome.storage.local.get([
            'communityPatterns',
            'lastSyncTime',
            'threatQueue'
          ]);
          updateCommunitySyncStatus(status);
          showToast('Sync completed');
        } catch (error) {
          console.error('Error syncing community patterns:', error);
          showToast('Sync failed', 'error');
        } finally {
          elements.syncNowBtn.disabled = false;
          elements.syncNowBtn.textContent = 'Sync Now';
        }
      });
    }
  }

  /**
   * UI Helper: Update Sensitivity Labels
   */
  function updateSensitivityUI(value) {
    const config = SENSITIVITY_CONFIG[value];
    if (config) {
      elements.sensitivityValue.textContent = config.label;
      elements.sensitivityValue.className = `range-value-desc ${config.value}`; // For potential color styling
      elements.sensitivityDesc.textContent = config.desc;
    }
  }

  /**
   * UI Helper: Update Status Badge
   */
  function updateStatusBadge(enabled) {
    if (elements.protectionStatus) {
      if (enabled) {
        elements.protectionStatus.innerHTML = '<span class="status-dot"></span> Active';
        elements.protectionStatus.classList.remove('disabled');
      } else {
        elements.protectionStatus.innerHTML = '<span class="status-dot"></span> Disabled';
        elements.protectionStatus.classList.add('disabled');
      }
    }
  }

  function updateCommunitySyncStatus(localResult) {
    if (!localResult) return;
    if (elements.communityPatternCount) {
      const groups = localResult.communityPatterns || {};
      const count = Object.values(groups).reduce((total, group) => {
        if (!group || !Array.isArray(group.patterns)) return total;
        return total + group.patterns.length;
      }, 0);
      elements.communityPatternCount.textContent = formatNumber(count);
    }

    if (elements.queuedThreatsCount) {
      elements.queuedThreatsCount.textContent = formatNumber((localResult.threatQueue || []).length);
    }

    if (elements.communityLastSync) {
      elements.communityLastSync.textContent = formatTimeAgo(localResult.lastSyncTime);
    }
  }

  /**
   * Save settings to storage
   */
  async function saveSettings() {
    try {
      const sliderVal = elements.sensitivityLevel.value;
      const sensitivityLevel = SENSITIVITY_CONFIG[sliderVal].value;

      const settings = {
        enableRealTimeScanning: elements.realTimeScanning.checked,
        highlightThreats: elements.highlightThreats.checked,
        showNotifications: elements.showNotifications.checked,
        sensitivityLevel: sensitivityLevel,
        enableHiddenTextDetection: elements.detectHiddenText.checked,
        enablePatternMatching: elements.detectPatterns.checked,
        enableEncodingDetection: elements.detectEncoding.checked,
        // Merged setting: Invisible chars follows encoding setting
        enableInvisibleCharDetection: elements.detectEncoding.checked,
        scanDelay: 500
      };

      await chrome.storage.sync.set({
        enabled: elements.enableExtension.checked,
        settings: settings
      });

      showToast('Settings saved');
    } catch (error) {
      console.error('Error saving settings:', error);
      showToast('Error saving settings', 'error');
    }
  }

  /**
   * Add domain to whitelist
   */
  async function addToWhitelist() {
    const domain = elements.whitelistInput.value.trim().toLowerCase();

    if (!domain) return;

    // Basic domain validation
    const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;
    if (!domainRegex.test(domain)) {
      showToast('Invalid domain format (e.g., example.com)', 'error');
      return;
    }

    try {
      const result = await chrome.storage.sync.get('whitelist');
      const whitelist = result.whitelist || [];

      if (whitelist.includes(domain)) {
        showToast('Domain already in whitelist', 'error');
        return;
      }

      whitelist.push(domain);
      await chrome.storage.sync.set({ whitelist });

      elements.whitelistInput.value = '';
      renderWhitelist(whitelist);
      showToast('Domain added');
    } catch (error) {
      console.error('Error adding to whitelist:', error);
      showToast('Error saving whitelist', 'error');
    }
  }

  /**
   * Remove domain from whitelist
   */
  async function removeFromWhitelist(domain) {
    try {
      const result = await chrome.storage.sync.get('whitelist');
      const whitelist = result.whitelist || [];

      const index = whitelist.indexOf(domain);
      if (index > -1) {
        whitelist.splice(index, 1);
        await chrome.storage.sync.set({ whitelist });
        renderWhitelist(whitelist);
      }
    } catch (error) {
      console.error('Error removing from whitelist:', error);
    }
  }

  /**
   * Render whitelist items as Chips
   */
  function renderWhitelist(whitelist) {
    if (!whitelist || whitelist.length === 0) {
      elements.whitelistChips.innerHTML = '';
      elements.emptyWhitelistMsg.style.display = 'block';
      if (!elements.whitelistChips.contains(elements.emptyWhitelistMsg)) {
        elements.whitelistChips.appendChild(elements.emptyWhitelistMsg);
      }
      return;
    }

    elements.emptyWhitelistMsg.style.display = 'none';
    elements.whitelistChips.innerHTML = whitelist.map(domain => `
      <div class="chip">
        ${escapeHtml(domain)}
        <span class="chip-remove" data-domain="${escapeHtml(domain)}" title="Remove">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </span>
      </div>
    `).join('');

    // Add event listeners to remove buttons
    elements.whitelistChips.querySelectorAll('.chip-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        removeFromWhitelist(btn.dataset.domain);
      });
    });
  }

  /**
   * Export scan data
   */
  async function exportData() {
    try {
      const syncData = await chrome.storage.sync.get(null);
      const localData = await chrome.storage.local.get(null);

      const exportData = {
        settings: syncData.settings,
        whitelist: syncData.whitelist,
        statistics: localData.stats,
        exportedAt: new Date().toISOString(),
        version: '1.0.0'
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `pid-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast('Log data exported');
    } catch (error) {
      console.error('Error exporting data:', error);
      showToast('Export failed', 'error');
    }
  }

  /**
   * Reset statistics
   */
  async function resetStatistics() {
    if (!confirm('Clear all detection history?')) {
      return;
    }

    try {
      const result = await chrome.storage.local.get('stats');
      const firstInstalled = result.stats?.firstInstalled || new Date().toISOString();

      await chrome.storage.local.set({
        stats: {
          totalScans: 0,
          totalThreats: 0,
          firstInstalled: firstInstalled
        }
      });

      elements.statsTotalScans.textContent = '0';
      elements.statsTotalThreats.textContent = '0';

      showToast('Statistics cleared');
    } catch (error) {
      console.error('Error resetting statistics:', error);
      showToast('Error resetting stats', 'error');
    }
  }

  /**
   * Show toast notification
   */
  function showToast(message, type = 'success') {
    elements.toastMessage.textContent = message;
    elements.toast.className = `toast ${type}`; // remove 'hidden' by not including it

    // Trigger reflow
    void elements.toast.offsetWidth;

    // Auto hide
    setTimeout(() => {
      elements.toast.className = 'toast hidden';
    }, 3000);
  }

  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function formatNumber(num) {
    return new Intl.NumberFormat().format(num);
  }

  function formatTimeAgo(timestamp) {
    if (!timestamp) return 'Never';
    const date = new Date(timestamp);
    const diff = Date.now() - date.getTime();
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return date.toLocaleDateString();
  }
});
