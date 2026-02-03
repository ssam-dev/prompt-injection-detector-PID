/**
 * Statistics and Data Aggregation Utilities
 * Processes threat data for dashboard visualizations
 */

class ThreatStats {
  constructor() {
    this.data = null;
  }

  /**
   * Load all threat data from storage
   */
  async loadData() {
    const result = await chrome.storage.local.get(['threatHistory', 'statistics']);
    this.data = {
      threatHistory: result.threatHistory || [],
      statistics: result.statistics || this.getDefaultStats()
    };
    return this.data;
  }

  /**
   * Get default statistics structure
   */
  getDefaultStats() {
    return {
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
  }

  /**
   * Aggregate threats by severity
   */
  getThreatsBySeverity() {
    const stats = this.data?.statistics?.bySeverity || {};
    return {
      labels: ['Critical', 'High', 'Medium', 'Low'],
      data: [
        stats.critical || 0,
        stats.high || 0,
        stats.medium || 0,
        stats.low || 0
      ],
      colors: ['#dc2626', '#f97316', '#eab308', '#22c55e']
    };
  }

  /**
   * Aggregate threats by category/type
   */
  getThreatsByCategory(limit = 10) {
    const byCategory = this.data?.statistics?.byCategory || {};
    const sorted = Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit);

    return {
      labels: sorted.map(([cat]) => this.formatCategoryName(cat)),
      data: sorted.map(([, count]) => count),
      colors: this.generateColors(sorted.length)
    };
  }

  /**
   * Get threat timeline data (last N days)
   */
  getThreatsOverTime(days = 7) {
    const byDate = this.data?.statistics?.byDate || {};
    const dates = this.getLastNDates(days);
    
    return {
      labels: dates.map(d => this.formatDate(d)),
      data: dates.map(d => byDate[d] || 0),
      color: '#3b82f6'
    };
  }

  /**
   * Get top dangerous domains
   */
  getTopDomains(limit = 5) {
    const byDomain = this.data?.statistics?.byDomain || {};
    const sorted = Object.entries(byDomain)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, limit);

