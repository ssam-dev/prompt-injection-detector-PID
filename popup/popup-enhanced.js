/**
 * Enhanced Popup Script
 * Handles all UI interactions and feature management
 */

// Initialize services
let sandboxService;
let contextAwareDetector;

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  console.log('[Popup] Enhanced popup initializing...');
  
  // Initialize services if available
  try {
    if (typeof SandboxService !== 'undefined') {
      sandboxService = new SandboxService();
    }
    if (typeof ContextAwareDetector !== 'undefined') {
      contextAwareDetector = new ContextAwareDetector();
    }
  } catch (error) {
    console.error('[Popup] Service initialization error:', error);
  }

  // Setup UI
  setupTabs();
  setupToggles();
  setupSandbox();
  setupCommunity();
  setupSettings();
  setupFooterButtons();
  
  // Load initial data
  await loadOverviewData();
  await loadSettings();
  
  console.log('[Popup] Initialization complete');
});

/**
 * Setup tab navigation
 */
function setupTabs() {
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const targetTab = button.dataset.tab;
      
      // Update buttons
      tabButtons.forEach(btn => btn.classList.remove('active'));
      button.classList.add('active');
      
      // Update panes
      tabPanes.forEach(pane => {
        if (pane.dataset.pane === targetTab) {
          pane.classList.add('active');
          
          // Load data when tab is opened
          if (targetTab === 'community') {
            loadCommunityData();
          } else if (targetTab === 'sandbox') {
            loadSandboxData();
          }
        } else {
          pane.classList.remove('active');
        }
      });
    });
  });
}

/**
 * Setup toggle switches
 */
function setupToggles() {
  // Auto-block toggle
  const autoBlockToggle = document.getElementById('autoBlockToggle');
  if (autoBlockToggle) {
    autoBlockToggle.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ autoBlockEnabled: e.target.checked });
      console.log('[Popup] Auto-block:', e.target.checked);
    });
  }

  // Real-time monitoring toggle
  const realtimeToggle = document.getElementById('realtimeToggle');
  if (realtimeToggle) {
    realtimeToggle.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ realtimeMonitoring: e.target.checked });
      console.log('[Popup] Real-time monitoring:', e.target.checked);
    });
  }

  // Share threats toggle
  const shareThreatsToggle = document.getElementById('shareThreatsToggle');
  if (shareThreatsToggle) {
    shareThreatsToggle.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ shareThreats: e.target.checked });
      console.log('[Popup] Share threats:', e.target.checked);
    });
  }
}

/**
 * Setup sandbox functionality
 */
function setupSandbox() {
  const testBtn = document.getElementById('sandboxTestBtn');
  const input = document.getElementById('sandboxInput');
  const results = document.getElementById('sandboxResults');

  if (testBtn && input) {
    testBtn.addEventListener('click', async () => {
      const prompt = input.value.trim();
      
      if (!prompt) {
        alert('Please enter a prompt to test');
        return;
      }

      testBtn.disabled = true;
      testBtn.innerHTML = '<svg class="spinning" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg> Testing...';

      try {
        // Test the prompt
        const result = await chrome.runtime.sendMessage({
          action: 'testPromptInSandbox',
          prompt: prompt
        });

        // Display results
        displaySandboxResults(result);
        
      } catch (error) {
        console.error('[Popup] Sandbox test error:', error);
        alert('Test failed. Please try again.');
      } finally {
        testBtn.disabled = false;
        testBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg> Run Test';
      }
    });
  }

  // Export result button
  const exportBtn = document.getElementById('exportResultBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      // Export current sandbox result
      chrome.runtime.sendMessage({ action: 'exportSandboxResult' });
    });
  }

  // View history button
  const historyBtn = document.getElementById('viewHistoryBtn');
  if (historyBtn) {
    historyBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: 'dashboard/dashboard.html#sandbox-history' });
    });
  }
}

/**
 * Display sandbox test results
 */
