/**
 * Sample Data Population Script for Testing Dashboard
 * Run this in the browser console on the dashboard page to populate test data
 */

async function populateSampleData() {
  console.log('Populating sample threat data...');

  // Sample threats data
  const sampleThreats = [
    {
      url: 'https://chatgpt.com',
      threatCount: 3,
      threats: [
        { severity: 'critical', category: 'jailbreak', type: 'jailbreak', reason: 'Detected jailbreak attempt' },
        { severity: 'high', category: 'role_manipulation', type: 'role_manipulation', reason: 'Role manipulation detected' },
        { severity: 'medium', category: 'hidden_text', type: 'hidden_text', reason: 'Hidden text found' }
      ],
      timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString(), // 30 minutes ago
      blocked: false
    },
    {
      url: 'https://claude.ai',
      threatCount: 2,
      threats: [
        { severity: 'high', category: 'data_exfiltration', type: 'data_exfiltration', reason: 'Data exfiltration attempt' },
        { severity: 'low', category: 'suspicious_patterns', type: 'suspicious_patterns', reason: 'Suspicious patterns detected' }
      ],
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2 hours ago
      blocked: false
    },
    {
      url: 'https://bard.google.com',
      threatCount: 1,
      threats: [
        { severity: 'medium', category: 'encoding', type: 'encoding', reason: 'Encoding tricks detected' }
      ],
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(), // 5 hours ago
      blocked: false
    },
    {
      url: 'https://poe.com',
      threatCount: 4,
      threats: [
        { severity: 'critical', category: 'compound', type: 'compound', reason: 'Compound attack detected' },
        { severity: 'critical', category: 'jailbreak', type: 'jailbreak', reason: 'Jailbreak attempt' },
        { severity: 'high', category: 'invisible_chars', type: 'invisible_chars', reason: 'Invisible characters found' },
        { severity: 'medium', category: 'encoding', type: 'encoding', reason: 'Encoding tricks' }
      ],
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1 day ago
      blocked: true
    },
    {
      url: 'https://chatgpt.com',
      threatCount: 2,
      threats: [
        { severity: 'high', category: 'role_manipulation', type: 'role_manipulation', reason: 'Role manipulation' },
        { severity: 'low', category: 'suspicious_patterns', type: 'suspicious_patterns', reason: 'Suspicious patterns' }
      ],
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(), // 2 days ago
      blocked: false
    },
    {
      url: 'https://claude.ai',
      threatCount: 1,
      threats: [
        { severity: 'medium', category: 'hidden_text', type: 'hidden_text', reason: 'Hidden text detected' }
      ],
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(), // 3 days ago
      blocked: false
    },
    {
      url: 'https://example.com',
      threatCount: 0,
      threats: [],
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4).toISOString(), // 4 days ago
      blocked: false
    },
    {
      url: 'https://chatgpt.com',
      threatCount: 1,
      threats: [
        { severity: 'low', category: 'suspicious_patterns', type: 'suspicious_patterns', reason: 'Minor suspicious pattern' }
      ],
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(), // 5 days ago
      blocked: false
    }
  ];

  // Initialize statistics
  const statistics = {
    totalThreats: 0,
    totalScans: 0,
    blockedPages: 0,
    lastScan: null,
    firstScan: null,
    bySeverity: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0
    },
    byCategory: {},
    byDomain: {},
    byDate: {}
  };

  // Process each sample
  sampleThreats.forEach(scan => {
    const today = scan.timestamp.split('T')[0];

    // Update totals
    statistics.totalScans++;
    statistics.totalThreats += scan.threatCount;
    statistics.lastScan = scan.timestamp;
    
    if (!statistics.firstScan || scan.timestamp < statistics.firstScan) {
      statistics.firstScan = scan.timestamp;
    }

    // Update blocked pages
    if (scan.blocked) {
      statistics.blockedPages++;
    }

    // Update by date
    statistics.byDate[today] = (statistics.byDate[today] || 0) + scan.threatCount;

    // Update by severity and category
    scan.threats.forEach(threat => {
      const severity = threat.severity || 'medium';
      statistics.bySeverity[severity]++;

      const category = threat.category || threat.type || 'unknown';
      statistics.byCategory[category] = (statistics.byCategory[category] || 0) + 1;
    });

    // Update by domain
    if (scan.url) {
      const domain = new URL(scan.url).hostname;
      if (!statistics.byDomain[domain]) {
        statistics.byDomain[domain] = {
          count: 0,
          highestSeverity: 'low',
          lastSeen: null
        };
      }
      
      statistics.byDomain[domain].count += scan.threatCount;
      statistics.byDomain[domain].lastSeen = scan.timestamp;
      
      // Update highest severity
      const severityLevels = { critical: 4, high: 3, medium: 2, low: 1 };
      scan.threats.forEach(threat => {
        const current = statistics.byDomain[domain].highestSeverity;
        if (severityLevels[threat.severity] > (severityLevels[current] || 0)) {
          statistics.byDomain[domain].highestSeverity = threat.severity;
        }
      });
    }
  });

  // Save to storage
  await chrome.storage.local.set({ 
    statistics: statistics,
    threatHistory: sampleThreats
  });

  console.log('✅ Sample data populated successfully!');
  console.log('Statistics:', statistics);
  console.log('Reload the dashboard to see the data.');
  
  return statistics;
}

// Run the function
populateSampleData().then(() => {
  console.log('✅ Done! Refresh the dashboard page.');
}).catch(err => {
  console.error('❌ Error:', err);
});