    return sorted.map(([domain, data]) => ({
      domain,
      count: data.count,
      severity: data.highestSeverity,
      lastSeen: data.lastSeen
    }));
  }

  /**
   * Get summary statistics
   */
  getSummaryStats() {
    const stats = this.data?.statistics || this.getDefaultStats();
    const today = this.getToday();
    const thisWeek = this.getThisWeek();

    // Calculate today's threats
    const todayThreats = stats.byDate?.[today] || 0;
    
    // Calculate this week's threats
    const weekThreats = thisWeek.reduce((sum, date) => {
      return sum + (stats.byDate?.[date] || 0);
    }, 0);

    // Calculate block rate
    const blockRate = stats.totalScans > 0 
      ? ((stats.blockedPages / stats.totalScans) * 100).toFixed(1)
      : 0;

    // Get most common threat type
    const byCategory = stats.byCategory || {};
    const mostCommon = Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])[0];

    return {
      totalThreats: stats.totalThreats || 0,
      todayThreats,
      weekThreats,
      totalScans: stats.totalScans || 0,
      blockedPages: stats.blockedPages || 0,
      blockRate,
      mostCommonThreat: mostCommon ? {
        type: this.formatCategoryName(mostCommon[0]),
        count: mostCommon[1]
      } : null,
      lastScan: stats.lastScan,
      firstScan: stats.firstScan
    };
  }

  /**
   * Get threat distribution percentages
   */
  getThreatDistribution() {
    const bySeverity = this.data?.statistics?.bySeverity || {};
    const total = Object.values(bySeverity).reduce((sum, count) => sum + count, 0);
    
    if (total === 0) {
      return { critical: 0, high: 0, medium: 0, low: 0 };
    }

    return {
      critical: ((bySeverity.critical || 0) / total * 100).toFixed(1),
      high: ((bySeverity.high || 0) / total * 100).toFixed(1),
      medium: ((bySeverity.medium || 0) / total * 100).toFixed(1),
      low: ((bySeverity.low || 0) / total * 100).toFixed(1)
    };
  }

  /**
   * Update statistics with new scan data
   */
  async updateStats(scanData) {
    await this.loadData();
    const stats = this.data.statistics;
    const today = this.getToday();

    // Update totals
    stats.totalScans = (stats.totalScans || 0) + 1;
    stats.totalThreats = (stats.totalThreats || 0) + scanData.threatCount;
    stats.lastScan = new Date().toISOString();
    
    if (!stats.firstScan) {
      stats.firstScan = stats.lastScan;
    }

    // Update blocked pages
    if (scanData.blocked) {
      stats.blockedPages = (stats.blockedPages || 0) + 1;
    }

    // Update by date
    stats.byDate = stats.byDate || {};
    stats.byDate[today] = (stats.byDate[today] || 0) + scanData.threatCount;

    // Update by severity
    if (scanData.threats) {
      scanData.threats.forEach(threat => {
        const severity = threat.severity || 'medium';
        stats.bySeverity[severity] = (stats.bySeverity[severity] || 0) + 1;

        // Update by category
        const category = threat.category || threat.type || 'unknown';
        stats.byCategory[category] = (stats.byCategory[category] || 0) + 1;
      });
    }

    // Update by domain
    if (scanData.url) {
      const domain = new URL(scanData.url).hostname;
      stats.byDomain[domain] = stats.byDomain[domain] || {
        count: 0,
        highestSeverity: 'low',
        lastSeen: null
      };
      
      stats.byDomain[domain].count += scanData.threatCount;
      stats.byDomain[domain].lastSeen = new Date().toISOString();
      
      // Update highest severity
      const severityLevels = { critical: 4, high: 3, medium: 2, low: 1 };
      if (scanData.threats) {
        scanData.threats.forEach(threat => {
          const current = stats.byDomain[domain].highestSeverity;
          if (severityLevels[threat.severity] > severityLevels[current]) {
            stats.byDomain[domain].highestSeverity = threat.severity;
          }
        });
      }
    }

    // Save updated statistics
    await chrome.storage.local.set({ statistics: stats });
    this.data.statistics = stats;
    
    return stats;
  }

  /**
   * Clear all statistics
   */
  async clearStats() {
    const defaultStats = this.getDefaultStats();
    await chrome.storage.local.set({ 
      statistics: defaultStats,
      threatHistory: []
    });
    this.data = { statistics: defaultStats, threatHistory: [] };
  }

  /**
   * Export statistics as JSON
   */
  exportStats() {
    return JSON.stringify(this.data, null, 2);
  }

  // Helper methods

  formatCategoryName(category) {
    const names = {
      'hidden_text': 'Hidden Text',
      'jailbreak': 'Jailbreak Attempt',
      'data_exfiltration': 'Data Exfiltration',
      'role_manipulation': 'Role Manipulation',
      'encoding': 'Encoding Tricks',
      'invisible_chars': 'Invisible Characters',
      'compound': 'Compound Attack',
      'suspicious_patterns': 'Suspicious Patterns'
    };
    return names[category] || category.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  getToday() {
    return new Date().toISOString().split('T')[0];
  }

  getThisWeek() {
    const dates = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      dates.push(date.toISOString().split('T')[0]);
    }
    return dates;
  }

  getLastNDates(n) {
    const dates = [];
    const today = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      dates.push(date.toISOString().split('T')[0]);
    }
    return dates;
  }

  generateColors(count) {
    const colors = [
      '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e',
      '#f97316', '#eab308', '#84cc16', '#22c55e',
      '#14b8a6', '#06b6d4', '#0ea5e9', '#6366f1'
    ];
    return colors.slice(0, count);
  }
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ThreatStats;
}
