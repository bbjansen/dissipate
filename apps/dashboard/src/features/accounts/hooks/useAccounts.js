"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.useAccountList = useAccountList;
exports.useAccountDetail = useAccountDetail;
exports.useAccountObservations = useAccountObservations;
exports.useAccountEdges = useAccountEdges;
exports.useAccountScoreHistory = useAccountScoreHistory;
exports.useAccountCampaigns = useAccountCampaigns;
exports.useAccountEntities = useAccountEntities;
var react_query_1 = require("@tanstack/react-query");
var api_client_1 = require("@/shared/api/api.client");
function buildAccountQueryString(params) {
    var qs = new URLSearchParams();
    if (params.sort)
        qs.set('sort', params.sort);
    if (params.order)
        qs.set('order', params.order);
    if (params.page)
        qs.set('page', String(params.page));
    if (params.limit)
        qs.set('limit', String(params.limit));
    if (params.min_automation_score && params.min_automation_score > 0)
        qs.set('min_score', String(params.min_automation_score));
    if (params.min_coordination_score && params.min_coordination_score > 0)
        qs.set('min_coordination_score', String(params.min_coordination_score));
    if (params.platform)
        qs.set('platform', params.platform);
    if (params.q)
        qs.set('q', params.q);
    var str = qs.toString();
    return str ? "?".concat(str) : '';
}
function useAccountList(params) {
    if (params === void 0) { params = {}; }
    return (0, react_query_1.useQuery)({
        queryKey: ['accounts', params],
        queryFn: function () {
            return (0, api_client_1.apiClient)("/accounts".concat(buildAccountQueryString(params)));
        },
        staleTime: 30000,
    });
}
function useAccountDetail(id) {
    return (0, react_query_1.useQuery)({
        queryKey: ['account', id],
        queryFn: function () { return (0, api_client_1.apiClient)("/accounts/".concat(id)); },
        staleTime: 30000,
        enabled: Boolean(id),
    });
}
function useAccountObservations(id) {
    return (0, react_query_1.useQuery)({
        queryKey: ['account', id, 'observations'],
        queryFn: function () { return (0, api_client_1.apiClient)("/accounts/".concat(id, "/observations")); },
        staleTime: 30000,
        enabled: Boolean(id),
    });
}
function useAccountEdges(id) {
    return (0, react_query_1.useQuery)({
        queryKey: ['account', id, 'edges'],
        queryFn: function () { return (0, api_client_1.apiClient)("/accounts/".concat(id, "/edges")); },
        staleTime: 30000,
        enabled: Boolean(id),
    });
}
function useAccountScoreHistory(id) {
    return (0, react_query_1.useQuery)({
        queryKey: ['account', id, 'score-history'],
        queryFn: function () { return (0, api_client_1.apiClient)("/accounts/".concat(id, "/score-history")); },
        staleTime: 30000,
        enabled: Boolean(id),
    });
}
function useAccountCampaigns(id) {
    return (0, react_query_1.useQuery)({
        queryKey: ['account', id, 'campaigns'],
        queryFn: function () { return (0, api_client_1.apiClient)("/accounts/".concat(id, "/campaigns")); },
        staleTime: 30000,
        enabled: Boolean(id),
    });
}
function useAccountEntities(id) {
    return (0, react_query_1.useQuery)({
        queryKey: ['account', id, 'entities'],
        queryFn: function () { return (0, api_client_1.apiClient)("/accounts/".concat(id, "/entities")); },
        staleTime: 30000,
        enabled: Boolean(id),
    });
}
