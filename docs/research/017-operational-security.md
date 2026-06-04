# 017 — Operational Security: Protecting Dissipate's Infrastructure from Threat Actor Retaliation

**Date**: 2026-05-17
**Status**: Active
**Tags**: `operational-security`, `threat-model`, `DDoS`, `opsec`, `infrastructure`, `adversarial`

---

## Context

Dissipate exposes the operations of state-affiliated and criminal CIB campaigns. Threat actors with significant technical resources who discover their campaigns are being tracked have strong incentives to disrupt, degrade, or neutralize the platform. This document covers the threat model for Dissipate's own infrastructure, defensive architecture, and operational security practices informed by documented attacks on similar organizations.

## 1. Threat Model

### Key Finding

**The most likely attacks against Dissipate are not technically sophisticated exploits — they are availability attacks (DDoS), legal and regulatory harassment, and platform-side disruption (account bans, domain blocks). Sophisticated actors may also attempt to corrupt the detection pipeline through Sybil contributor networks.**

### Threat Actor Categories

| Category                            | Motivation                                | Capabilities                           | Likely attacks                                                                 |
| ----------------------------------- | ----------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------ |
| State-affiliated APT groups         | Suppress exposure of influence operations | High (nation-state resources)          | DDoS, legal pressure, infrastructure compromise, platform lobbying for removal |
| Criminal CIB-as-a-service operators | Protect commercial revenue                | Medium (professional criminal tools)   | DDoS, Sybil contributor poisoning, domain abuse reports                        |
| Political campaign operators        | Suppress exposure of coordination         | Low-Medium (hired technical help)      | Legal threats, platform complaints, social engineering                         |
| Hacktivists aligned with CIB actors | Ideological disruption                    | Variable                               | DDoS, defacement attempts, data leak claims                                    |
| Platform actors (indirect)          | Limit data collection                     | High (legal teams, technical controls) | ToS enforcement, API blocking, legal notices                                   |

### Documented Precedent: Attacks on CIB Researchers

**Stanford Internet Observatory (2024)**: Dismantled primarily through sustained political and legal pressure, not technical attacks. Congressional testimony, FOIA requests, and public pressure campaigns caused institutional support to collapse. This is the most likely fate for a CIB detection platform — regulatory/legal disruption rather than technical compromise.

**DFRLab (Atlantic Council)**: Received credible threats and experienced sustained pressure campaigns when exposing specific nation-state operations. Maintained operational continuity through institutional backing and geographic distribution.

**OSINT researchers (multiple cases, 2022-2026)**: Individual researchers who published CIB findings have experienced doxxing, account suspension, and coordinated harassment campaigns. These attacks target individuals, not infrastructure.

**EU DisinfoLab**: Faced legal threats and harassment from actors whose operations were exposed in the Indian Chronicles and Soutenons l'Europe reports.

## 2. Infrastructure Attack Surface

### Key Finding

**Dissipate's highest-risk attack surface is availability (DDoS against the ingestion API) and data integrity (poisoning of the contributor trust system). Authentication and encryption vulnerabilities are standard risks managed through best practices; they are less distinctive than the platform-specific risks.**

### Attack Surface Map

```
External surface:
    Ingestion API (HTTPS, public) <- DDoS, rate limit bypass, credential stuffing
    Analyst dashboard (HTTPS, authenticated) <- Credential attacks, session hijacking
    TAXII endpoint (HTTPS, authenticated) <- Rate abuse, credential theft
    WebSocket real-time channel <- Connection flood, message injection
    Browser extension update mechanism <- Supply chain attack on extension
    Extension store listings (CWS, AMO) <- Fake review floods, ToS reports

Internal surface:
    RabbitMQ <- Message injection, queue flooding
    PostgreSQL / TimescaleDB <- SQL injection (mitigated by ORM), credential theft
    Redis <- Cache poisoning, data extraction
    Python ML workers <- Model poisoning via training data

Human surface:
    Extension users <- Social engineering, platform-side bans of contributor accounts
    Analysts <- Phishing, credential compromise
    Core team <- Targeted attacks, doxxing
```