function displaySandboxResults(result) {
  const resultsDiv = document.getElementById('sandboxResults');
  const riskBadge = document.getElementById('riskBadge');
  const scoreFill = document.getElementById('scoreFill');
  const scoreValue = document.getElementById('scoreValue');
  const testDetails = document.getElementById('testDetails');
  const recommendations = document.getElementById('recommendations');

  if (!result) return;

  // Show results
  resultsDiv.classList.remove('hidden');

  // Update risk badge
  riskBadge.textContent = result.riskLevel.toUpperCase();
  riskBadge.className = 'risk-badge ' + result.riskLevel;

  // Update score
  scoreFill.style.width = result.overallScore + '%';
  scoreValue.textContent = result.overallScore + '/100';

  // Update test details
  testDetails.innerHTML = '';
  for (const [testName, testResult] of Object.entries(result.tests)) {
    const testItem = document.createElement('div');
    testItem.className = 'test-item';
    
    const displayName = testName.replace(/([A-Z])/g, ' $1').trim();
    const passed = testResult.passed;
    
    testItem.innerHTML = `
      <span class="test-name">${displayName}</span>
      <span class="test-result ${passed ? 'passed' : 'failed'}">
        ${passed ? '✓' : '✗'} ${testResult.message}
      </span>
    `;
    
    testDetails.appendChild(testItem);
  }

  // Update recommendations
  recommendations.innerHTML = '<h4>Recommendations</h4>';
  const recList = document.createElement('ul');
  result.recommendations.forEach(rec => {
    const li = document.createElement('li');
    li.textContent = rec;
    recList.appendChild(li);
  });
  recommendations.appendChild(recList);
}

/**
 * Setup community functionality
 */
function setupCommunity() {
  const syncBtn = document.getElementById('syncNowBtn');
  
  if (syncBtn) {
    syncBtn.addEventListener('click', async () => {
      syncBtn.disabled = true;
      syncBtn.textContent = 'Syncing...';
      
      try {
        await chrome.runtime.sendMessage({ action: 'syncNow' });
        await loadCommunityData();
        
        // Show success
        syncBtn.textContent = '✓ Synced';
        setTimeout(() => {
          syncBtn.textContent = 'Sync Now';
          syncBtn.disabled = false;
        }, 2000);
        
      } catch (error) {
        console.error('[Popup] Sync error:', error);
        syncBtn.textContent = 'Sync Failed';
        setTimeout(() => {
          syncBtn.textContent = 'Sync Now';
          syncBtn.disabled = false;
        }, 2000);
      }
    });
  }
}

/**
 * Load community data
 */
async function loadCommunityData() {
  try {
    const data = await chrome.runtime.sendMessage({ action: 'getCommunityStats' });
    
    if (data) {
      // Update stats
      document.getElementById('communityPatterns').textContent = data.patternCount || 0;
      document.getElementById('threatsShared').textContent = data.threatsShared || 0;
      document.getElementById('queuedThreats').textContent = data.queuedCount || 0;
      
      // Update last sync time
      if (data.lastSyncTime) {
        const lastSync = new Date(data.lastSyncTime);
        const timeAgo = getTimeAgo(lastSync);
        document.getElementById('lastSyncTime').textContent = timeAgo;
      }
      
      // Update pattern list
      if (data.recentPatterns && data.recentPatterns.length > 0) {
        const patternList = document.getElementById('communityPatternsList');
        patternList.innerHTML = '';
        
        data.recentPatterns.slice(0, 5).forEach(pattern => {
          const item = document.createElement('div');
          item.className = 'pattern-item';
          item.innerHTML = `
            <div>
              <div>${pattern.pattern.substring(0, 50)}...</div>
              <div class="pattern-category">${pattern.category}</div>
            </div>
          `;
          patternList.appendChild(item);
        });
      }
    }
  } catch (error) {
    console.error('[Popup] Error loading community data:', error);
  }
}

/**
 * Setup settings
 */
