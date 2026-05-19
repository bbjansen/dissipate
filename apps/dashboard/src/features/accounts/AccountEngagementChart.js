"use strict";
'use client';
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountEngagementChart = AccountEngagementChart;
var jsx_runtime_1 = require("react/jsx-runtime");
var react_1 = require("react");
var recharts_1 = require("recharts");
var useAccounts_1 = require("./hooks/useAccounts");
var LoadingSkeleton_1 = require("@/shared/components/LoadingSkeleton");
var METRICS = [
    { key: 'likes', color: '#ef4444', label: 'Likes' },
    { key: 'reposts', color: '#f97316', label: 'Reposts' },
    { key: 'replies', color: '#3b82f6', label: 'Replies' },
    { key: 'quotes', color: '#8b5cf6', label: 'Quotes' },
    { key: 'views', color: '#10b981', label: 'Views' },
];
function ChartTooltip(_a) {
    var active = _a.active, label = _a.label, payload = _a.payload;
    if (!active || !(payload === null || payload === void 0 ? void 0 : payload.length))
        return null;
    return ((0, jsx_runtime_1.jsxs)("div", { className: "rounded-lg border border-gray-700 bg-gray-800 px-4 py-3 text-xs shadow-xl", children: [(0, jsx_runtime_1.jsx)("p", { className: "mb-2 text-xs font-semibold text-gray-400", children: label }), payload.map(function (p) { return ((0, jsx_runtime_1.jsxs)("div", { className: "flex items-center justify-between gap-4 text-xs", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-1.5", children: [(0, jsx_runtime_1.jsx)("span", { className: "inline-block h-1.5 w-1.5 rounded-full", style: { backgroundColor: p.color } }), (0, jsx_runtime_1.jsx)("span", { className: "text-gray-400", children: p.name })] }), (0, jsx_runtime_1.jsx)("span", { className: "font-mono tabular-nums font-semibold", style: { color: p.color }, children: p.value.toLocaleString() })] }, p.dataKey)); })] }));
}
function AccountEngagementChart(_a) {
    var accountId = _a.accountId;
    var _b = (0, useAccounts_1.useAccountObservations)(accountId), data = _b.data, isLoading = _b.isLoading, isError = _b.isError, refetch = _b.refetch;
    var _c = (0, react_1.useState)(new Set()), hiddenMetrics = _c[0], setHiddenMetrics = _c[1];
    var chartData = (0, react_1.useMemo)(function () {
        var _a, _b, _c, _d, _e, _f;
        var observations = (_a = data === null || data === void 0 ? void 0 : data.data) !== null && _a !== void 0 ? _a : [];
        var buckets = {};
        for (var _i = 0, observations_1 = observations; _i < observations_1.length; _i++) {
            var obs = observations_1[_i];
            var day = obs.observed_at.slice(0, 10);
            if (!buckets[day]) {
                buckets[day] = { date: day, likes: 0, reposts: 0, replies: 0, quotes: 0, views: 0 };
            }
            buckets[day].likes += (_b = obs.likes) !== null && _b !== void 0 ? _b : 0;
            buckets[day].reposts += (_c = obs.reposts) !== null && _c !== void 0 ? _c : 0;
            buckets[day].replies += (_d = obs.replies) !== null && _d !== void 0 ? _d : 0;
            buckets[day].quotes += (_e = obs.quotes) !== null && _e !== void 0 ? _e : 0;
            buckets[day].views += (_f = obs.views) !== null && _f !== void 0 ? _f : 0;
        }
        return Object.values(buckets)
            .sort(function (a, b) { return a.date.localeCompare(b.date); })
            .map(function (p) { return (__assign(__assign({}, p), { date: new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) })); });
    }, [data]);
    var handleLegendClick = (0, react_1.useCallback)(function (data) {
        var key = data.dataKey;
        if (!key)
            return;
        setHiddenMetrics(function (prev) {
            var next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            }
            else {
                next.add(key);
            }
            return next;
        });
    }, []);
    if (isLoading) {
        return (0, jsx_runtime_1.jsx)(LoadingSkeleton_1.LoadingSkeleton, { count: 1, className: "h-[200px]" });
    }
    if (isError) {
        return ((0, jsx_runtime_1.jsxs)("div", { className: "text-center", children: [(0, jsx_runtime_1.jsx)("p", { className: "text-xs text-red-400", children: "Failed to load engagement data." }), (0, jsx_runtime_1.jsx)("button", { onClick: function () { return refetch(); }, className: "mt-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-xs text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700", children: "Retry" })] }));
    }
    if (chartData.length === 0) {
        return ((0, jsx_runtime_1.jsx)("p", { className: "py-8 text-center text-xs text-gray-600", children: "No engagement data for this account." }));
    }
    return ((0, jsx_runtime_1.jsxs)("div", { className: "rounded-lg bg-white/[0.02] p-4", children: [(0, jsx_runtime_1.jsx)("h3", { className: "mb-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400", children: "Engagement Over Time" }), (0, jsx_runtime_1.jsx)(recharts_1.ResponsiveContainer, { width: "100%", height: 200, children: (0, jsx_runtime_1.jsxs)(recharts_1.LineChart, { data: chartData, margin: { top: 5, right: 10, bottom: 5, left: 0 }, children: [(0, jsx_runtime_1.jsx)(recharts_1.XAxis, { dataKey: "date", tick: { fontSize: 9, fill: '#6b7280' }, tickLine: false, axisLine: { stroke: '#374151' } }), (0, jsx_runtime_1.jsx)(recharts_1.YAxis, { tick: { fontSize: 9, fill: '#6b7280' }, tickLine: false, axisLine: { stroke: '#374151' }, allowDecimals: false }), (0, jsx_runtime_1.jsx)(recharts_1.Tooltip, { content: (0, jsx_runtime_1.jsx)(ChartTooltip, {}) }), (0, jsx_runtime_1.jsx)(recharts_1.Legend, { wrapperStyle: { fontSize: 11, paddingTop: '8px', cursor: 'pointer' }, iconType: "circle", iconSize: 8, onClick: handleLegendClick, formatter: function (value, entry) {
                                var key = entry.dataKey;
                                var dimmed = key ? hiddenMetrics.has(key) : false;
                                return ((0, jsx_runtime_1.jsx)("span", { className: "text-gray-400", style: { opacity: dimmed ? 0.3 : 1 }, children: value }));
                            } }), METRICS.map(function (m) { return ((0, jsx_runtime_1.jsx)(recharts_1.Line, { type: "monotone", dataKey: m.key, name: m.label, stroke: m.color, strokeWidth: 1.5, dot: false, activeDot: { r: 3, strokeWidth: 1.5, stroke: m.color, fill: '#111827' }, hide: hiddenMetrics.has(m.key), isAnimationActive: false }, m.key)); })] }) })] }));
}
