from __future__ import annotations
from enum import StrEnum


class CampaignState(StrEnum):
    CANDIDATE    = "candidate"
    DETECTED     = "detected"
    UNDER_REVIEW = "under_review"
    CONFIRMED    = "confirmed"
    DISPUTED     = "disputed"
    RETRACTED    = "retracted"
    ARCHIVED     = "archived"


class TransitionError(Exception):
    pass


# (from_state, to_state) → set of allowed actors
# actor "system" = automated pipeline
# actor "analyst" = human analyst
# actor "guardian" = Guardian quorum (enforced externally by webhook)
# actor "staff" = staff arbitration (always allowed to archive)
VALID_TRANSITIONS: dict[tuple[str, str], set[str]] = {
    (CampaignState.CANDIDATE,    CampaignState.DETECTED):      {"system"},
    (CampaignState.CANDIDATE,    CampaignState.ARCHIVED):      {"system", "staff"},
    (CampaignState.DETECTED,     CampaignState.UNDER_REVIEW):  {"analyst"},
    (CampaignState.DETECTED,     CampaignState.CONFIRMED):     {"guardian"},
    (CampaignState.DETECTED,     CampaignState.RETRACTED):     {"guardian"},
    (CampaignState.DETECTED,     CampaignState.DISPUTED):      {"analyst", "guardian"},
    (CampaignState.UNDER_REVIEW, CampaignState.CONFIRMED):     {"guardian"},
    (CampaignState.UNDER_REVIEW, CampaignState.ARCHIVED):      {"analyst", "system"},
    (CampaignState.CONFIRMED,    CampaignState.DISPUTED):      {"analyst", "guardian"},
    (CampaignState.CONFIRMED,    CampaignState.RETRACTED):     {"guardian"},
    (CampaignState.CONFIRMED,    CampaignState.ARCHIVED):      {"analyst"},
    (CampaignState.CONFIRMED,    CampaignState.DETECTED):      {"system"},  # FedRecover rollback
    (CampaignState.DISPUTED,     CampaignState.CONFIRMED):     {"guardian"},
    (CampaignState.DISPUTED,     CampaignState.RETRACTED):     {"guardian"},
    (CampaignState.RETRACTED,    CampaignState.ARCHIVED):      {"guardian"},
}

TERMINAL_STATES = {CampaignState.ARCHIVED}
STAFF_CAN_ALWAYS_ARCHIVE = True


def transition(
    current: CampaignState | str,
    target: CampaignState | str,
    actor: str,
) -> CampaignState:
    """Validate and return the new campaign state.

    Raises TransitionError if the transition is invalid or the actor is not
    permitted. Staff can always archive from any non-terminal state.
    """
    current = CampaignState(current)
    target = CampaignState(target)

    if current in TERMINAL_STATES:
        raise TransitionError(f"terminal: {current} is a terminal state; no further transitions allowed")

    if STAFF_CAN_ALWAYS_ARCHIVE and actor == "staff" and target == CampaignState.ARCHIVED:
        return CampaignState.ARCHIVED

    key = (current, target)
    if key not in VALID_TRANSITIONS:
        raise TransitionError(f"invalid transition: {current} → {target} is not defined")

    allowed_actors = VALID_TRANSITIONS[key]
    if actor not in allowed_actors:
        raise TransitionError(
            f"actor '{actor}' is not permitted for {current} → {target}; "
            f"allowed: {allowed_actors}"
        )

    return target
