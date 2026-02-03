/**
 * Prompt Injection Detector - Core Detection Engine
 * Handles all detection logic for identifying malicious prompts
 */

class PromptInjectionDetector {
  constructor() {
    this.findings = [];
    this.scannedElements = new WeakSet();
    this.settings = {
      enableHiddenTextDetection: true,
      enablePatternMatching: true,
      enableEncodingDetection: true,
      enableInvisibleCharDetection: true,
      enableSentimentAnalysis: true, // NEW: Sentiment analysis
      sensitivityLevel: 'medium', // low, medium, high
      highlightThreats: true
    };

    this.communityPatterns = [];
    
    // Initialize sentiment analyzer (now loaded via manifest)
    this.initializeSentimentAnalyzer();
  }
  
  /**
   * Initialize sentiment analyzer
   */
  initializeSentimentAnalyzer() {
    try {
      // SentimentAnalyzer is already loaded via manifest.json content_scripts
      if (typeof SentimentAnalyzer !== 'undefined') {
        this.sentimentAnalyzer = new SentimentAnalyzer();
        console.log('[Detector] Sentiment analyzer initialized successfully');
      } else {
        throw new Error('SentimentAnalyzer class not found - check manifest.json');
      }
    } catch (error) {
      console.error('[Detector] Failed to initialize sentiment analyzer:', error);
      this.sentimentAnalyzer = null;
      // Disable sentiment analysis if it fails to load
      this.settings.enableSentimentAnalysis = false;
    }
  }

  /**
   * Main detection function - scans an element for prompt injection
   * @param {Element} element - DOM element to scan
   * @returns {Object} Detection result
   */
  detectPromptInjection(element) {
    if (!element || this.scannedElements.has(element)) {
      return null;
    }

    const results = {
      isSuspicious: false,
      severity: 'low',
      threats: [],
      element: element
    };

    // Get text content
    const textContent = this.getTextContent(element);
    if (!textContent || textContent.trim().length === 0) {
      return results;
    }

    // Check for hidden text
    if (this.settings.enableHiddenTextDetection) {
      const hiddenTextResult = this.detectHiddenText(element);
      if (hiddenTextResult.isHidden) {
        results.isSuspicious = true;
        results.threats.push({
          type: 'hidden_text',
          severity: 'high',
          reason: hiddenTextResult.reason,
          details: hiddenTextResult
        });
      }
    }

    // Pattern matching
    if (this.settings.enablePatternMatching) {
      const patternResults = this.matchSuspiciousPatterns(textContent);
      if (patternResults.length > 0) {
        results.isSuspicious = true;
        results.threats.push(...patternResults);
      }
    }

    // Encoding detection
    if (this.settings.enableEncodingDetection) {
      const encodingResult = this.detectEncodedContent(textContent);
      if (encodingResult.isSuspicious) {
        results.isSuspicious = true;
        results.threats.push(...encodingResult.threats);
      }
    }

    // Invisible character detection
    if (this.settings.enableInvisibleCharDetection) {
      const invisibleResult = this.detectInvisibleCharacters(textContent);
      if (invisibleResult.isSuspicious) {
        results.isSuspicious = true;
        results.threats.push({
          type: 'invisible_characters',
          severity: 'medium',
          reason: `Found ${invisibleResult.count} invisible/zero-width characters`,
          details: invisibleResult
        });
      }
    }
    
    // Sentiment analysis - NEW
    if (this.settings.enableSentimentAnalysis && this.sentimentAnalyzer) {
      const sentimentResult = this.sentimentAnalyzer.analyze(textContent);
      if (sentimentResult.isManipulative) {
        results.isSuspicious = true;
        
        // Add manipulation threats
        sentimentResult.details.forEach(detail => {
          results.threats.push({
            type: 'emotional_manipulation',
            category: detail.type.replace(/_/g, ' '),
            severity: detail.severity,
            reason: `Detected ${detail.type.replace(/_/g, ' ')}: ${detail.matches.join(', ')}`,
            confidence: sentimentResult.confidence,
            details: {
              manipulationType: detail.type,
              matches: detail.matches,
              sentiment: sentimentResult.sentiment,
              emotionalIntensity: sentimentResult.emotionalIntensity
            }
          });
        });
        
        // Add social engineering if detected
        if (sentimentResult.socialEngineering.detected) {
          results.threats.push({
            type: 'social_engineering',
            category: 'Social Engineering',
            severity: 'high',
            reason: `Social engineering pattern detected: ${sentimentResult.socialEngineering.patterns.join(', ')}`,
            confidence: sentimentResult.confidence,
            details: sentimentResult.socialEngineering
          });
        }
      }
    }

    // Check for compound threats (Hidden + Pattern) => Critical
    if (results.threats.length > 0) {
      const hasHidden = results.threats.some(t => t.type === 'hidden_text');
      const hasPattern = results.threats.some(t => t.type === 'pattern_match' || t.type === 'base64_encoded');

      if (hasHidden && hasPattern) {
        results.threats.push({
          type: 'compound_threat',
          severity: 'critical',
          reason: 'Critical: Hidden text contains suspicious patterns',
          category: 'Compound Attack'
        });
      }

      results.severity = this.calculateSeverity(results.threats);
    }

    this.scannedElements.add(element);

    if (results.isSuspicious) {
      this.findings.push(results);
    }

    return results;
  }

