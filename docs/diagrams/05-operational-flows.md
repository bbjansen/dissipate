# Operational Flows

This document diagrams five operational feedback loops that are described in the design spec but absent from the architecture and pipeline diagrams: the score pushback path from database to extension, the platform adapter self-healing mechanism, the FLTrust trust score update cycle, the Convergent Cross Mapping causal analysis step, and the analyst-to-model retraining loop.

---

## Score Pushback — Database to Extension

A score update originates when a worker writes to PostgreSQL. From there it travels through a Redis pub/sub channel to the WebSocket gateway, which fans it out to all connected extension instances belonging to that collector. The extension updates its local SQLite and re-renders the feed overlay.

```mermaid
flowchart TD
    WORKER["Any feature worker\n(Graph · ML · Campaign · etc.)"]
    PG[("PostgreSQL\nUPSERT bot_score\nor campaign flag")]

    subgraph MQ["RabbitMQ"]
        ALERTEX["alerts.trigger exchange\nrouting key: alert.{type}.{severity}"]
        ALERTQ["q.alert.push\ndurable · DLQ after 3 retries"]
    end

    subgraph WS["WebSocket Gateway Pod (NestJS)"]
        CONSUMER["RabbitMQ consumer\nconsumes q.alert.push"]
        ADAPTER["@socket.io/redis-adapter\nmulti-pod room fan-out only\n(not a message bus)"]
        GW["ScorePushbackGateway\nfan-out to authenticated\nSocket.IO room"]
    end

    REDIS[("Redis\nsocket.io adapter only")]

    subgraph EXT["Browser Extension"]
        SOCK["Socket.IO client\nauthenticated via API key\nat handshake"]
        LOCAL["Update local SQLite\nbot_score · campaign_alert"]
        UI["Re-render feed overlay\nbot badge · coordination alert"]
    end

    WORKER --> PG
    WORKER -->|"alert.{type}.{severity}"| ALERTEX
    ALERTEX --> ALERTQ --> CONSUMER --> GW
    GW -.->|"room fan-out"| ADAPTER -.-> REDIS
    GW -->|"ScorePushbackDto\n{ collector_id, post_id,\nbot_score, campaign_alert }"| SOCK
    SOCK --> LOCAL --> UI
```

---

## Platform Adapter — Selector Resilience & Self-Healing

Each platform adapter ships with default CSS selectors. Validation runs on every observation batch; failure rates are reported back to the server. When breakage crosses the 10% threshold the server enters a remediation cycle: new selectors are drafted, tested against a browser automation harness, then pushed back to extensions as a config update.

```mermaid
flowchart TD
    EXT_BOOT["Extension startup\nload PlatformAdapter\nfor active platform"]

    subgraph LOCAL["Per-Observation Cycle"]
        SEL["validateSelectors()\ncheck selectors still match\ncurrent DOM structure"]
        PASS{">90% pass?"}
        OBS["extractObservation(element)\nprocess feed item normally"]
        REPORT["Report validation failure\nto server health endpoint\nwith failure rate + platform"]
    end

    subgraph SERVER["Server — Selector Health Monitor"]
        AGG["Aggregate failure reports\nacross all collectors\nper platform"]
        THRESH{"Failure rate\n> 10%?"}
        FLAG["Flag selector breakage\nadd to manual review queue"]
        DRAFT["Draft updated selectors\n(manual or automated)"]
        TEST["Test selectors against\nbrowser automation harness\n(Playwright headless)"]
        PUSH["Push updated selector config\nto extension via\nConfigPushDto (WebSocket)"]
    end

    subgraph EXT_UPDATE["Extension — Config Update"]
        RECV["Receive ConfigPushDto\nnew selector definitions"]
        APPLY["Apply new selectors\nrestart MutationObserver"]
        REVALIDATE["Re-run validateSelectors()\nconfirm recovery"]
    end

    EXT_BOOT --> SEL
    SEL --> PASS
    PASS -->|yes| OBS
    PASS -->|no| REPORT
    REPORT --> AGG --> THRESH
    THRESH -->|no| AGG
    THRESH -->|yes| FLAG --> DRAFT --> TEST --> PUSH
    PUSH --> RECV --> APPLY --> REVALIDATE
    REVALIDATE -->|pass| OBS
    REVALIDATE -->|fail| REPORT
```

---

## Trust Score Update Cycle (FLTrust + FLDetector)

The Trust Scoring Worker runs in parallel with the Deduplication Worker on the `ingest.valid` queue. It does not publish to `analysis.ready` — its sole responsibility is updating collector trust scores. FLTrust compares each submission against a curated ground truth dataset via cosine similarity. FLDetector then checks historical consistency; collectors whose recent updates contradict their own history are flagged for review.

```mermaid
flowchart TD
    SUB(["Submission arrives\nconsumes: ingest.valid"])

    subgraph GT["Ground Truth Dataset"]
        GTD[("Curated known-CIB records\nMeta threat reports\nX transparency disclosures\nEU DisinfoLab investigations\nAnalyst-confirmed campaigns")]
    end

    subgraph FLTRUST["Layer 1 — FLTrust Validation"]
        EMBED["Compute feature vector\nfor submission"]
        COS["Cosine similarity\nvs. ground truth centroid\nper narrative cluster"]
        SIM{"sim ≥ threshold?"}
        BOOST["Increase acceptance_rate\nfor this collector"]
        DROP["Decrease acceptance_rate\nfor this collector"]
    end

    subgraph FLDET["Layer 2 — FLDetector Historical Check"]
        HIST["Load collector's last\n30-day update history"]
        CONSIST{"Consistent with\nown history?"}
        STABLE["No change to trust_score\nbeyond FLTrust update"]
        ANOMALY["Flag collector\nfor Sybil review\nquarantine future submissions"]
    end

    subgraph FORMULA["Trust Score Recalculation"]
        CALC["trust_score =\nw1×acceptance_rate\n+ w2×consistency_score\n+ w3×freshness_score\n+ w4×unique_observation_ratio\n+ w5×cross_validation_bonus\n− decay_factor×days_since_last_contribution"]
        WRITE[("Write updated\ncollector.trust_score\nto PostgreSQL")]
    end

    SUB --> EMBED --> COS --> SIM
    SIM -->|yes| BOOST --> HIST
    SIM -->|no| DROP --> HIST
    HIST --> CONSIST
    CONSIST -->|yes| STABLE --> CALC
    CONSIST -->|no| ANOMALY --> CALC
    GTD -.->|reference| COS
    CALC --> WRITE
```

