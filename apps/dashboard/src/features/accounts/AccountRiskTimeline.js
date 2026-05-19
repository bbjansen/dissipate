"use strict";
'use client';
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountRiskTimeline = AccountRiskTimeline;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var recharts_1 = require("recharts");
var useAccounts_1 = require("./hooks/useAccounts");
var LoadingSkeleton_1 = require("@/shared/components/LoadingSkeleton");
var CATEGORY_COLORS = {
    social_unrest: '#ef4444',
    election_integrity: '#f97316',
    health: '#3b82f6',
    economic: '#eab308',
    military: '#10b981',
    immigration: '#8b5cf6',
    other: '#6b7280',
};
function ChartTooltip(_a) {
    var _b, _c, _d;
    var active = _a.active, payload = _a.payload;
    if (!active || !(payload === null || payload === void 0 ? void 0 : payload.length))
        return null;
    var point = payload[0].payload;
    return ((0, jsx_runtime_1.jsxs)("div", { className: "rounded-lg border border-gray-700 bg-gray-800 px-4 py-3 text-xs shadow-xl", children: [(0, jsx_runtime_1.jsx)("p", { className: "mb-2 text-xs font-semibold text-gray-400", children: point.date }), point.automation_score != null && ((0, jsx_runtime_1.jsxs)("div", { className: "flex items-center justify-between gap-4 text-xs", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-1.5", children: [(0, jsx_runtime_1.jsx)("span", { className: "inline-block h-1.5 w-1.5 rounded-full bg-red-500" }), (0, jsx_runtime_1.jsx)("span", { className: "text-gray-400", children: "Automation" })] }), (0, jsx_runtime_1.jsx)("span", { className: "font-mono tabular-nums font-semibold text-red-400", children: point.automation_score.toFixed(3) })] })), point.coordination_score != null && ((0, jsx_runtime_1.jsxs)("div", { className: "flex items-center justify-between gap-4 text-xs", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-1.5", children: [(0, jsx_runtime_1.jsx)("span", { className: "inline-block h-1.5 w-1.5 rounded-full bg-cyan-500" }), (0, jsx_runtime_1.jsx)("span", { className: "text-gray-400", children: "Coordination" })] }), (0, jsx_runtime_1.jsx)("span", { className: "font-mono tabular-nums font-semibold text-cyan-400", children: point.coordination_score.toFixed(3) })] })), point.obsCategory && ((0, jsx_runtime_1.jsxs)("div", { className: "mt-1 flex items-center gap-1.5 border-t border-gray-700 pt-1 text-xs", children: [(0, jsx_runtime_1.jsx)("span", { className: "inline-block h-1.5 w-1.5 rounded-full", style: { backgroundColor: (_b = CATEGORY_COLORS[point.obsCategory]) !== null && _b !== void 0 ? _b : '#6b7280' } }), (0, jsx_runtime_1.jsx)("span", { className: "text-gray-400", children: (_d = (_c = point.obsType) === null || _c === void 0 ? void 0 : _c.replace(/_/g, ' ')) !== null && _d !== void 0 ? _d : 'Observation' }), (0, jsx_runtime_1.jsx)("span", { className: "text-gray-600", children: point.obsCategory.replace(/_/g, ' ') })] }))] }));
}
function ObservationDot(_a) {
    var _b;
    var cx = _a.cx, cy = _a.cy, payload = _a.payload;
    if (cx == null || cy == null || !(payload === null || payload === void 0 ? void 0 : payload.obsCategory))
        return null;
    var color = (_b = CATEGORY_COLORS[payload.obsCategory]) !== null && _b !== void 0 ? _b : '#6b7280';
    return ((0, jsx_runtime_1.jsx)("circle", { cx: cx, cy: cy, r: 4, fill: color, fillOpacity: 0.8, stroke: color, strokeWidth: 1, strokeOpacity: 0.4 }));
}
function AccountRiskTimeline(_a) {
    var accountId = _a.accountId;
    var _b = (0, useAccounts_1.useAccountScoreHistory)(accountId), snapshots = _b.data, scoresLoading = _b.isLoading, scoresError = _b.isError;
    var _c = (0, useAccounts_1.useAccountObservations)(accountId), obsData = _c.data, obsLoading = _c.isLoading, obsError = _c.isError, refetch = _c.refetch;
    var isLoading = scoresLoading || obsLoading;
    var isError = scoresError || obsError;
    var _d = (0, react_1.useMemo)(function () {
        var _a;
        var scoreList = snapshots !== null && snapshots !== void 0 ? snapshots : [];
        var obsList = (_a = obsData === null || obsData === void 0 ? void 0 : obsData.data) !== null && _a !== void 0 ? _a : [];
        var sp = scoreList.map(function (s) {
            var d = new Date(s.computed_at);
            return {
                date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                timestamp: d.getTime(),
                automation_score: s.automation_score,
                coordination_score: s.coordination_score,
            };
        }).sort(function (a, b) { return a.timestamp - b.timestamp; });
        var op = obsList.map(function (obs) {
            var _a;
            var d = new Date(obs.observed_at);
            return {
                date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                timestamp: d.getTime(),
                observation: 0.5,
                obsCategory: (_a = obs.narrative_category) !== null && _a !== void 0 ? _a : 'other',
                obsType: obs.obs_type,
            };
        }).sort(function (a, b) { return a.timestamp - b.timestamp; });
        return { scorePoints: sp, observationPoints: op };
    }, [snapshots, obsData]), scorePoints = _d.scorePoints, observationPoints = _d.observationPoints;
    // Merge into a single sorted timeline for the x-axis
    var chartData = (0, react_1.useMemo)(function () {
        var allPoints = __spreadArray(__spreadArray([], scorePoints, true), observationPoints, true);
        allPoints.sort(function (a, b) { return a.timestamp - b.timestamp; });
        return allPoints;
    }, [scorePoints, observationPoints]);
    if (isLoading) {
        return (0, jsx_runtime_1.jsx)(LoadingSkeleton_1.LoadingSkeleton, { count: 1, className: "h-[200px]" });
    }
    if (isError) {
        return ((0, jsx_runtime_1.jsxs)("div", { className: "text-center", children: [(0, jsx_runtime_1.jsx)("p", { className: "text-xs text-red-400", children: "Failed to load risk timeline data." }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return refetch(); }, className: "mt-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-xs text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700", children: "Retry" })] }));
    }
    if (chartData.length === 0) {
        return ((0, jsx_runtime_1.jsx)("p", { className: "py-8 text-center text-xs text-gray-600", children: "No risk timeline data for this account." }));
    }
    return ((0, jsx_runtime_1.jsxs)("div", { className: "rounded-lg bg-white/[0.02] p-4", children: [(0, jsx_runtime_1.jsx)("h3", { className: "mb-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400", children: "Risk Timeline" }), (0, jsx_runtime_1.jsx)(recharts_1.ResponsiveContainer, { width: "100%", height: 200, children: (0, jsx_runtime_1.jsxs)(recharts_1.ComposedChart, { data: chartData, margin: { top: 5, right: 10, bottom: 5, left: 0 }, children: [(0, jsx_runtime_1.jsxs)("defs", { children: [(0, jsx_runtime_1.jsxs)("linearGradient", { id: "riskAutoGradient", x1: "0", y1: "0", x2: "0", y2: "1", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "5%", stopColor: "#ef4444", stopOpacity: 0.2 }), (0, jsx_runtime_1.jsx)("stop", { offset: "95%", stopColor: "#ef4444", stopOpacity: 0 })] }), (0, jsx_runtime_1.jsxs)("linearGradient", { id: "riskCoordGradient", x1: "0", y1: "0", x2: "0", y2: "1", children: [(0, jsx_runtime_1.jsx)("stop", { offset: "5%", stopColor: "#06b6d4", stopOpacity: 0.2 }), (0, jsx_runtime_1.jsx)("stop", { offset: "95%", stopColor: "#06b6d4", stopOpacity: 0 })] })] }), (0, jsx_runtime_1.jsx)(recharts_1.XAxis, { dataKey: "date", tick: { fontSize: 9, fill: '#6b7280' }, tickLine: false, axisLine: { stroke: '#374151' } }), (0, jsx_runtime_1.jsx)(recharts_1.YAxis, { domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], tick: { fontSize: 9, fill: '#6b7280' }, tickLine: false, axisLine: { stroke: '#374151' } }), (0, jsx_runtime_1.jsx)(recharts_1.Tooltip, { content: (0, jsx_runtime_1.jsx)(ChartTooltip, {}) }), (0, jsx_runtime_1.jsx)(recharts_1.Legend, { wrapperStyle: { fontSize: 11, paddingTop: '8px' }, iconType: "circle", iconSize: 8, formatter: function (value) { return ((0, jsx_runtime_1.jsx)("span", { className: "text-gray-400", children: value })); } }), (0, jsx_runtime_1.jsx)(recharts_1.Area, { type: "monotone", dataKey: "automation_score", name: "Automation", stroke: "#ef4444", strokeWidth: 1.5, fill: "url(#riskAutoGradient)", dot: false, connectNulls: true, isAnimationActive: false }), (0, jsx_runtime_1.jsx)(recharts_1.Area, { type: "monotone", dataKey: "coordination_score", name: "Coordination", stroke: "#06b6d4", strokeWidth: 1.5, fill: "url(#riskCoordGradient)", dot: false, connectNulls: true, isAnimationActive: false }), (0, jsx_runtime_1.jsx)(recharts_1.Scatter, { dataKey: "observation", name: "Observations", shape: (0, jsx_runtime_1.jsx)(ObservationDot, {}), isAnimationActive: false })] }) }), (0, jsx_runtime_1.jsx)("div", { className: "mt-2 flex flex-wrap gap-2 border-t border-gray-800 pt-2", children: Object.entries(CATEGORY_COLORS).map(function (_a) {
                    var cat = _a[0], color = _a[1];
                    return ((0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-1 text-[9px] text-gray-500", children: [(0, jsx_runtime_1.jsx)("span", { className: "inline-block h-1.5 w-1.5 rounded-full", style: { backgroundColor: color } }), cat.replace(/_/g, ' ')] }, cat));
                }) })] }));
}
