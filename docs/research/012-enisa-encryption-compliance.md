# 012 — ENISA Encryption & Security Best Practices (GDPR + NIS2)

**Date**: 2026-05-17
**Status**: Active
**Tags**: `ENISA`, `encryption`, `GDPR`, `NIS2`, `compliance`, `security-by-design`

---

## Context

Comprehensive mapping of ENISA guidance to Dissipate's encryption, pseudonymization, and data protection obligations under GDPR and NIS2. Covers algorithm standards, key management, pseudonymization techniques, data protection by design, supply chain security, and an implementation checklist.

## 1. ENISA Publications & Guidelines

### 1.1 Encryption & Cryptography

#### Algorithms, Key Sizes and Parameters Report (2014)

- **Published**: 2014
- **URL**: https://www.enisa.europa.eu/publications/algorithms-key-size-and-parameters-report-2014
- **Scope**: Reference document providing guidelines to decision makers on cryptographic solutions for protecting personal data in commercial and governmental systems.
- **Key recommendations**:
  - Minimum symmetric key length: **128-bit** (AES-128); **256-bit** recommended for long-term protection
  - Asymmetric encryption: RSA minimum **2048-bit**, recommended **3072-bit** or higher; prefer ECDSA/EdDSA with curves P-256 or Curve25519
  - Hash functions: SHA-256 minimum; SHA-3 family recommended for new implementations
  - Deprecation of MD5, SHA-1, DES, 3DES, RC4
  - Key lifecycle management: generation, distribution, storage, rotation, revocation, destruction
  - Hardware and software side-channel attack mitigation
  - Random number generation requirements (CSPRNG using hardware entropy sources)
- **Updates from 2013 edition**: Added sections on side-channel attacks, random number generation, and extended the cryptographic protocols section as a standalone study.
- **Legal basis**: EC Regulation 611/2013 designates ENISA as consultative body for establishing appropriate cryptographic protective measures.

#### Algorithms, Key Sizes and Parameters Report (2013)

- **Published**: October 29, 2013
- **URL**: https://www.enisa.europa.eu/publications/algorithms-key-sizes-and-parameters-report
- **Scope**: Baseline cryptographic requirements across EU Member States for protecting citizen data.
- **Key recommendations**: Established the foundational EU-wide minimum cryptographic standards that the 2014 update built upon.

#### Study on Cryptographic Protocols (2014)

- **Published**: November 21, 2014
- **URL**: https://www.enisa.europa.eu/publications/study-on-cryptographic-protocols
- **Scope**: How cryptographic algorithms function within network protocols; identifies vulnerabilities arising from protocol-level implementation flaws even when underlying primitives are secure.
- **Key recommendations**:
  - Protocol security evaluation methodology
  - Assessment of Bluetooth, WPA/WEP, UMTS/LTE, ZigBee, EMV protocols
  - Cloud computing protocol security requirements
  - Guidelines for developing new cryptographic protocols
  - Legacy protocol migration strategies

#### Post-Quantum Cryptography: Current State and Quantum Mitigation (2021)

- **Published**: May 2021 (updated with Chapter 3)
- **URL**: https://www.enisa.europa.eu/publications/post-quantum-cryptography-current-state-and-quantum-mitigation
- **Scope**: Analysis of quantum computing threats and mitigation strategies for current systems.
- **Key recommendations**:
  - Five PQ algorithm families analyzed: code-based, isogeny-based, hash-based, lattice-based, multivariate-based
  - NIST Round 3 finalists for encryption and signature schemes documented
  - **Immediate mitigation** (do not wait for NIST finalization):
    1. **Hybrid implementations**: combine pre-quantum and post-quantum schemes simultaneously
    2. **Key mixing**: incorporate pre-shared keys into all keys established via public-key cryptography
  - Organizations should begin crypto-agility planning now
  - Inventory all cryptographic assets and dependencies

#### Post-Quantum Cryptography: Integration Study (2022)

- **Published**: October 18, 2022
- **URL**: https://www.enisa.europa.eu/publications/post-quantum-cryptography-integration-study
- **Scope**: Post-standardization challenges; how to design new protocols and integrate post-quantum systems into existing protocol infrastructure.
- **Key recommendations**:
  - Migration roadmap for transitioning to PQC
  - Protocol redesign considerations for quantum resistance
  - Backward compatibility strategies during transition periods
  - Cost-benefit analysis of early PQC adoption

### 1.2 Data Pseudonymization

#### Pseudonymisation Techniques and Best Practices (2019)

- **Published**: December 3, 2019
- **URL**: https://www.enisa.europa.eu/publications/pseudonymisation-techniques-and-best-practices
- **Scope**: Foundational concepts, implementation scenarios, actor/role definitions, threat analysis, and main pseudonymisation techniques.
- **Key recommendations**:
  - Core pseudonymisation techniques: counter-based, random number generator, cryptographic hash function, HMAC (keyed-hash message authentication code), encryption-based
  - Adversarial threat models: brute force attacks, dictionary search, guesswork
  - Policy frameworks for pseudonymisation governance
  - Role separation: data controller, pseudonymisation entity, data processor
  - Available in English, Italian, and French

#### Recommendations on Shaping Technology According to GDPR Provisions — An Overview on Data Pseudonymisation (2019)

- **Published**: January 28, 2019
- **URL**: https://www.enisa.europa.eu/publications/recommendations-on-shaping-technology-according-to-gdpr-provisions
- **Scope**: Pseudonymisation concepts, techniques, and implementation methods as GDPR compliance tools.
- **Key recommendations**:
  - Technical solutions for GDPR implementation via pseudonymisation
  - Privacy by design integration of pseudonymisation
  - Controller and processor responsibilities for pseudonymisation
  - When pseudonymisation constitutes an "appropriate safeguard" under GDPR

#### Data Pseudonymisation: Advanced Techniques and Use Cases (2021)

- **Published**: January 28, 2021
- **URL**: https://www.enisa.europa.eu/publications/data-pseudonymisation-advanced-techniques-and-use-cases
- **Scope**: Advanced pseudonymisation solutions for complex scenarios, building on the 2019 foundational techniques.
- **Key techniques covered**:
  - **Asymmetric encryption methods** for pseudonymisation
  - **Ring signatures and group pseudonyms**: multi-party pseudonymisation where individual identity is hidden within a group
  - **Chaining mode approaches**: sequential pseudonym derivation for linked datasets
  - **Multi-identifier derivation**: pseudonyms derived from multiple identifiers simultaneously
  - **Proof of knowledge pseudonyms**: zero-knowledge proofs integrated with pseudonymisation
  - **Secure multi-party computation (SMPC)**: distributed pseudonymisation without central authority
- **Application domains**: healthcare clinical use cases, cybersecurity telemetry systems, reputation platforms

#### Deploying Pseudonymisation Techniques (2022)

- **Published**: March 24, 2022
- **URL**: https://www.enisa.europa.eu/publications/deploying-pseudonymisation-techniques
- **Scope**: Practical deployment strategies, particularly focusing on health data protection during processing operations.
- **Key recommendations**:
  - Pseudonymisation as a key security technique for facilitating personal data processing
  - Strong safeguards for personal data protection during processing
  - Practical deployment guidance for real-world health data scenarios

### 1.3 Security by Design & Data Protection Engineering

#### Privacy and Data Protection by Design (2015)

