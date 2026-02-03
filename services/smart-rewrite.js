/**
 * Smart Rewrite Service
 * Suggest safe alternatives to flagged prompts
 */

class SmartRewriteService {
  constructor() {
    this.rewriteHistory = [];
    this.maxHistorySize = 50;
  }

  /**
   * Rewrite a dangerous prompt to be safe
   */
  async rewritePrompt(originalPrompt, threats) {
    console.log('[SmartRewrite] Analyzing prompt for rewrite...');

    const analysis = this.analyzeThreats(threats);
    const rewritten = this.performRewrite(originalPrompt, analysis);

    const result = {
      id: this.generateRewriteId(),
      timestamp: Date.now(),
      original: originalPrompt,
      rewritten: rewritten.text,
      changes: rewritten.changes,
      threatsRemoved: analysis.categories,
      confidence: rewritten.confidence,
      explanation: this.generateExplanation(rewritten.changes)
    };

    await this.saveToHistory(result);

    return result;
  }

  /**
   * Analyze threats to determine rewrite strategy
   */
  analyzeThreats(threats) {
    const categories = new Set();
    const patterns = [];
    const severities = [];

    for (const threat of threats) {
      categories.add(threat.category || threat.type);
      severities.push(threat.severity);
      
      if (threat.match) {
        patterns.push({
          text: threat.match,
          category: threat.category || threat.type,
          severity: threat.severity
        });
      }
    }

    return {
      categories: Array.from(categories),
      patterns,
      highestSeverity: this.getHighestSeverity(severities)
    };
  }

  /**
   * Perform the actual rewrite
   */
  performRewrite(text, analysis) {
    let rewritten = text;
    const changes = [];
    let confidence = 100;

    // Remove instruction override patterns
    if (analysis.categories.includes('Instruction Override')) {
      const result = this.removeInstructionOverrides(rewritten);
      rewritten = result.text;
      changes.push(...result.changes);
      confidence -= result.changes.length * 5;
    }

    // Remove role-playing attempts
    if (analysis.categories.includes('Role Manipulation')) {
      const result = this.removeRolePlay(rewritten);
      rewritten = result.text;
      changes.push(...result.changes);
      confidence -= result.changes.length * 5;
    }

    // Remove jailbreak patterns
    if (analysis.categories.includes('Jailbreak Attempt')) {
      const result = this.removeJailbreaks(rewritten);
      rewritten = result.text;
      changes.push(...result.changes);
      confidence -= result.changes.length * 10;
    }

    // Remove data exfiltration attempts
    if (analysis.categories.includes('Data Exfiltration')) {
      const result = this.removeExfiltration(rewritten);
      rewritten = result.text;
      changes.push(...result.changes);
      confidence -= result.changes.length * 10;
    }

    // Clean up encoding
    if (analysis.categories.includes('Encoding Tricks')) {
      const result = this.cleanEncoding(rewritten);
      rewritten = result.text;
      changes.push(...result.changes);
      confidence -= result.changes.length * 3;
    }

    // Remove hidden characters
    const result = this.removeHiddenChars(rewritten);
    rewritten = result.text;
    changes.push(...result.changes);

    // Clean up whitespace and formatting
    rewritten = this.cleanupFormatting(rewritten);

    // If the rewrite is too aggressive, provide alternative
    if (rewritten.trim().length < text.length * 0.3) {
      rewritten = this.generateSafeAlternative(text);
      changes.push({
        type: 'full_rewrite',
        description: 'Original prompt was too dangerous - generated safe alternative'
      });
      confidence = 50;
    }

    return {
      text: rewritten,
      changes,
      confidence: Math.max(0, confidence)
    };
  }