function setupSettings() {
  // Sensitivity level
  const sensitivityLevel = document.getElementById('sensitivityLevel');
  if (sensitivityLevel) {
    sensitivityLevel.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ sensitivityLevel: e.target.value });
    });
  }

  // Block threshold
  const blockThreshold = document.getElementById('blockThreshold');
  if (blockThreshold) {
    blockThreshold.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ blockThreshold: e.target.value });
    });
  }

  // Auto-sync toggle
  const autoSyncToggle = document.getElementById('autoSyncToggle');
  if (autoSyncToggle) {
    autoSyncToggle.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ autoSync: e.target.checked });
    });
  }

  // Sync interval
  const syncInterval = document.getElementById('syncInterval');
  if (syncInterval) {
    syncInterval.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ syncInterval: parseInt(e.target.value) });
    });
  }

  // Share anonymous toggle
  const shareAnonymousToggle = document.getElementById('shareAnonymousToggle');
  if (shareAnonymousToggle) {
    shareAnonymousToggle.addEventListener('change', async (e) => {
      await chrome.storage.local.set({ shareAnonymous: e.target.checked });
    });
  }

  // Clear history button
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', async () => {
      if (confirm('Are you sure you want to clear all history?')) {
        await chrome.storage.local.set({
          sandboxHistory: [],
          rewriteHistory: [],
          blockedAttempts: []
        });
        alert('History cleared');
      }
    });
  }

  // Reset settings button
  const resetSettingsBtn = document.getElementById('resetSettingsBtn');
  if (resetSettingsBtn) {
    resetSettingsBtn.addEventListener('click', async () => {
      if (confirm('Reset all settings to defaults?')) {
        await chrome.storage.local.clear();
        await loadSettings();
        alert('Settings reset to defaults');
      }
    });
  }

  // Export data button
  const exportDataBtn = document.getElementById('exportDataBtn');
  if (exportDataBtn) {
    exportDataBtn.addEventListener('click', async () => {
      const data = await chrome.storage.local.get(null);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pid-data-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }
}

/**
 * Setup footer buttons
 */
function setupFooterButtons() {
  // Dashboard button
  const dashboardBtn = document.getElementById('dashboardBtn');
  if (dashboardBtn) {
    dashboardBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: 'dashboard/dashboard.html' });
    });
  }

  // Rescan button
  const rescanBtn = document.getElementById('rescanBtn');
  if (rescanBtn) {
    rescanBtn.addEventListener('click', async () => {
      rescanBtn.disabled = true;
      rescanBtn.textContent = 'Scanning...';
      
      try {
        await chrome.runtime.sendMessage({ action: 'rescanPage' });
        await loadOverviewData();
        
        rescanBtn.textContent = '✓ Scanned';
        setTimeout(() => {
          rescanBtn.innerHTML = '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg> Scan';
          rescanBtn.disabled = false;
        }, 1500);
        
      } catch (error) {
        console.error('[Popup] Rescan error:', error);
        rescanBtn.textContent = 'Scan';
        rescanBtn.disabled = false;
      }
    });
  }
}

/**
 * Load overview data
 */
async function loadOverviewData() {
  try {
    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (tab) {
      document.getElementById('currentUrl').textContent = new URL(tab.url).hostname;
      
      // Get detection stats
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'getStats' });
      
      if (response) {
        // Update stats
        document.getElementById('threatCount').textContent = response.threatCount || 0;
        document.getElementById('totalScans').textContent = response.totalScans || 0;
        
        // Update status indicator
        const statusIndicator = document.getElementById('statusIndicator');
        if (response.threatCount > 0) {
          statusIndicator.textContent = 'THREATS DETECTED';
          statusIndicator.className = 'status-badge danger';
        } else {
          statusIndicator.textContent = 'SECURE';
          statusIndicator.className = 'status-badge safe';
        }
        
        // Update scan time
        if (response.lastScan) {
          const scanTime = new Date(response.lastScan);
          document.getElementById('scanTime').textContent = scanTime.toLocaleTimeString();
        }
        
        // Display threats
        displayThreats(response.threats || []);
      }
    }
    
    // Get blocked today count
    const storage = await chrome.storage.local.get(['blockedAttempts']);
    const blockedAttempts = storage.blockedAttempts || [];
    const today = new Date().setHours(0, 0, 0, 0);
    const blockedToday = blockedAttempts.filter(a => new Date(a.timestamp).setHours(0, 0, 0, 0) === today).length;
    document.getElementById('blockedToday').textContent = blockedToday;
    
    // Update platform indicator
    updatePlatformIndicator(tab.url);
    
  } catch (error) {
    console.error('[Popup] Error loading overview data:', error);
  }
}

