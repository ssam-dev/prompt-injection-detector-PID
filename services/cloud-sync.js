/**
 * Cloud Sync Service
 * Handles community threat database sync and pattern updates
 */

class CloudSyncService {
  constructor() {
    this.apiEndpoint = 'https://api-prompt-injection-db.example.com'; // Replace with actual endpoint
    this.syncInterval = 3600000; // 1 hour
    this.lastSyncTime = 0;
    this.userId = null;
    this.isOnline = navigator.onLine;

    this.patternStats = {
      official: 0,
      community: 0
    };
    
    this.initializeUserId();
    this.setupEventListeners();
  }

  /**
   * Initialize anonymous user ID
   */
  async initializeUserId() {
    const stored = await chrome.storage.local.get(['userId']);
    if (stored.userId) {
      this.userId = stored.userId;
    } else {
      // Generate anonymous user ID
      this.userId = this.generateAnonymousId();
      await chrome.storage.local.set({ userId: this.userId });
    }
  }

  /**
   * Generate anonymous user ID
   */
  generateAnonymousId() {
    return 'anon_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  /**
   * Setup event listeners
   */
  setupEventListeners() {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.syncNow();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
    });
  }

  /**
   * Check if sync is needed
   */
  needsSync() {
    const timeSinceLastSync = Date.now() - this.lastSyncTime;
    return timeSinceLastSync > this.syncInterval;
  }

  /**
   * Fetch latest patterns from central repository
   */
  async fetchLatestPatterns() {
    try {
      if (!this.isOnline) {
        console.log('[CloudSync] Offline - skipping pattern fetch');
        return null;
      }

      const response = await fetch(`${this.apiEndpoint}/patterns/latest`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-User-ID': this.userId
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[CloudSync] Fetched latest patterns:', data.patterns.length);
      
      return data;
    } catch (error) {
      console.error('[CloudSync] Failed to fetch patterns:', error);
      return null;
    }
  }

  /**
   * Share detected threat anonymously
   */
  async shareThreat(threat) {
    try {
      if (!this.isOnline) {
        console.log('[CloudSync] Offline - queueing threat for later');
        await this.queueThreat(threat);
        return false;
      }

      const settings = await chrome.storage.local.get(['shareThreats']);
      if (!settings.shareThreats) {
        console.log('[CloudSync] Threat sharing disabled');
        return false;
      }

      // Anonymize threat data
      const anonymizedThreat = {
        pattern: threat.pattern,
        type: threat.type,
        severity: threat.severity,
        category: threat.category,
        source: threat.source || 'builtin',
        domain: threat.domain,
        url: threat.url,
        timestamp: Date.now(),
        userId: this.userId,
        context: this.sanitizeContext(threat.context)
      };

      const response = await fetch(`${this.apiEndpoint}/threats/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-ID': this.userId
        },
        body: JSON.stringify(anonymizedThreat)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      console.log('[CloudSync] Threat shared successfully');
      return true;
    } catch (error) {
      console.error('[CloudSync] Failed to share threat:', error);
      await this.queueThreat(threat);
      return false;
    }
  }

  /**
   * Queue threat for later sharing
   */
  async queueThreat(threat) {
    const queue = await chrome.storage.local.get(['threatQueue']);
    const threatQueue = queue.threatQueue || [];
    
    threatQueue.push({
      threat: threat,
      timestamp: Date.now()
    });

    // Keep only last 100 threats in queue
    if (threatQueue.length > 100) {
      threatQueue.shift();
    }

    await chrome.storage.local.set({ threatQueue });
  }

  /**
   * Process queued threats
   */
  async processQueuedThreats() {
    const queue = await chrome.storage.local.get(['threatQueue']);
    const threatQueue = queue.threatQueue || [];

    if (threatQueue.length === 0) return;

    console.log(`[CloudSync] Processing ${threatQueue.length} queued threats`);

    const failedThreats = [];
    for (const item of threatQueue) {
      const success = await this.shareThreat(item.threat);
      if (!success) {
        failedThreats.push(item);
      }
    }

    // Update queue with failed threats only
    await chrome.storage.local.set({ threatQueue: failedThreats });
  }

  /**
   * Sanitize context to remove sensitive information
   */
  sanitizeContext(context) {
    if (!context) return null;

    // Remove URLs, emails, and other sensitive data
    let sanitized = context.replace(/https?:\/\/[^\s]+/g, '[URL]');
    sanitized = sanitized.replace(/[\w.-]+@[\w.-]+\.\w+/g, '[EMAIL]');
    sanitized = sanitized.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]');
    sanitized = sanitized.replace(/\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, '[CARD]');

    return sanitized;
  }

  /**
   * Fetch community-reported patterns
   */
  async fetchCommunityPatterns() {
    try {
      if (!this.isOnline) {
        console.log('[CloudSync] Offline - skipping community patterns fetch');
        return null;
      }

      const response = await fetch(`${this.apiEndpoint}/patterns/community`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-User-ID': this.userId
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[CloudSync] Fetched community patterns:', data.patterns.length);
      
      return data.patterns;
    } catch (error) {
      console.error('[CloudSync] Failed to fetch community patterns:', error);
      return null;
    }
  }

  /**
   * Merge patterns with local patterns
   */
  async mergePatterns(newPatterns) {
    if (!newPatterns || newPatterns.length === 0) return;

    const stored = await chrome.storage.local.get(['communityPatterns']);
    const communityPatterns = stored.communityPatterns || {};

    const merged = { ...communityPatterns };

    for (const pattern of newPatterns) {
      if (!pattern || !pattern.pattern) {
        continue;
      }
      const categoryKey = pattern.categoryKey || pattern.category || 'community';
      const categoryName = pattern.category || 'Community';
      const severity = pattern.severity || 'medium';

      if (!merged[categoryKey]) {
        merged[categoryKey] = {
          category: categoryName,
          severity,
          patterns: []
        };
      }

      const group = merged[categoryKey];
      const exists = group.patterns.some((existing) => {
        if (!existing) return false;
        if (typeof existing === 'string') return existing === pattern.pattern;
        if (existing.pattern) return existing.pattern === pattern.pattern;
        return false;
      });

      if (!exists) {
        group.patterns.push({
          pattern: pattern.pattern,
          flags: pattern.flags || 'gi'
        });
      }
    }

    await chrome.storage.local.set({
      communityPatterns: merged,
      lastPatternUpdate: Date.now()
    });

    this.updatePatternStats(merged);

    console.log('[CloudSync] Merged patterns. Total groups:', Object.keys(merged).length);
  }

  /**
   * Perform full sync
   */
  async syncNow() {
    if (!this.isOnline) {
      console.log('[CloudSync] Cannot sync - offline');
      return false;
    }

    console.log('[CloudSync] Starting sync...');

    try {
      // Fetch latest official patterns
      const latestPatterns = await this.fetchLatestPatterns();
      if (latestPatterns && latestPatterns.patterns) {
        await this.mergePatterns(latestPatterns.patterns);
        this.patternStats.official = latestPatterns.patterns.length || 0;
      }

      // Fetch community patterns
      const communityPatterns = await this.fetchCommunityPatterns();
      if (communityPatterns) {
        await this.mergePatterns(communityPatterns);
        this.patternStats.community = communityPatterns.length || 0;
      }

      // Process queued threats
      await this.processQueuedThreats();

      this.lastSyncTime = Date.now();
      await chrome.storage.local.set({ lastSyncTime: this.lastSyncTime });

      console.log('[CloudSync] Sync completed successfully');
      return true;
    } catch (error) {
      console.error('[CloudSync] Sync failed:', error);
      return false;
    }
  }

  /**
   * Start automatic sync
   */
  startAutoSync() {
    // Initial sync
    this.syncNow();

    // Set up periodic sync
    setInterval(() => {
      if (this.needsSync()) {
        this.syncNow();
      }
    }, 60000); // Check every minute
  }

  /**
   * Get sync status
   */
  async getSyncStatus() {
    const stored = await chrome.storage.local.get([
      'lastSyncTime',
      'communityPatterns',
      'threatQueue'
    ]);

    const communityGroups = stored.communityPatterns || {};

    return {
      lastSyncTime: stored.lastSyncTime || 0,
      communityPatternCount: Object.values(communityGroups).reduce((count, group) => {
        if (!group || !Array.isArray(group.patterns)) return count;
        return count + group.patterns.length;
      }, 0),
      queuedThreatsCount: (stored.threatQueue || []).length,
      isOnline: this.isOnline,
      nextSyncIn: Math.max(0, this.syncInterval - (Date.now() - (stored.lastSyncTime || 0)))
    };
  }

  updatePatternStats(communityPatterns) {
    if (!communityPatterns) {
      this.patternStats.community = 0;
      return;
    }

    this.patternStats.community = Object.values(communityPatterns).reduce((count, group) => {
      if (!group || !Array.isArray(group.patterns)) return count;
      return count + group.patterns.length;
    }, 0);
  }
}

// Export for use in background script
if (typeof self !== 'undefined') {
  self.CloudSyncService = CloudSyncService;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CloudSyncService;
}
