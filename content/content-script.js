/**
 * Prompt Injection Detector - Content Script
 * Runs on every page to scan for threats
 */

(function () {
  'use strict';

  // Load blocking styles
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.type = 'text/css';
  style.href = chrome.runtime.getURL('content/blocking.css');
  (document.head || document.documentElement).appendChild(style);

  // State management
  const state = {
    isScanning: false,
    scanResults: [],
    totalThreats: 0,
    scanCount: 0,
    lastScanTime: null,
    highlightedElements: [],
    mutationObserver: null,
    debounceTimer: null,
    isEnabled: true,
    settings: {
      enableRealTimeScanning: true,
      highlightThreats: true,
      scanDelay: 500
    },
    whitelist: []
  };

  // Common safe domains that should use reduced sensitivity
  const REDUCED_SENSITIVITY_DOMAINS = [
    'google.com', 'google.co.in', 'google.co.uk',
    'bing.com', 'duckduckgo.com', 'yahoo.com',
    'youtube.com', 'facebook.com', 'twitter.com', 'x.com',
    'github.com', 'stackoverflow.com', 'reddit.com',
    'amazon.com', 'amazon.in', 'wikipedia.org',
    // Streaming services (high false positive risk)
    'primevideo.com', 'netflix.com', 'hulu.com', 'disneyplus.com',
    'max.com', 'hbomax.com', 'spotify.com', 'apple.com',
    // Social and professional
    'instagram.com', 'linkedin.com', 'medium.com',
    'news.ycombinator.com', 'microsoft.com',
    // Reference and educational sites
    'merriam-webster.com', 'dictionary.com', 'britannica.com'
  ];

  // Check if current domain should use reduced sensitivity
  function shouldReduceSensitivity() {
    const hostname = window.location.hostname;
    return REDUCED_SENSITIVITY_DOMAINS.some(domain =>
      hostname === domain || hostname.endsWith('.' + domain)
    );
  }

  /**
   * Initialize the content script
   */
  async function initialize() {
    try {
      // Check if detector is available
      if (typeof window.detector === 'undefined') {
        console.error('[Prompt Injection Detector] Detector not loaded! Check if detector.js loaded before content-script.js');
        return;
      }

      // Load settings from storage
      await loadSettings();

      // Listen for storage changes to update state in real-time
      chrome.storage.onChanged.addListener(handleStorageChange);

      if (!state.isEnabled) {
        console.log('[Prompt Injection Detector] Extension disabled for this site');
        return;
      }

      // Initial scan
      performFullScan();

      // Set up MutationObserver for real-time scanning
      if (state.settings.enableRealTimeScanning) {
        setupMutationObserver();
      }

      // Listen for messages from popup/background
      chrome.runtime.onMessage.addListener(handleMessage);

      console.log('[Prompt Injection Detector] Initialized successfully');
    } catch (error) {
      console.error('[Prompt Injection Detector] Error during initialization:', error);
    }
  }

  /**
   * Handle storage changes
   */
  function handleStorageChange(changes, namespace) {
    if (namespace === 'sync') {
      if (changes.settings) {
        state.settings = { ...state.settings, ...changes.settings.newValue };
        // Handle real-time scanning toggle
        if (changes.settings.newValue.enableRealTimeScanning && !state.mutationObserver) {
          setupMutationObserver();
        } else if (changes.settings.newValue.enableRealTimeScanning === false && state.mutationObserver) {
          if (state.mutationObserver) {
            state.mutationObserver.disconnect();
            state.mutationObserver = null;
          }
        }

        // Handle highlight toggle
        if (changes.settings.newValue.highlightThreats === false) {
          clearHighlights();
        }
      }

      if (changes.whitelist) {
        state.whitelist = changes.whitelist.newValue || [];
        const currentDomain = window.location.hostname;

        // If added to whitelist, disable immediately
        if (state.whitelist.includes(currentDomain)) {
          state.isEnabled = false;
          // Clean up visual artifacts if disabled
          clearHighlights();
          if (state.mutationObserver) {
            state.mutationObserver.disconnect();
            state.mutationObserver = null;
          }
        } else {
          // If removed from whitelist, enable and scan
          if (!state.isEnabled) {
            state.isEnabled = true;
            if (state.settings.enableRealTimeScanning) setupMutationObserver();
            performFullScan(); // Immediate re-scan
          }
        }
      }

      if (changes.enabled) {
        state.isEnabled = changes.enabled.newValue !== false;
        if (!state.isEnabled) {
          clearHighlights();
          if (state.mutationObserver) {
            state.mutationObserver.disconnect();
            state.mutationObserver = null;
          }
        } else {
          performFullScan();
          if (state.settings.enableRealTimeScanning) setupMutationObserver();
        }
      }
      return;
    }

    if (namespace === 'local' && changes.communityPatterns && window.detector?.setCommunityPatterns) {
      window.detector.setCommunityPatterns(changes.communityPatterns.newValue || {});
    }
  }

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
        'communityPatterns'
      ]);

      // Populate state
      state.whitelist = result.whitelist || [];
      if (result.settings) {
        state.settings = { ...state.settings, ...result.settings };
      }

      if (localResult.communityPatterns && window.detector?.setCommunityPatterns) {
        window.detector.setCommunityPatterns(localResult.communityPatterns);
      }

      // Check global enabled state
      state.isEnabled = result.enabled !== false;

      // Check whitelist state
      const currentDomain = window.location.hostname;
      if (state.whitelist.includes(currentDomain)) {
        state.isEnabled = false;
      }
    } catch (error) {
      console.error('[Prompt Injection Detector] Error loading settings:', error);
    }
  }

  /**
   * Perform a full page scan
   */
  function performFullScan() {
    if (state.isScanning) return;

    state.isScanning = true;
    state.scanCount++;
    state.lastScanTime = new Date().toISOString();

    // Reset detector
    window.detector.reset();
    clearHighlights();

    const startTime = performance.now();
    const threats = [];
    const reducedSensitivity = shouldReduceSensitivity();

    // Use a Set to store unique elements to scan (deduplication)
    const elementsToScan = new Set();

    // Scan text nodes to find content efficiently
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (node) {
          // Check parent tag to skip scripts/styles
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;

          const tagName = parent.tagName.toLowerCase();
          if (['script', 'style', 'meta', 'link', 'noscript', 'svg', 'path', 'img', 'video', 'audio', 'canvas', 'iframe'].includes(tagName)) {
            return NodeFilter.FILTER_REJECT;
          }

          // Skip whitespace-only or very short text nodes
          if (!node.textContent || node.textContent.trim().length < 10) {
            return NodeFilter.FILTER_SKIP;
          }

          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement) {
        elementsToScan.add(node.parentElement);
      }
    }

    // Process unique elements
    for (const element of elementsToScan) {
      const result = window.detector.detectPromptInjection(element);
      if (result && result.isSuspicious) {
        // On reduced sensitivity domains, only show critical threats to avoid false positives on search snippets
        if (reducedSensitivity && result.severity !== 'critical') {
          continue;
        }
        // Skip hidden text detection on major sites (they use it legitimately)
        if (reducedSensitivity && result.threats.every(t => t.type === 'hidden_text')) {
          continue;
        }

        const threatData = {
          ...result,
          element: getElementInfo(element),
          timestamp: new Date().toISOString()
        };

        threats.push(threatData);

        if (state.settings.highlightThreats) {
          highlightElement(element, result.severity);
        }

        // IMMEDIATE BLOCKING ACTION
        // If critical threat found and not whitelisted, block immediately without waiting for full scan
        if (result.severity === 'critical') {
          const hostname = window.location.hostname;
          if (!state.whitelist.includes(hostname)) {
            console.warn('[Prompt Injection Detector] Critical threat detected! Blocking immediately.');
            
            // Notify background immediately before blocking
            notifyBackground({
              action: 'scanComplete',
              data: {
                url: window.location.href,
                threatCount: 1,
                threats: [{
                  type: threatData.type,
                  severity: threatData.severity,
                  reason: threatData.reason || threatData.threats?.[0]?.reason,
                  category: threatData.category || threatData.threats?.[0]?.category
                }],
                scanTime: 0,
                timestamp: new Date().toISOString()
              }
            });
            
            blockAccess([threatData]);
            // Break to save resources since access is blocked
            break;
          }
        }
      }
    }

    // Only scan HTML comments on non-reduced sensitivity sites
    if (!reducedSensitivity) {
      const commentThreats = window.detector.scanHtmlComments(document.documentElement.outerHTML);
      if (commentThreats.length > 0) {
        threats.push(...commentThreats.map(threat => ({
          ...threat,
          element: { type: 'comment', location: 'document' },
          timestamp: new Date().toISOString()
        })));
      }
    }

    const endTime = performance.now();

    state.scanResults = threats;
    state.totalThreats = threats.length;
    state.isScanning = false;

    // Check for critical threats to block (aligned with notification logic)
    const criticalCount = threats.filter(t => t.severity === 'critical').length;
    const highCount = threats.filter(t => t.severity === 'high').length;
    
    // Block access if:
    // 1. Any critical threats found, OR
    // 2. 10 or more high-severity threats (increased threshold to reduce false positives)
    const shouldBlock = criticalCount > 0 || highCount >= 10;

    if (shouldBlock) {
      // Synchronous check against cached whitelist state
      // This prevents "flash of unblocked content" by avoiding async storage calls
      const hostname = window.location.hostname;
      if (!state.whitelist.includes(hostname)) {
        console.warn(
          `[Prompt Injection Detector] BLOCKING ACCESS to ${hostname}: ` +
          `Critical threats: ${criticalCount}, High threats: ${highCount} (${threats.length} total)`
        );
        blockAccess(threats);
      } else {
        console.log(
          `[Prompt Injection Detector] Would block ${hostname} but it's whitelisted: ` +
          `Critical: ${criticalCount}, High: ${highCount}`
        );
      }
    }

    notifyBackground({
      action: 'scanComplete',
      data: {
        url: window.location.href,
        threatCount: threats.length,
        blocked: shouldBlock,
        threats: threats.map(t => ({
          type: t.type,
          severity: t.severity,
          reason: t.reason || t.threats?.[0]?.reason,
          category: t.category || t.threats?.[0]?.category,
          pattern: t.pattern,
          source: t.source
        })),
        scanTime: Math.round(endTime - startTime),
        timestamp: state.lastScanTime
      }
    });

    // Log scan results with severity breakdown
    const severityCounts = {
      critical: threats.filter(t => t.severity === 'critical').length,
      high: threats.filter(t => t.severity === 'high').length,
      medium: threats.filter(t => t.severity === 'medium').length,
      low: threats.filter(t => t.severity === 'low').length
    };
    
    console.log(
      `[Prompt Injection Detector] Scan complete. Found ${threats.length} threats in ${Math.round(endTime - startTime)}ms ` +
      `(Critical: ${severityCounts.critical}, High: ${severityCounts.high}, Medium: ${severityCounts.medium}, Low: ${severityCounts.low})`
    );
  }

  /**
   * Set up MutationObserver for dynamic content
   */
  function setupMutationObserver() {
    state.mutationObserver = new MutationObserver((mutations) => {
      // Debounce to avoid excessive scanning
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        handleMutations(mutations);
      }, state.settings.scanDelay);
    });

    state.mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style', 'class']
    });
  }

  /**
   * Handle DOM mutations
   */
  function handleMutations(mutations) {
    const newElements = new Set();

    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            newElements.add(node);
            // Also scan child elements
            const children = node.querySelectorAll('*');
            children.forEach(child => newElements.add(child));
          }
        }
      } else if (mutation.type === 'characterData' || mutation.type === 'attributes') {
        if (mutation.target.nodeType === Node.ELEMENT_NODE) {
          newElements.add(mutation.target);
        } else if (mutation.target.parentElement) {
          newElements.add(mutation.target.parentElement);
        }
      }
    }

    // Scan new elements
    if (newElements.size > 0) {
      scanElements(Array.from(newElements));
    }
  }

  /**
   * Scan specific elements
   */
  function scanElements(elements) {
    const threats = [];

    for (const element of elements) {
      const result = window.detector.detectPromptInjection(element);
      if (result && result.isSuspicious) {
        threats.push({
          ...result,
          element: getElementInfo(element),
          timestamp: new Date().toISOString()
        });

        if (state.settings.highlightThreats) {
          highlightElement(element, result.severity);
        }
      }
    }

    if (threats.length > 0) {
      state.scanResults.push(...threats);
      state.totalThreats += threats.length;

      notifyBackground({
        action: 'newThreats',
        data: {
          url: window.location.href,
          newThreats: threats.length,
          totalThreats: state.totalThreats
        }
      });
    }
  }

  /**
   * Highlight a suspicious element on the page
   */
  function highlightElement(element, severity) {
    if (!element || element.dataset.pidHighlighted) return;

    const colors = {
      critical: 'rgba(220, 38, 38, 0.3)',
      high: 'rgba(234, 88, 12, 0.3)',
      medium: 'rgba(234, 179, 8, 0.3)',
      low: 'rgba(59, 130, 246, 0.3)'
    };

    const borderColors = {
      critical: '#dc2626',
      high: '#ea580c',
      medium: '#eab308',
      low: '#3b82f6'
    };

    // Create overlay
    const overlay = document.createElement('div');
    overlay.className = 'pid-threat-overlay';
    overlay.dataset.severity = severity;

    const rect = element.getBoundingClientRect();
    overlay.style.cssText = `
      position: absolute;
      top: ${rect.top + window.scrollY}px;
      left: ${rect.left + window.scrollX}px;
      width: ${rect.width}px;
      height: ${rect.height}px;
      background-color: ${colors[severity] || colors.low};
      border: 2px solid ${borderColors[severity] || borderColors.low};
      pointer-events: none;
      z-index: 999999;
      box-sizing: border-box;
    `;

    // Add warning badge
    const badge = document.createElement('span');
    badge.className = 'pid-threat-badge';
    badge.textContent = severity.toUpperCase();
    badge.style.cssText = `
      position: absolute;
      top: -10px;
      left: 0;
      background-color: ${borderColors[severity] || borderColors.low};
      color: white;
      padding: 2px 6px;
      font-size: 10px;
      font-weight: bold;
      border-radius: 3px;
      font-family: Arial, sans-serif;
    `;
    overlay.appendChild(badge);

    document.body.appendChild(overlay);
    element.dataset.pidHighlighted = 'true';
    state.highlightedElements.push({ element, overlay });
  }

  /**
   * Clear all highlights
   */
  function clearHighlights() {
    for (const { element, overlay } of state.highlightedElements) {
      if (overlay && overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      if (element) {
        delete element.dataset.pidHighlighted;
      }
    }
    state.highlightedElements = [];

    // Also remove any orphaned overlays
    document.querySelectorAll('.pid-threat-overlay').forEach(el => el.remove());
  }

  /**
   * Get element information for reporting
   */
  function getElementInfo(element) {
    if (!element) return null;

    return {
      tagName: element.tagName,
      id: element.id || null,
      className: element.className || null,
      textContent: element.textContent?.substring(0, 100) || null,
      xpath: getXPath(element)
    };
  }

  /**
   * Get XPath for an element
   */
  function getXPath(element) {
    if (!element) return '';

    if (element.id) {
      return `//*[@id="${element.id}"]`;
    }

    const parts = [];
    let current = element;

    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let index = 1;
      let sibling = current.previousElementSibling;

      while (sibling) {
        if (sibling.tagName === current.tagName) index++;
        sibling = sibling.previousElementSibling;
      }

      const tagName = current.tagName.toLowerCase();
      parts.unshift(`${tagName}[${index}]`);
      current = current.parentElement;
    }

    return '/' + parts.join('/');
  }

  /**
   * Handle messages from popup/background
   */
  function handleMessage(message, sender, sendResponse) {
    switch (message.action) {
      case 'getStatus':
        sendResponse({
          isScanning: state.isScanning,
          threatCount: state.totalThreats,
          scanCount: state.scanCount,
          lastScanTime: state.lastScanTime,
          threats: state.scanResults.map(t => ({
            type: t.type,
            severity: t.severity,
            reason: t.reason || t.threats?.[0]?.reason,
            category: t.category || t.threats?.[0]?.category,
            element: t.element
          })),
          url: window.location.href
        });
        break;

      case 'rescan':
        performFullScan();
        sendResponse({ success: true });
        break;

      case 'toggleHighlights':
        state.settings.highlightThreats = message.enabled;
        if (!message.enabled) {
          clearHighlights();
        } else {
          // Re-highlight existing threats
          for (const result of state.scanResults) {
            if (result.element?.tagName) {
              // Try to find the element again
              const elements = document.getElementsByTagName(result.element.tagName);
              for (const el of elements) {
                if (el.textContent?.includes(result.element.textContent?.substring(0, 50))) {
                  highlightElement(el, result.severity);
                  break;
                }
              }
            }
          }
        }
        sendResponse({ success: true });
        break;

      case 'updateSettings':
        state.settings = { ...state.settings, ...message.settings };
        if (message.settings.enableRealTimeScanning && !state.mutationObserver) {
          setupMutationObserver();
        } else if (!message.settings.enableRealTimeScanning && state.mutationObserver) {
          state.mutationObserver.disconnect();
          state.mutationObserver = null;
        }
        sendResponse({ success: true });
        break;

      case 'showInPageNotification':
        showInPageNotification(message.data);
        sendResponse({ success: true });
        break;

      case 'showPageNotification':
        showPageNotification(message.data).then(() => sendResponse({ success: true })).catch(() => sendResponse({ success: false }));
        break;
      default:
        sendResponse({ error: 'Unknown action' });
    }

    return true; // Keep message channel open for async response
  }

  /**
   * Show an in-page notification banner when background notifications fail
   */
  function showInPageNotification(data) {
    try {
      // Avoid duplicate banners
      if (document.querySelector('.pid-inpage-notification')) return;

      const container = document.createElement('div');
      container.className = 'pid-inpage-notification';
      container.style.cssText = `
        position: fixed;
        right: 16px;
        top: 16px;
        z-index: 9999999;
        background: rgba(0,0,0,0.85);
        color: white;
        padding: 12px 16px;
        border-radius: 8px;
        max-width: 320px;
        font-family: Arial, sans-serif;
        box-shadow: 0 6px 18px rgba(0,0,0,0.2);
      `;

      const title = document.createElement('div');
      title.style.fontWeight = '700';
      title.style.marginBottom = '6px';
      title.textContent = data.title || 'Alert';

      const msg = document.createElement('div');
      msg.style.fontSize = '13px';
      msg.style.marginBottom = '8px';
      msg.textContent = data.message || '';

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.gap = '8px';

      const viewBtn = document.createElement('button');
      viewBtn.textContent = 'View Details';
      viewBtn.style.cssText = 'background:#2563eb;color:#fff;border:none;padding:8px 10px;border-radius:6px;cursor:pointer;font-weight:600;';

      const trustBtn = document.createElement('button');
      trustBtn.textContent = 'Trust Site';
      trustBtn.style.cssText = 'background:#10b981;color:#fff;border:none;padding:8px 10px;border-radius:6px;cursor:pointer;font-weight:600;';

      const dismissBtn = document.createElement('button');
      dismissBtn.textContent = 'Dismiss';
      dismissBtn.style.cssText = 'background:transparent;border:1px solid rgba(255,255,255,0.2);color:#fff;padding:8px 10px;border-radius:6px;cursor:pointer;';

      btnRow.appendChild(viewBtn);
      btnRow.appendChild(trustBtn);
      btnRow.appendChild(dismissBtn);

      container.appendChild(title);
      container.appendChild(msg);
      container.appendChild(btnRow);

      document.body.appendChild(container);

      // Auto-dismiss if not requireInteraction
      const autoDismiss = data.requireInteraction ? null : setTimeout(() => {
        container.remove();
      }, 8000);

      viewBtn.addEventListener('click', () => {
        // Ask background to open popup
        chrome.runtime.sendMessage({ action: 'inpageAction', type: 'viewDetails' });
        container.remove();
        if (autoDismiss) clearTimeout(autoDismiss);
      });

      trustBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: 'inpageAction', type: 'trustSite', domain: window.location.hostname });
        container.remove();
        if (autoDismiss) clearTimeout(autoDismiss);
      });

      dismissBtn.addEventListener('click', () => {
        container.remove();
        if (autoDismiss) clearTimeout(autoDismiss);
      });
    } catch (error) {
      console.error('[Prompt Injection Detector] Error showing in-page notification:', error);
    }
  }

  /**
   * Show a system notification via the Page Notification API as a fallback
   */
  async function showPageNotification(data) {
    try {
      if (typeof Notification === 'undefined') {
        console.warn('[Prompt Injection Detector] Page Notification API is not available');
        return;
      }

      let permission = Notification.permission;
      if (permission !== 'granted') {
        permission = await Notification.requestPermission();
      }

      if (permission === 'granted') {
        const options = {
          body: data.message || '',
          icon: data.icon || ''
        };
        const n = new Notification(data.title || 'Notification', options);
        n.onclick = () => {
          // Signal background to open details
          chrome.runtime.sendMessage({ action: 'inpageAction', type: 'viewDetails' });
        };
        return true;
      } else {
        console.warn('[Prompt Injection Detector] Page notification permission not granted:', permission);
        return false;
      }
    } catch (e) {
      console.error('[Prompt Injection Detector] Error showing page notification:', e);
      return false;
    }
  }

  /**
   * Notify background script
   */
  function notifyBackground(message) {
    try {
      chrome.runtime.sendMessage(message).catch(() => {
        // Background script might not be ready
      });
    } catch (error) {
      // Extension context might be invalidated
    }
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }

  // Handle page visibility changes
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.isEnabled) {
      // Rescan when page becomes visible after being hidden
      setTimeout(performFullScan, 1000);
    }
  });

  /**
   * Block access to the page for critical threats
   */
  function blockAccess(threats) {
    // Check if already blocked
    if (document.getElementById('pid-block-overlay')) return;

    // Create overlay
    const overlay = document.createElement('div');
    overlay.id = 'pid-block-overlay';

    const threatCount = threats.length;
    const mainThreat = threats.find(t => t.severity === 'critical') || threats[0];

    overlay.innerHTML = `
      <svg id="pid-block-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        <line x1="12" y1="8" x2="12" y2="12"/>
        <line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
      <h1 id="pid-block-title">Access Blocked</h1>
      <p id="pid-block-message">
        The Prompt Injection Detector has identified <strong>${threatCount} potential security threat(s)</strong> on this page. 
        <br><br>
        Reason: <span style="color: #ef4444;">${escapeHtml(mainThreat.reason)}</span>
      </p>
      <div id="pid-block-actions">
        <button id="pid-btn-back" class="pid-btn">Go Back (Recommended)</button>
        <button id="pid-btn-proceed" class="pid-btn">Proceed Anyway (Unsafe)</button>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden'; // Prevent scrolling

    // Event listeners
    document.getElementById('pid-btn-back').addEventListener('click', () => {
      window.history.back();
    });

    document.getElementById('pid-btn-proceed').addEventListener('click', () => {
      // Whitelist for this session (or permanently if configured)
      chrome.runtime.sendMessage({
        action: 'trustSite',
        domain: window.location.hostname
      });

      // Remove overlay
      overlay.remove();
      document.body.style.overflow = '';
    });
  }

  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Expose for debugging (optional)
  window.__promptInjectionDetector = {
    getState: () => state,
    rescan: performFullScan,
    clearHighlights,
    getThreats: () => state.scanResults
  };

})();
