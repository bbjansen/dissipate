"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PLATFORM_BADGES = exports.THREAT_COLORS = exports.PLATFORMS = exports.TIER_CONFIG = void 0;
exports.getScoreTier = getScoreTier;
exports.getThreatLevel = getThreatLevel;
exports.truncateHash = truncateHash;
exports.formatRelativeTime = formatRelativeTime;
exports.getRiskSummary = getRiskSummary;
function getScoreTier(score) {
    if (score >= 0.95)
        return 'guardian';
    if (score >= 0.8)
        return 'sentinel';
    if (score >= 0.6)
        return 'hunter';
    if (score >= 0.3)
        return 'scout';
    return 'watcher';
}
exports.TIER_CONFIG = {
    watcher: { label: 'Watcher', cls: 'bg-slate-600 text-slate-200' },
    scout: { label: 'Scout', cls: 'bg-yellow-700 text-yellow-200' },
    hunter: { label: 'Hunter', cls: 'bg-orange-700 text-orange-200' },
    sentinel: { label: 'Sentinel', cls: 'bg-red-700 text-red-200' },
    guardian: { label: 'Guardian', cls: 'bg-purple-700 text-purple-200' },
};
exports.PLATFORMS = ['x_twitter', 'reddit', 'facebook', 'instagram', 'telegram', 'youtube'];
function getThreatLevel(account) {
    var _a, _b;
    var maxScore = Math.max((_a = account.automation_score) !== null && _a !== void 0 ? _a : 0, (_b = account.coordination_score) !== null && _b !== void 0 ? _b : 0);
    if (maxScore >= 0.8)
        return 'critical';
    if (maxScore >= 0.6)
        return 'elevated';
    if (maxScore >= 0.3)
        return 'moderate';
    return 'low';
}
exports.THREAT_COLORS = {
    low: { row: 'bg-gray-950', text: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500' },
    moderate: { row: 'bg-amber-950/20', text: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500' },
    elevated: { row: 'bg-red-950/20', text: 'text-red-400', border: 'border-red-500/30', bg: 'bg-red-500' },
    critical: { row: 'bg-red-950/40', text: 'text-red-300', border: 'border-red-400/40', bg: 'bg-red-400' },
};
exports.PLATFORM_BADGES = {
    x_twitter: { bg: 'bg-sky-900/60', text: 'text-sky-300', dot: 'bg-sky-400' },
    reddit: { bg: 'bg-orange-900/60', text: 'text-orange-300', dot: 'bg-orange-400' },
    facebook: { bg: 'bg-blue-900/60', text: 'text-blue-300', dot: 'bg-blue-400' },
    instagram: { bg: 'bg-pink-900/60', text: 'text-pink-300', dot: 'bg-pink-400' },
    telegram: { bg: 'bg-cyan-900/60', text: 'text-cyan-300', dot: 'bg-cyan-400' },
    youtube: { bg: 'bg-red-900/60', text: 'text-red-300', dot: 'bg-red-400' },
};
function truncateHash(hash) {
    if (!hash)
        return '--';
    if (hash.length <= 14)
        return hash;
    return "".concat(hash.slice(0, 8), "\u2026").concat(hash.slice(-4));
}
function formatRelativeTime(dateString) {
    var now = Date.now();
    var then = new Date(dateString).getTime();
    var diffMs = now - then;
    var diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60)
        return "".concat(diffSec, "s ago");
    var diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60)
        return "".concat(diffMin, "m ago");
    var diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24)
        return "".concat(diffHr, "h ago");
    var diffDays = Math.floor(diffHr / 24);
    if (diffDays < 30)
        return "".concat(diffDays, "d ago");
    var diffMonths = Math.floor(diffDays / 30);
    return "".concat(diffMonths, "mo ago");
}
function getRiskSummary(account) {
    var _a, _b;
    var auto = (_a = account.automation_score) !== null && _a !== void 0 ? _a : 0;
    var coord = (_b = account.coordination_score) !== null && _b !== void 0 ? _b : 0;
    var threat = getThreatLevel(account);
    if (auto >= 0.8 && coord >= 0.8) {
        return { label: 'Coordinated Bot', description: 'High automation and coordination signals indicate a bot operating as part of a coordinated network.', level: threat };
    }
    if (auto >= 0.8) {
        return { label: 'Automated Account', description: 'Strong automation indicators detected. Behavior patterns suggest non-human operation.', level: threat };
    }
    if (coord >= 0.8) {
        return { label: 'Coordinated Actor', description: 'High coordination score indicates participation in synchronized campaigns with other accounts.', level: threat };
    }
    if (auto >= 0.6 || coord >= 0.6) {
        return { label: 'Suspicious Activity', description: 'Elevated scores warrant further investigation. Some behavioral anomalies detected.', level: threat };
    }
    if (auto >= 0.3 || coord >= 0.3) {
        return { label: 'Low-level Anomalies', description: 'Minor behavioral signals detected. Monitor for escalation.', level: threat };
    }
    return { label: 'Normal Behavior', description: 'No significant anomalies detected. Account activity appears organic.', level: threat };
}