- **Published**: January 12, 2015
- **URL**: https://www.enisa.europa.eu/publications/privacy-and-data-protection-by-design
- **Scope**: Bridges the gap between legal privacy frameworks and technological solutions; inventory of existing approaches, privacy design strategies, and technical building blocks.
- **Key recommendations**:
  - Privacy principles derived from legislation mapped to design processes
  - Eight privacy design strategies (based on Hoepman's framework):
    1. **MINIMISE**: Limit data collection to what is strictly necessary
    2. **HIDE**: Protect data through encryption and access controls
    3. **SEPARATE**: Distribute or isolate data to prevent linkability
    4. **AGGREGATE**: Use aggregated data instead of individual-level data
    5. **INFORM**: Provide transparency about data processing
    6. **CONTROL**: Give data subjects control over their data
    7. **ENFORCE**: Enforce privacy policies through technical mechanisms
    8. **DEMONSTRATE**: Demonstrate compliance through logging and auditing
  - Technical building blocks at various maturity levels from R&D to production-ready

#### Recommendations on Shaping Technology According to GDPR Provisions — Exploring the Notion of Data Protection by Default (2019)

- **Published**: January 28, 2019
- **URL**: https://www.enisa.europa.eu/publications/recommendations-on-shaping-technology-according-to-gdpr-provisions-part-2
- **Scope**: What data-protection-by-default means in IT design, current state of practice, and how the GDPR obligation supports controllers in selecting privacy-friendly defaults.
- **Key recommendations**:
  - Default settings should be the most privacy-protective
  - Data collection defaults should be minimal
  - Retention period defaults should be shortest viable
  - Access scope defaults should be most restrictive
  - Technical controls for enforcing defaults

#### Data Protection Engineering (2022)

- **Published**: January 27, 2022
- **URL**: https://www.enisa.europa.eu/publications/data-protection-engineering
- **Scope**: Implementation framework for data protection by design and by default; examines security technologies and techniques for meeting GDPR Article 5 principles.
- **Key recommendations**:
  - Existing security technologies mapped to data protection principles
  - Strengths and applicability assessment for each technology
  - Selection and deployment guidance for appropriate technical measures
  - Configuration guidance for GDPR compliance
  - Technical aspects of privacy by design implementation
  - Article 5 GDPR principle-by-principle analysis

#### Engineering Personal Data Protection in EU Data Spaces (2024)

- **Published**: January 26, 2024
- **URL**: https://www.enisa.europa.eu/publications/engineering-personal-data-protection-in-eu-data-spaces
- **Scope**: Design principles for personal data protection in European data spaces within Data Governance Act (DGA) framework.
- **Key recommendations**:
  - Contextualisation of main design principles for personal data protection
  - Engineering data protection through pharmaceutical domain use cases
  - Integration with DGA regulatory framework

#### Engineering Personal Data Sharing (2023)

- **Published**: January 27, 2023
- **URL**: https://www.enisa.europa.eu/publications/engineering-personal-data-sharing
- **Scope**: Technologies enabling privacy-preserving data exchange using advanced cryptographic techniques.
- **Key recommendations**:
  - Data protection principles met through advanced cryptographic techniques
  - Health sector data sharing use cases
  - Data sharing through secondary channels or entities
  - Intervenability: right to erasure and right to rectification when sharing data

### 1.4 Risk Management Frameworks

#### Risk Management Standards (2022)

- **Published**: March 16, 2022
- **URL**: https://www.enisa.europa.eu/publications/risk-management-standards
- **Scope**: Coherent overview of published standards addressing risk management, methodologies and tools for implementation.

#### Compendium of Risk Management Frameworks (2022)

- **Published**: January 13, 2022
- **URL**: https://www.enisa.europa.eu/publications/compendium-of-risk-management-frameworks
- **Scope**: Desktop research and analysis of cybersecurity risk management frameworks and methodologies with interoperability potential.
- **Key outcomes**: Systematic survey of risk management approaches at national, international, and sectoral levels; basic interoperability feature set.

#### Interoperable EU Risk Management Framework (2023)

- **Published**: January 16, 2023
- **URL**: https://www.enisa.europa.eu/publications/interoperable-eu-risk-management-framework
- **Scope**: Methodology for assessing potential interoperability of risk management frameworks.
- **Key recommendations**:
  - Four-level scale for interoperability evaluation
  - Feature-based framework assessment methodology
  - Complementary materials: Interoperable EU Risk Management Toolbox (Feb 2023)

### 1.5 Supply Chain Security

#### Threat Landscape for Supply Chain Attacks (2021)

- **Published**: July 29, 2021
- **URL**: https://www.enisa.europa.eu/publications/threat-landscape-for-supply-chain-attacks
- **Scope**: Analysis of supply chain attacks from January 2020 through July 2021.
- **Key findings**:
  - 4x increase in supply chain attacks projected for 2021 vs 2020
  - ~50% of attacks attributed to APT actors
  - Increasing need for protective methods incorporating supplier security
  - New protective methods required that integrate supplier vetting

#### Good Practices for Supply Chain Cybersecurity (2023)

- **Published**: June 13, 2023
- **URL**: https://www.enisa.europa.eu/publications/good-practices-for-supply-chain-cybersecurity
- **Scope**: Overview of supply chain cybersecurity practices followed by essential and important entities in the EU, based on 2022 study results.
- **Key recommendations**:
  - Supply chain risk assessment methodology
  - Third-party security evaluation criteria
  - Contractual security requirements for suppliers

#### ENISA Technical Advisory for Secure Use of Package Managers (2026)

- **Published**: March 10, 2026
- **URL**: https://www.enisa.europa.eu/publications/enisa-technical-advisory-for-secure-use-of-package-managers
- **Scope**: Risks of third-party packages, secure practices for selecting/integrating/monitoring packages, and vulnerability remediation.
- **Key recommendations**:
  - Common risks in third-party package usage
  - Secure practices for package selection, integration, and monitoring
  - Dependency vulnerability remediation strategies
  - Secure software development lifecycle integration

### 1.6 Certification Schemes

#### EUCC — European Common Criteria Certification Scheme

- **Legal basis**: Implementing Regulation (EU) 2024/482
- **Scope**: Certification of ICT products and protection profiles based on Common Criteria (ISO/IEC 15408) and Common Evaluation Methodology (ISO/IEC 18045).
- **Assurance levels**:
  - **Substantial**: AVA_VAN levels 1-2 (basic vulnerability assessment)
  - **High**: AVA_VAN levels 3-5 (resistance to state-of-the-art attacks by actors with significant skills and resources)
- **Key requirements**:
  - Third-party evaluation mandatory (no self-assessment)
  - Certificates valid maximum 5 years (extendable)
  - Vulnerability management procedures required
  - Certificate suspension limited to 42 days without justification

#### EUCS — European Cloud Services Certification Scheme

- **Published draft**: December 22, 2020
- **URL**: https://www.enisa.europa.eu/publications/eucs-cloud-service-scheme
- **Scope**: Cybersecurity certification for cloud services under Article 48.2 of the Cybersecurity Act (Regulation (EU) 2019/881).
- **Status**: Candidate scheme, underwent public consultation December 2020 - February 2021.

#### Recommendations on European Data Protection Certification (2017)

- **Published**: November 27, 2017
- **URL**: https://www.enisa.europa.eu/publications/recommendations-on-european-data-protection-certification
- **Scope**: Challenges and opportunities of GDPR data protection certification mechanisms, seals, and marks.

### 1.7 Threat Landscape & Incident Management

#### ENISA Threat Landscape 2025

- **Published**: October 1, 2025
- **URL**: https://www.enisa.europa.eu/publications/enisa-threat-landscape-2025
- **Scope**: Analysis of 4,875 incidents (July 2024 - June 2025); threat-centric approach with contextual analysis.
- **Key findings**: Threat groups reusing tools and techniques, introducing new attack models, exploiting vulnerabilities; EU public administrations increasingly targeted by hacktivists via DDoS.

#### ENISA Threat Landscape 2024

- **Published**: September 19, 2024
- **URL**: https://www.enisa.europa.eu/publications/enisa-threat-landscape-2024
- **Key findings**: Availability threats top the chart, followed by ransomware and threats against data.

#### NIS2 Technical Implementation Guidance (2025)

- **Published**: June 25, 2025
- **URL**: https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance
- **Scope**: Technical guidance supporting NIS2 Directive implementation, addressing requirements of Commission Implementing Regulation (EU) 2024/2690.
- **Includes**: Main PDF report and mapping table (v1.2) linking NIS2 obligations to implementation steps.

### 1.8 SME & Sector-Specific Guidance

#### Guidelines for SMEs on the Security of Personal Data Processing (2017)

- **Published**: January 27, 2017
- **URL**: https://www.enisa.europa.eu/publications/guidelines-for-smes-on-the-security-of-personal-data-processing
- **Scope**: Risk-based methodology for SMEs to assess security risks in personal data processing.
- **Key principle**: "Security equally covers confidentiality, integrity and availability and should be considered following a risk-based approach: the higher the risk, the more rigorous the measures."

#### Handbook on Security of Personal Data Processing (2018)

- **Published**: January 29, 2018
- **URL**: https://www.enisa.europa.eu/publications/handbook-on-security-of-personal-data-processing
- **Scope**: Practical demonstrations and interpretation of the 2016/2017 guidelines through specific use cases.

#### Privacy Enhancing Technologies (PETs)

- **PETs Maturity Assessment Repository** (January 31, 2019): https://www.enisa.europa.eu/publications/enisa2019s-pets-maturity-assessment-repository
- **PETs Controls Matrix** (December 20, 2016): https://www.enisa.europa.eu/publications/pets-controls-matrix
- **A Tool on PETs Knowledge Management and Maturity Assessment** (March 7, 2018): https://www.enisa.europa.eu/publications/pets-maturity-tool

---

## 2. GDPR Article Mapping

### Article 3 — Territorial Scope (Data Sovereignty)

**ENISA guidance**:

- **Data Protection Engineering (2022)**: Addresses data localization through technical controls. ENISA recommends encryption as a primary mechanism for maintaining data sovereignty when data crosses borders. If data is encrypted with keys held exclusively within the EU, the controller maintains effective sovereignty regardless of physical storage location.
- **Engineering Personal Data Protection in EU Data Spaces (2024)**: Contextualises personal data protection within the European data strategy. For cross-border data sharing, ENISA recommends:
  - End-to-end encryption for data in transit across jurisdictions
  - Key management infrastructure remaining within EU territory
  - Encryption at rest with EU-controlled keys when using non-EU cloud providers
  - Data space architecture ensuring personal data protection across borders

**Practical implication for Dissipate**: Encryption keys must be generated and stored within EU jurisdiction. Where data transits non-EU infrastructure, end-to-end encryption ensures GDPR territorial protections travel with the data.

### Article 5(1)(f) — Confidentiality and Integrity Principle

**ENISA guidance**:

- **Data Protection Engineering (2022)**: Maps existing security technologies to the confidentiality and integrity principle. ENISA's CIA triad recommendations for personal data:
  - **Confidentiality**: AES-256 encryption at rest, TLS 1.3 in transit, role-based access control, need-to-know enforcement
  - **Integrity**: Cryptographic hash verification (SHA-256+), digital signatures, tamper-evident logging, database integrity constraints
  - **Availability**: Redundancy, failover mechanisms, backup encryption, DDoS protection
- **SME Guidelines (2017)**: Risk-based approach — higher risk processing demands more rigorous confidentiality and integrity measures.
- **Algorithms, Key Sizes Report (2014)**: Specific algorithm recommendations ensuring the "appropriate" security level required by Article 5(1)(f).

### Article 5(2) — Accountability Principle

**ENISA guidance**:

- **Data Protection Engineering (2022)**: The "DEMONSTRATE" strategy from the privacy design framework directly supports accountability. ENISA recommends:
  - Comprehensive logging of all data processing activities
  - Cryptographic audit trails (tamper-evident logs)
  - Regular security assessments with documented outcomes
  - Encryption key usage logging
  - Records of processing activities linked to technical controls
- **Handbook on Security of Personal Data Processing (2018)**: Practical use cases for demonstrating security measures through documentation and technical evidence.
- **Recommendations on European Data Protection Certification (2017)**: Certification as a mechanism for demonstrating accountability.

### Article 6(4)(e) — Encryption and Pseudonymisation as Safeguards

**ENISA guidance**:

- **Pseudonymisation Techniques and Best Practices (2019)**: Controllers should apply encryption and pseudonymisation as safeguards when processing data for purposes beyond the original collection purpose. ENISA-recommended techniques:
  - **HMAC-based pseudonymisation** with controller-exclusive secret keys
  - **Encryption-based pseudonymisation** using AES-256 in authenticated encryption modes (GCM, CCM)
  - **Counter-based approaches** for high-volume processing
  - **Random number generator** pseudonyms with secure mapping tables
- **Data Pseudonymisation: Advanced Techniques (2021)**: For more complex processing scenarios, use ring signatures, SMPC, or chaining mode approaches.
- **Recommendations on Shaping Technology According to GDPR (2019)**: Pseudonymisation as a compliance enabler for secondary purpose processing.

### Article 24 — Responsibility of the Controller

**ENISA guidance**:

- **Data Protection Engineering (2022)**: Controllers must implement technical measures that are "appropriate" to the nature, scope, context, and purposes of processing:
  - Risk assessment methodology for determining appropriate measures
  - Technology selection framework based on processing context
  - Regular review and update of technical measures
  - State-of-the-art assessment obligation
- **SME Guidelines (2017)**: Scaled approach for controllers of different sizes, while maintaining minimum security baselines.
- **Risk Management Standards (2022)** and **Compendium of Risk Management Frameworks (2022)**: Provide the methodological foundation for the risk assessment controllers must conduct.

### Article 25 — Data Protection by Design and by Default (DPbDD)

**ENISA guidance** — This is ENISA's most extensively published area:

- **Privacy and Data Protection by Design (2015)**: Foundational framework with eight design strategies:
  1. **MINIMISE**: Collect only data strictly necessary for the stated purpose
  2. **HIDE**: Encrypt, hash, or otherwise protect data from unauthorized access
  3. **SEPARATE**: Distribute data across systems to prevent aggregation and profiling
  4. **AGGREGATE**: Replace individual data points with group statistics where possible
  5. **INFORM**: Transparent processing notices and real-time data access dashboards
  6. **CONTROL**: Data subject rights enforcement through technical mechanisms (consent management, data portability APIs)
  7. **ENFORCE**: Technical policy enforcement (automated retention, access controls, encryption mandates)
  8. **DEMONSTRATE**: Audit logging, compliance dashboards, certification evidence

- **Data Protection by Default (2019)**: Default configurations must be the most privacy-protective:
  - Minimal data collection by default
  - Shortest retention period by default
  - Most restrictive access scope by default
  - No data sharing by default

- **Data Protection Engineering (2022)**: Updated implementation framework mapping technologies to Article 5 principles, serving as the operational guide for implementing DPbDD.

- **Engineering Personal Data Protection in EU Data Spaces (2024)**: Modern application of DPbDD principles to data space architectures.

### Article 28 — Processor Obligations

**ENISA guidance**:

- **Data Protection Engineering (2022)**: Processors must implement equivalent technical measures to controllers:
  - Encryption of personal data during processing
  - Access control and authentication for processor personnel
  - Audit logging of all processing activities
  - Secure data return or deletion procedures upon contract termination
- **Good Practices for Supply Chain Cybersecurity (2023)**: Third-party (processor) security evaluation criteria:
  - Pre-engagement security assessments
  - Contractual encryption requirements
  - Audit rights for data protection compliance
  - Incident notification obligations
- **NIS2 Implementing Regulation (EU 2024/2690)**: Supply chain provisions require contractual obligations for processors to "notify, without undue delay, incidents" and maintain vulnerability management procedures.

### Article 32(1)(a) — Encryption of Personal Data

**ENISA guidance** — This is the core technical article. ENISA's specific recommendations:

**Symmetric encryption (data at rest)**:

- **Algorithm**: AES (Advanced Encryption Standard)
- **Key lengths**: 128-bit minimum; **256-bit recommended** for personal data
- **Modes**: GCM (Galois/Counter Mode) or CCM for authenticated encryption; avoid ECB mode entirely
- **Source**: Algorithms, Key Sizes Report (2014)

**Asymmetric encryption (key exchange, digital signatures)**:

- RSA: minimum 2048-bit; **3072-bit or 4096-bit recommended**
- ECDSA/EdDSA: P-256, P-384, or Curve25519/Ed25519
- **Source**: Algorithms, Key Sizes Report (2014)

**Hash functions**:

- SHA-256 minimum for integrity verification
- SHA-3 (Keccak) recommended for new implementations
- SHA-512 for high-security applications
- **Prohibited**: MD5, SHA-1 (both broken for collision resistance)

**Transport Layer Security**:

- **TLS 1.3** required for new implementations
- TLS 1.2 acceptable with restricted cipher suites (only AEAD cipher suites)
- TLS 1.0 and 1.1 must be disabled
- Cipher suites: prefer ChaCha20-Poly1305 and AES-256-GCM
- **Source**: Study on Cryptographic Protocols (2014), updated by post-quantum guidance

**Key management** (per Algorithms report):

- Key generation: Use CSPRNG with hardware entropy sources
- Key storage: HSM recommended for high-value keys; software keystores acceptable with adequate protection
- Key rotation: At least annually for encryption keys; more frequently for high-risk processing
- Key revocation: Immediate revocation capability with CRL/OCSP infrastructure
- Key destruction: Cryptographic erasure with verification

**Post-quantum preparedness** (per PQC reports 2021, 2022):

- Begin crypto-agility planning immediately
- Implement hybrid cryptographic schemes (classical + PQC)
- Inventory all cryptographic dependencies
- Monitor NIST PQC standardization: ML-KEM (Kyber), ML-DSA (Dilithium), SLH-DSA (SPHINCS+)

### Article 33 — Notification of Personal Data Breach to Supervisory Authority

**ENISA guidance**:

- **Reference Incident Classification Taxonomy (2018)**: Standardised classification of cybersecurity incidents supporting breach notification workflows. Provides the taxonomy for categorising incidents to determine notification obligations.
- **NIS2 Technical Implementation Guidance (2025)**: Incident handling procedures including "detecting, analysing, containing, responding to, recovering from, documenting and reporting of incidents in a timely manner."
- **Data Protection Engineering (2022)**: Encryption as a technical measure that may exempt from certain notification requirements when properly implemented (see Article 34(3)(a) below).
- **Threat Landscape reports (2024, 2025)**: Context for assessing breach severity and classification.

### Article 34(3)(a) — Communication of Breach to Data Subject (Encryption Exemption)

**ENISA guidance**:

- **Data Protection Engineering (2022)** and **Algorithms, Key Sizes Report (2014)**: Encryption renders data "unintelligible to any person who is not authorised to access it" when:
  1. **Encryption algorithm** meets ENISA's recommendations (AES-256, RSA-3072+)
  2. **Key management** ensures keys were not compromised in the breach
  3. **Encryption coverage** is comprehensive (all personal data fields, not just selected fields)
  4. **Implementation** follows best practices (proper modes, no hardcoded keys, secure key derivation)

- **Practical requirements for exemption**:
  - Full disk encryption or column-level database encryption is insufficient alone; the key must not have been exposed
  - Key storage must be separate from encrypted data storage
  - Evidence that the encryption was active and properly configured at the time of breach
  - Audit logs demonstrating key access was not compromised during the incident window

### Article 35 — Data Protection Impact Assessment (DPIA)

**ENISA guidance**:

- **Risk Management Standards (2022)** and **Interoperable EU Risk Management Framework (2023)**: Provide the methodology foundation for DPIAs:
  - Risk identification, analysis, and evaluation methodology
  - Four-level risk assessment scale
  - Interoperable framework assessment across jurisdictions

- **Data Protection Engineering (2022)**: Technical measures component of DPIAs:
  - When encryption is required: high-risk processing of special category data, large-scale profiling, systematic monitoring
  - Risk reduction through encryption: documented reduction in residual risk
  - Proportionality assessment: cost of encryption vs. risk to data subjects

- **SME Guidelines (2017)**: Scaled DPIA approach for smaller organisations processing personal data.

- **ENISA's recommended DPIA framework**:
  1. Systematic description of processing operations
  2. Assessment of necessity and proportionality
  3. Risk assessment to rights and freedoms of data subjects
  4. Measures to address risks, including encryption and pseudonymisation
  5. Documentation and review cycles

### Article 40 — Codes of Conduct

**ENISA guidance**:

- **Recommendations on European Data Protection Certification (2017)**: Analysis of challenges and opportunities in data protection codes of conduct and certification mechanisms. ENISA contributes technical criteria for evaluating code of conduct compliance, particularly regarding:
  - Minimum encryption standards for code adherents
  - Pseudonymisation requirements for participating organisations
  - Security baseline definitions for sectoral codes

### Article 42 — Certification Mechanisms

**ENISA guidance**:

- **EUCC (EU Common Criteria)** — Implementing Regulation (EU) 2024/482:
  - Two assurance levels: Substantial (AVA_VAN 1-2) and High (AVA_VAN 3-5)
  - Based on ISO/IEC 15408 (Common Criteria) and ISO/IEC 18045 (Common Evaluation Methodology)
  - Applicable to ICT products including encryption software and hardware
  - Third-party evaluation mandatory; certificates valid up to 5 years
  - Vulnerability management procedures required for certificate holders

- **EUCS (EU Cloud Services Certification)**: Draft scheme for cloud service certification under Cybersecurity Act Article 48.2.

- **Recommendations on European Data Protection Certification (2017)**: Identifies challenges in creating GDPR-specific certification schemes, focusing on data protection seals and marks as introduced by Articles 42-43 GDPR.

- **Relevance to encryption products**: EUCC certification can demonstrate that encryption implementations meet required security levels. Organizations using EUCC-certified encryption products have stronger evidence for Article 32 compliance.

### Article 89 — Safeguards for Archiving, Research, and Statistics

**ENISA guidance**:

- **Data Protection Engineering (2022)**: For archiving and research processing:
  - Pseudonymisation is the primary recommended safeguard
  - Encryption of archived data with separate key management from operational systems
  - Data minimisation through aggregation before archiving
  - Time-limited key access for research purposes
  - Re-identification risk assessment before releasing research datasets

- **Advanced Pseudonymisation Techniques (2021)**: Particularly relevant for research use cases:
  - Secure multi-party computation for collaborative research without raw data sharing
  - Group pseudonyms via ring signatures for statistical analysis
  - Chaining mode for longitudinal research studies while protecting identity

- **Engineering Personal Data Sharing (2023)**: Advanced cryptographic techniques for privacy-preserving research data sharing, including right to erasure and rectification mechanisms in shared datasets.

### Recital 83 — Controllers and Processors Mitigating Risks with Encryption

**ENISA guidance**:

Recital 83 requires controllers and processors to evaluate risks and implement measures including encryption. ENISA's full publication portfolio supports this through:

- **Risk assessment**: Risk Management Standards (2022), Compendium of Risk Management Frameworks (2022), Interoperable EU Risk Management Framework (2023)
- **Encryption implementation**: Algorithms report (2014), Post-Quantum Cryptography reports (2021, 2022)
- **Pseudonymisation**: Full pseudonymisation publication series (2019-2022)
- **State of the art**: Threat Landscape reports (2024, 2025) define current threat landscape against which "appropriate" measures must be assessed
- **Accountability**: Data Protection Engineering (2022) provides the DEMONSTRATE strategy

---

## 3. NIS2 Article Mapping

### Article 20 — Governance (Management Body Accountability)

**ENISA guidance**:

- **NIS2 Technical Implementation Guidance (2025)**: Management bodies must formally approve cybersecurity policies, including encryption standards, at least annually or when significant changes occur.
- **NIS Investments 2025**: Survey of 1,080 professionals shows "investments shifting from people to technology, talent shortages deepening, compliance and NIS2 driving action but implementation posing a challenge."

**Key requirements from ENISA guidance**:

- Management body must approve the network and information security policy
- Management body bears personal liability for cybersecurity failures
- Cybersecurity training mandatory for management bodies
- Annual review and approval of security policies including encryption standards
- Documented risk acceptance decisions

### Article 21 — Cybersecurity Risk Management Measures

**ENISA guidance**:

- **NIS2 Technical Implementation Guidance (2025)**: Provides implementation guidance for all Article 21 measures with a mapping table (v1.2) linking obligations to implementation steps.
- **Implementing Regulation (EU) 2024/2690**: Detailed requirements for nine categories of digital infrastructure entities.

**Five core policy areas (per ENISA/implementing regulation)**:

1. **Network and Information Security Policy**: Top-level policy with security objectives, continual improvement commitment, management approval
2. **Risk Management Framework**: All-hazards approach covering cyber and physical threats; risk identification, analysis, assessment, and treatment
3. **Incident Handling**: Detection, analysis, containment, response, recovery, documentation, and reporting procedures
4. **Business Continuity**: Disaster recovery plans, backup systems stored at sufficient distance from primary systems, encrypted backups
5. **Supply Chain Security**: Policies governing direct supplier and service provider relationships

**Proportionality principle**: Organizations must apply requirements "where appropriate, where applicable, or to the extent feasible." Micro-entities may apply compensating measures (targeted oversight instead of personnel separation).

### Article 21(1) — Appropriate and Proportionate Measures

**ENISA guidance**:

- **Risk Management Standards (2022)**: Coherent overview of standards for determining proportionality.
- **Interoperable EU Risk Management Framework (2023)**: Four-level scale methodology for risk-proportional measure selection.
- **SME Guidelines (2017)**: Demonstrates how proportionality applies to organizations of different sizes.

**ENISA's risk-based approach**:

- Risk level determines measure intensity
- Cost-benefit analysis required for measure selection
- State-of-the-art assessment (using Threat Landscape reports) informs what is "appropriate"
- Documented reasoning required when measures are deemed "not appropriate, not applicable, or not feasible"

### Article 21(2)(h) — Policies on the Use of Cryptography and Encryption

**ENISA guidance** — This is the NIS2 article specifically mandating cryptographic policies:

**Recommended policies (synthesised from ENISA publications)**:

1. **Cryptographic algorithm policy**:
   - Symmetric: AES-256-GCM for data at rest and authenticated encryption
   - Asymmetric: RSA-3072+ or ECDSA P-256/Curve25519 for key exchange and signatures
   - Hashing: SHA-256+ for integrity; SHA-3 for new implementations
   - Prohibited algorithms: MD5, SHA-1, DES, 3DES, RC4, RSA < 2048-bit
   - Source: Algorithms, Key Sizes Report (2014)

2. **Key management policy**:
   - Generation: CSPRNG with hardware entropy
   - Storage: HSM for production keys; encrypted software keystores for development
   - Rotation: Annual minimum; quarterly for high-risk processing
   - Revocation: Immediate capability with automated distribution
   - Destruction: Cryptographic erasure with audit trail
   - Source: Algorithms, Key Sizes Report (2014)

3. **Transport security policy**:
   - TLS 1.3 mandatory for new deployments
   - TLS 1.2 with AEAD-only cipher suites acceptable for legacy systems (with migration plan)
   - Certificate management: automated renewal, short-lived certificates preferred
   - HSTS enforcement with preloading
   - Source: Study on Cryptographic Protocols (2014)

4. **Post-quantum readiness policy**:
   - Crypto-agility assessment and planning
   - Hybrid implementation for long-term confidential data
   - NIST PQC algorithm monitoring and adoption roadmap
   - Source: Post-Quantum Cryptography reports (2021, 2022)

### Article 21(2)(d) — Supply Chain Security

**ENISA guidance**:

- **Threat Landscape for Supply Chain Attacks (2021)**: 4x increase in supply chain attacks; ~50% attributed to APT actors.
- **Good Practices for Supply Chain Cybersecurity (2023)**: Current practices followed by essential/important entities.
- **ENISA Technical Advisory for Secure Use of Package Managers (2026)**: Specific guidance for software dependency management.
- **NIS2 Implementing Regulation (EU 2024/2690)**: Contractual requirements for suppliers.

**ENISA's supply chain security framework**:

1. **Supplier selection criteria** (per Implementing Regulation):
   - Cybersecurity practices assessment
   - Secure development procedures verification
   - Security certification validation

2. **Contractual obligations**:
   - Supplier incident notification without undue delay
   - Audit rights (or audit report access)
   - Vulnerability handling requirements
   - Subcontracting: equivalent security requirements must flow down

3. **Software supply chain** (per Package Managers Advisory 2026):
   - Risk identification for third-party packages
   - Secure package selection, integration, and monitoring practices
   - Dependency vulnerability remediation strategies
   - Software Bill of Materials (SBOM) generation and maintenance

4. **Open-source security**:
   - Dependency scanning and vulnerability monitoring
   - License compliance tracking
   - Component inventory and tracking
   - Automated security advisory monitoring

---

## 4. Technical Recommendations for Dissipate

### Key Finding

**Dissipate must implement AES-256-GCM at rest, TLS 1.3 in transit, HMAC-SHA-256 pseudonymisation, and a formal DPIA before processing Tier 2/3 EU data.** Article 35 triggers because Dissipate systematically monitors publicly accessible social media at scale. HMAC key compromise constitutes a personal data breach under GDPR Article 33. Encryption (AES-256 with uncompromised keys) can qualify Dissipate for the Article 34(3)(a) exemption from individual breach notification.

Based on the complete ENISA guidance portfolio, the following specific technical recommendations apply to the Dissipate project.

### 4.1 Encryption at Rest

**PostgreSQL (server-side)**:

- **Algorithm**: AES-256-GCM (authenticated encryption)
- **Implementation**: Transparent Data Encryption (TDE) at tablespace level, or column-level encryption for PII fields using pgcrypto with AES-256
- **Key management**: External key management system; keys never stored in the same database
- **Key rotation**: Annual rotation with re-encryption migration strategy
- **ENISA basis**: Algorithms Report (2014) recommends AES-256 for personal data; Data Protection Engineering (2022) requires encryption of personal data at rest

**SQLite (browser extension)**:

- **Algorithm**: AES-256-CBC or AES-256-GCM via SQLCipher or similar
- **Key derivation**: PBKDF2-HMAC-SHA256 with minimum 600,000 iterations (OWASP 2023 recommendation, aligned with ENISA key derivation guidance) or Argon2id
- **Key storage**: Derived from user credentials; never stored in plaintext in extension storage
- **Page-level encryption**: Encrypt each database page independently for crash resilience
- **ENISA basis**: Algorithms Report (2014); Data Protection Engineering (2022) DPbDD framework

**Redis (caching layer)**:

- **Algorithm**: AES-256-GCM for any cached personal data
- **Implementation**: Application-level encryption before caching; Redis TLS for transport
- **Key management**: Short-lived cache keys with automatic expiration matching TTL
- **Consideration**: Prefer pseudonymised identifiers in cache keys; encrypt only values containing personal data
- **ENISA basis**: Data Protection Engineering (2022) MINIMISE and HIDE strategies

### 4.2 Encryption in Transit

**TLS configuration**:

- **Version**: TLS 1.3 mandatory; TLS 1.2 as fallback only with AEAD cipher suites
- **Cipher suites** (priority order):
  1. TLS_AES_256_GCM_SHA384
  2. TLS_CHACHA20_POLY1305_SHA256
  3. TLS_AES_128_GCM_SHA256
- **Key exchange**: X25519 (preferred) or ECDHE with P-256
- **Certificate management**: Automated renewal via ACME protocol (Let's Encrypt or equivalent); certificate lifetime maximum 90 days
- **HSTS**: Enable with `max-age=63072000; includeSubDomains; preload`
- **Certificate transparency**: Enforce CT log monitoring for all domains
- **ENISA basis**: Study on Cryptographic Protocols (2014); Algorithms Report (2014)

**Browser extension communication**:

- **WebSocket connections**: WSS (WebSocket Secure) only over TLS 1.3
- **Certificate pinning**: Consider HPKP successor mechanisms or Trust on First Use (TOFU) for extension-to-server communication
- **API authentication**: mTLS or token-based (JWT with RS256/ES256) over TLS 1.3
- **Content Security Policy**: Strict CSP headers preventing mixed content

**Internal service communication**:

- **Service-to-service**: mTLS with short-lived certificates (SPIFFE/SPIRE or equivalent)
- **Database connections**: TLS 1.3 with client certificate authentication
- **Redis**: TLS-encrypted connections; authentication via ACL with strong passwords

### 4.3 Key Management

**Key hierarchy**:

- **Master key**: Stored in HSM or cloud KMS (AWS KMS, Azure Key Vault, GCP Cloud KMS); never in application code or configuration files
- **Data encryption keys (DEKs)**: Generated per entity/table; encrypted by master key (envelope encryption)
- **Key encryption keys (KEKs)**: Intermediate keys for key hierarchy management
- **ENISA basis**: Algorithms Report (2014) key lifecycle management section

**Key rotation schedule**:

- Master key: Every 2 years (or immediately upon suspected compromise)
- DEKs: Annually with re-encryption of affected data
- TLS certificates: Every 90 days (automated)
- API keys/tokens: Every 90 days
- HMAC pseudonymisation keys: Every 12 months with pseudonym re-derivation procedure

**Key derivation functions for HMAC pseudonymisation**:

- **Algorithm**: HMAC-SHA-256 with controller-exclusive secret key
- **Key derivation**: HKDF (HMAC-based Key Derivation Function) per RFC 5869
- **Salt**: Unique per pseudonymisation context (e.g., per data category)
- **ENISA basis**: Pseudonymisation Techniques and Best Practices (2019); HMAC specifically recommended as a pseudonymisation primitive

### 4.4 Pseudonymization

**ENISA-recommended techniques applicable to Dissipate** (beyond basic hashing, per EDPB 01/2025 alignment):

1. **HMAC-based pseudonymisation** (primary recommended approach):
   - HMAC-SHA-256 with controller-exclusive secret key
   - Different keys per data category to prevent cross-dataset linkage
   - Key stored in separate system from pseudonymised data
   - Deterministic: same input always produces same pseudonym (useful for lookups)

2. **Encryption-based pseudonymisation**:
   - AES-256-GCM encryption of identifiers
   - Reversible by controller holding the key
   - Suitable when re-identification is occasionally needed (data subject rights requests)

3. **Tokenisation**:
   - Random token generation with secure mapping table
   - Mapping table stored separately with strict access controls
   - Non-deterministic: same input can produce different tokens (stronger privacy, weaker utility)

4. **Advanced techniques** (for Dissipate's analytical processing):
   - **Multi-identifier derivation**: Combine multiple attributes before pseudonymisation to prevent partial re-identification
   - **Chaining mode**: For sequential/temporal data where event ordering matters but identity must be hidden
   - **Secure multi-party computation**: For cross-organisation analysis without sharing raw data

**Implementation requirements** (per ENISA pseudonymisation series):

- Pseudonymisation keys must be stored separately from pseudonymised data
- Access to re-identification capability must be restricted and audited
- Pseudonymisation is NOT anonymisation; GDPR still applies to pseudonymised data
- Regular assessment of re-identification risk using ENISA's adversarial threat models (brute force, dictionary, guesswork)

### 4.5 Data Protection by Design (DPbDD Framework)

**Apply ENISA's eight strategies to Dissipate's architecture**:

| Strategy    | Dissipate Application                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MINIMISE    | Collect only data necessary for CIB detection; discard raw browsing data after processing; no full URL capture when path segments suffice                                        |
| HIDE        | Encrypt PII at rest (AES-256) and in transit (TLS 1.3); pseudonymise user identifiers in all processing pipelines                                                                |
| SEPARATE    | Store user identity data, behavioural data, and detection results in separate databases/schemas with independent access controls                                                 |
| AGGREGATE   | Report detection statistics in aggregate; never expose individual browsing patterns; use differential privacy for analytics                                                      |
| INFORM      | Real-time data processing transparency dashboard; clear privacy notice at extension installation; processing activity logs accessible to users                                   |
| CONTROL     | User consent management; data export API (portability); account deletion with cryptographic erasure; granular opt-in/opt-out controls                                            |
| ENFORCE     | Automated retention enforcement (data deleted after retention period); access control policies enforced at infrastructure level; encryption enforced at database/transport layer |
| DEMONSTRATE | Tamper-evident audit logs; compliance dashboard for DPO; processing activity records (Article 30 GDPR); regular penetration testing documentation                                |

**Default settings** (per Data Protection by Default 2019):

- Most restrictive data collection by default
- Shortest retention period by default
- No data sharing with third parties by default
- Local processing preference by default (browser extension processes locally where feasible)

### 4.6 Supply Chain Security

**Software dependency management** (per Package Managers Advisory 2026):

1. **Dependency selection**:
   - Evaluate security posture of packages before adoption
   - Prefer packages with active maintenance and security response
   - Check for known vulnerabilities before adding dependencies
   - Pin exact versions (no ranges, carets, or tildes) — aligned with project standards

2. **SBOM (Software Bill of Materials)**:
   - Generate SBOM for every release (SPDX or CycloneDX format)
   - Include all direct and transitive dependencies
   - Maintain SBOM in version control
   - Map dependencies to known vulnerability databases

3. **Continuous monitoring**:
   - Automated dependency vulnerability scanning (npm audit, Snyk, or equivalent)
   - Security advisory monitoring for all dependencies
   - Automated PR generation for security patches
   - License compliance scanning

4. **Secure build pipeline**:
   - Reproducible builds
   - Dependency integrity verification (lock files, checksums)
   - Isolated build environments
   - Signed releases

**Third-party service providers** (per Good Practices for Supply Chain Cybersecurity 2023):

- Pre-engagement security assessment for all cloud services
- Contractual encryption requirements in all processor agreements
- Right to audit or receive audit reports
- Incident notification obligations (without undue delay)
- Subcontractor security flow-down requirements

### 4.7 Breach Notification Posture

**How encryption affects Dissipate's obligations**:

- **Article 33 (notification to authority)**: Required within 72 hours of becoming aware of a breach involving personal data, regardless of encryption status. Encryption does not exempt from supervisor notification.
- **Article 34 (notification to data subjects)**: Encryption CAN exempt from individual notification IF:
  1. Data was encrypted with ENISA-recommended algorithms (AES-256)
  2. Encryption keys were not compromised in the breach
  3. Encryption coverage was comprehensive (all PII fields)
  4. Implementation followed ENISA best practices (proper modes, no implementation flaws)
  5. Key storage was separate from encrypted data
  6. Audit logs can demonstrate key access was not compromised

**Breach readiness requirements**:

- Incident response plan documented and tested
- Incident classification using ENISA's Reference Incident Classification Taxonomy (2018)
- Clear escalation procedures with defined timelines
- Evidence preservation procedures for post-incident forensics
- Communication templates prepared for supervisory authorities and data subjects

### 4.8 DPIA Requirements

**When Dissipate needs a DPIA** (based on ENISA risk assessment framework):

1. **Browser extension monitoring**: Systematic monitoring of user browsing activity triggers DPIA obligation (Article 35(3)(c))
2. **Large-scale processing**: If Dissipate processes data from a large number of users, DPIA is mandatory (Article 35(3)(b))
3. **New technologies**: Browser extension using novel detection techniques may constitute "new technologies" requiring DPIA (Article 35(1))
4. **Profiling potential**: CIB detection patterns could constitute profiling, triggering DPIA (Article 35(3)(a))

**DPIA contents** (per ENISA framework):

1. Systematic description of processing operations and purposes
2. Necessity and proportionality assessment
3. Risk assessment to rights and freedoms of data subjects
4. Technical measures: encryption (AES-256), pseudonymisation (HMAC-SHA-256), access controls, data minimisation
5. Organisational measures: policies, training, audit procedures
6. Consultation with DPO
7. Documentation of residual risks and risk acceptance
8. Review schedule (annual or upon significant change)

### 4.9 Certification Path

**Relevant ENISA certification schemes for Dissipate**:

1. **EUCC (EU Common Criteria)** — for the encryption components:
   - Substantial level (AVA_VAN 1-2) for general encryption implementation
   - High level (AVA_VAN 3-5) for cryptographic modules handling high-risk personal data
   - Based on ISO/IEC 15408 evaluation
   - Demonstrates Article 32 GDPR compliance for encryption measures

2. **EUCS (EU Cloud Services)** — if Dissipate uses cloud infrastructure:
   - Cloud service security certification
   - Demonstrates appropriate security measures for cloud-based processing
   - Currently in candidate scheme status

3. **GDPR Certification (Articles 42-43)** — data protection specific:
   - Voluntary certification demonstrating GDPR compliance
   - Can serve as element to demonstrate accountability (Article 5(2))
   - National Data Protection Authority approval required for certification criteria

4. **SOC 2 Type II** — while not ENISA-specific, commonly accepted in EU:
   - Demonstrates operational security controls
   - Complements ENISA certification for broader compliance evidence

---

## 5. Implementation Checklist

### Must Have (Legal Requirement)

These items are direct legal obligations under GDPR and/or NIS2. Non-compliance exposes the organisation to enforcement action.

- [ ] **Encryption at rest** for all personal data stores (GDPR Art. 32(1)(a))
  - [ ] PostgreSQL: AES-256 encryption for PII columns/tablespaces
  - [ ] SQLite (browser extension): Full database encryption via SQLCipher or equivalent
  - [ ] Redis: Application-level encryption for any cached personal data
  - [ ] Backups: Encrypted with separate key from production

- [ ] **Encryption in transit** for all data flows (GDPR Art. 32(1)(a))
  - [ ] TLS 1.3 for all external connections
  - [ ] WSS for browser extension WebSocket connections
  - [ ] TLS for all database connections
  - [ ] TLS for Redis connections

- [ ] **Key management procedures** (GDPR Art. 32; NIS2 Art. 21(2)(h))
  - [ ] Key generation using CSPRNG with hardware entropy
  - [ ] Encryption keys stored separately from encrypted data
  - [ ] Key rotation schedule defined and automated
  - [ ] Key destruction procedures documented and tested

- [ ] **Pseudonymisation** of user identifiers in processing pipelines (GDPR Art. 6(4)(e), Art. 32(1)(a))
  - [ ] HMAC-SHA-256 pseudonymisation with controller-exclusive keys
  - [ ] Different pseudonymisation keys per data category
  - [ ] Re-identification capability restricted and audited

- [ ] **Data Protection Impact Assessment** (GDPR Art. 35)
  - [ ] DPIA conducted before processing begins
  - [ ] DPIA covers browser extension monitoring, data collection, and storage
  - [ ] DPIA documents encryption and pseudonymisation as risk mitigation
  - [ ] Annual DPIA review scheduled

- [ ] **Data Protection by Design and by Default** (GDPR Art. 25)
  - [ ] Privacy-protective default settings implemented
  - [ ] Minimal data collection configured by default
  - [ ] Data minimisation enforced in collection pipeline
  - [ ] Purpose limitation enforced technically

- [ ] **Breach notification procedures** (GDPR Art. 33-34; NIS2 Art. 23)
  - [ ] Incident response plan documented
  - [ ] 72-hour notification capability to supervisory authority
  - [ ] Evidence preservation procedures defined
  - [ ] Communication templates prepared

- [ ] **Cryptography policy** documented and management-approved (NIS2 Art. 21(2)(h))
  - [ ] Approved algorithms listed (AES-256, RSA-3072+, SHA-256+)
  - [ ] Prohibited algorithms listed (MD5, SHA-1, DES, 3DES, RC4)
  - [ ] Key management procedures documented
  - [ ] Annual review by management body

- [ ] **Supply chain security policy** (NIS2 Art. 21(2)(d))
  - [ ] Supplier security assessment criteria defined
  - [ ] Contractual security obligations for processors
  - [ ] Incident notification clauses in all supplier contracts
  - [ ] Audit rights reserved in contracts

- [ ] **Risk management framework** (NIS2 Art. 21(1))
  - [ ] All-hazards risk assessment completed
  - [ ] Risk treatment plan documented
  - [ ] Annual risk assessment review

- [ ] **Network and information security policy** (NIS2 Art. 21; Implementing Regulation EU 2024/2690)
  - [ ] Top-level security policy with objectives
  - [ ] Management body approval (annually)
  - [ ] Continual improvement commitment

- [ ] **Records of processing activities** (GDPR Art. 30)
  - [ ] Technical systems documented
  - [ ] Data flows mapped
  - [ ] Legal basis recorded per processing activity

### Should Have (ENISA Best Practice)

These items are strongly recommended by ENISA guidance and represent industry best practice. They significantly strengthen compliance posture.

- [ ] **Authenticated encryption modes** (AES-256-GCM or ChaCha20-Poly1305) instead of unauthenticated modes
- [ ] **Envelope encryption** with HSM or cloud KMS for master key protection
- [ ] **Certificate automation** via ACME protocol with 90-day certificate lifecycle
- [ ] **HSTS preloading** for all web-facing domains
- [ ] **mTLS** for internal service-to-service communication
- [ ] **SBOM generation** for every release (SPDX or CycloneDX format)
- [ ] **Automated dependency vulnerability scanning** in CI/CD pipeline
- [ ] **Cryptographic audit trail** with tamper-evident logging
- [ ] **Differential privacy** for aggregate analytics and reporting
- [ ] **Separate databases/schemas** for identity data, behavioural data, and detection results (SEPARATE strategy)
- [ ] **User-facing transparency dashboard** showing data processing status
- [ ] **Data subject rights automation**: export, deletion, and rectification APIs
- [ ] **Incident classification** using ENISA Reference Taxonomy (2018)
- [ ] **Penetration testing** annually with documented results
- [ ] **Post-quantum cryptography readiness assessment** and crypto-agility plan
- [ ] **Security awareness training** for all developers on encryption best practices
- [ ] **Secure development lifecycle** integration with ENISA package manager advisory guidance
- [ ] **PETs maturity assessment** using ENISA's PETs framework for privacy-enhancing technology evaluation
- [ ] **Reproducible builds** for browser extension and server components
- [ ] **Content Security Policy** headers preventing mixed content and XSS

### Nice to Have (Additional Hardening)

These items go beyond ENISA minimum recommendations but provide defense-in-depth and prepare for future regulatory requirements.

- [ ] **EUCC certification** (Substantial level) for encryption modules
- [ ] **Hybrid PQC implementation** (classical + ML-KEM/ML-DSA) for long-term data protection
- [ ] **Hardware Security Modules** (dedicated HSM) rather than cloud KMS for master key storage
- [ ] **Secure multi-party computation** for cross-organisation analytical processing
- [ ] **Homomorphic encryption** evaluation for privacy-preserving computation on encrypted data
- [ ] **Zero-knowledge proofs** for identity verification without revealing personal data
- [ ] **Formal verification** of critical cryptographic protocol implementations
- [ ] **Certificate Transparency log monitoring** with automated alerting
- [ ] **Network segmentation** with encryption boundaries between security zones
- [ ] **Canary tokens** in encrypted data stores for breach detection
- [ ] **Key ceremony procedures** documented and witnessed for master key generation
- [ ] **Crypto-agility framework** enabling algorithm/protocol swaps without application changes
- [ ] **GDPR certification** (Articles 42-43) once national certification criteria are established
- [ ] **SOC 2 Type II audit** for operational security controls
- [ ] **Bug bounty programme** covering cryptographic implementation
- [ ] **Red team exercises** specifically targeting encryption and key management
- [ ] **Data sovereignty architecture review** ensuring keys remain in EU jurisdiction even with global CDN
- [ ] **Runtime Application Self-Protection** (RASP) for detecting cryptographic misuse at runtime

---

## Sources

All sources are listed in Appendix A (ENISA Publication Reference Index) with full URLs. Key entries:

- [ENISA Publications Portal](https://www.enisa.europa.eu/publications)
- [Algorithms, Key Sizes and Parameters Report (2014)](https://www.enisa.europa.eu/publications/algorithms-key-size-and-parameters-report-2014)
- [Pseudonymisation Techniques and Best Practices (2019)](https://www.enisa.europa.eu/publications/pseudonymisation-techniques-and-best-practices)
- [Data Protection Engineering (2022)](https://www.enisa.europa.eu/publications/data-protection-engineering)
- [NIS2 Technical Implementation Guidance (2025)](https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance)
- [ENISA Threat Landscape 2025](https://www.enisa.europa.eu/publications/enisa-threat-landscape-2025)
- [ENISA Technical Advisory for Secure Use of Package Managers (2026)](https://www.enisa.europa.eu/publications/enisa-technical-advisory-for-secure-use-of-package-managers)
- [EUCC Implementing Regulation (EU 2024/482)](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R0482)
- [NIS2 Implementing Regulation (EU 2024/2690)](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R2690)

---

## Appendix A: ENISA Publication Reference Index

| #   | Publication                                                 | Date      | Primary GDPR Articles                | Primary NIS2 Articles       |
| --- | ----------------------------------------------------------- | --------- | ------------------------------------ | --------------------------- |
| 1   | Algorithms, Key Sizes and Parameters Report                 | 2013/2014 | Art. 32(1)(a), Art. 5(1)(f)          | Art. 21(2)(h)               |
| 2   | Study on Cryptographic Protocols                            | 2014      | Art. 32(1)(a)                        | Art. 21(2)(h)               |
| 3   | Privacy and Data Protection by Design                       | 2015      | Art. 25                              | —                           |
| 4   | Guidelines for SMEs on Security of Personal Data Processing | 2017      | Art. 24, Art. 32                     | Art. 21(1)                  |
| 5   | Recommendations on European Data Protection Certification   | 2017      | Art. 42, Art. 43                     | —                           |
| 6   | Handbook on Security of Personal Data Processing            | 2018      | Art. 32, Art. 24                     | —                           |
| 7   | Reference Incident Classification Taxonomy                  | 2018      | Art. 33, Art. 34                     | Art. 23                     |
| 8   | Recommendations on Shaping Technology (Pseudonymisation)    | 2019      | Art. 6(4)(e), Art. 25, Art. 32       | —                           |
| 9   | Recommendations on Shaping Technology (DPbD)                | 2019      | Art. 25                              | —                           |
| 10  | Pseudonymisation Techniques and Best Practices              | 2019      | Art. 6(4)(e), Art. 32(1)(a), Art. 89 | —                           |
| 11  | Data Pseudonymisation: Advanced Techniques                  | 2021      | Art. 6(4)(e), Art. 32(1)(a), Art. 89 | —                           |
| 12  | Post-Quantum Cryptography: Current State                    | 2021      | Art. 32(1)(a)                        | Art. 21(2)(h)               |
| 13  | Threat Landscape for Supply Chain Attacks                   | 2021      | —                                    | Art. 21(2)(d)               |
| 14  | Risk Management Standards                                   | 2022      | Art. 35                              | Art. 21(1)                  |
| 15  | Compendium of Risk Management Frameworks                    | 2022      | Art. 35                              | Art. 21(1)                  |
| 16  | Data Protection Engineering                                 | 2022      | Art. 5, Art. 24, Art. 25, Art. 32    | —                           |
| 17  | Deploying Pseudonymisation Techniques                       | 2022      | Art. 6(4)(e), Art. 32(1)(a)          | —                           |
| 18  | Post-Quantum Cryptography: Integration Study                | 2022      | Art. 32(1)(a)                        | Art. 21(2)(h)               |
| 19  | Interoperable EU Risk Management Framework                  | 2023      | Art. 35                              | Art. 21(1)                  |
| 20  | Engineering Personal Data Sharing                           | 2023      | Art. 25, Art. 89                     | —                           |
| 21  | Good Practices for Supply Chain Cybersecurity               | 2023      | Art. 28                              | Art. 21(2)(d)               |
| 22  | Engineering Personal Data Protection in EU Data Spaces      | 2024      | Art. 3, Art. 25                      | —                           |
| 23  | ENISA Threat Landscape 2024                                 | 2024      | Recital 83                           | Art. 21(1)                  |
| 24  | NIS2 Technical Implementation Guidance                      | 2025      | —                                    | Art. 20, Art. 21            |
| 25  | ENISA Threat Landscape 2025                                 | 2025      | Recital 83                           | Art. 21(1)                  |
| 26  | NIS Investments 2025                                        | 2025      | —                                    | Art. 20, Art. 21            |
| 27  | ENISA Technical Advisory for Secure Package Managers        | 2026      | —                                    | Art. 21(2)(d)               |
| 28  | EUCC Implementing Regulation (EU 2024/482)                  | 2024      | Art. 42                              | Art. 24 (Cybersecurity Act) |
| 29  | EUCS Cloud Service Candidate Scheme                         | 2020      | Art. 42                              | Art. 24 (Cybersecurity Act) |

## Appendix B: Key ENISA URLs

- ENISA Publications Portal: https://www.enisa.europa.eu/publications
- ENISA Cryptography Topic: https://www.enisa.europa.eu/topics/cryptography
- ENISA Cybersecurity Certification: https://www.enisa.europa.eu/topics/cybersecurity-certification
- NIS2 Implementing Regulation: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R2690
- EUCC Implementing Regulation: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R0482

## Appendix C: Relationship to Other Dissipate Research Documents

- **003-privacy-data-engineering.md**: Privacy engineering architecture that this encryption compliance research operationalises
- **009-cross-platform-data-schema.md**: Data schema where encryption-at-rest and pseudonymisation apply to specific fields
- **010-local-first-architecture.md**: Local-first design where browser extension encryption (SQLCipher) is implemented
