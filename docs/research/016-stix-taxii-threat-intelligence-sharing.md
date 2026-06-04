# 016 — STIX/TAXII: Threat Intelligence Sharing Formats

**Date**: 2026-05-17
**Status**: Active
**Tags**: `STIX`, `TAXII`, `threat-intelligence`, `CTI`, `interoperability`, `export`

---

## Context

Dissipate's Enterprise tier includes STIX/TAXII feeds as a premium feature, enabling institutional buyers (trust-and-safety teams, government agencies, threat intelligence platforms) to ingest Dissipate's CIB campaign data into existing CTI workflows. This document covers the STIX 2.1 object model, how CIB campaign data maps to STIX objects, TAXII 2.1 server architecture, and the practical limitations of using a format designed for malware/IOC sharing in a social media coordination context.

## 1. STIX 2.1 Object Model

### Key Finding

**STIX 2.1's Campaign, Threat Actor, and Relationship objects map naturally to Dissipate's campaign model. The Indicator object (designed for IOCs like IP addresses and file hashes) is the weakest fit for social behavioral signals, but can be adapted using custom properties and pattern extensions.**

### Core STIX Domain Objects (SDOs)

| SDO                | Purpose                                                    | CIB relevance                                              |
| ------------------ | ---------------------------------------------------------- | ---------------------------------------------------------- |
| `campaign`         | A grouping of behaviors believed to have common intent     | Maps directly to Dissipate's `campaigns` table             |
| `threat-actor`     | Individuals or groups responsible for malicious actions    | Maps to coordinated account clusters                       |
| `identity`         | Individuals, organizations, or groups                      | Platform + pseudonymized account cluster identifier        |
| `indicator`        | Pattern that detects adversary behavior                    | Temporal co-action patterns, text templates, URL clusters  |
| `relationship`     | Typed link between two SDOs                                | Maps to Dissipate's `edges` table                          |
| `sighting`         | Observation of an indicator or campaign activity           | Maps to Dissipate's `observations` with detection triggers |
| `note`             | Analyst commentary                                         | Maps to analyst `review_notes` on campaigns                |
| `report`           | Collection of SDOs forming a finished intelligence product | Maps to published campaign reports                         |
| `malware-analysis` | Not directly applicable to CIB                             | —                                                          |

### STIX Relationship Types

Standard STIX relationship types applicable to CIB:

- `campaign` -[`attributed-to`]-> `threat-actor`
- `threat-actor` -[`uses`]-> `campaign`
- `indicator` -[`indicates`]-> `campaign`
- `sighting` -[`sighting-of`]-> `indicator`
- `campaign` -[`targets`]-> `identity` (targeted entities)

### Custom Properties for CIB Signals

STIX 2.1 allows custom properties (prefixed with `x_`) for domain-specific extensions:

```json
{
  "type": "campaign",
  "spec_version": "2.1",
  "id": "campaign--f81d4fae-7dec-11d0-a765-00a0c91e6bf6",
  "created": "2026-05-15T12:00:00Z",
  "modified": "2026-05-17T08:30:00Z",
  "name": "2026-05 Pro-X Immigration Wave",
  "description": "Coordinated inauthentic campaign promoting anti-immigration narratives across X and Telegram",
  "first_seen": "2026-05-10T00:00:00Z",
  "last_seen": "2026-05-17T08:00:00Z",
  "objective": "Narrative amplification — immigration policy",
  "aliases": ["dissipate-2026-05-imm-wave"],
  "x_dissipate_coordination_score": 0.87,
  "x_dissipate_account_count": 342,
  "x_dissipate_observation_count": 12847,
  "x_dissipate_platforms": ["x_twitter", "telegram"],
  "x_dissipate_coordination_types": ["co_posts_text", "co_timing", "co_posts_url"],
  "x_dissipate_mean_time_delta_s": 4.2,
  "x_dissipate_primary_narratives": ["border_crime", "migrant_invasion"],
  "x_dissipate_primary_hashtags": ["#StopTheInvasion", "#BorderCrisis"],
  "x_dissipate_confidence_breakdown": {
    "structural": 0.91,
    "temporal": 0.88,
    "content": 0.74,
    "behavioral": 0.82
  }
}
```

### STIX Indicator for CIB Patterns

STIX Indicators use the STIX Pattern Language (SPL) to describe detection patterns. SPL is designed for IOC matching (IP addresses, file hashes, domain names), but can be extended:

```json
{
  "type": "indicator",
  "spec_version": "2.1",
  "id": "indicator--...",
  "name": "Co-timing coordination pattern",
  "description": "Multiple accounts posting identical hashtag set within 30-second window",
  "pattern_type": "stix",
  "pattern": "[network-traffic:dst_ref.type = 'domain-name' AND ...]",
  "valid_from": "2026-05-10T00:00:00Z",
  "x_dissipate_pattern_type": "temporal_co_action",
  "x_dissipate_detection_method": "co_timing",
  "x_dissipate_window_size_s": 30,
  "x_dissipate_min_account_count": 3,
  "x_dissipate_platform": "x_twitter"
}
```

