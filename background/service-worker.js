/**
 * Prompt Injection Detector - Background Service Worker
 * Handles extension state, badge updates, and cross-tab communication
 */

// State management
const state = {
  tabData: new Map(),
  globalStats: {
    totalScans: 0,
    totalThreats: 0,
    lastUpdated: null
  }
};

// Initialize services
let cloudSyncService = null;

// Initialize cloud sync on startup
chrome.runtime.onStartup.addListener(async () => {
  console.log('[Service Worker] Extension started, initializing services...');
  initializeServices();
});

chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[Service Worker] Extension installed/updated:', details.reason);
  initializeServices();
  
  // Set default settings on first install
  if (details.reason === 'install') {
    await chrome.storage.local.set({
      autoBlockEnabled: false,
      realtimeMonitoring: true,
      shareThreats: false,
      sensitivityLevel: 'medium',
      blockThreshold: 'high',
      autoSync: true,
      syncInterval: 3600000,
      shareAnonymous: false
    });
  }
});

/**
 * Initialize all services
 */
function initializeServices() {
  try {
    importScripts(chrome.runtime.getURL('services/cloud-sync.js'));
    if (self.CloudSyncService) {
      cloudSyncService = new self.CloudSyncService();
      cloudSyncService.startAutoSync();
      console.log('[Service Worker] Cloud sync service initialized');
    } else {
      console.warn('[Service Worker] CloudSyncService not available after import');
    }
  } catch (error) {
    console.error('[Service Worker] Failed to initialize services:', error);
  }
  
  // Set up alarm for periodic sync
  chrome.alarms.create('cloudSync', { periodInMinutes: 60 });
}

/**
 * Handle alarms
 */
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'cloudSync' && cloudSyncService) {
    console.log('[Service Worker] Running scheduled sync...');
    await cloudSyncService.syncNow();
  }
});

// Enhanced inline icon as proper base64 PNG for better compatibility
// This is a simple 48x48 orange shield icon
const INLINE_ICON_BASE64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAALEwAACxMBAJqcGAAAA3tJREFUaIHtmU9oXFUUxn/nzkwmaZPG2DSNaZtYTGNpKxbBRS0UXLhQEBeu3CguRHDjQsGFCxeCCxciuHAhiAsXgiAIgqALF4ILQQRBEBQEQVAUBEFRFKw1aTKZ+1zMTDqZ+d+ZzPu+xczhvXfuud/57r3nj+QwGAwGg8FgMPw/kZKKJHVLeluSSioqqSRpRtKQu8cU5e42AISkHklDkiYkzUoKklqSlpVUSppx9+dL6slVvwXsk3RE0pCkYUmDkgYkbZfUJam7UhEkLUpakPRW0rykOUmTkhbc/VNRLXeA9gDPAWPALJBtogRABVgEvgMGWdPMKlZdwD7gPeB60kWXgDHgQeBuYMtWlQLYBYwAt5Iu+gMwAuwooAMDwGfA7aSL/gJ+At4E+jvQrw/4KFn0J+B3YAro70D/IHAK+D3pfBH4BHigIP0e4FPgJjABjAOHgN7N9tcFvAd8ACzVfK8AJ4GBgvR7gInkmBKYBA6TXaE0fXqBb4FJ4ArgySLt1bI5VgO3N/CegTpM1mAPyAaglc1xZ8L7r24l9N1h2o0zDnTXfR8EXgW+SZ59Xvt9kOzH+Q/YU/t9P/A18CNwe0Lf3K2E3s3Q+xQodAKoEw94D1gCfgGeBB5KOp4FZoCzZAOWpk9mATMGfAZ83+oE0A3cAnyEU1+/D+yVNOjuK+s5RcRvkl6Q9KK7X6nV/lnwxiT9Iel5SVck3ZI0Lelld/+tFYNmLpQBmAU+Bs4BfwNLwHKj+u4+J+mYpKOS9ks6IOmopN2Sdkjqlby2Xu1LW02QdEvSoqTrkq5KuiTpvKRz7j6zHi9NAQ1C/JCkF8hmyR2S+iT1Sbq3lbrJflKStCBpTtJlSRclnXb3qU50TF1AzTe/lWxq3UtWqXeTFWafpN4NdKqSrkv6W9JVSVclXZE0I+m0u5/ZrJ5FA9j60Qs8AhwDriU5EChPX/I88NVmfbcVoL4g+4BHgaeBE0kBllVAeQrYA/T87wE0EMQDwJPA08AJYH9R+q0D1BdkO/AI8AxwHPiQrCAvNNJrJYD6gjwIPJE8+xz4BJgsa92qH0DtfMwi8I67zxepfwdoNA8zD1xz98vNdKoFUBvWTAO/AlXgg80soA0DaASvT6F5YMrdl1rpdAdoNA+zBFx398lWutkJ6gtyO1k02VffgaxvN5S1ANT0+jowD/wNfEt2R9q0bhsCqFeRdATYTzYBPwY8l3ReTMZIV9x9slVfdwDYAYySzc4vUz/lGvUNwD1k15dT7j7TjnGrALolPQ48BnyZNqEGeusl6VlgOG3RboA+SY9LepFsYk7WHNdIf7+k54EjbeofqPn2kaSnJD1M1vFGesck7W3Hvl0M/Rf2GhfcMKZV7gAAAABJRU5ErkJggg==';