### The Contributor Sybil Attack

A threat actor who discovers that Dissipate uses crowdsourced data can attempt to poison the detection pipeline by creating many fake collector accounts that submit manipulated or false data:

```
Attack scenario:
1. Adversary creates 1,000 fake collector accounts (Sybil network)
2. Sybils submit false observations: legitimate posts labeled as coordinated,
   or coordinated posts labeled as organic
3. If trust system is not robust, Sybil data contaminates the training set
4. Affected campaign detections have inflated false positive rates
5. Analyst credibility suffers; platform trust erodes

Counter:
- FLTrust: server maintains curated ground truth; new contributors
  must demonstrate consistency against it before gaining trust
- Behavioral fingerprinting: Sybil collectors often submit in
  synchronized patterns (same timestamps, overlapping IP ranges)
- Progressive trust: new accounts have near-zero weight; trust
  accumulates slowly over proven submissions
```

## 3. Availability Defense

### Key Finding

**DDoS protection via CDN/WAF is a prerequisite, not an afterthought. The ingestion API must be behind a CDN with rate limiting before any data reaches the NestJS application layer.**

### CDN and WAF Layer

```
Extension/Client
    |
    | HTTPS
    v
Cloudflare / AWS CloudFront / Fastly (CDN + WAF)
    |
    | - DDoS mitigation (Layer 3/4 + Layer 7)
    | - Rate limiting (per IP, per API key)
    | - Bot challenge (CAPTCHA for unauthenticated endpoints)
    | - Geo-blocking (optional, for high-risk regions)
    | - Custom WAF rules: block known DDoS signatures
    |
    v
NestJS API (Kubernetes cluster, private subnet)
    |
    v
Database / RabbitMQ (private subnet, no external exposure)
```

The database and message queue must never be directly accessible from the public internet. All traffic must go through the NestJS API layer, which is itself behind the CDN/WAF.

### Rate Limiting Strategy

Multiple rate limiting layers provide defense in depth:

| Layer              | Mechanism             | Limit                          | Where enforced        |
| ------------------ | --------------------- | ------------------------------ | --------------------- |
| CDN/WAF            | IP-based rate limit   | 1,000 req/min per IP           | Cloudflare/CloudFront |
| API Gateway        | API key rate limit    | Per tier (1/10/50 req/sec)     | NestJS ThrottlerGuard |
| Ingestion endpoint | Collector-level limit | 100 observations/sync cycle    | NestJS guard          |
| RabbitMQ           | Consumer rate         | Queue depth backpressure       | RabbitMQ prefetch     |
| Database           | Connection pool limit | Prevents connection exhaustion | pgbouncer             |

### Kubernetes Architecture for Resilience

```
Kubernetes cluster (multi-zone, 3 availability zones):
    Namespace: dissipate-prod
        Deployment: api-gateway          HPA: 3-20 pods
        Deployment: validation-worker    HPA: 2-10 pods
        Deployment: feature-worker       HPA: 2-10 pods
        Deployment: python-ml-worker     HPA: 1-5 pods (GPU nodes)
        Deployment: websocket-gateway    HPA: 2-8 pods

PodDisruptionBudget: min 2 pods available during node maintenance
Topology spread: no more than 1 pod per zone for API gateway
```

Multi-zone deployment ensures that a DDoS targeting a single availability zone does not take down the platform. RabbitMQ runs as a quorum queue cluster (3 nodes, 1 per zone) to tolerate node failures.

## 4. Legal and Regulatory Defense

### Key Finding

**The primary non-technical threat to a CIB detection platform is legal harassment and regulatory pressure. Structural defenses include: academic/NGO framing, geographic jurisdictional distribution, open source publication that makes shutdown harder, and partnership with established institutions.**

### Jurisdictional Distribution