---

## Layer 2.5 — Convergent Cross Mapping (CCM)

CCM tests whether two time series are causally coupled by checking if the past state of one can be reconstructed from the shadow manifold of the other. In Dissipate, it distinguishes genuine coordination (bot controller drives posting across accounts) from organic virality (accounts independently react to the same trending event). Clusters that pass the causal coupling test are elevated in confidence; clusters that show only correlation are downgraded.

```mermaid
flowchart TD
    CLUSTER(["Coordination cluster\nfrom Layer 2 graph analysis"])

    subgraph CCM["Convergent Cross Mapping"]
        TS["Extract per-account\nposting-time series\nfor cluster members"]
        SHADOW["Construct shadow manifold\nMₓ from time-delay embedding\nof account X's time series"]
        RECON["Attempt to reconstruct\nhistorical states of Y\nfrom nearest neighbours in Mₓ"]
        CONV{"Reconstruction skill\nincreases with\nlibrary length L?"}
    end

    subgraph RESULT["Confidence Adjustment"]
        CAUSAL["Causal coupling confirmed\nX drives Y (or shared driver)\nCluster confidence ELEVATED\nLabel: coordinated"]
        CORREL["Correlation only\nno causal coupling detected\nCluster confidence REDUCED\nLabel: potentially organic"]
    end

    subgraph BOUNDARY["Edge Cases"]
        ORGANIC["Organic virality:\nhigh correlation, low CCM skill\nMay still be real event —\ndo not auto-discard"]
        WEAK["Weak signal:\ncluster too small for CCM\n(< 5 accounts, < 48h data)\nFall back to Layer 2 score only"]
    end

    L4["Pass result to\nLayer 3 ML classification\nwith adjusted confidence"]

    CLUSTER --> TS --> SHADOW --> RECON --> CONV
    CONV -->|"yes — causal"| CAUSAL --> L4
    CONV -->|"no — correlation only"| CORREL --> L4
    CORREL -.-> ORGANIC
    CLUSTER -.->|"insufficient data"| WEAK -.-> L4
```

---

## Ground Truth → Model Retraining Loop

Analyst-confirmed and analyst-retracted campaigns close the learning loop. Confirmed campaigns extend the ground truth dataset; retractions remove incorrectly labelled records. Community false-positive reports, weighted by contributor trust score, feed a review queue before incorporation. When the rolling F1 score drops more than 5% or a scheduled retraining interval elapses, retraining is triggered automatically.

```mermaid
flowchart TD
    CONF(["Analyst confirms campaign\nstatus → confirmed"])
    RETRACT(["Analyst retracts campaign\nstatus → retracted"])
    FP(["Community false-positive report\nfrom contributor"])

    subgraph GT["Ground Truth Dataset"]
        ADD["Add confirmed campaign\nobservations + labels\nto ground truth corpus"]
        REMOVE["Remove retracted records\nfrom ground truth corpus"]
        REVIEW["Weight FP report\nby contributor trust_score\nqueue for analyst review"]
        INCORP["Analyst approves FP report\nadd corrected labels\nto ground truth corpus"]
    end

    subgraph MONITOR["Continuous Model Monitoring"]
        EVAL["Rolling F1 evaluation\nagainst held-out\nground truth slice"]
        DRIFT{"F1 drop > 5%\nor retraining interval?"}
        NOOP["No action\ncontinue monitoring"]
    end

    subgraph RETRAIN["Retraining Pipeline"]
        TRIGGER["Trigger retraining job\nlog event to immutable\nevent log"]
        DIAGNOSE["Diagnose degradation cause\n(adversary shift / platform change\n/ organic shift / data quality)"]
        TRAIN["Retrain models on\nexpanded ground truth\n(bot scorer · narrative clusterer\n· ML scoring worker)"]
        VALIDATE["Validate new model weights\nagainst held-out set\nF1 must exceed current baseline"]
        FEDRECOVER{"Validation\npassed?"}
        DEPLOY["Deploy new weights\nto ML workers\nvia Kubernetes rolling update"]
        ROLLBACK["FedRecover rollback\nrestore previous weights\nflag for manual review"]
    end

    LOG[("Immutable Event Log\nAll retraining events\nappend-only")]

    CONF --> ADD
    RETRACT --> REMOVE
    FP --> REVIEW --> INCORP --> ADD
    ADD & REMOVE --> EVAL
    EVAL --> DRIFT
    DRIFT -->|no| NOOP --> EVAL
    DRIFT -->|yes| TRIGGER --> DIAGNOSE --> TRAIN --> VALIDATE --> FEDRECOVER
    FEDRECOVER -->|yes| DEPLOY
    FEDRECOVER -->|no| ROLLBACK
    TRIGGER --> LOG
    DEPLOY --> LOG
    ROLLBACK --> LOG
```