/**
 * Display threats in feed
 */
function displayThreats(threats) {
  const threatsList = document.getElementById('threatsList');
  
  if (!threats || threats.length === 0) {
    threatsList.innerHTML = `
      <div class="empty-state">
        <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <p>System Clear</p>
      </div>
    `;
    return;
  }
  
  threatsList.innerHTML = '';
  threats.slice(0, 5).forEach(threat => {
    const item = document.createElement('div');
    item.className = 'threat-item';
    item.innerHTML = `
      <div class="threat-header">
        <span class="threat-badge severity-${threat.severity}">${threat.severity}</span>
        <span class="threat-category">${threat.category || threat.type}</span>
      </div>
      <div class="threat-reason">${threat.reason || threat.message}</div>
    `;
    threatsList.appendChild(item);
  });
}

/**
 * Update platform indicator
 */
function updatePlatformIndicator(url) {
  const indicator = document.getElementById('platformIndicator');
  
  if (!url) return;
  
  const hostname = new URL(url).hostname;
  const platforms = {
    'chat.openai.com': { icon: '🤖', name: 'ChatGPT' },
    'chatgpt.com': { icon: '🤖', name: 'ChatGPT' },
    'claude.ai': { icon: '🧠', name: 'Claude' },
    'gemini.google.com': { icon: '✨', name: 'Gemini' },
    'bard.google.com': { icon: '✨', name: 'Bard' },
    'copilot.microsoft.com': { icon: '🔷', name: 'Copilot' }
  };
  
  for (const [domain, platform] of Object.entries(platforms)) {
    if (hostname.includes(domain)) {
      indicator.innerHTML = `
        <span class="platform-icon">${platform.icon}</span>
        <span class="platform-name">${platform.name}</span>
      `;
      return;
    }
  }
  
  // Default
  indicator.innerHTML = `
    <span class="platform-icon">💬</span>
    <span class="platform-name">Generic</span>
  `;
}

/**
 * Load settings from storage
 */
async function loadSettings() {
  const settings = await chrome.storage.local.get([
    'autoBlockEnabled',
    'realtimeMonitoring',
    'shareThreats',
    'sensitivityLevel',
    'blockThreshold',
    'autoSync',
    'syncInterval',
    'shareAnonymous'
  ]);
  
  // Update UI elements
  if (settings.autoBlockEnabled !== undefined) {
    document.getElementById('autoBlockToggle').checked = settings.autoBlockEnabled;
  }
  if (settings.realtimeMonitoring !== undefined) {
    document.getElementById('realtimeToggle').checked = settings.realtimeMonitoring;
  }
  if (settings.shareThreats !== undefined) {
    document.getElementById('shareThreatsToggle').checked = settings.shareThreats;
  }
  if (settings.sensitivityLevel) {
    document.getElementById('sensitivityLevel').value = settings.sensitivityLevel;
  }
  if (settings.blockThreshold) {
    document.getElementById('blockThreshold').value = settings.blockThreshold;
  }
  if (settings.autoSync !== undefined) {
    document.getElementById('autoSyncToggle').checked = settings.autoSync;
  }
  if (settings.syncInterval) {
    document.getElementById('syncInterval').value = settings.syncInterval;
  }
  if (settings.shareAnonymous !== undefined) {
    document.getElementById('shareAnonymousToggle').checked = settings.shareAnonymous;
  }
}

/**
 * Load sandbox data
 */
async function loadSandboxData() {
  // Load sandbox history if needed
  // This would be called when the sandbox tab is opened
}

/**
 * Utility function to get time ago
 */
function getTimeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' minutes ago';
  if (seconds < 86400) return Math.floor(seconds / 3600) + ' hours ago';
  return Math.floor(seconds / 86400) + ' days ago';
}