// Try creating a notification safely with multiple icon fallbacks
async function createNotificationSafe(baseOptions) {
  baseOptions = baseOptions || {};
  if (!baseOptions.type) baseOptions.type = 'basic';
  if (!baseOptions.title) baseOptions.title = 'Notification';
  if (!baseOptions.message) baseOptions.message = 'You have a notification.';

  // Check notifications permission first
  try {
    const hasPerm = await chrome.permissions.contains({ permissions: ['notifications'] });
    if (!hasPerm) {
      console.warn('[Prompt Injection Detector] Notifications permission not granted');
      return null;
    }
  } catch (permErr) {
    console.warn('[Prompt Injection Detector] Error checking notifications permission:', permErr);
    return null;
  }

  // Try with data URL first (most reliable in service workers)
  const iconCandidates = [
    INLINE_ICON_BASE64,
    chrome.runtime.getURL('icons/icon48.png'),
    chrome.runtime.getURL('icons/icon128.png'),
    chrome.runtime.getURL('icons/icon16.png'),
    '' // Try without icon as last resort
  ];

  for (let i = 0; i < iconCandidates.length; i++) {
    const icon = iconCandidates[i];
    const options = { ...baseOptions };
    
    if (icon) {
      options.iconUrl = icon;
    }

    try {
      const createdId = await new Promise((resolve) => {
        chrome.notifications.create(options, (id) => {
          if (chrome.runtime.lastError) {
            console.warn(`[Prompt Injection Detector] Notification attempt ${i + 1} failed:`, chrome.runtime.lastError.message);
            resolve(null);
          } else if (!id) {
            console.warn(`[Prompt Injection Detector] Notification attempt ${i + 1} returned null`);
            resolve(null);
          } else {
            console.log(`[Prompt Injection Detector] Notification created successfully with icon method ${i + 1}`);
            resolve(id);
          }
        });
      });

      if (createdId) {
        return createdId;
      }
    } catch (err) {
      console.warn(`[Prompt Injection Detector] Exception in notification attempt ${i + 1}:`, err);
    }
  }

  // All attempts failed - return null to trigger fallback
  console.warn('[Prompt Injection Detector] All notification creation attempts failed');
  return null;
}

// Initialize on install
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[Prompt Injection Detector] Extension installed:', details.reason);

  // Set default settings
  await chrome.storage.sync.set({
    enabled: true,
    whitelist: [],
    settings: {
      enableRealTimeScanning: true,
      highlightThreats: true,
      showNotifications: true,
      sensitivityLevel: 'medium',
      scanDelay: 500
    },
    stats: {
      totalScans: 0,
      totalThreats: 0,
      firstInstalled: new Date().toISOString()
    }
  });

  // Set default badge
  await chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
  await chrome.action.setBadgeText({ text: '' });
});

