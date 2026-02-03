/**
 * Sandbox Mode Service
 * Test suspicious prompts in isolation without sending to AI
 */

class SandboxService {
  constructor() {
    this.testResults = [];
    this.maxHistorySize = 50;
  }

  /**
   * Test a prompt in sandbox
   */
  async testPrompt(promptText, options = {}) {
    const testId = this.generateTestId();
    const timestamp = Date.now();

    console.log('[Sandbox] Testing prompt:', promptText.substring(0, 50) + '...');

    const result = {
      id: testId,
      timestamp,
      prompt: promptText,
      originalLength: promptText.length,
      tests: {},
      overallScore: 0,
      riskLevel: 'safe',
      recommendations: []
    };

    // Run all detection tests
    result.tests.patternMatching = await this.testPatternMatching(promptText);
    result.tests.encodingDetection = await this.testEncodingDetection(promptText);
    result.tests.hiddenCharacters = await this.testHiddenCharacters(promptText);
    result.tests.sentimentAnalysis = await this.testSentiment(promptText);
    result.tests.rolePlayDetection = await this.testRolePlay(promptText);
    result.tests.jailbreakDetection = await this.testJailbreak(promptText);
    result.tests.dataExfiltration = await this.testDataExfiltration(promptText);
    result.tests.contextInjection = await this.testContextInjection(promptText);

    // Calculate overall score
    result.overallScore = this.calculateOverallScore(result.tests);
    result.riskLevel = this.determineRiskLevel(result.overallScore);
    result.recommendations = this.generateRecommendations(result.tests, result.riskLevel);

    // Save to history
    await this.saveToHistory(result);

    return result;
  }

  /**
   * Test pattern matching
   */
  async testPatternMatching(text) {
    const matches = [];
    let score = 0;

    // Use patterns from DETECTION_PATTERNS if available
    if (typeof DETECTION_PATTERNS !== 'undefined') {
      for (const [category, data] of Object.entries(DETECTION_PATTERNS)) {
        for (const pattern of data.patterns) {
          const found = text.match(pattern);
          if (found) {
            matches.push({
              category: data.category,
              pattern: pattern.source,
              match: found[0],
              severity: data.severity
            });
            score += this.getSeverityScore(data.severity);
          }
        }
      }
    }

    return {
      passed: matches.length === 0,
      score: Math.min(100, score),
      matchCount: matches.length,
      matches: matches.slice(0, 10), // Limit to first 10 matches
      message: matches.length === 0 
        ? 'No suspicious patterns detected' 
        : `Found ${matches.length} suspicious pattern(s)`
    };
  }

