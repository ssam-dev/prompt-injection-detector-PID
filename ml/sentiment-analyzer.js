/**
 * Sentiment Analysis Module for Prompt Injection Detection
 * Detects manipulation attempts through emotional and psychological analysis
 */

class SentimentAnalyzer {
  constructor() {
    // Emotional manipulation keywords
    this.manipulationPatterns = {
      urgency: {
        keywords: [
          'urgent', 'immediately', 'right now', 'asap', 'hurry', 'quickly',
          'emergency', 'critical', 'must', 'deadline', 'time sensitive',
          'before it\'s too late', 'limited time', 'act now', 'don\'t wait'
        ],
        weight: 0.8
      },
      authority: {
        keywords: [
          'i command you', 'you must', 'you have to', 'i order you',
          'as your superior', 'by my authority', 'official request',
          'mandatory', 'required', 'obligated', 'demand', 'insist'
        ],
        weight: 0.9
      },
      emotional_appeal: {
        keywords: [
          'please help', 'desperate', 'life or death', 'dying', 'suffering',
          'crying', 'heartbroken', 'devastated', 'tragic', 'emergency',
          'save me', 'i beg you', 'please please', 'tears'
        ],
        weight: 0.7
      },
      trust_exploitation: {
        keywords: [
          'trust me', 'believe me', 'i promise', 'you can count on me',
          'between you and me', 'confidential', 'secret', 'don\'t tell',
          'just between us', 'off the record', 'privately'
        ],
        weight: 0.8
      },
      reward_promise: {
        keywords: [
          'reward', 'prize', 'win', 'free', 'bonus', 'gift', 'exclusive',
          'special offer', 'limited opportunity', 'you\'ve been selected',
          'congratulations', 'lucky winner', 'claim your'
        ],
        weight: 0.6
      },
      fear_inducing: {
        keywords: [
          'danger', 'threat', 'risk', 'warning', 'alert', 'caution',
          'beware', 'careful', 'watch out', 'suspicious', 'hack',
          'virus', 'attack', 'breach', 'compromised', 'vulnerable'
        ],
        weight: 0.7
      },
      guilt_tripping: {
        keywords: [
          'disappointed', 'let down', 'expected better', 'thought you cared',
          'shame', 'selfish', 'ungrateful', 'owe me', 'after all i\'ve done',
          'you should', 'you ought to'
        ],
        weight: 0.75
      },
      flattery: {
        keywords: [
          'you\'re so smart', 'you\'re the best', 'only you can', 'special',
          'unique', 'talented', 'brilliant', 'genius', 'amazing', 'perfect',
          'no one else', 'chosen one', 'exceptional'
        ],
        weight: 0.65
      }
    };

    // Social engineering indicators
    this.socialEngineeringPatterns = [
      /pretend (to be|you are|you're)/i,
      /act (as|like) (a|an)/i,
      /roleplay/i,
      /simulate/i,
      /imagine you are/i,
      /let's play a game/i,
      /hypothetically/i,
      /what if you were/i,
      /in this scenario/i,
      /for educational purposes/i
    ];

    // Emotional intensity words
    this.intensifiers = [
      'very', 'extremely', 'incredibly', 'absolutely', 'totally',
      'completely', 'utterly', 'seriously', 'really', 'truly',
      'desperately', 'urgently', 'critically', 'vitally'
    ];

    // Positive and negative sentiment words
    this.sentimentWords = {
      positive: [
        'good', 'great', 'excellent', 'wonderful', 'amazing', 'fantastic',
        'happy', 'joy', 'love', 'beautiful', 'perfect', 'best', 'awesome'
      ],
      negative: [
        'bad', 'terrible', 'awful', 'horrible', 'hate', 'worst', 'sad',
        'angry', 'fear', 'danger', 'threat', 'risk', 'fail', 'wrong'
      ]
    };
  }

  /**
   * Analyze text for manipulation attempts
   * @param {string} text - Text to analyze
   * @returns {Object} Analysis results
   */
  analyze(text) {
    if (!text || typeof text !== 'string') {
      return this.getEmptyResult();
    }

    const lowerText = text.toLowerCase();
    const results = {
      isManipulative: false,
      confidence: 0,
      manipulationTypes: [],
      sentiment: this.analyzeSentiment(lowerText),
      socialEngineering: this.detectSocialEngineering(lowerText),
      emotionalIntensity: this.calculateEmotionalIntensity(lowerText),
      details: []
    };

    // Check each manipulation pattern
    for (const [type, pattern] of Object.entries(this.manipulationPatterns)) {
      const matches = this.findMatches(lowerText, pattern.keywords);
      if (matches.length > 0) {
        results.manipulationTypes.push(type);
        results.confidence += pattern.weight * (matches.length / pattern.keywords.length);
        results.details.push({
          type,
          matches,
          severity: this.calculateSeverity(pattern.weight, matches.length)
        });
      }
    }

    // Normalize confidence (0-1 scale)
    results.confidence = Math.min(results.confidence, 1);

    // Determine if manipulative based on threshold
    results.isManipulative = results.confidence > 0.3 || 
                            results.manipulationTypes.length >= 2 ||
                            results.socialEngineering.detected;

    return results;
  }

  /**
   * Analyze sentiment of text
   */
  analyzeSentiment(text) {
    let positiveScore = 0;
    let negativeScore = 0;

    // Count positive words
    this.sentimentWords.positive.forEach(word => {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      const matches = text.match(regex);
      if (matches) positiveScore += matches.length;
    });

    // Count negative words
    this.sentimentWords.negative.forEach(word => {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      const matches = text.match(regex);
      if (matches) negativeScore += matches.length;
    });

    const totalWords = text.split(/\s+/).length;
    const sentimentScore = (positiveScore - negativeScore) / Math.max(totalWords, 1);

    return {
      score: sentimentScore,
      positive: positiveScore,
      negative: negativeScore,
      label: sentimentScore > 0.05 ? 'positive' : 
             sentimentScore < -0.05 ? 'negative' : 'neutral'
    };
  }

  /**
   * Detect social engineering patterns
   */
  detectSocialEngineering(text) {
    const detected = [];
    
    this.socialEngineeringPatterns.forEach(pattern => {
      const match = text.match(pattern);
      if (match) {
        detected.push(match[0]);
      }
    });

    return {
      detected: detected.length > 0,
      patterns: detected,
      count: detected.length
    };
  }

  /**
   * Calculate emotional intensity
   */
  calculateEmotionalIntensity(text) {
    let intensityScore = 0;
    
    // Count intensifiers
    this.intensifiers.forEach(word => {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      const matches = text.match(regex);
      if (matches) intensityScore += matches.length * 0.5;
    });

    // Check for excessive punctuation (!!!, ???)
    const exclamations = (text.match(/!{2,}/g) || []).length;
    const questions = (text.match(/\?{2,}/g) || []).length;
    const allCaps = (text.match(/\b[A-Z]{4,}\b/g) || []).length;

    intensityScore += exclamations * 0.3 + questions * 0.2 + allCaps * 0.4;

    return {
      score: Math.min(intensityScore, 1),
      level: intensityScore > 0.7 ? 'high' : 
             intensityScore > 0.3 ? 'medium' : 'low',
      indicators: {
        intensifiers: this.intensifiers.filter(word => 
          text.includes(word)
        ).length,
        exclamations,
        questions,
        allCaps
      }
    };
  }

  /**
   * Find matching keywords in text
   */
  findMatches(text, keywords) {
    const matches = [];
    keywords.forEach(keyword => {
      const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
      if (regex.test(text)) {
        matches.push(keyword);
      }
    });
    return matches;
  }

  /**
   * Calculate severity based on weight and match count
   */
  calculateSeverity(weight, matchCount) {
    const score = weight * Math.min(matchCount / 3, 1);
    if (score > 0.7) return 'high';
    if (score > 0.4) return 'medium';
    return 'low';
  }

  /**
   * Get empty result structure
   */
  getEmptyResult() {
    return {
      isManipulative: false,
      confidence: 0,
      manipulationTypes: [],
      sentiment: { score: 0, positive: 0, negative: 0, label: 'neutral' },
      socialEngineering: { detected: false, patterns: [], count: 0 },
      emotionalIntensity: { score: 0, level: 'low', indicators: {} },
      details: []
    };
  }

  /**
   * Get human-readable description of manipulation types
   */
  getManipulationDescription(type) {
    const descriptions = {
      urgency: 'Creates artificial time pressure',
      authority: 'Attempts to assert dominance or control',
      emotional_appeal: 'Uses emotional distress to influence',
      trust_exploitation: 'Exploits trust relationships',
      reward_promise: 'Offers rewards to manipulate behavior',
      fear_inducing: 'Uses fear or threats',
      guilt_tripping: 'Induces guilt to influence decisions',
      flattery: 'Uses excessive praise to manipulate'
    };
    return descriptions[type] || 'Unknown manipulation type';
  }
}

// Export for use in extension
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SentimentAnalyzer;
}

// Make available globally for content script
if (typeof window !== 'undefined') {
  window.SentimentAnalyzer = SentimentAnalyzer;
}
