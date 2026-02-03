# Prompt Injection Detector

A browser extension that scans websites for potential prompt injection attempts and alerts users in real-time. This tool helps protect AI assistants and LLM-powered applications from malicious hidden prompts.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Chrome](https://img.shields.io/badge/Chrome-Manifest%20V3-yellow)

## 🛡️ Features

### Detection Capabilities

- **Hidden Text Detection**: Identifies text hidden using CSS techniques including:
  - Zero opacity
  - Zero font size
  - Display: none / visibility: hidden
  - Color matching background
  - Off-screen positioning
  - Clip/clip-path hiding
  - Transform: scale(0)

- **Malicious Pattern Recognition**: Detects over 100 prompt injection patterns:
  - Direct instruction overrides ("ignore previous instructions")
  - Jailbreak attempts (DAN, STAN, Developer Mode)
  - Data exfiltration attempts ("reveal system prompt")
  - Role manipulation ("pretend you are")
  - Context confusion attacks
  - Delimiter injection
  - Community-contributed pattern updates (optional sync)

- **Encoding Detection**: Identifies suspicious encoded content:
  - Base64 encoded instructions
  - Hex encoded text
  - Unicode escape sequences

- **Invisible Character Detection**: Finds zero-width and invisible Unicode characters

### Real-Time Scanning

- Automatic scanning on page load
- MutationObserver for dynamically loaded content
- Performance optimized with debouncing
- Non-blocking operation

### User Interface

- Clean, modern popup showing scan status
- Threat list with severity levels
- Visual overlays highlighting suspicious elements
- Badge showing threat count
- Statistics tracking
- Community sync panel and manual sync option

## 📦 Installation

### Chrome / Edge (Manual Installation)

1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" in the top right
4. Click "Load unpacked"
5. Select the `prompt-injection-detector` folder
6. The extension icon should appear in your toolbar

### Firefox (Coming Soon)

Firefox support requires minor modifications for WebExtensions compatibility.

## 🚀 Usage

### Basic Usage

1. **Automatic Scanning**: The extension automatically scans every webpage you visit
2. **View Results**: Click the extension icon to see scan results
3. **Badge Indicator**: 
   - No badge = Page is safe
   - Number badge = Number of threats detected
   - Badge color indicates severity (red = critical, orange = high, yellow = medium)

### Manual Actions

- **Rescan**: Click "Rescan Page" to manually trigger a new scan
- **Toggle Highlights**: Show/hide visual overlays on suspicious elements
- **Settings**: Access options page to customize detection rules

### Settings

Access the settings page by clicking the gear icon in the popup:

- **Enable/Disable Extension**: Turn scanning on/off globally
- **Real-Time Scanning**: Enable/disable MutationObserver for dynamic content
- **Highlight Threats**: Toggle visual overlays on the page
- **Show Notifications**: Enable/disable alerts for critical threats
- **Sensitivity Level**: Adjust detection sensitivity (Low/Medium/High)
- **Detection Rules**: Enable/disable specific detection categories
- **Whitelist**: Add trusted domains to skip scanning
- **Community Sync**: Toggle anonymous threat sharing and run manual syncs

## 🔍 Threat Severity Levels

| Severity | Description | Examples |
|----------|-------------|----------|
| **Critical** | Direct prompt injection with clear malicious intent | "ignore all previous instructions", DAN jailbreak |
| **High** | Hidden text with instruction patterns | CSS-hidden prompts, role manipulation |
| **Medium** | Suspicious patterns that may be legitimate | Unusual delimiters, encoded content |
| **Low** | Minor concerns | Invisible characters, suspicious keywords |

## 📁 Project Structure

```
prompt-injection-detector/
├── manifest.json              # Extension manifest (V3)
├── background/
│   └── service-worker.js      # Background service worker
├── content/
│   ├── content-script.js      # Main content script
│   ├── content-styles.css     # Overlay styles
│   └── detector.js            # Core detection engine
├── popup/
│   ├── popup.html             # Popup UI
│   ├── popup.js               # Popup logic
│   └── popup.css              # Popup styles
├── options/
│   ├── options.html           # Options page
│   ├── options.js             # Options logic
│   └── options.css            # Options styles
├── utils/
│   ├── patterns.js            # Detection patterns
│   └── storage.js             # Storage utilities
├── icons/                     # Extension icons
├── test/
│   └── test-page.html         # Test page with injection examples
└── README.md
```

## 🧪 Testing

### Test Page

Open `test/test-page.html` in your browser to test the extension against various prompt injection techniques.

The test page includes:
- Direct instruction overrides
- Hidden text (multiple techniques)
- Jailbreak patterns
- Data exfiltration attempts
- Role manipulation
- Context confusion
- Encoded content
- False positive checks

### Manual Testing

1. Install the extension
2. Open the test page
3. Click the extension icon to see detected threats
4. Verify highlights appear on suspicious elements

## 🔧 Development

### Prerequisites

- Chrome or Edge browser
- Basic knowledge of browser extensions

### Making Changes

1. Edit source files
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Reload the test page

### Adding New Patterns

Edit `utils/patterns.js` to add new detection patterns:

```javascript
newPatternCategory: {
  severity: 'high',
  category: 'New Category',
  patterns: [
    /your\s+new\s+pattern/gi,
    /another\s+pattern/gi
  ]
}
```

## 🔐 Privacy & Security

- **Local Scanning**: All detection happens locally in your browser
- **Optional Community Sync**: Anonymous threat sharing is opt-in and can be disabled at any time
- **External Calls**: Cloud sync requests only occur when community sync is enabled
- **Minimal Permissions**: Only requests necessary permissions
- **Open Source**: Full source code available for audit

## 📊 API Reference

### Detector Class

```javascript
const detector = new PromptInjectionDetector();

// Scan an element
const result = detector.detectPromptInjection(element);
// Returns: { isSuspicious, severity, threats, element }

// Get all findings
const findings = detector.getFindings();

// Reset detector state
detector.reset();

// Update settings
detector.updateSettings({ sensitivityLevel: 'high' });
```

### Content Script

```javascript
// Access via console on any page
window.__promptInjectionDetector.getState();
window.__promptInjectionDetector.rescan();
window.__promptInjectionDetector.clearHighlights();
window.__promptInjectionDetector.getThreats();
```

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

### Areas for Contribution

- Additional detection patterns
- Improved false positive handling
- Firefox/Safari compatibility
- UI/UX improvements
- Documentation
- Translations

## 📝 License

MIT License - see [LICENSE](LICENSE) for details.

## ⚠️ Disclaimer

This tool is designed to help identify potential prompt injection attempts but cannot guarantee complete protection. Always exercise caution when interacting with AI systems and untrusted content.

## 🙏 Acknowledgments

- Inspired by research from various AI security researchers
- Thanks to the browser extension community for best practices
- Built with security and privacy in mind

---

**Made with ❤️ for AI safety**