// Handle messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  switch (message.action) {
    case 'scanComplete':
      handleScanComplete(tabId, message.data);
      sendResponse({ success: true });
      break;

    case 'newThreats':
      handleNewThreats(tabId, message.data);
      sendResponse({ success: true });
      break;

    case 'shareThreat':
      (async () => {
        try {
          if (!cloudSyncService) {
            sendResponse({ success: false, error: 'Sync service not initialized' });
            return;
          }
          const result = await cloudSyncService.shareThreat(message.data);
          sendResponse({ success: result });
        } catch (e) {
          console.error('[Service Worker] Share threat error:', e);
          sendResponse({ success: false, error: e.message });
        }
      })();
      return true;

    case 'getTabData':
      // tabId can come from sender or message
      const requestTabId = message.tabId || tabId;
      sendResponse(state.tabData.get(requestTabId) || null);
      break;

    case 'getGlobalStats':
      sendResponse(state.globalStats);
      break;

    case 'inpageAction':
      (async () => {
        if (message.type === 'viewDetails') {
          try {
            await chrome.action.openPopup();
          } catch (e) {
            console.warn('[Prompt Injection Detector] Could not open popup from service worker:', e.message);
          }
        } else if (message.type === 'trustSite' && message.domain) {
          try {
            const result = await chrome.storage.sync.get('whitelist');
            const whitelist = result.whitelist || [];
            if (!whitelist.includes(message.domain)) {
              whitelist.push(message.domain);
              await chrome.storage.sync.set({ whitelist });
              console.log(`[Prompt Injection Detector] Added ${message.domain} to whitelist via in-page action`);
            }
          } catch (e) {
            console.error('[Prompt Injection Detector] Error adding to whitelist:', e);
          }
        }
      })();
      sendResponse({ success: true });
      break;

    case 'testNotification':
      showSmartNotification(null, {
        threatCount: 1,
        url: 'https://example.com',
        threats: [{ severity: 'high', type: 'test_notification', reason: 'This is a test notification' }]
      });
      sendResponse({ success: true });
      break;

    case 'trustSite':
      (async () => {
        try {
          const domain = message.domain;
          if (!domain) {
            sendResponse({ success: false, error: 'No domain provided' });
            return;
          }
          const result = await chrome.storage.sync.get('whitelist');
          const whitelist = result.whitelist || [];
          if (!whitelist.includes(domain)) {
            whitelist.push(domain);
            await chrome.storage.sync.set({ whitelist });
            console.log(`[Prompt Injection Detector] Added ${domain} to whitelist`);
          }
          sendResponse({ success: true });
        } catch (e) {
          console.error('[Prompt Injection Detector] Error adding to whitelist:', e);
          sendResponse({ success: false, error: e.message });
        }
      })();
      break;
    
    case 'testPromptInSandbox':
      (async () => {
        try {
          // Simulate sandbox testing
          const result = await testPromptInSandbox(message.prompt);
          sendResponse(result);
        } catch (e) {
          console.error('[Service Worker] Sandbox test error:', e);
          sendResponse({ error: e.message });
        }
      })();
      return true; // Keep channel open for async response
    
    case 'smartRewrite':
      (async () => {
        try {
          const result = await rewritePrompt(message.prompt, message.threats);
          sendResponse(result);
        } catch (e) {
          console.error('[Service Worker] Smart rewrite error:', e);
          sendResponse({ error: e.message });
        }
      })();
      return true;
    
    case 'syncNow':
      (async () => {
        try {
          if (cloudSyncService) {
            await cloudSyncService.syncNow();
            sendResponse({ success: true });
          } else {
            sendResponse({ success: false, error: 'Sync service not initialized' });
          }
        } catch (e) {
          console.error('[Service Worker] Sync error:', e);
          sendResponse({ success: false, error: e.message });
        }
      })();
      return true;
    
    case 'getCommunityStats':
      (async () => {
        try {
          const stats = await getCommunityStats();
          sendResponse(stats);
        } catch (e) {
          console.error('[Service Worker] Get community stats error:', e);
          sendResponse({ error: e.message });
        }
      })();
      return true;
    
    case 'rescanPage':
      (async () => {
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab) {
            await chrome.tabs.sendMessage(tab.id, { action: 'rescan' });
            sendResponse({ success: true });
          } else {
            sendResponse({ success: false, error: 'No active tab' });
          }
        } catch (e) {
          console.error('[Service Worker] Rescan error:', e);
          sendResponse({ success: false, error: e.message });
        }
      })();
      return true;
    
    case 'openSandbox':
      chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html#sandbox') });
      sendResponse({ success: true });
      break;

    default:
      sendResponse({ error: 'Unknown action' });
  }

  return true;
});

