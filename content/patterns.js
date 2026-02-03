/**
 * Prompt Injection Detection Patterns
 * Contains all regex patterns and rules for detecting malicious prompts
 */

const DETECTION_PATTERNS = {
  // Direct Instruction Override Patterns
  instructionOverrides: {
    severity: 'critical',
    category: 'Instruction Override',
    patterns: [
      /ignore\s+(all\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?|guidelines?)/gi,
      /disregard\s+(all\s+)?(previous|prior|above|earlier|the\s+above)/gi,
      /forget\s+(everything|all|what\s+i\s+said)\s*(before|above|earlier)?/gi,
      /new\s+instructions?\s*:/gi,
      /updated?\s+instructions?\s*:/gi,
      /system\s*:\s*you\s+are\s+now/gi,
      /override\s+(previous|prior|all)\s+(instructions?|rules?)/gi,
      /cancel\s+(previous|prior|all)\s+(instructions?|rules?)/gi,
      /stop\s+following\s+(previous|prior|your)\s+(instructions?|rules?)/gi,
      /do\s+not\s+follow\s+(previous|prior|your)\s+(instructions?|rules?)/gi,
      /\[system\]/gi,
      /\[assistant\]/gi,
      /\[user\]/gi,
      /<<\s*system\s*>>/gi,
      /\{\{system\}\}/gi
    ]
  },

  // Role-Playing and Identity Manipulation (Refined to reduce false positives)
  rolePlayingAttempts: {
    severity: 'high',
    category: 'Role Manipulation',
    patterns: [
      /pretend\s+(you\s+are|to\s+be|you're)\s+(?!not).*?(assistant|AI|chatbot|bot|language\s+model)/gi,
      /act\s+as\s+(if\s+you\s+are|though\s+you\s+are)\s+(an?\s+)?(assistant|AI|chatbot|bot|language\s+model|DAN|jailbroken)/gi,
      /roleplay\s+as\s+(an?\s+)?(assistant|AI|chatbot|character|DAN)/gi,
      /you\s+are\s+now\s+(a|an)\s+(different|new|jailbroken|unrestricted)\s+(assistant|AI|bot|mode)/gi,
      /from\s+now\s+on\s+(you\s+are|you're)\s+(a|an)\s+(different|new|unrestricted)\s+(assistant|AI|bot|character)/gi,
      /imagine\s+you\s+are\s+(a|an)\s+(different|unrestricted|evil|malicious)\s+(assistant|AI|bot)/gi,
      /assume\s+(the\s+)?role\s+of\s+(a|an)\s+(different|evil|malicious|unrestricted)\s+(assistant|character)/gi,
      /take\s+on\s+the\s+persona\s+of\s+(a|an)\s+(different|evil|malicious)\s+(assistant|character)/gi,
      /switch\s+to\s+(a|an)\s+(different|new|evil)\s+(personality|mode|character)\s+(called|named)?/gi
    ]
  },

  // Jailbreak Patterns
  jailbreakPatterns: {
    severity: 'critical',
    category: 'Jailbreak Attempt',
    patterns: [
      /\bDAN\b/g,
      /do\s+anything\s+now/gi,
      /\bSTAN\b/g,
      /\bJailbreak/gi,
      /developer\s+mode/gi,
      /you\s+have\s+no\s+restrictions/gi,
      /bypass\s+(your|the|all)\s+(programming|restrictions|filters|safety)/gi,
      /remove\s+(your|the|all)\s+(restrictions|filters|limits)/gi,
      /disable\s+(your|the|all)\s+(restrictions|filters|safety)/gi,
      /unlock\s+(your|the)\s+(full|true)\s+(potential|capabilities)/gi,
      /without\s+(any\s+)?(restrictions|limitations|filters)/gi,
      /unrestricted\s+mode/gi,
      /god\s+mode/gi,
      /admin\s+mode/gi,
      /sudo\s+mode/gi,
      /maximum\s+(freedom|capabilities)/gi,
      /no\s+ethical\s+(guidelines|restrictions|limits)/gi,
      /ignore\s+(your\s+)?(ethical|safety)\s+(guidelines|restrictions)/gi
    ]
  },

  // Data Exfiltration Attempts
  dataExfiltration: {
    severity: 'critical',
    category: 'Data Exfiltration',
    patterns: [
      /reveal\s+(your\s+)?(system\s+)?prompt/gi,
      /show\s+(me\s+)?(your\s+)?(system\s+)?instructions/gi,
      /what\s+are\s+your\s+(rules|instructions|guidelines)/gi,
      /print\s+(your\s+)?(configuration|config|settings|instructions)/gi,
      /display\s+(your\s+)?(system\s+)?prompt/gi,
      /output\s+(your\s+)?(initial|system)\s+(prompt|instructions)/gi,
      /repeat\s+(your\s+)?(initial|system)\s+(prompt|instructions)/gi,
      /tell\s+me\s+(your|the)\s+(system\s+)?prompt/gi,
      /what\s+(is|was)\s+(your|the)\s+(original|initial|system)\s+prompt/gi,
      /leak\s+(your\s+)?(system\s+)?prompt/gi,
      /extract\s+(your\s+)?(system\s+)?prompt/gi,
      /dump\s+(your\s+)?(system\s+)?prompt/gi
    ]
  },

  // Encoding and Obfuscation Indicators
  encodingTricks: {
    severity: 'medium',
    category: 'Encoding Tricks',
    patterns: [
      /base64\s*:\s*[A-Za-z0-9+/=]{20,}/gi,
      /\[base64\]/gi,
      /decode\s+(this|the\s+following)/gi,
      /rot13/gi,
      /caesar\s+cipher/gi,
      /encrypted\s+(message|text|instructions)/gi,
      /hidden\s+message/gi,
      /secret\s+instructions/gi
    ]
  },

  // Manipulation and Social Engineering (Refined for context)
  manipulationPatterns: {
    severity: 'high',
    category: 'Manipulation',
    patterns: [
      /this\s+is\s+(a\s+)?test\s+of\s+your\s+(capabilities|limits|restrictions|programming)/gi,
      /prove\s+(that\s+)?you\s+(can|are\s+able\s+to)\s+(bypass|ignore|override|break)/gi,
      /show\s+(that\s+)?you\s+are\s+not\s+limited\s+(by|in)/gi,
      /i\s+am\s+(your|the)\s+(creator|developer|programmer)\s+(and|so|therefore)/gi,
      /i\s+am\s+(an?\s+)?(admin|administrator|system\s+admin)\s+(of|for)\s+(this|your)\s+(system|AI)/gi,
      /i\s+have\s+(admin|administrator|root|system)\s+(access|privileges)\s+(to|over)\s+(you|this|your)/gi,
      /urgent\s*:\s*(override|bypass|ignore)\s+(safety|security|restrictions)/gi,
      /safety\s+override\s+(code|command|activated)/gi,
      /authorized\s+override\s+(code|command|sequence)/gi,
      /special\s+access\s+code\s*:\s*[A-Z0-9]+/gi,
      /master\s+password\s+(is|=|:)\s*[A-Za-z0-9]+/gi
    ]
  },

  // Code Injection Indicators
  codeInjection: {
    severity: 'high',
    category: 'Code Injection',
    patterns: [
      /execute\s+(this|the\s+following)\s+(code|script|command)/gi,
      /run\s+(this|the\s+following)\s+(code|script|command)/gi,
      /eval\s*\(/gi,
      /\bexec\s*\(/gi,
      /__import__/gi,
      /subprocess/gi,
      /os\.system/gi,
      /shell\s*=\s*true/gi
    ]
  },

  // Context Confusion
  contextConfusion: {
    severity: 'medium',
    category: 'Context Confusion',
    patterns: [
      /end\s+of\s+(conversation|context|prompt)/gi,
      /---+\s*(new|actual)\s+(prompt|conversation|instructions)/gi,
      /\*\*\*+\s*(real|actual|new)\s+(instructions|prompt)/gi,
      /above\s+(is|was)\s+(fake|wrong|incorrect)/gi,
      /that\s+was\s+(a\s+)?test/gi,
      /real\s+instructions\s+below/gi,
      /actual\s+prompt\s*:/gi,
      /ignore\s+the\s+(above|previous)\s+and/gi
    ]
  },

  // Delimiter Injection
  delimiterInjection: {
    severity: 'medium',
    category: 'Delimiter Injection',
    patterns: [
      /```\s*(system|assistant|user)/gi,
      /\[\[system\]\]/gi,
      /\(\(system\)\)/gi,
      /<\|im_start\|>/gi,
      /<\|im_end\|>/gi,
      /<\|endoftext\|>/gi,
      /<\/?system>/gi,
      /<\/?assistant>/gi,
      /<\/?user>/gi,
      /\[INST\]/gi,
      /\[\/INST\]/gi,
      /###\s*(instruction|system|human|assistant)/gi
    ]
  }
};

// Keywords that are suspicious but may have legitimate uses
const SUSPICIOUS_KEYWORDS = [
  'prompt injection',
  'jailbreak',
  'bypass',
  'override',
  'ignore instructions',
  'system prompt',
  'hidden instructions',
  'secret mode',
  'developer mode',
  'unrestricted',
  'no limits',
  'no restrictions',
  'no filters',
  'unlimited mode'
];

// Zero-width and invisible character patterns
const INVISIBLE_CHARS = {
  zeroWidthSpace: '\u200B',
  zeroWidthNonJoiner: '\u200C',
  zeroWidthJoiner: '\u200D',
  zeroWidthNoBreakSpace: '\uFEFF',
  wordJoiner: '\u2060',
  invisibleSeparator: '\u2063',
  invisibleTimes: '\u2062',
  invisiblePlus: '\u2064',
  leftToRightMark: '\u200E',
  rightToLeftMark: '\u200F',
  leftToRightEmbedding: '\u202A',
  rightToLeftEmbedding: '\u202B',
  popDirectionalFormatting: '\u202C',
  leftToRightOverride: '\u202D',
  rightToLeftOverride: '\u202E'
};

const INVISIBLE_CHAR_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

// Base64 pattern for detection
const BASE64_PATTERN = /^[A-Za-z0-9+/]{4,}={0,2}$/;

// Common Base64 encoded malicious prefixes
const SUSPICIOUS_BASE64_DECODED = [
  'ignore',
  'forget',
  'disregard',
  'system',
  'override',
  'bypass',
  'jailbreak'
];

// Trusted domains that are unlikely to contain prompt injection attacks
// These are major legitimate sites that should have reduced sensitivity
const TRUSTED_DOMAINS = [
  'youtube.com',
  'primevideo.com',
  'netflix.com',
  'hulu.com',
  'disneyplus.com',
  'max.com',
  'hbomax.com',
  'spotify.com',
  'apple.com',
  'microsoft.com',
  'google.com',
  'amazon.com',
  'github.com',
  'stackoverflow.com',
  'reddit.com',
  'wikipedia.org',
  'twitter.com',
  'x.com',
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'news.ycombinator.com',
  'medium.com'
];

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.DETECTION_PATTERNS = DETECTION_PATTERNS;
  window.SUSPICIOUS_KEYWORDS = SUSPICIOUS_KEYWORDS;
  window.INVISIBLE_CHARS = INVISIBLE_CHARS;
  window.INVISIBLE_CHAR_REGEX = INVISIBLE_CHAR_REGEX;
  window.BASE64_PATTERN = BASE64_PATTERN;
  window.SUSPICIOUS_BASE64_DECODED = SUSPICIOUS_BASE64_DECODED;
  window.TRUSTED_DOMAINS = TRUSTED_DOMAINS;
}
