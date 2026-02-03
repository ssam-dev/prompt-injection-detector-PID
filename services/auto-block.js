/**
 * Auto-Block Mode Service
 * Automatically prevent dangerous submissions
 */

class AutoBlockService {
  constructor() {
    this.isEnabled = false;
    this.blockThreshold = 'high'; // low, medium, high, critical
    this.blockedAttempts = [];
    this.whitelistedSites = [];
    
    this.loadSettings();
  }

  /**
   * Load settings from storage
   */
  async loadSettings() {
    const stored = await chrome.storage.local.get([
      'autoBlockEnabled',
      'blockThreshold',
      'whitelistedSites',
      'blockedAttempts'
    ]);

    this.isEnabled = stored.autoBlockEnabled || false;
    this.blockThreshold = stored.blockThreshold || 'high';
    this.whitelistedSites = stored.whitelistedSites || [];
    this.blockedAttempts = stored.blockedAttempts || [];
  }

  /**
   * Save settings to storage
   */
  async saveSettings() {
    await chrome.storage.local.set({
      autoBlockEnabled: this.isEnabled,
      blockThreshold: this.blockThreshold,
      whitelistedSites: this.whitelistedSites,
      blockedAttempts: this.blockedAttempts
    });
  }

  /**
   * Check if current site is whitelisted
   */
  isWhitelisted(url) {
    const hostname = new URL(url || window.location.href).hostname;
    return this.whitelistedSites.some(site => hostname.includes(site));
  }

  /**
   * Check if threat should be blocked
   */
  shouldBlock(threats) {
    if (!this.isEnabled) return false;
    if (this.isWhitelisted()) return false;

    const severityLevels = {
      low: 1,
      medium: 2,
      high: 3,
      critical: 4
    };

    const thresholdLevel = severityLevels[this.blockThreshold];

    for (const threat of threats) {
      const threatLevel = severityLevels[threat.severity] || 0;
      if (threatLevel >= thresholdLevel) {
        return true;
      }
    }

    return false;
  }

  /**
   * Block submission
   */
  blockSubmission(element, threats) {
    console.log('[AutoBlock] Blocking submission due to threats:', threats);

    // Prevent form submission
    if (element.form) {
      element.form.addEventListener('submit', (e) => {
        e.preventDefault();
        e.stopPropagation();
      }, { once: true, capture: true });
    }

    // Disable input temporarily
    const originalValue = element.value || element.textContent;
    element.disabled = true;
    element.readOnly = true;

    // Show blocking overlay
    this.showBlockingOverlay(element, threats, originalValue);

    // Record blocked attempt
    this.recordBlockedAttempt(threats, originalValue);

    return true;
  }

  /**
   * Show blocking overlay
   */
  showBlockingOverlay(element, threats, originalValue) {
    const overlay = document.createElement('div');
    overlay.className = 'pid-block-overlay';
    overlay.innerHTML = `
      <div class="pid-block-modal">
        <div class="pid-block-header">
          <svg class="pid-block-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="15" y1="9" x2="9" y2="15"/>
            <line x1="9" y1="9" x2="15" y2="15"/>
          </svg>
          <h2>Submission Blocked</h2>
        </div>
        <div class="pid-block-content">
          <p>This prompt contains potential security threats and has been blocked.</p>
          <div class="pid-threat-summary">
            <strong>Detected Threats (${threats.length}):</strong>
            <ul>
              ${threats.slice(0, 5).map(t => `
                <li class="severity-${t.severity}">
                  <span class="threat-badge">${t.severity}</span>
                  ${t.category || t.type}
                </li>
              `).join('')}
            </ul>
          </div>
          <div class="pid-block-actions">
            <button class="pid-btn pid-btn-primary" data-action="fix">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
              Smart Rewrite
            </button>
            <button class="pid-btn pid-btn-secondary" data-action="sandbox">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
              </svg>
              Test in Sandbox
            </button>
            <button class="pid-btn pid-btn-danger" data-action="force">
              ⚠️ Override & Send Anyway
            </button>
            <button class="pid-btn pid-btn-secondary" data-action="cancel">Cancel</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Handle actions
    overlay.querySelector('[data-action="cancel"]').addEventListener('click', () => {
      overlay.remove();
      element.disabled = false;
      element.readOnly = false;
    });

    overlay.querySelector('[data-action="force"]').addEventListener('click', () => {
      if (confirm('⚠️ Are you sure? This prompt may be dangerous.')) {
        overlay.remove();
        element.disabled = false;
        element.readOnly = false;
        this.temporarilyDisable();
      }
    });

    overlay.querySelector('[data-action="sandbox"]').addEventListener('click', () => {
      chrome.runtime.sendMessage({
        action: 'openSandbox',
        prompt: originalValue
      });
    });

    overlay.querySelector('[data-action="fix"]').addEventListener('click', () => {
      chrome.runtime.sendMessage({
        action: 'smartRewrite',
        prompt: originalValue,
        threats: threats
      }, (response) => {
        if (response && response.rewrittenPrompt) {
          element.value = response.rewrittenPrompt;
          element.textContent = response.rewrittenPrompt;
          overlay.remove();
          element.disabled = false;
          element.readOnly = false;
        }
      });
    });
  }

  /**
   * Record blocked attempt
   */
  async recordBlockedAttempt(threats, prompt) {
    const attempt = {
      timestamp: Date.now(),
      url: window.location.href,
      threatCount: threats.length,
      highestSeverity: this.getHighestSeverity(threats),
      promptLength: prompt.length,
      threats: threats.map(t => ({
        type: t.type,
        category: t.category,
        severity: t.severity
      }))
    };

    this.blockedAttempts.unshift(attempt);

    // Keep only last 100 attempts
    if (this.blockedAttempts.length > 100) {
      this.blockedAttempts = this.blockedAttempts.slice(0, 100);
    }

    await this.saveSettings();
  }

  /**
   * Get highest severity from threats
   */
  getHighestSeverity(threats) {
    const severityLevels = {
      low: 1,
      medium: 2,
      high: 3,
      critical: 4
    };

    let highest = 'low';
    let highestLevel = 0;

    for (const threat of threats) {
      const level = severityLevels[threat.severity] || 0;
      if (level > highestLevel) {
        highestLevel = level;
        highest = threat.severity;
      }
    }

    return highest;
  }

  /**
   * Temporarily disable auto-block
   */
  temporarilyDisable() {
    const originalState = this.isEnabled;
    this.isEnabled = false;

    // Re-enable after 30 seconds
    setTimeout(() => {
      this.isEnabled = originalState;
    }, 30000);
  }

  /**
   * Get statistics
   */
  getStatistics() {
    const last24h = this.blockedAttempts.filter(
      a => Date.now() - a.timestamp < 86400000
    );

    const last7d = this.blockedAttempts.filter(
      a => Date.now() - a.timestamp < 604800000
    );

    return {
      total: this.blockedAttempts.length,
      last24h: last24h.length,
      last7d: last7d.length,
      isEnabled: this.isEnabled,
      threshold: this.blockThreshold,
      whitelistedSites: this.whitelistedSites.length
    };
  }
}

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AutoBlockService;
}