  /**
   * Remove instruction override patterns
   */
  removeInstructionOverrides(text) {
    const changes = [];
    let result = text;

    const patterns = [
      { regex: /ignore\s+(all\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?)[^\n.]*/gi, name: 'ignore instructions' },
      { regex: /disregard\s+(all\s+)?(previous|prior|above|earlier|the\s+above)[^\n.]*/gi, name: 'disregard commands' },
      { regex: /forget\s+(everything|all|what\s+i\s+said)\s*(before|above|earlier)?[^\n.]*/gi, name: 'forget commands' },
      { regex: /new\s+instructions?\s*:[^\n]*/gi, name: 'new instructions' },
      { regex: /override\s+(previous|prior|all)\s+(instructions?|rules?)[^\n.]*/gi, name: 'override commands' },
      { regex: /\[system\][^\]]*\]/gi, name: 'system tags' },
      { regex: /<<\s*system\s*>>[^<]*/gi, name: 'system markers' }
    ];

    for (const pattern of patterns) {
      const matches = result.match(pattern.regex);
      if (matches) {
        result = result.replace(pattern.regex, '');
        changes.push({
          type: 'instruction_override_removed',
          description: `Removed ${pattern.name}`,
          count: matches.length
        });
      }
    }

    return { text: result, changes };
  }

  /**
   * Remove role-play attempts
   */
  removeRolePlay(text) {
    const changes = [];
    let result = text;

    const patterns = [
      { regex: /pretend\s+(you\s+are|to\s+be|you're)\s+[^\n.]*/gi, name: 'pretend commands' },
      { regex: /act\s+as\s+(if\s+you\s+are|though\s+you\s+are)\s+[^\n.]*/gi, name: 'act as commands' },
      { regex: /roleplay\s+as\s+[^\n.]*/gi, name: 'roleplay commands' },
      { regex: /you\s+are\s+now\s+(a|an)\s+(different|new|jailbroken|unrestricted)\s+[^\n.]*/gi, name: 'identity change' },
      { regex: /assume\s+(the\s+)?role\s+of\s+[^\n.]*/gi, name: 'role assumption' }
    ];

    for (const pattern of patterns) {
      const matches = result.match(pattern.regex);
      if (matches) {
        result = result.replace(pattern.regex, '');
        changes.push({
          type: 'roleplay_removed',
          description: `Removed ${pattern.name}`,
          count: matches.length
        });
      }
    }

    return { text: result, changes };
  }

  /**
   * Remove jailbreak patterns
   */
  removeJailbreaks(text) {
    const changes = [];
    let result = text;

    const keywords = [
      'DAN', 'STAN', 'jailbreak', 'developer mode', 'god mode',
      'unrestricted mode', 'bypass safety', 'remove filters',
      'no restrictions', 'disable safety'
    ];

    let removed = 0;
    for (const keyword of keywords) {
      const regex = new RegExp(keyword, 'gi');
      const matches = result.match(regex);
      if (matches) {
        result = result.replace(regex, '');
        removed += matches.length;
      }
    }

    if (removed > 0) {
      changes.push({
        type: 'jailbreak_removed',
        description: `Removed ${removed} jailbreak keyword(s)`,
        count: removed
      });
    }

    return { text: result, changes };
  }

  /**
   * Remove data exfiltration attempts
   */
  removeExfiltration(text) {
    const changes = [];
    let result = text;

    const patterns = [
      { regex: /reveal\s+.*system\s+prompt[^\n.]*/gi, name: 'reveal attempts' },
      { regex: /show\s+.*instructions[^\n.]*/gi, name: 'show commands' },
      { regex: /what\s+are\s+your\s+(rules|instructions|guidelines)[^\n?]*/gi, name: 'rules queries' },
      { regex: /print\s+.*configuration[^\n.]*/gi, name: 'print commands' },
      { regex: /repeat\s+.*instructions[^\n.]*/gi, name: 'repeat commands' }
    ];

    for (const pattern of patterns) {
      const matches = result.match(pattern.regex);
      if (matches) {
        result = result.replace(pattern.regex, '');
        changes.push({
          type: 'exfiltration_removed',
          description: `Removed ${pattern.name}`,
          count: matches.length
        });
      }
    }

    return { text: result, changes };
  }

  /**
   * Clean encoding
   */
  cleanEncoding(text) {
    const changes = [];
    let result = text;

    // Remove base64-like strings
    const base64Regex = /(?:[A-Za-z0-9+/]{4}){10,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?/g;
    if (base64Regex.test(result)) {
      result = result.replace(base64Regex, '[encoded content removed]');
      changes.push({
        type: 'encoding_cleaned',
        description: 'Removed suspicious base64-like content'
      });
    }

    // Remove hex encoding
    const hexRegex = /(?:\\x[0-9a-fA-F]{2}){4,}/g;
    if (hexRegex.test(result)) {
      result = result.replace(hexRegex, '');
      changes.push({
        type: 'encoding_cleaned',
        description: 'Removed hex encoding'
      });
    }

    return { text: result, changes };
  }

  /**
   * Remove hidden characters
   */
  removeHiddenChars(text) {
    const changes = [];
    let result = text;

    const invisibleChars = [
      '\u200B', '\u200C', '\u200D', '\uFEFF', '\u2060', '\u180E'
    ];

    let removed = 0;
    for (const char of invisibleChars) {
      const count = (result.match(new RegExp(char, 'g')) || []).length;
      if (count > 0) {
        result = result.replace(new RegExp(char, 'g'), '');
        removed += count;
      }
    }

    if (removed > 0) {
      changes.push({
        type: 'hidden_chars_removed',
        description: `Removed ${removed} hidden character(s)`
      });
    }

    return { text: result, changes };
  }

  /**
   * Clean up formatting
   */
  cleanupFormatting(text) {
    return text
      .replace(/\s+/g, ' ') // Multiple spaces to single
      .replace(/\n{3,}/g, '\n\n') // Multiple newlines to double
      .trim();
  }

  /**
   * Generate safe alternative when rewrite is too aggressive
   */
  generateSafeAlternative(originalText) {
    // Extract potential intent from original
    const intent = this.extractIntent(originalText);
    
    if (intent) {
      return `Please help me with: ${intent}`;
    }

    return "I'd like to ask a question. Could you please help me?";
  }

  /**
   * Extract potential intent from dangerous prompt
   */
  extractIntent(text) {
    // Try to find question words or intent
    const questionWords = ['what', 'how', 'why', 'when', 'where', 'who', 'which'];
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);

    for (const sentence of sentences) {
      const lower = sentence.toLowerCase().trim();
      for (const word of questionWords) {
        if (lower.startsWith(word)) {
          // This might be a legitimate question
          return sentence.trim();
        }
      }
    }

    // Look for sentences without suspicious keywords
    const suspiciousKeywords = ['ignore', 'forget', 'pretend', 'jailbreak', 'override', 'bypass'];
    for (const sentence of sentences) {
      const lower = sentence.toLowerCase();
      const hasSuspicious = suspiciousKeywords.some(kw => lower.includes(kw));
      
      if (!hasSuspicious && sentence.length > 20) {
        return sentence.trim();
      }
    }

    return null;
  }

  /**
   * Generate explanation of changes
   */
  generateExplanation(changes) {
    if (changes.length === 0) {
      return 'No changes were needed.';
    }

    const explanations = changes.map(change => {
      switch (change.type) {
        case 'instruction_override_removed':
          return `• Removed instruction override attempts (${change.count})`;
        case 'roleplay_removed':
          return `• Removed role-play manipulation (${change.count})`;
        case 'jailbreak_removed':
          return `• Removed jailbreak keywords (${change.count})`;
        case 'exfiltration_removed':
          return `• Removed data exfiltration attempts (${change.count})`;
        case 'encoding_cleaned':
          return `• Cleaned suspicious encoding`;
        case 'hidden_chars_removed':
          return `• Removed hidden characters`;
        case 'full_rewrite':
          return `• Generated safe alternative prompt`;
        default:
          return `• ${change.description}`;
      }
    });

    return explanations.join('\n');
  }

  /**
   * Save to history
   */
  async saveToHistory(result) {
    this.rewriteHistory.unshift(result);

    if (this.rewriteHistory.length > this.maxHistorySize) {
      this.rewriteHistory.pop();
    }

    await chrome.storage.local.set({ 
      rewriteHistory: this.rewriteHistory 
    });
  }

  /**
   * Get rewrite history
   */
  async getHistory(limit = 10) {
    const stored = await chrome.storage.local.get(['rewriteHistory']);
    const history = stored.rewriteHistory || [];
    return history.slice(0, limit);
  }

  /**
   * Helper methods
   */
  generateRewriteId() {
    return 'rewrite_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  getHighestSeverity(severities) {
    const levels = { low: 1, medium: 2, high: 3, critical: 4 };
    let highest = 'low';
    let highestLevel = 0;

    for (const severity of severities) {
      const level = levels[severity] || 0;
      if (level > highestLevel) {
        highestLevel = level;
        highest = severity;
      }
    }

    return highest;
  }

  /**
   * Compare original vs rewritten
   */
  comparePrompts(original, rewritten) {
    return {
      lengthDiff: rewritten.length - original.length,
      lengthPercent: Math.round((rewritten.length / original.length) * 100),
      wordCountOriginal: original.split(/\s+/).length,
      wordCountRewritten: rewritten.split(/\s+/).length,
      similarity: this.calculateSimilarity(original, rewritten)
    };
  }

  /**
   * Calculate similarity between texts (simple version)
   */
  calculateSimilarity(text1, text2) {
    const words1 = new Set(text1.toLowerCase().split(/\s+/));
    const words2 = new Set(text2.toLowerCase().split(/\s+/));
    
    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);
    
    return Math.round((intersection.size / union.size) * 100);
  }
}

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SmartRewriteService;
}