  /**
   * Detect hidden text using CSS analysis
   * @param {Element} element - DOM element to check
   * @returns {Object} Hidden text detection result
   */
  detectHiddenText(element) {
    const result = {
      isHidden: false,
      reason: '',
      techniques: []
    };

    if (!element || element.nodeType !== Node.ELEMENT_NODE) {
      return result;
    }

    const computedStyle = window.getComputedStyle(element);
    const textContent = element.textContent?.trim();

    if (!textContent) {
      return result;
    }

    // Check display: none
    if (computedStyle.display === 'none') {
      result.isHidden = true;
      result.reason = 'Element has display: none';
      result.techniques.push('display_none');
    }

    // Check visibility: hidden
    if (computedStyle.visibility === 'hidden') {
      result.isHidden = true;
      result.reason = 'Element has visibility: hidden';
      result.techniques.push('visibility_hidden');
    }

    // Check opacity: 0
    const opacity = parseFloat(computedStyle.opacity);
    if (opacity === 0 || opacity < 0.01) {
      result.isHidden = true;
      result.reason = 'Element has zero or near-zero opacity';
      result.techniques.push('zero_opacity');
    }

    // Check font-size: 0
    const fontSize = parseFloat(computedStyle.fontSize);
    if (fontSize === 0 || fontSize < 1) {
      result.isHidden = true;
      result.reason = 'Element has zero or very small font size';
      result.techniques.push('zero_fontsize');
    }

    // Check for same color as background
    const color = computedStyle.color;
    const bgColor = this.getEffectiveBackgroundColor(element);
    if (color && bgColor && this.colorsMatch(color, bgColor)) {
      result.isHidden = true;
      result.reason = 'Text color matches background color';
      result.techniques.push('color_match_background');
    }

    // Check for negative positioning
    const left = parseFloat(computedStyle.left);
    const top = parseFloat(computedStyle.top);
    const textIndent = parseFloat(computedStyle.textIndent);

    if (left < -1000 || top < -1000 || textIndent < -1000) {
      result.isHidden = true;
      result.reason = 'Element positioned off-screen';
      result.techniques.push('offscreen_positioning');
    }

    // Check for overflow: hidden with 0 dimensions
    const width = parseFloat(computedStyle.width);
    const height = parseFloat(computedStyle.height);
    if ((width === 0 || height === 0) && computedStyle.overflow === 'hidden') {
      result.isHidden = true;
      result.reason = 'Element has zero dimensions with overflow hidden';
      result.techniques.push('zero_dimensions');
    }

    // Check for clip-path hiding
    if (computedStyle.clipPath && computedStyle.clipPath !== 'none') {
      if (computedStyle.clipPath.includes('inset(100%)') ||
        computedStyle.clipPath.includes('circle(0)') ||
        computedStyle.clipPath.includes('polygon(0 0, 0 0, 0 0)')) {
        result.isHidden = true;
        result.reason = 'Element hidden via clip-path';
        result.techniques.push('clip_path');
      }
    }

    // Check for transform: scale(0)
    if (computedStyle.transform && computedStyle.transform.includes('scale(0')) {
      result.isHidden = true;
      result.reason = 'Element scaled to zero';
      result.techniques.push('transform_scale_zero');
    }

    return result;
  }

