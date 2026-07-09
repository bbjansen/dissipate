-- Per-platform null-hypothesis base rates for Layer 1 significance testing.
--
-- These default (global) rates seed cd_config so the values are visible and
-- operator-tunable.  The campaign-detection worker measures the three
-- directly-observable signals (text-hash duplication, URL sharing, reply
-- density) per platform on a schedule and writes `nullrate.<platform>.<signal>`
-- overrides; the loader resolves platform override -> default -> built-in.
--
-- The two similarity signals (paraphrase, hashtag variant) are not auto-measured
-- (estimating them needs an O(n^2) pg_trgm scan) but remain tunable here.

INSERT INTO cd_config (key, value) VALUES
    ('nullrate.default.text_hash', '0.0001'),
    ('nullrate.default.url_share', '0.005'),
    ('nullrate.default.reply', '0.01'),
    ('nullrate.default.paraphrase', '0.0005'),
    ('nullrate.default.hashtag_variant', '0.001')
ON CONFLICT (key) DO NOTHING;
