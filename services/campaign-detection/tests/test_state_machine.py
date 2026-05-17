import pytest
from campaign_detection.state_machine import (
    transition,
    CampaignState,
    TransitionError,
    VALID_TRANSITIONS,
)


def test_candidate_to_detected_allowed():
    new_state = transition(CampaignState.CANDIDATE, CampaignState.DETECTED, actor="system")
    assert new_state == CampaignState.DETECTED


def test_detected_to_under_review_allowed():
    new_state = transition(CampaignState.DETECTED, CampaignState.UNDER_REVIEW, actor="analyst")
    assert new_state == CampaignState.UNDER_REVIEW


def test_under_review_cannot_auto_advance_to_confirmed():
    # under_review → confirmed requires Guardian quorum; system alone is forbidden
    with pytest.raises(TransitionError, match="actor"):
        transition(CampaignState.UNDER_REVIEW, CampaignState.CONFIRMED, actor="system")


def test_candidate_cannot_jump_to_confirmed():
    with pytest.raises(TransitionError, match="invalid transition"):
        transition(CampaignState.CANDIDATE, CampaignState.CONFIRMED, actor="guardian")


def test_any_state_to_archived_by_staff():
    for state in [
        CampaignState.CANDIDATE, CampaignState.DETECTED,
        CampaignState.UNDER_REVIEW, CampaignState.CONFIRMED,
        CampaignState.DISPUTED, CampaignState.RETRACTED,
    ]:
        new_state = transition(state, CampaignState.ARCHIVED, actor="staff")
        assert new_state == CampaignState.ARCHIVED


def test_terminal_archived_cannot_transition():
    with pytest.raises(TransitionError, match="terminal"):
        transition(CampaignState.ARCHIVED, CampaignState.CANDIDATE, actor="system")