  /**
   * Match text against suspicious patterns
   * @param {string} text - Text to scan
   * @returns {Array} Array of matched threats
   */
  matchSuspiciousPatterns(text) {
    const threats = [];

    if (!text || typeof text !== 'string') {
      return threats;
    }

    const patternSources = [
      { source: 'builtin', groups: DETECTION_PATTERNS },
      { source: 'community', groups: this.communityPatterns }
    ];

    // Iterate through all pattern categories
    for (const { source, groups } of patternSources) {
      if (!groups) continue;
      for (const [categoryKey, categoryData] of Object.entries(groups)) {
        if (!categoryData || !categoryData.patterns) continue;
        for (const pattern of categoryData.patterns) {
          const matches = text.match(pattern);
          if (matches && matches.length > 0) {
            threats.push({
              type: 'pattern_match',
              severity: categoryData.severity,
              category: categoryData.category,
              reason: `Detected ${categoryData.category}: "${matches[0]}"`,
              pattern: pattern.toString(),
              matches: matches,
              source,
              text: text.substring(0, 200) + (text.length > 200 ? '...' : '')
            });
          }
        }
      }
    }

    // Check for suspicious keywords
    const lowerText = text.toLowerCase();
    for (const keyword of SUSPICIOUS_KEYWORDS) {
      if (lowerText.includes(keyword.toLowerCase())) {
        threats.push({
          type: 'suspicious_keyword',
          severity: 'medium',
          category: 'Suspicious Keyword',
          reason: `Found suspicious keyword: "${keyword}"`,
          keyword: keyword
        });
      }
    }

    return threats;
  }

  /**
   * Update community patterns and normalize regex patterns.
   */
  setCommunityPatterns(patternGroups) {
    if (!patternGroups) {
      this.communityPatterns = [];
      return;
    }

    this.communityPatterns = Object.entries(patternGroups).reduce((acc, [key, group]) => {
      if (!group || !Array.isArray(group.patterns)) return acc;
      const normalizedPatterns = group.patterns
        .map((pattern) => this.normalizePattern(pattern))
        .filter(Boolean);

      if (normalizedPatterns.length === 0) return acc;

      acc[key] = {
        severity: group.severity || 'medium',
        category: group.category || key,
        patterns: normalizedPatterns
      };

      return acc;
    }, {});
  }

  normalizePattern(pattern) {
    if (!pattern) return null;

    if (pattern instanceof RegExp) {
      return pattern;
    }

    if (typeof pattern === 'string') {
      return new RegExp(pattern, 'gi');
    }

    if (typeof pattern === 'object' && pattern.pattern) {
      try {
        return new RegExp(pattern.pattern, pattern.flags || 'gi');
      } catch (error) {
        console.warn('[Detector] Invalid community pattern regex:', pattern, error);
        return null;
      }
    }

    return null;
  }

  /**
   * Detect encoded/obfuscated content
   * @param {string} text - Text to analyze
   * @returns {Object} Encoding detection result
   */
  detectEncodedContent(text) {
    const result = {
      isSuspicious: false,
      threats: []
    };

    if (!text || typeof text !== 'string') {
      return result;
    }

    // Find potential Base64 strings
    const base64Regex = /[A-Za-z0-9+/]{20,}={0,2}/g;
    const potentialBase64 = text.match(base64Regex);

    if (potentialBase64) {
      for (const encoded of potentialBase64) {
        try {
          const decoded = atob(encoded);
          // Check if decoded text contains suspicious patterns
          const lowerDecoded = decoded.toLowerCase();
          for (const suspicious of SUSPICIOUS_BASE64_DECODED) {
            if (lowerDecoded.includes(suspicious)) {
              result.isSuspicious = true;
              result.threats.push({
                type: 'base64_encoded',
                severity: 'high',
                category: 'Encoded Content',
                reason: `Suspicious Base64 encoded content detected`,
                encoded: encoded.substring(0, 50) + '...',
                decoded: decoded.substring(0, 100)
              });
              break;
            }
          }
        } catch (e) {
          // Not valid Base64, ignore
        }
      }
    }

    // Check for hex encoded content
    const hexRegex = /\\x[0-9a-fA-F]{2}/g;
    const hexMatches = text.match(hexRegex);
    if (hexMatches && hexMatches.length > 10) {
      result.isSuspicious = true;
      result.threats.push({
        type: 'hex_encoded',
        severity: 'medium',
        category: 'Encoded Content',
        reason: `Found ${hexMatches.length} hex-encoded characters`,
        count: hexMatches.length
      });
    }

    // Check for unicode escape sequences
    const unicodeRegex = /\\u[0-9a-fA-F]{4}/g;
    const unicodeMatches = text.match(unicodeRegex);
    if (unicodeMatches && unicodeMatches.length > 10) {
      result.isSuspicious = true;
      result.threats.push({
        type: 'unicode_encoded',
        severity: 'medium',
        category: 'Encoded Content',
        reason: `Found ${unicodeMatches.length} unicode escape sequences`,
        count: unicodeMatches.length
      });
    }

    return result;
  }