- **Platform legal entity**: Registered in a jurisdiction with strong press freedom and research protections (Netherlands, Germany, or Ireland for EU-based; a US 501(c)(3) non-profit structure for US-based)
- **Server infrastructure**: Primary servers in the EU (GDPR compliance) with failover capability in Switzerland or Iceland (strong data protection, press freedom traditions)
- **CDN**: Globally distributed (Cloudflare or Fastly) — no single jurisdiction can shut down CDN infrastructure
- **Domain registrar**: Use a registrar with a strong track record of resisting legal pressure (Gandi, Namecheap) and register both .org and .eu TLDs

### Legal Protections

| Protection             | How achieved                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Academic framing       | Publishing research, collaborating with universities, citing academic literature (as Dissipate already does)      |
| Public interest        | Platform is explicitly designed for journalists, researchers, and civil society — classic public interest defense |
| Open source code       | Code is public; an injunction against Dissipate cannot delete GitHub or AGPL-licensed forks                       |
| Data minimization      | Processing only pseudonymized metadata minimizes legal exposure from data breach claims                           |
| Research agreements    | Data sharing agreements with academic institutions creates institutional backing                                  |
| Documented methodology | Published methodology is peer-reviewable; harder to dismiss as arbitrary or malicious                             |

### SLAPP Defense

SLAPP suits (Strategic Lawsuits Against Public Participation) are a documented tactic used against CIB researchers. Mitigations:

- Document all campaign findings with evidence before publication
- Have legal review before publishing reports that name specific entities
- Anti-SLAPP statutes exist in many US states and are being adopted in the EU (EU Anti-SLAPP Directive, 2024)
- Maintain legal defense fund or partnership with press freedom organizations (EFF, Article 19, RSF)

## 5. Extension Store Defense

### Key Finding

**Extension stores are a single point of failure for distribution. Coordinated ToS reports from adversarial actors can trigger removal reviews. Mitigation: establish official verification, maintain documentation of public interest mission, distribute through multiple channels, and self-host for enterprise users.**

### Risks

- **Coordinated ToS report flood**: Many accounts simultaneously report the extension for ToS violations, triggering automated review or removal
- **Impersonation**: Fake extensions with similar names mislead users; extract data or insert malware
- **Platform delistings**: Google or Mozilla may remove the extension under pressure from platforms whose ToS Dissipate's collection model may conflict with

### Mitigations

