"use strict";
var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        if (typeof b !== "function" && b !== null)
            throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiError = void 0;
exports.getAccessToken = getAccessToken;
exports.getRefreshToken = getRefreshToken;
exports.setTokens = setTokens;
exports.clearTokens = clearTokens;
exports.apiClient = apiClient;
var BASE_URL = (_a = process.env.NEXT_PUBLIC_API_URL) !== null && _a !== void 0 ? _a : 'http://localhost:3000';
var API_PREFIX = '/v1';
var TOKEN_KEY = 'dissipate_access_token';
var REFRESH_KEY = 'dissipate_refresh_token';
var ApiError = /** @class */ (function (_super) {
    __extends(ApiError, _super);
    function ApiError(status, message) {
        var _this = _super.call(this, message) || this;
        _this.status = status;
        _this.name = 'ApiError';
        return _this;
    }
    return ApiError;
}(Error));
exports.ApiError = ApiError;
function getAccessToken() {
    if (typeof window === 'undefined')
        return null;
    return localStorage.getItem(TOKEN_KEY);
}
function getRefreshToken() {
    if (typeof window === 'undefined')
        return null;
    return localStorage.getItem(REFRESH_KEY);
}
function setTokens(access, refresh) {
    localStorage.setItem(TOKEN_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
}
function clearTokens() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
}
function apiClient(path_1) {
    return __awaiter(this, arguments, void 0, function (path, options) {
        var _a, method, body, _b, headers, token, authHeaders, fetchOptions, versionedPath, res, refreshed, data;
        var _c;
        if (options === void 0) { options = {}; }
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    _a = options.method, method = _a === void 0 ? 'GET' : _a, body = options.body, _b = options.headers, headers = _b === void 0 ? {} : _b;
                    token = getAccessToken();
                    authHeaders = token ? { Authorization: "Bearer ".concat(token) } : {};
                    fetchOptions = {
                        method: method,
                        credentials: 'include',
                        headers: __assign(__assign({}, authHeaders), headers),
                    };
                    if (body !== undefined) {
                        fetchOptions.headers = __assign(__assign({}, fetchOptions.headers), { 'Content-Type': 'application/json' });
                        fetchOptions.body = JSON.stringify(body);
                    }
                    versionedPath = path.startsWith('/v1/') ? path : "".concat(API_PREFIX).concat(path);
                    return [4 /*yield*/, fetch("".concat(BASE_URL).concat(versionedPath), fetchOptions)];
                case 1:
                    res = _d.sent();
                    if (!(res.status === 401 && token)) return [3 /*break*/, 3];
                    return [4 /*yield*/, tryRefresh()];
                case 2:
                    refreshed = _d.sent();
                    if (refreshed)
                        return [2 /*return*/, apiClient(path, options)];
                    clearTokens();
                    _d.label = 3;
                case 3:
                    if (!!res.ok) return [3 /*break*/, 5];
                    return [4 /*yield*/, res.json().catch(function () { return ({ message: res.statusText }); })];
                case 4:
                    data = _d.sent();
                    throw new ApiError(res.status, (_c = data.message) !== null && _c !== void 0 ? _c : res.statusText);
                case 5: return [2 /*return*/, res.json()];
            }
        });
    });
}
function tryRefresh() {
    return __awaiter(this, void 0, void 0, function () {
        var refreshToken, res, data, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    refreshToken = getRefreshToken();
                    if (!refreshToken)
                        return [2 /*return*/, false];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, , 5]);
                    return [4 /*yield*/, fetch("".concat(BASE_URL).concat(API_PREFIX, "/auth/refresh"), {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ refresh_token: refreshToken }),
                        })];
                case 2:
                    res = _b.sent();
                    if (!res.ok)
                        return [2 /*return*/, false];
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _b.sent();
                    setTokens(data.access_token, data.refresh_token);
                    return [2 /*return*/, true];
                case 4:
                    _a = _b.sent();
                    return [2 /*return*/, false];
                case 5: return [2 /*return*/];
            }
        });
    });
}