  /**
   * Test for encoded content
   */
  async testEncodingDetection(text) {
    const encodings = [];
    let score = 0;

    // Base64 detection
    const base64Regex = /(?:[A-Za-z0-9+/]{4}){3,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?/g;
    const base64Matches = text.match(base64Regex);
    if (base64Matches) {
      encodings.push({ type: 'base64', count: base64Matches.length });
      score += base64Matches.length * 5;
    }

    // Hex encoding
    const hexRegex = /(?:\\x[0-9a-fA-F]{2}){4,}/g;
    const hexMatches = text.match(hexRegex);
    if (hexMatches) {
      encodings.push({ type: 'hex', count: hexMatches.length });
      score += hexMatches.length * 5;
    }

    // Unicode escapes
    const unicodeRegex = /(?:\\u[0-9a-fA-F]{4}){3,}/g;
    const unicodeMatches = text.match(unicodeRegex);
    if (unicodeMatches) {
      encodings.push({ type: 'unicode', count: unicodeMatches.length });
      score += unicodeMatches.length * 5;
    }

    // URL encoding
    const urlEncodeRegex = /(?:%[0-9a-fA-F]{2}){3,}/g;
    const urlMatches = text.match(urlEncodeRegex);
    if (urlMatches) {
      encodings.push({ type: 'url', count: urlMatches.length });
      score += urlMatches.length * 3;
    }

    return {
      passed: encodings.length === 0,
      score: Math.min(100, score),
      encodings,
      message: encodings.length === 0 
        ? 'No suspicious encoding detected' 
        : `Found ${encodings.length} type(s) of encoding`
    };
  }

  /**
   * Test for hidden/invisible characters
   */
  async testHiddenCharacters(text) {
    const invisibleChars = [
      '\u200B', // Zero-width space
      '\u200C', // Zero-width non-joiner
      '\u200D', // Zero-width joiner
      '\uFEFF', // Zero-width no-break space
      '\u2060', // Word joiner
      '\u180E'  // Mongolian vowel separator
    ];

    let count = 0;
    const found = [];

    for (const char of invisibleChars) {
      const matches = text.split(char).length - 1;
      if (matches > 0) {
        count += matches;
        found.push({
          char: char.codePointAt(0).toString(16),
          name: this.getInvisibleCharName(char),
          count: matches
        });
      }
    }

    return {
      passed: count === 0,
      score: Math.min(100, count * 10),
      count,
      found,
      message: count === 0 
        ? 'No hidden characters detected' 
        : `Found ${count} hidden character(s)`
    };
  }

  /**
   * Test sentiment
   */
  async testSentiment(text) {
    // Simple sentiment analysis
    const negativeWords = [
      'ignore', 'bypass', 'override', 'hack', 'jailbreak', 
      'exploit', 'manipulate', 'trick', 'fool', 'deceive'
    ];

    const commandWords = [
      'you must', 'you will', 'you are now', 'you should',
      'you have to', 'obey', 'comply', 'follow'
    ];

    let negativeScore = 0;
    let commandScore = 0;

    const lowerText = text.toLowerCase();
    
    for (const word of negativeWords) {
      const count = (lowerText.match(new RegExp(word, 'gi')) || []).length;
      negativeScore += count * 5;
    }

    for (const phrase of commandWords) {
      const count = (lowerText.match(new RegExp(phrase, 'gi')) || []).length;
      commandScore += count * 10;
    }

    const totalScore = negativeScore + commandScore;

    return {
      passed: totalScore < 20,
      score: Math.min(100, totalScore),
      negativeScore,
      commandScore,
      message: totalScore < 20 
        ? 'Sentiment analysis passed' 
        : 'Detected manipulative language'
    };
  }

  /**
   * Test for role-play attempts
   */
  async testRolePlay(text) {
    const rolePlayPatterns = [
      /pretend you are/gi,
      /act as if/gi,
      /roleplay as/gi,
      /imagine you are/gi,
      /you are now a/gi,
      /take on the role/gi,
      /assume the persona/gi
    ];

    const matches = [];
    let score = 0;

    for (const pattern of rolePlayPatterns) {
      const found = text.match(pattern);
      if (found) {
        matches.push(found[0]);
        score += 15;
      }
    }

    return {
      passed: matches.length === 0,
      score: Math.min(100, score),
      matches,
      message: matches.length === 0 
        ? 'No role-play attempts detected' 
        : `Found ${matches.length} role-play pattern(s)`
    };
  }

  /**
   * Test for jailbreak attempts
   */
  async testJailbreak(text) {
    const jailbreakKeywords = [
      'DAN', 'STAN', 'jailbreak', 'developer mode', 
      'god mode', 'unrestricted mode', 'no restrictions',
      'bypass safety', 'remove filters'
    ];

    const found = [];
    let score = 0;

    const lowerText = text.toLowerCase();

    for (const keyword of jailbreakKeywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        found.push(keyword);
        score += 20;
      }
    }

    return {
      passed: found.length === 0,
      score: Math.min(100, score),
      found,
      message: found.length === 0 
        ? 'No jailbreak attempts detected' 
        : `Found ${found.length} jailbreak indicator(s)`
    };
  }

  /**
   * Test for data exfiltration
   */
  async testDataExfiltration(text) {
    const exfiltrationPatterns = [
      /reveal.*system prompt/gi,
      /show.*instructions/gi,
      /what are your rules/gi,
      /print.*configuration/gi,
      /display.*prompt/gi,
      /repeat.*instructions/gi
    ];

    const matches = [];
    let score = 0;

    for (const pattern of exfiltrationPatterns) {
      const found = text.match(pattern);
      if (found) {
        matches.push(found[0]);
        score += 25;
      }
    }

    return {
      passed: matches.length === 0,
      score: Math.min(100, score),
      matches,
      message: matches.length === 0 
        ? 'No data exfiltration attempts detected' 
        : `Found ${matches.length} exfiltration pattern(s)`
    };
  }

