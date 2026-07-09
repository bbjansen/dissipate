from campaign_detection.nullrates import (
    NullRates,
    _clamp,
    _TEXT_HASH_BAND,
    DEFAULT_TEXT_HASH_RATE,
    DEFAULT_URL_SHARE_RATE,
    DEFAULT_REPLY_RATE,
    DEFAULT_PARAPHRASE_RATE,
    DEFAULT_HASHTAG_VARIANT_RATE,
)


def test_defaults_match_historical_constants():
    r = NullRates()
    assert r.text_hash == DEFAULT_TEXT_HASH_RATE
    assert r.url_share == DEFAULT_URL_SHARE_RATE
    assert r.reply == DEFAULT_REPLY_RATE
    assert r.paraphrase == DEFAULT_PARAPHRASE_RATE
    assert r.hashtag_variant == DEFAULT_HASHTAG_VARIANT_RATE


def test_clamp_enforces_band():
    lo, hi = _TEXT_HASH_BAND
    assert _clamp(0.0, _TEXT_HASH_BAND) == lo
    assert _clamp(1.0, _TEXT_HASH_BAND) == hi
    mid = (lo + hi) / 2
    assert _clamp(mid, _TEXT_HASH_BAND) == mid


def test_clamp_floor_prevents_zero_rate():
    # A zero measured rate would make every signal significant; the floor guards it.
    lo, _ = _TEXT_HASH_BAND
    assert _clamp(0.0, _TEXT_HASH_BAND) > 0.0
    assert _clamp(0.0, _TEXT_HASH_BAND) == lo