SPL cannot natively express social behavioral patterns (posting timestamps, hashtag co-occurrence). Custom properties carry the machine-readable signal; the `pattern` field contains a placeholder or omits the formal SPL expression for behavioral indicators.

## 2. STIX Bundle Structure

### Key Finding

**STIX Bundles are the unit of exchange — a single JSON document containing all related SDOs. Dissipate's campaign export should produce a self-contained bundle with the campaign, related threat-actor clusters, indicators, and sightings.**

### Campaign Export Bundle

```json
{
  "type": "bundle",
  "id": "bundle--...",
  "objects": [
    { "type": "campaign", "id": "campaign--...", ... },
    { "type": "threat-actor", "id": "threat-actor--...",
      "name": "Cluster-2026-05-A",
      "description": "342 pseudonymized accounts in coordinated group",
      "sophistication": "minimal",
      "resource_level": "individual",
      "x_dissipate_account_pseudonyms": ["hmac:abc123", "hmac:def456"] },
    { "type": "relationship", "id": "relationship--...",
      "relationship_type": "attributed-to",
      "source_ref": "campaign--...",
      "target_ref": "threat-actor--..." },
    { "type": "indicator", "id": "indicator--...", ... },
    { "type": "sighting", "id": "sighting--...",
      "sighting_of_ref": "indicator--...",
      "first_seen": "2026-05-10T00:00:00Z",
      "last_seen": "2026-05-17T08:00:00Z",
      "count": 12847,
      "x_dissipate_platform": "x_twitter" },
    { "type": "report", "id": "report--...",
      "name": "Dissipate CIB Campaign Report: 2026-05 Pro-X Immigration Wave",
      "published": "2026-05-17T10:00:00Z",
      "object_refs": ["campaign--...", "threat-actor--...", "indicator--..."] }
  ]
}
```

### Privacy Constraints on STIX Export

Dissipate's STIX output must not expose individual pseudonymized identifiers in ways that could enable re-identification:

