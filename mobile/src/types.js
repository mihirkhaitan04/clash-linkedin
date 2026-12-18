/**
 * @typedef {Object} PlayerStats
 * @property {string} tag
 * @property {string} name
 * @property {number} trophies
 * @property {number} bestTrophies
 * @property {string} rank
 * @property {string} league
 * @property {number | null} leaderboardRank
 * @property {number | null} pathOfLegendMedals
 * @property {string} arena
 * @property {string} clan
 * @property {string | null} clanTag
 * @property {string} clanRole
 * @property {boolean} isDemo
 * @property {string} fetchedAt
 */

/**
 * @typedef {Object} SyncConfig
 * @property {string} playerTag
 * @property {string} proxyUrl
 * @property {string} proxyAccessKey
 * @property {string} linkedinUrl
 * @property {string} template
 * @property {boolean} autoWatchEnabled
 * @property {number} cooldownSeconds
 * @property {boolean} onlyNotifyOnChange
 */

/**
 * @typedef {Object} TemplatePreset
 * @property {string} id
 * @property {string} label
 * @property {string} template
 */

/**
 * @typedef {Object} SyncSnapshot
 * @property {PlayerStats} stats
 * @property {string} formattedText
 * @property {number} delta
 * @property {string} savedAt
 */

/**
 * @typedef {Object} WatcherStatus
 * @property {boolean} nativeAvailable
 * @property {boolean} usagePermissionGranted
 * @property {boolean} notificationPermissionGranted
 * @property {boolean} batteryOptimizationIgnored
 * @property {boolean} serviceRunning
 */

export {};
