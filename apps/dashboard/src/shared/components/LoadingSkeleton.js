"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoadingSkeleton = LoadingSkeleton;
var jsx_runtime_1 = require("react/jsx-runtime");
function LoadingSkeleton(_a) {
    var _b = _a.count, count = _b === void 0 ? 3 : _b, _c = _a.className, className = _c === void 0 ? 'h-16' : _c;
    return ((0, jsx_runtime_1.jsx)("div", { className: "space-y-3", children: Array.from({ length: count }).map(function (_, i) { return ((0, jsx_runtime_1.jsx)("div", { className: "animate-pulse rounded-lg bg-gray-800 ".concat(className) }, i)); }) }));
}
