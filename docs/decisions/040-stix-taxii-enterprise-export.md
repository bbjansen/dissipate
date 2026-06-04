# ADR-040: STIX/TAXII Enterprise Export

**Date**: 2026-05-19
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Enterprise customers — threat intelligence platforms, SOC teams, government CERT organizations — require Dissipate's campaign intelligence in a standardized, machine-readable format that integrates with their existing tooling. STIX (Structured Threat Information Expression) 2.1 and TAXII (Trusted Automated Exchange of Intelligence Information) 2.1 are the OASIS standards for threat intelligence sharing. STIX defines the data model; TAXII defines the transport protocol.

Dissipate's campaign detection pipeline produces structured data about coordinated inauthentic behavior campaigns: participating accounts, coordination signals, timing patterns, content clusters, and confidence scores. This data maps naturally to STIX 2.1 domain objects: campaigns map to `campaign` objects, coordinating accounts map to `threat-actor` objects, behavioral signatures map to `indicator` objects, and individual detections map to `sighting` objects.

Partial STIX compliance — using STIX-like JSON structures without conforming to the specification — creates integration failures when enterprise customers attempt to ingest the data into their STIX-compliant platforms (MISP, OpenCTI, ThreatConnect). The export must conform to the STIX 2.1 specification precisely.

## Decision

### STIX 2.1 Bundle Format

The `StixExporterService` (`apps/api/src/app/modules/enterprise/stix/stix-exporter.service.ts`) converts Dissipate campaign data into STIX 2.1 bundles. Each bundle contains:

| STIX Object Type     | Source Data                                         | Identifier                                               |
| -------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `campaign`           | Dissipate campaign record                           | Deterministic UUID v5 from campaign ID + namespace       |
| `threat-actor`       | Coordinating accounts in the campaign               | Deterministic UUID v5 from account pseudonym + namespace |
| `indicator`          | Coordination signals (co-timing, co-URL, text-hash) | Deterministic UUID v5 from signal type + parameters      |
| `sighting`           | Individual observations linked to the campaign      | Deterministic UUID v5 from observation ID + namespace    |
| `report`             | Campaign summary aggregating all objects            | Deterministic UUID v5 from campaign ID + "report"        |
| `marking-definition` | TLP marking (default: TLP:AMBER)                    | Standard TLP object ID                                   |

STIX object IDs use deterministic UUID v5 generation with a fixed Dissipate namespace UUID, per OASIS STIX 2.1 Section 2.9. This ensures the same campaign produces the same STIX IDs on repeated export, enabling consumers to detect updates to previously-ingested intelligence.

### TAXII 2.1 Endpoints

The `TaxiiController` (`apps/api/src/app/modules/enterprise/taxii/taxii.controller.ts`) implements TAXII 2.1 compliant endpoints:

| Endpoint                                          | Method | Purpose                          |
| ------------------------------------------------- | ------ | -------------------------------- |
| `/taxii2`                                         | GET    | Server discovery                 |
| `/taxii2/roots`                                   | GET    | API root listing                 |
| `/taxii2/roots/dissipate/collections`             | GET    | Collection listing               |
| `/taxii2/roots/dissipate/collections/:id/objects` | GET    | Object retrieval with pagination |

All TAXII responses use `Content-Type: application/taxii+json;version=2.1`. The objects endpoint supports `added_after` filtering and includes `X-TAXII-Date-Added-First` and `X-TAXII-Date-Added-Last` response headers for polling-based consumers.

### Enterprise API Key Guard

STIX/TAXII endpoints are protected by the `EnterpriseApiKeyGuard` (`libs/common/guards/enterprise-api-key.guard.ts`), which validates API keys with scope-based access control. Scopes include: `campaigns:read`, `stix:read`, `taxii:read`, `indicators:read`. An API key must have the appropriate scope to access the corresponding endpoint.

### Data Agreement Version Enforcement

Enterprise API keys are associated with a data use agreement version. Requests from keys linked to an expired agreement version receive a `403 Forbidden` response with a problem details body indicating the required agreement version. This ensures enterprise consumers have accepted the current terms governing how exported intelligence may be used, consistent with the fiduciary obligations in ADR-021.

## Consequences

### Positive

- STIX 2.1 compliance ensures Dissipate's campaign intelligence integrates directly with enterprise threat intelligence platforms (MISP, OpenCTI, ThreatConnect) without custom parsing or transformation.
- Deterministic STIX IDs enable consumers to detect updates to previously-ingested campaigns. Re-exporting a campaign produces the same object IDs, which STIX consumers interpret as updates rather than duplicates.
- Scope-based API key access provides fine-grained control over what enterprise consumers can access. A key scoped to `indicators:read` cannot access full campaign bundles.
- Data agreement version enforcement ensures regulatory compliance for intelligence sharing. Enterprise consumers cannot access data without a current agreement.

### Negative

- STIX 2.1 is a verbose format. A single campaign with 50 coordinating accounts and 200 indicators produces a bundle of several hundred objects. Pagination on the TAXII endpoint is required to prevent response size issues.
- Mapping Dissipate's coordination signals to STIX indicator patterns requires domain-specific translation. Not all Dissipate detection signals have natural STIX pattern representations; some are expressed as custom properties within the STIX `indicator` object's `extensions` field.

### Neutral

- The TAXII endpoint is read-only. Dissipate does not accept STIX intelligence from external sources via TAXII. Inbound intelligence sharing, if needed, would require a separate ingestion path.
- TLP marking defaults to TLP:AMBER. Enterprise customers may request TLP:WHITE exports for public sharing, which requires explicit configuration per API key.