- Threat actor objects contain aggregate statistics, not individual account identifiers
- Sighting counts but not individual sighting details (observer identifiers would be Dissipate's collector IDs, which must not be exposed)
- No platform-specific user IDs in any exported field
- URLs shared by coordinated accounts are included if already public (they appeared in public posts)
- Campaign export always includes `x_dissipate_coordination_score >= 0.7` threshold to prevent low-confidence false positives from entering the threat intelligence ecosystem

## 3. TAXII 2.1 Server Architecture

### Key Finding

**TAXII 2.1 defines a REST API for threat intelligence sharing. Implementing a TAXII Collection endpoint over Dissipate's campaigns table enables direct integration with all TAXII-compatible CTI platforms (OpenCTI, MISP, ThreatConnect, Anomali, Recorded Future) without requiring custom connectors.**

### TAXII 2.1 Endpoints

TAXII 2.1 defines four required endpoints and two optional ones:

```
GET  /taxii2/                          Discovery — server capabilities
GET  /taxii2/roots/                    API roots
GET  /taxii2/roots/{api-root}/         API root information
GET  /taxii2/roots/{api-root}/collections/                Collections list
GET  /taxii2/roots/{api-root}/collections/{id}/           Collection info
GET  /taxii2/roots/{api-root}/collections/{id}/objects/   Get objects (paginated)
POST /taxii2/roots/{api-root}/collections/{id}/objects/   Push objects (write)
GET  /taxii2/roots/{api-root}/collections/{id}/manifest/  Object manifest
```

### Collection Structure for Dissipate

```
API Root: dissipate
Collections:
  - id: confirmed-campaigns
    title: "Dissipate — Confirmed CIB Campaigns"
    description: "STIX bundles for confirmed CIB campaigns (analyst-verified)"
    can_read: true
    can_write: false
    media_types: ["application/taxii+json;version=2.1"]

  - id: detected-campaigns
    title: "Dissipate — Auto-Detected Campaigns"
    description: "STIX bundles for algorithmically detected campaigns (unverified)"
    can_read: true
    can_write: false
    media_types: ["application/taxii+json;version=2.1"]

  - id: indicators
    title: "Dissipate — CIB Indicators"
    description: "STIX Indicator objects for active coordination patterns"
    can_read: true
    can_write: false
    media_types: ["application/taxii+json;version=2.1"]
```

### Authentication and Access Control

TAXII 2.1 requires authentication for all requests. Dissipate's TAXII endpoint should use the same API key authentication as the REST API:

```
Authorization: ApiKey <enterprise_api_key>
```

Enterprise tier customers receive TAXII access. Collection access is scoped to the customer's subscription:

- Enterprise: access to `confirmed-campaigns`, `detected-campaigns`, `indicators`
- Analyst tier (future): read access to `confirmed-campaigns` only

### Implementation in NestJS

TAXII 2.1 can be implemented as a NestJS controller module:

```typescript
@Controller('taxii2')
export class TaxiiController {
  @Get('roots/dissipate/collections/:collectionId/objects')
  @UseGuards(ApiKeyGuard, TaxiiTierGuard)
  async getObjects(
    @Param('collectionId') collectionId: string,
    @Query('added_after') addedAfter: string,
    @Query('limit') limit = '100',
    @Headers('Accept') accept: string
  ): Promise<TaxiiEnvelope> {
    // Validate Accept header: must be application/taxii+json;version=2.1
    // Query campaigns from PostgreSQL filtered by addedAfter and limit
    // Map to STIX bundles
    // Return TaxiiEnvelope with X-TAXII-Date-Added-First and Last headers
  }
}
```

The `added_after` query parameter enables incremental polling: TAXII clients poll every N minutes and request only objects added since their last poll timestamp.

## 4. Integration with Existing CTI Platforms

### MISP Integration

MISP (Malware Information Sharing Platform) supports TAXII 2.1 as a feed source via the MISP TAXII module. A Dissipate TAXII feed can be added as a MISP feed source and will automatically import campaigns as MISP events.

MISP also has a native STIX 2.1 import capability. For MISP-specific integrations, STIX bundles can be imported directly without TAXII.

### OpenCTI Integration

OpenCTI supports TAXII 2.1 as both an ingestion and publication mechanism. Dissipate campaigns imported into OpenCTI automatically create OpenCTI threat intelligence objects (Campaigns, Intrusion Sets, Indicators) with the custom property extensions preserved in the OpenCTI metadata layer.

### ThreatConnect and Anomali

Both ThreatConnect and Anomali support TAXII 2.1 polling. Enterprise customers using these platforms can configure a Dissipate TAXII feed source without any custom connector code.

## 5. Limitations of STIX for Social CIB

### Key Finding

**STIX 2.1 was designed for malware/network intrusion intelligence. Behavioral social media signals are a poor fit for STIX's IOC-centric pattern language. Custom properties are the practical workaround, but reduce interoperability with STIX-native tools that do not process custom properties.**

### Specific Limitations

| STIX concept             | CIB adaptation problem                                                                                | Workaround                                                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Indicator patterns (SPL) | SPL cannot express social behavioral patterns (hashtag co-occurrence, temporal co-action)             | Use custom `x_dissipate_*` properties for machine-readable patterns; SPL field contains description                |
| Threat Actor identity    | Platform account pseudonyms are not stable STIX identities                                            | Use aggregate cluster objects; avoid per-account STIX identity objects                                             |
| Sighting                 | STIX sighting is a first-class event model; social sightings are count-only (no individual user data) | Use count field; omit observer details                                                                             |
| Marking definitions      | STIX has TLP marking for classification; Dissipate data has privacy sensitivity, not classification   | Use TLP:WHITE or TLP:GREEN for public campaigns; TLP:AMBER for unconfirmed                                         |
| Versioning               | STIX objects are versioned by modified timestamp; Dissipate campaigns evolve continuously             | Publish new STIX object versions when coordination_score or status changes; maintain STIX ID ↔ campaign_id mapping |

### Interoperability Reality

**Abraham et al. (Journal of Cybersecurity, Oxford, 2025)** — "Promoting research on cyber threat intelligence sharing in ecosystems":

- Non-technical factors (trust, legal frameworks, organizational culture) dominate CTI sharing outcomes as much as technical standards
- STIX/TAXII interoperability remains a barrier for smaller organizations; most sharing still happens via email and PDFs
- Hub-spoke (TAXII server) model works for institutional buyers who have CTI teams; peer-to-peer is impractical at scale

This suggests Dissipate's STIX/TAXII offering targets the institutional segment (government, large NGOs, ISAC members) that already has CTI tooling. For smaller organizations (regional newsrooms, smaller NGOs), a simpler JSON/CSV export is more practical.

## Sources

- [OASIS STIX 2.1 Specification](https://docs.oasis-open.org/cti/stix/v2.1/stix-v2.1.html)
- [OASIS TAXII 2.1 Specification](https://docs.oasis-open.org/cti/taxii/v2.1/taxii-v2.1.html)
- [STIX/TAXII Documentation (CISA)](https://www.cisa.gov/resources-tools/resources/introduction-stix-and-taxii)
- [MISP TAXII Module](https://github.com/MISP/misp-taxii-server)
- [OpenCTI TAXII Integration](https://docs.opencti.io/latest/deployment/connectors/)
- [Abraham et al. — Promoting research on CTI sharing in ecosystems (Oxford, 2025)](https://academic.oup.com/cybersecurity/article/11/1/tyaf016/8244123)
- [STIX Pattern Language](https://docs.oasis-open.org/cti/stix/v2.1/os/stix-v2.1-os.html#_e8slinrhc7vv)
- [TLP Definitions (FIRST)](https://www.first.org/tlp/)
- [MISP Project](https://www.misp-project.org/)
- [OpenCTI Platform](https://www.opencti.io/)
- [ThreatConnect TAXII](https://docs.threatconnect.com/en/latest/rest_api/v3/taxii/)