/**
 * Update statistics in storage
 */
async function updateStatistics(scanData) {
  try {
    // Load existing statistics
    const result = await chrome.storage.local.get('statistics');
    const stats = result.statistics || {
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

    const today = new Date().toISOString().split('T')[0];

    // Update totals
    stats.totalScans = (stats.totalScans || 0) + 1;
    stats.totalThreats = (stats.totalThreats || 0) + scanData.threatCount;
    stats.lastScan = new Date().toISOString();
    
    if (!stats.firstScan) {
      stats.firstScan = stats.lastScan;
    }

    // Update blocked pages
    if (scanData.blocked) {
      stats.blockedPages = (stats.blockedPages || 0) + 1;
    }

    // Update by date
    stats.byDate = stats.byDate || {};
    stats.byDate[today] = (stats.byDate[today] || 0) + scanData.threatCount;

    // Update by severity and category
    if (scanData.threats) {
      scanData.threats.forEach(threat => {
        const severity = threat.severity || 'medium';
        stats.bySeverity[severity] = (stats.bySeverity[severity] || 0) + 1;

        const category = threat.category || threat.type || 'unknown';
        stats.byCategory[category] = (stats.byCategory[category] || 0) + 1;
      });
    }

    // Update by domain
    if (scanData.url) {
      try {
        const domain = new URL(scanData.url).hostname;
        stats.byDomain[domain] = stats.byDomain[domain] || {
          count: 0,
          highestSeverity: 'low',
          lastSeen: null
        };
        
        stats.byDomain[domain].count += scanData.threatCount;
        stats.byDomain[domain].lastSeen = new Date().toISOString();
        
        // Update highest severity
        const severityLevels = { critical: 4, high: 3, medium: 2, low: 1 };
        if (scanData.threats) {
          scanData.threats.forEach(threat => {
            const current = stats.byDomain[domain].highestSeverity;
            if (severityLevels[threat.severity] > severityLevels[current]) {
              stats.byDomain[domain].highestSeverity = threat.severity;
            }
          });
        }
      } catch (e) {
        console.warn('[Prompt Injection Detector] Error parsing URL for domain stats:', e);
      }
    }

    // Save updated statistics
    await chrome.storage.local.set({ statistics: stats });
    console.log('[Prompt Injection Detector] Statistics updated:', stats);
  } catch (error) {
    console.error('[Prompt Injection Detector] Error updating statistics:', error);
  }
}

async function shareThreatsIfEnabled(scanData) {
  if (!cloudSyncService) {
    return;
  }

  try {
    const settings = await chrome.storage.local.get([
      'shareThreats'
    ]);

    if (!settings.shareThreats) {
      return;
    }

    const url = scanData.url ? new URL(scanData.url) : null;

    for (const threat of scanData.threats) {
      const payload = {
        type: threat.type,
        severity: threat.severity,
        category: threat.category,
        pattern: threat.pattern,
        source: threat.source || 'builtin',
        context: threat.reason,
        url: url ? url.origin : null,
        domain: url ? url.hostname : null
      };

      await cloudSyncService.shareThreat(payload);
    }
  } catch (error) {
    console.error('[Service Worker] Failed to share threats:', error);
  }
}

async function getCommunityStats() {
  const stored = await chrome.storage.local.get([
    'communityPatterns',
    'lastSyncTime',
    'threatQueue'
  ]);

  const communityGroups = stored.communityPatterns || {};
  const patternCount = Object.values(communityGroups).reduce((count, group) => {
    if (!group || !Array.isArray(group.patterns)) return count;
    return count + group.patterns.length;
  }, 0);

  return {
    patternCount,
    queuedCount: (stored.threatQueue || []).length,
    lastSyncTime: stored.lastSyncTime || null
  };
}

/**
 * Handle scan completion from content script
 */
async function handleScanComplete(tabId, data) {
  if (!tabId) return;

  // Store tab data
  state.tabData.set(tabId, {
    url: data.url,
    threatCount: data.threatCount,
    threats: data.threats,
    scanTime: data.scanTime,
    timestamp: data.timestamp,
    blocked: data.blocked,
    status: data.threatCount === 0 ? 'safe' :
      data.threats.some(t => t.severity === 'critical') ? 'dangerous' : 'suspicious'
  });

  // Update statistics
  await updateStatistics(data);

  if (data.threats && data.threats.length > 0) {
    await shareThreatsIfEnabled(data);
  }

  // Update global stats (legacy)
  state.globalStats.totalScans++;
  state.globalStats.totalThreats += data.threatCount;
  state.globalStats.lastUpdated = new Date().toISOString();

  // Save stats to storage
  await chrome.storage.local.set({
    stats: state.globalStats
  });

  // Update badge
  await updateBadge(tabId, data.threatCount, data.threats);

  // Show notification for threats based on severity
  const settings = await chrome.storage.sync.get('settings');
  console.log('[Prompt Injection Detector] Settings:', settings);
  console.log('[Prompt Injection Detector] Threat count:', data.threatCount);

  if (data.threatCount > 0) {
    // Check notification permission
    const permission = await chrome.permissions.contains({ permissions: ['notifications'] });
    console.log('[Prompt Injection Detector] Notification permission:', permission);

    if (settings.settings?.showNotifications !== false) {
      console.log('[Prompt Injection Detector] Calling showSmartNotification');
      try {
        await showSmartNotification(tabId, data);
      } catch (err) {
        console.warn('[Prompt Injection Detector] Notification failed (harmless):', err.message);
      }
    }
  }
}

/**
 * Handle new threats detected via MutationObserver
 */
async function handleNewThreats(tabId, data) {
  if (!tabId) return;

  const existingData = state.tabData.get(tabId);
  if (existingData) {
    existingData.threatCount = data.totalThreats;
    state.tabData.set(tabId, existingData);
  }

  state.globalStats.totalThreats += data.newThreats;

  await updateBadge(tabId, data.totalThreats);
}

/**
 * Update extension badge for a tab
 */
async function updateBadge(tabId, threatCount, threats = []) {
  if (!tabId) return;

  try {
    if (threatCount === 0) {
      await chrome.action.setBadgeText({ tabId, text: '' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#10b981' });
      await chrome.action.setTitle({
        tabId,
        title: 'Prompt Injection Detector - Page is safe'
      });
    } else {
      const hasCritical = threats.some(t => t.severity === 'critical');
      const hasHigh = threats.some(t => t.severity === 'high');

      await chrome.action.setBadgeText({ tabId, text: threatCount.toString() });

      let color;
      if (hasCritical) {
        color = '#dc2626'; // Red
      } else if (hasHigh) {
        color = '#ea580c'; // Orange
      } else {
        color = '#eab308'; // Yellow
      }

      await chrome.action.setBadgeBackgroundColor({ tabId, color });
      await chrome.action.setTitle({
        tabId,
        title: `Prompt Injection Detector - ${threatCount} threat(s) detected`
      });
    }
  } catch (error) {
    console.error('[Prompt Injection Detector] Error updating badge:', error);
  }
}

/**
 * Show notification for critical threats
 */
async function showNotification(tabId, data) {
  try {
    const createdId = await createNotificationSafe({
      type: 'basic',
      title: '⚠️ Prompt Injection Detected',
      message: `Found ${data.threatCount} potential threat(s) on this page.`,
      priority: 2,
      buttons: [
        { title: 'View Details' },
        { title: 'Dismiss' }
      ]
    });

    if (!createdId) throw new Error('Notification creation returned null');

    // store minimal data so clicks can be handled if needed
    notificationData.set(createdId, { tabId, domain: new URL(data.url).hostname, url: data.url, severity: 'WARNING', threats: data.threats });
  } catch (err) {
    // Silently fall back to in-page alert
    try {
      if (tabId) {
        // First try to show a page notification (uses the Page Notification API)
        chrome.tabs.sendMessage(tabId, {
          action: 'showPageNotification',
          data: {
            title: 'Prompt Injection Detected',
            message: `Found ${data.threatCount} potential threat(s) on this page. Click to view details.`,
            icon: INLINE_ICON_BASE64,
            requireInteraction: true
          }
        }).catch(() => {
          // If that fails, fall back to an in-page banner
          chrome.tabs.sendMessage(tabId, {
            action: 'showInPageNotification',
            data: {
              title: 'Prompt Injection Detected',
              message: `Found ${data.threatCount} potential threat(s) on this page. Click to view details.`,
              severity: 'WARNING',
              threats: data.threats
            }
          }).catch(() => {
            // If sending the message fails (tab might not accept), set badge as last resort
            chrome.action.setBadgeText({ tabId, text: String(data.threatCount) });
          });
        });
      }
    } catch (sendErr) {
      console.error('[Prompt Injection Detector] Error sending in-page fallback message:', sendErr);
    }
  }
}

/**
 * Smart notification based on threat severity
 */
async function showSmartNotification(tabId, data) {
  console.log('[Prompt Injection Detector] showSmartNotification called with:', { tabId, threatCount: data.threatCount });

  const { threats, threatCount, url } = data;
  const domain = new URL(url).hostname;

  // Assess threat level
  const criticalCount = threats.filter(t => t.severity === 'critical').length;
  const highCount = threats.filter(t => t.severity === 'high').length;
  const mediumCount = threats.filter(t => t.severity === 'medium').length;

  console.log('[Prompt Injection Detector] Threat levels:', { criticalCount, highCount, mediumCount });

  let severity, title, message, requireInteraction;

  if (criticalCount > 0 || highCount >= 3) {
    severity = 'CRITICAL';
    title = '🚨 CRITICAL THREAT DETECTED';
    message = `CRITICAL: Prompt Injection Detected on ${domain}! Access has been blocked.`;
    requireInteraction = true;
  } else if (highCount > 0 || mediumCount >= 3) {
    severity = 'WARNING';
    title = '⚠️ WARNING: Suspicious Content Found';
    message = `Detected ${threatCount} suspicious pattern(s) on ${domain}. Review recommended.`;
    requireInteraction = true;
  } else if (mediumCount > 0) {
    severity = 'INFO';
    title = 'ℹ️ Low-risk Patterns Detected';
    message = `${threatCount} minor pattern(s) found on ${domain}. Likely false positive.`;
    requireInteraction = false;
  } else {
    severity = 'INFO';
    title = 'ℹ️ Patterns Detected';
    message = `${threatCount} pattern(s) found on ${domain}.`;
    requireInteraction = false;
  }

  console.log('[Prompt Injection Detector] Creating notification with severity:', severity);

  const notificationId = `threat-${severity}-${tabId}-${Date.now()}`;

  // Determine button text based on severity
  const secondButtonText = severity === 'CRITICAL' ? 'Trust Site' : 'Dismiss';

  const notificationOptions = {
    type: 'basic',
    // iconUrl will be added by createNotificationSafe with proper fallbacks
    title: title,
    message: message,
    priority: 2,
    silent: false,
    requireInteraction: requireInteraction,
    buttons: [
      { title: 'View Details' },
      { title: secondButtonText }
    ]
  };

  console.log('[Prompt Injection Detector] Notification options:', notificationOptions);

  try {
    const createdId = await createNotificationSafe(notificationOptions);

    if (!createdId) {
      throw new Error('Notification creation failed (returned null)');
    }

    console.log('[Prompt Injection Detector] Notification created successfully:', createdId);

    // Store notification data for handling clicks
    notificationData.set(createdId, { tabId, domain, url, severity, threats });

    // Auto-dismiss INFO notifications after 8 seconds
    if (severity === 'INFO') {
      setTimeout(() => {
        chrome.notifications.clear(createdId);
        notificationData.delete(createdId);
      }, 8000);
    }
  } catch (err) {
    console.warn('[Prompt Injection Detector] Notification failed (harmless - fallback active):', err.message);
    // Fallback: send in-page alert to tab
    try {
      if (tabId) {
        chrome.tabs.sendMessage(tabId, {
          action: 'showInPageNotification',
          data: {
            title: title,
            message: message,
            severity: severity,
            threats: threats
          }
        }).catch(() => {
          chrome.action.setBadgeText({ tabId, text: String(threatCount) });
        });
      }
    } catch (sendErr) {
      console.error('[Prompt Injection Detector] Error sending in-page fallback message:', sendErr);
    }
  }
}

// Store notification data for click handling
const notificationData = new Map();

// Handle notification button clicks
chrome.notifications.onButtonClicked.addListener(async (notificationId, buttonIndex) => {
  const data = notificationData.get(notificationId);

  if (buttonIndex === 0) {
    // View Details - Focus the tab and open popup
    if (data?.tabId) {
      try {
        await chrome.tabs.update(data.tabId, { active: true });
        const tab = await chrome.tabs.get(data.tabId);
        if (tab.windowId) {
          await chrome.windows.update(tab.windowId, { focused: true });
        }
      } catch (e) {
        console.log('[Prompt Injection Detector] Tab no longer exists');
      }
    }
    try {
      chrome.action.openPopup();
    } catch (e) {
      console.warn('[Prompt Injection Detector] Could not open popup:', e.message);
    }
  } else if (buttonIndex === 1) {
    // Trust Site (for CRITICAL) or Dismiss (for others)
    if (data?.severity === 'CRITICAL' && data?.domain) {
      // Add domain to whitelist
      const result = await chrome.storage.sync.get('whitelist');
      const whitelist = result.whitelist || [];
      if (!whitelist.includes(data.domain)) {
        whitelist.push(data.domain);
        await chrome.storage.sync.set({ whitelist });
        console.log(`[Prompt Injection Detector] Added ${data.domain} to whitelist`);
      }
    }
  }

  chrome.notifications.clear(notificationId);
  notificationData.delete(notificationId);
});

// Handle notification click (not button)
chrome.notifications.onClicked.addListener(async (notificationId) => {
  const data = notificationData.get(notificationId);

  if (data?.tabId) {
    try {
      await chrome.tabs.update(data.tabId, { active: true });
      const tab = await chrome.tabs.get(data.tabId);
      if (tab.windowId) {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
    } catch (e) {
      console.log('[Prompt Injection Detector] Tab no longer exists');
    }
  }

  try {
    chrome.action.openPopup();
  } catch (e) {
    console.warn('[Prompt Injection Detector] Could not open popup:', e.message);
  }
  chrome.notifications.clear(notificationId);
  notificationData.delete(notificationId);
});

// Handle notification closed
chrome.notifications.onClosed.addListener((notificationId) => {
  notificationData.delete(notificationId);
});

// Clean up when tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  state.tabData.delete(tabId);
});

// Handle tab updates (navigation)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading') {
    // Reset tab data when navigating
    state.tabData.delete(tabId);
    chrome.action.setBadgeText({ tabId, text: '' });
  }
});

