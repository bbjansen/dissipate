# ADR-035: API Design Standards

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's API serves three distinct client types with different authentication mechanisms, pagination needs, and error handling requirements: (1) the Next.js dashboard, which uses JWT authentication and displays paginated tables, (2) the browser extension, which uses JWT authentication and performs cursor-based sync of score data, and (3) server-side collectors and workers, which use API keys for machine-to-machine authentication.

Without explicit standards, API design drifts across modules. Early endpoints used inconsistent error formats, mixed pagination styles, and ad-hoc input validation. This ADR establishes the conventions that all API endpoints must follow.

## Decision

### URI Versioning

All API endpoints are prefixed with `/v1/`. Version is part of the URI path, not a header. This provides explicit, visible versioning that is simple to route, cache, and document. When breaking changes are required, a `/v2/` prefix is introduced while `/v1/` continues to operate during the deprecation period.

### Error Format: RFC 9457

All error responses use the RFC 9457 (formerly RFC 7807) Problem Details format:

```json
{
  "type": "https://dissipate.io/errors/validation-failed",
  "title": "Validation Failed",
  "status": 422,
  "detail": "platform must be one of: x_twitter, mastodon, bluesky",
  "instance": "/v1/observations"
}
```

The `type` field is a URI that uniquely identifies the error class. The `instance` field identifies the specific request path. NestJS's global exception filter maps all application exceptions to this format.

### Authentication

| Client     | Mechanism           | Header                        | Token source                                                     |
| ---------- | ------------------- | ----------------------------- | ---------------------------------------------------------------- |
| Dashboard  | JWT (Bearer token)  | `Authorization: Bearer <jwt>` | Login flow, stored in httpOnly cookie                            |
| Extension  | JWT (Bearer token)  | `Authorization: Bearer <jwt>` | Account linking, stored in `chrome.storage.session`              |
| Collectors | API key             | `X-API-Key: <key>`            | Issued at service registration                                   |
| Enterprise | API key with scopes | `X-API-Key: <key>`            | Issued with scope-based access (`stix:read`, `taxii:read`, etc.) |

JWT validation and API key validation are implemented as NestJS guards. Endpoints declare their required auth mechanism via decorators. The enterprise API key guard enforces scope-based access for STIX/TAXII endpoints (see ADR-040).

### Pagination

**Cursor-based pagination** for extension-facing endpoints (e.g., shield score sync). The extension iterates through results using an opaque cursor returned in the response. This is efficient for large, frequently-changing datasets because it does not suffer from offset drift when new records are inserted.

```json
{
  "data": [...],
  "cursor": "eyJpZCI6IjEyMyJ9",
  "has_more": true
}
```

**Offset-based pagination** for dashboard-facing endpoints (e.g., reports, audit logs). The dashboard displays numbered pages in tables, which maps naturally to `limit` and `offset` parameters.

```json
{
  "data": [...],
  "total": 1523,
  "limit": 25,
  "offset": 50
}
```

Pagination parameters are validated via the shared `PaginatedQuery` DTO in `libs/common/database/pagination.dto.ts`.

### Input Validation

A global `ValidationPipe` is configured with `whitelist: true`, `forbidNonWhitelisted: true`, and `transform: true`. This strips unknown properties, rejects requests containing non-whitelisted fields, and transforms plain objects into DTO class instances with type coercion.

All DTOs use `class-validator` decorators for validation. No endpoint performs manual input validation.

## Consequences

### Positive

- URI versioning makes API version explicit in every request, simplifying debugging, logging, and routing.
- RFC 9457 error format provides machine-readable error classification (`type` URI) alongside human-readable messages (`detail`), enabling clients to handle errors programmatically without parsing message strings.
- The global ValidationPipe with `forbidNonWhitelisted: true` prevents mass-assignment vulnerabilities by rejecting unexpected fields at the framework level.
- Cursor-based pagination for the extension prevents the offset-drift problem during score sync, where new scores inserted between pages would cause duplicates or missed entries.

### Negative

- Maintaining two pagination styles (cursor and offset) adds complexity to the shared pagination library and requires endpoint authors to choose the correct style for their use case.
- RFC 9457 `type` URIs must be maintained as a registry of known error types. New error conditions require defining a new URI and documenting it.

### Neutral

- The ValidationPipe's `transform: true` option enables implicit type coercion (string query parameters to numbers), which simplifies client code but requires DTO authors to use correct type decorators to prevent unexpected coercion.
- API key authentication for collectors is a simpler mechanism than JWT but does not support token expiration or refresh. API key rotation requires redeploying the collector with the new key.