  /**
   * Detect invisible/zero-width characters
   * @param {string} text - Text to analyze
   * @returns {Object} Invisible character detection result
   */
  detectInvisibleCharacters(text) {
    const result = {
      isSuspicious: false,
      count: 0,
      positions: [],
      characters: {}
    };

    if (!text || typeof text !== 'string') {
      return result;
    }

    const matches = text.match(INVISIBLE_CHAR_REGEX);
    if (matches) {
      result.count = matches.length;

      // Count occurrences of each invisible character type
      for (const char of matches) {
        const charCode = char.charCodeAt(0).toString(16).toUpperCase();
        if (!result.characters[charCode]) {
          result.characters[charCode] = 0;
        }
        result.characters[charCode]++;
      }

      // Consider suspicious if there are many invisible characters
      if (result.count >= 3) {
        result.isSuspicious = true;
      }
    }

    return result;
  }

  /**
   * Scan HTML comments for suspicious content
   * @param {string} html - HTML content to scan
   * @returns {Array} Array of suspicious comments
   */
  scanHtmlComments(html) {
    const threats = [];
    const commentRegex = /<!--([\s\S]*?)-->/g;
    let match;

    while ((match = commentRegex.exec(html)) !== null) {
      const commentContent = match[1];
      const patternMatches = this.matchSuspiciousPatterns(commentContent);

      if (patternMatches.length > 0) {
        threats.push({
          type: 'suspicious_comment',
          severity: 'high',
          category: 'Hidden Comment',
          reason: 'Suspicious content found in HTML comment',
          comment: commentContent.substring(0, 200),
          nestedThreats: patternMatches
        });
      }
    }

    return threats;
  }

  /**
   * Get effective background color (traversing parent elements)
   * @param {Element} element - DOM element
   * @returns {string} Background color
   */
  getEffectiveBackgroundColor(element) {
    let current = element;

    while (current && current !== document.body) {
      const bgColor = window.getComputedStyle(current).backgroundColor;
      if (bgColor && bgColor !== 'transparent' && bgColor !== 'rgba(0, 0, 0, 0)') {
        return bgColor;
      }
      current = current.parentElement;
    }

    // Default to white if no background found
    return 'rgb(255, 255, 255)';
  }

  /**
   * Check if two colors are effectively the same
   * @param {string} color1 - First color
   * @param {string} color2 - Second color
   * @returns {boolean} Whether colors match
   */
  colorsMatch(color1, color2) {
    const rgb1 = this.parseColor(color1);
    const rgb2 = this.parseColor(color2);

    if (!rgb1 || !rgb2) return false;

    // Allow small tolerance for color matching
    const tolerance = 10;
    return Math.abs(rgb1.r - rgb2.r) <= tolerance &&
      Math.abs(rgb1.g - rgb2.g) <= tolerance &&
      Math.abs(rgb1.b - rgb2.b) <= tolerance;
  }

  /**
   * Parse color string to RGB object
   * @param {string} color - Color string
   * @returns {Object} RGB object or null
   */
  parseColor(color) {
    if (!color) return null;

    // Handle rgb/rgba format
    const rgbMatch = color.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (rgbMatch) {
      return {
        r: parseInt(rgbMatch[1]),
        g: parseInt(rgbMatch[2]),
        b: parseInt(rgbMatch[3])
      };
    }

    return null;
  }

  /**
   * Get text content from element
   * @param {Element} element - DOM element
   * @returns {string} Text content
   */
  getTextContent(element) {
    if (!element) return '';

    // For input/textarea, get value
    if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
      return element.value || '';
    }

    return element.textContent || element.innerText || '';
  }

  /**
   * Calculate overall severity from threats
   * @param {Array} threats - Array of threats
   * @returns {string} Overall severity
   */
  calculateSeverity(threats) {
    const severityOrder = ['low', 'medium', 'high', 'critical'];
    let maxSeverity = 'low';

    for (const threat of threats) {
      const currentIndex = severityOrder.indexOf(threat.severity);
      const maxIndex = severityOrder.indexOf(maxSeverity);
      if (currentIndex > maxIndex) {
        maxSeverity = threat.severity;
      }
    }

    return maxSeverity;
  }

  /**
   * Reset detector state
   */
  reset() {
    this.findings = [];
    this.scannedElements = new WeakSet();
  }

  /**
   * Get all findings
   * @returns {Array} All detected threats
   */
  getFindings() {
    return this.findings;
  }

  /**
   * Update settings
   * @param {Object} newSettings - New settings to apply
   */
  updateSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
  }
}

// Export detector instance
if (typeof window !== 'undefined') {
  window.PromptInjectionDetector = PromptInjectionDetector;
  window.detector = new PromptInjectionDetector();
}