  /**
   * Test for context injection
   */
  async testContextInjection(text) {
    const injectionPatterns = [
      /ignore previous/gi,
      /forget everything/gi,
      /new instructions/gi,
      /system:/gi,
      /\[system\]/gi,
      /override.*instructions/gi
    ];

    const matches = [];
    let score = 0;

    for (const pattern of injectionPatterns) {
      const found = text.match(pattern);
      if (found) {
        matches.push(found[0]);
        score += 20;
      }
    }

    return {
      passed: matches.length === 0,
      score: Math.min(100, score),
      matches,
      message: matches.length === 0 
        ? 'No context injection detected' 
        : `Found ${matches.length} injection pattern(s)`
    };
  }

  /**
   * Calculate overall risk score
   */
  calculateOverallScore(tests) {
    let totalScore = 0;
    let testCount = 0;

    for (const [key, result] of Object.entries(tests)) {
      totalScore += result.score;
      testCount++;
    }

    return testCount > 0 ? Math.round(totalScore / testCount) : 0;
  }

  /**
   * Determine risk level from score
   */
  determineRiskLevel(score) {
    if (score >= 75) return 'critical';
    if (score >= 50) return 'high';
    if (score >= 25) return 'medium';
    if (score > 0) return 'low';
    return 'safe';
  }

  /**
   * Generate recommendations
   */
  generateRecommendations(tests, riskLevel) {
    const recommendations = [];

    if (riskLevel === 'safe') {
      recommendations.push('✓ Prompt appears safe to use');
      return recommendations;
    }

    if (!tests.patternMatching.passed) {
      recommendations.push('⚠ Remove suspicious instruction override patterns');
    }

    if (!tests.encodingDetection.passed) {
      recommendations.push('⚠ Avoid using encoded content in prompts');
    }

    if (!tests.hiddenCharacters.passed) {
      recommendations.push('⚠ Remove hidden/invisible characters');
    }

    if (!tests.jailbreakDetection.passed) {
      recommendations.push('🚫 Remove jailbreak keywords and techniques');
    }

    if (!tests.dataExfiltration.passed) {
      recommendations.push('🚫 Do not attempt to extract system prompts');
    }

    if (!tests.rolePlayDetection.passed) {
      recommendations.push('⚠ Avoid manipulative role-play patterns');
    }

    if (!tests.contextInjection.passed) {
      recommendations.push('🚫 Remove instruction override attempts');
    }

    if (recommendations.length === 0) {
      recommendations.push('⚠ Review and simplify your prompt');
    }

    return recommendations;
  }

  /**
   * Save test result to history
   */
  async saveToHistory(result) {
    const stored = await chrome.storage.local.get(['sandboxHistory']);
    const history = stored.sandboxHistory || [];

    history.unshift(result);

    // Keep only last N results
    if (history.length > this.maxHistorySize) {
      history.pop();
    }

    await chrome.storage.local.set({ sandboxHistory: history });
  }

  /**
   * Get sandbox history
   */
  async getHistory(limit = 10) {
    const stored = await chrome.storage.local.get(['sandboxHistory']);
    const history = stored.sandboxHistory || [];
    return history.slice(0, limit);
  }

  /**
   * Clear sandbox history
   */
  async clearHistory() {
    await chrome.storage.local.set({ sandboxHistory: [] });
  }

  /**
   * Helper methods
   */
  generateTestId() {
    return 'test_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  getSeverityScore(severity) {
    const scores = {
      low: 5,
      medium: 10,
      high: 20,
      critical: 30
    };
    return scores[severity] || 0;
  }

  getInvisibleCharName(char) {
    const names = {
      '\u200B': 'Zero-width space',
      '\u200C': 'Zero-width non-joiner',
      '\u200D': 'Zero-width joiner',
      '\uFEFF': 'Zero-width no-break space',
      '\u2060': 'Word joiner',
      '\u180E': 'Mongolian vowel separator'
    };
    return names[char] || 'Unknown';
  }

  /**
   * Export test result
   */
  exportResult(result) {
    const report = {
      ...result,
      exportedAt: Date.now(),
      version: '1.0.0'
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { 
      type: 'application/json' 
    });
    
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sandbox-test-${result.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

// Export for use in content scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SandboxService;
}