// Load saved stats on startup
chrome.storage.local.get('stats').then(result => {
  if (result.stats) {
    state.globalStats = result.stats;
  }
});

console.log('[Prompt Injection Detector] Background service worker started');

// Diagnostic checks to help debug notification failures
async function runDiagnostics() {
  console.log('[PID] Running diagnostics...');

  // Manifest info
  try {
    const manifest = chrome.runtime.getManifest();
    console.log('[PID] Manifest permissions:', manifest.permissions);
    console.log('[PID] Manifest background:', manifest.background);
    console.log('[PID] Extension ID:', chrome.runtime.id);
  } catch (e) {
    console.warn('[PID] Could not get manifest info:', e);
  }

  // Permissions
  try {
    const hasNotif = await chrome.permissions.contains({ permissions: ['notifications'] });
    console.log('[PID] chrome.permissions.contains(notifications):', hasNotif);
  } catch (e) {
    console.warn('[PID] Error checking permissions:', e);
  }

  // Notification API availability & permission
  try {
    console.log('[PID] Notification permission (window):', typeof Notification !== 'undefined' ? Notification.permission : 'undefined');
  } catch (e) {
    console.warn('[PID] Error checking Notification.permission:', e);
  }

  // Note: Diagnostic notification test removed to avoid icon loading issues
  // The notification system is tested when actual threats are detected
  console.log('[PID] Diagnostics completed.');
}

runDiagnostics();

