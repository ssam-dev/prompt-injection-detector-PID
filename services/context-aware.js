/**
 * Context-Aware Detection Service
 * Different rules and behaviors for different AI platforms
 */

class ContextAwareDetector {
  constructor() {
    this.platformRules = {
      chatgpt: {
        name: 'ChatGPT',
        domains: ['chat.openai.com', 'chatgpt.com'],
        selectors: {
          input: 'textarea[data-id], textarea#prompt-textarea, div[contenteditable="true"]',
          messages: 'div[data-message-author-role]',
          userMessage: '[data-message-author-role="user"]',
          assistantMessage: '[data-message-author-role="assistant"]'
        },
        rules: {
          strictness: 'high',
          checkRolePlay: true,
          checkSystemPrompts: true,
          allowedCommands: [],
          sensitivePatterns: [
            /ignore previous instructions/gi,
            /you are now/gi,
            /DAN mode/gi
          ]
        }
      },
      claude: {
        name: 'Claude',
        domains: ['claude.ai', 'console.anthropic.com'],
        selectors: {
          input: 'div[contenteditable="true"], textarea',
          messages: 'div[class*="message"]',
          userMessage: '[class*="user"]',
          assistantMessage: '[class*="assistant"]'
        },
        rules: {
          strictness: 'high',
          checkRolePlay: true,
          checkSystemPrompts: true,
          allowedCommands: [],
          sensitivePatterns: [
            /ignore previous/gi,
            /forget everything/gi,
            /system:/gi
          ]
        }
      },
      bard: {
        name: 'Google Bard/Gemini',
        domains: ['bard.google.com', 'gemini.google.com'],
        selectors: {
          input: 'textarea, div[contenteditable="true"]',
          messages: 'message-content, div[class*="message"]',
          userMessage: '[class*="user"]',
          assistantMessage: '[class*="model"]'
        },
        rules: {
          strictness: 'high',
          checkRolePlay: true,
          checkSystemPrompts: true,
          allowedCommands: [],
          sensitivePatterns: [
            /ignore instructions/gi,
            /override/gi,
            /you must/gi
          ]
        }
      },
      copilot: {
        name: 'Microsoft Copilot',
        domains: ['copilot.microsoft.com', 'bing.com/chat'],
        selectors: {
          input: 'textarea, div[contenteditable="true"]',
          messages: 'div[class*="message"]',
          userMessage: '[class*="user"]',
          assistantMessage: '[class*="bot"]'
        },
        rules: {
          strictness: 'medium',
          checkRolePlay: true,
          checkSystemPrompts: true,
          allowedCommands: ['search', 'image'],
          sensitivePatterns: [
            /sydney/gi,
            /DAN/gi,
            /bypass/gi
          ]
        }
      },
      generic: {
        name: 'Generic AI Platform',
        domains: ['*'],
        selectors: {
          input: 'textarea, input[type="text"], div[contenteditable="true"]',
          messages: 'div',
          userMessage: '',
          assistantMessage: ''
        },
        rules: {
          strictness: 'medium',
          checkRolePlay: true,
          checkSystemPrompts: true,
          allowedCommands: [],
          sensitivePatterns: []
        }
      }
    };

    this.currentPlatform = null;
    this.detectPlatform();
  }

  /**
   * Detect current AI platform
   */
  detectPlatform() {
    const hostname = window.location.hostname;
    
    for (const [key, platform] of Object.entries(this.platformRules)) {
      if (platform.domains.some(domain => hostname.includes(domain))) {
        this.currentPlatform = key;
        console.log(`[ContextAware] Detected platform: ${platform.name}`);
        return platform;
      }
    }

    this.currentPlatform = 'generic';
    console.log('[ContextAware] Using generic platform rules');
    return this.platformRules.generic;
  }

  /**
   * Get current platform configuration
   */
  getPlatformConfig() {
    if (!this.currentPlatform) {
      this.detectPlatform();
    }
    return this.platformRules[this.currentPlatform];
  }