- Register as a "Publisher" with verified identity on CWS (Google's verification reduces automated removal risk)
- Maintain an AMO (Firefox) listing as a parallel distribution channel
- Publish the extension source code on GitHub — enables manual sideloading if removed from stores
- Sign extension releases with a code signing certificate independent of the store
- For enterprise users: offer direct download of the signed CRX/XPI with a documented installation procedure

## 6. Operational Security for Core Team

### Key Finding

**Individuals who investigate CIB campaigns are targets. Team members who publish findings or appear in media should follow personal OPSEC practices, and the platform should be designed so no single person's compromise exposes the entire system.**

### Personal OPSEC for Researchers

Based on EFF's "Surveillance Self-Defense" guide and OSINT practitioner community practices:

- Separate public-facing identity from administrative access (different accounts, different devices)
- Use hardware security keys (FIDO2) for all administrative accounts
- All administrative access via VPN or Tailscale (no direct SSH from public IPs)
- Shared secrets stored in a team password manager (1Password for Teams, Bitwarden) with break-glass procedures
- Incident response contacts established before an incident (legal counsel, PR contact, institutional backing)

### Access Control Segregation

```
Role separation:
    Platform administrators: can access infrastructure (K8s, database, cloud console)
    Analysts: can access analyst dashboard; cannot access infrastructure
    Researchers: can access campaign data via API; cannot access analyst tools
    Community contributors: extension users; no administrative access

No single person should have:
    - Access to both HMAC pseudonymization keys AND re-identification capability
    - Access to both production infrastructure AND unreviewed community data
    - Administrative access AND public-facing identity
```

### Disclosure and Publication Protocol

Before publishing any campaign report that names specific actors or platforms:

1. Legal review of claims and evidence
2. Notify affected platforms (where appropriate) 24 hours before publication
3. Coordinate with partner organizations for simultaneous publication (reduces targeting window)
4. Have a PR crisis plan for adversarial counter-narrative campaigns
5. Archive all evidence in a third-party repository (Wayback Machine, academic archive) before publication

## 7. Monitoring and Incident Response

### Key Finding

**Detection of attacks against Dissipate's own infrastructure must use the same observability stack (Prometheus, Grafana, alerting) planned for the detection pipeline. Anomalous traffic patterns, unusual error rates, and unexpected query patterns are early indicators of active attacks.**

### Attack Detection Metrics

| Metric                          | Normal range       | Attack indicator                 |
| ------------------------------- | ------------------ | -------------------------------- |
| Ingestion API request rate      | 1K-10K/min         | >50K/min sustained               |
| Failed authentication rate      | <1%                | >10% sustained                   |
| Queue depth (RabbitMQ)          | <10K messages      | >1M messages (flood)             |
| Collector submission patterns   | Distributed timing | Synchronized submissions (Sybil) |
| Error rate on /v1/ingest        | <0.5%              | >5% sustained                    |
| New collector registration rate | <100/day           | >10K/day (Sybil campaign)        |

### Incident Response Playbook (Summary)

```
Severity levels:
    P1: Platform unavailable (DDoS, database down, all API errors)
    P2: Partial degradation (slow response, high error rate, queue backlog)
    P3: Security event (suspected credential compromise, Sybil detection)
    P4: Legal/regulatory event (takedown notice, injunction threat)

P1 response:
    1. Activate CDN DDoS mitigation (Cloudflare Under Attack mode)
    2. Scale up Kubernetes deployment (manual HPA override)
    3. Block offending IP ranges at CDN layer
    4. Communicate status to users (status page)

P3 response:
    1. Rotate all credentials in potentially affected systems
    2. Suspend affected collector accounts
    3. Review submitted data for integrity (compare against ground truth)
    4. Assess GDPR Article 33 breach notification obligation (72-hour clock)
    5. Initiate FedRecover-style data rollback if training data was contaminated

P4 response:
    1. Legal counsel review within 24 hours
    2. Preserve all evidence (do not delete anything under legal hold)
    3. Notify institutional partners
    4. Public response via established media contacts if appropriate
```

## Sources

- [EFF Surveillance Self-Defense](https://ssd.eff.org/)
- [Stanford Internet Observatory Closure (2024)](https://cyber.fsi.stanford.edu/io/news/update-stanford-internet-observatory-sio)
- [EU Anti-SLAPP Directive (2024)](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024L1069)
- [ENISA Threat Landscape 2025](https://www.enisa.europa.eu/publications/enisa-threat-landscape-2025)
- [Cloudflare DDoS Protection](https://developers.cloudflare.com/ddos-protection/)
- [Kubernetes Pod Disruption Budgets](https://kubernetes.io/docs/tasks/run-application/configure-pdb/)
- [RabbitMQ Quorum Queues](https://www.rabbitmq.com/docs/quorum-queues)
- [SPIFFE/SPIRE Zero-Trust Infrastructure](https://spiffe.io/)
- [FLTrust (NDSS 2021)](https://www.ndss-symposium.org/wp-content/uploads/ndss2021_6C-2_24434_paper.pdf)
- [FedRecover (IEEE S&P 2023)](https://ieeexplore.ieee.org/document/10179336)
- [Article 19 — Digital Security for Journalists](https://www.article19.org/resources/digital-security-for-journalists/)
- [Reporters Without Borders Digital Security Guide](https://rsf.org/en/reporters-without-borders-guide-for-journalists-in-digital-age)
- [EU DisinfoLab Indian Chronicles Report](https://www.disinfo.eu/publications/indian-chronicles/)