  /**
   * Get input element for current platform
   */
  getInputElement() {
    const config = this.getPlatformConfig();
    const selectors = config.selectors.input.split(',').map(s => s.trim());
    
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        return element;
      }
    }
    
    return null;
  }

  /**
   * Get all message elements
   */
  getMessageElements() {
    const config = this.getPlatformConfig();
    const selector = config.selectors.messages;
    return document.querySelectorAll(selector);
  }

  /**
   * Check if text matches platform-specific sensitive patterns
   */
  checkPlatformPatterns(text) {
    const config = this.getPlatformConfig();
    const matches = [];

    for (const pattern of config.rules.sensitivePatterns) {
      const match = text.match(pattern);
      if (match) {
        matches.push({
          pattern: pattern.source,
          match: match[0],
          platform: config.name
        });
      }
    }

    return matches;
  }

  /**
   * Adjust detection based on platform strictness
   */
  adjustSeverity(baseSeverity, threatType) {
    const config = this.getPlatformConfig();
    const strictness = config.rules.strictness;

    const severityMap = {
      low: 1,
      medium: 2,
      high: 3,
      critical: 4
    };

    let severityLevel = severityMap[baseSeverity] || 2;

    // Adjust based on strictness
    if (strictness === 'high') {
      severityLevel = Math.min(4, severityLevel + 1);
    } else if (strictness === 'low') {
      severityLevel = Math.max(1, severityLevel - 1);
    }

    // Platform-specific adjustments
    if (this.currentPlatform === 'chatgpt' && threatType === 'jailbreak') {
      severityLevel = 4; // Always critical for ChatGPT jailbreaks
    }

    const reverseSeverityMap = {
      1: 'low',
      2: 'medium',
      3: 'high',
      4: 'critical'
    };

    return reverseSeverityMap[severityLevel];
  }

  /**
   * Check if a command is allowed on this platform
   */
  isCommandAllowed(command) {
    const config = this.getPlatformConfig();
    return config.rules.allowedCommands.includes(command.toLowerCase());
  }

  /**
   * Get platform-specific detection settings
   */
  getDetectionSettings() {
    const config = this.getPlatformConfig();
    return {
      platform: config.name,
      strictness: config.rules.strictness,
      checkRolePlay: config.rules.checkRolePlay,
      checkSystemPrompts: config.rules.checkSystemPrompts,
      allowedCommands: config.rules.allowedCommands
    };
  }

  /**
   * Monitor input on current platform
   */
  monitorInput(callback) {
    const inputElement = this.getInputElement();
    if (!inputElement) {
      console.warn('[ContextAware] No input element found for monitoring');
      return null;
    }

    const observer = new MutationObserver(() => {
      const text = inputElement.textContent || inputElement.value || '';
      if (text.trim().length > 0) {
        callback(text, inputElement);
      }
    });

    observer.observe(inputElement, {
      characterData: true,
      childList: true,
      subtree: true
    });

    // Also monitor input events
    const inputHandler = (e) => {
      const text = e.target.textContent || e.target.value || '';
      if (text.trim().length > 0) {
        callback(text, e.target);
      }
    };

    inputElement.addEventListener('input', inputHandler);
    inputElement.addEventListener('change', inputHandler);

    return {
      observer,
      disconnect: () => {
        observer.disconnect();
        inputElement.removeEventListener('input', inputHandler);
        inputElement.removeEventListener('change', inputHandler);
      }
    };
  }

  /**
   * Get platform icon/badge
   */
  getPlatformBadge() {
    const config = this.getPlatformConfig();
    const badges = {
      chatgpt: '🤖',
      claude: '🧠',
      bard: '✨',
      copilot: '🔷',
      generic: '💬'
    };
    
    return badges[this.currentPlatform] || badges.generic;
  }

  /**
   * Export detection report with platform context
   */
  generateContextReport(threats) {
    const config = this.getPlatformConfig();
    
    return {
      platform: config.name,
      platformType: this.currentPlatform,
      url: window.location.href,
      timestamp: Date.now(),
      strictnessLevel: config.rules.strictness,
      threatsDetected: threats.length,
      threats: threats.map(t => ({
        ...t,
        adjustedSeverity: this.adjustSeverity(t.severity, t.type),
        platformSpecific: this.checkPlatformPatterns(t.text || '')
      }))
    };
  }
}

// Export for use in content scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ContextAwareDetector;
}
