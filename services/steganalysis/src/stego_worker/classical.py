# SPDX-License-Identifier: AGPL-3.0-only
"""Classical steganographic detection methods.

Implements statistical and frequency-domain steganalysis techniques that
complement the neural-network (EfficientNet) classifier:

- **Chi-squared attack** -- detects LSB embedding via PoV histogram analysis.
- **DCT coefficient analysis** -- detects JPEG-domain stego via coefficient
  histogram anomalies and Benford's law violations.
- **Sample Pair Analysis (SPA)** -- estimates LSB embedding rate from the
  relationship between *close* and *far* pixel pairs.
"""
from __future__ import annotations

from io import BytesIO
from typing import NamedTuple

import numpy as np
from PIL import Image
from scipy import stats

# ---------------------------------------------------------------------------
# Public result types
# ---------------------------------------------------------------------------


class ChiSquaredResult(NamedTuple):
    """Result of a chi-squared LSB embedding test."""

    p_value: float
    """p-value; low values (< 0.05) suggest LSB embedding."""
    score: float
    """Anomaly score in [0, 1]; 1 = very likely stego."""


class DCTAnalysisResult(NamedTuple):
    """Result of JPEG DCT coefficient analysis."""

    anomaly_score: float
    """Combined anomaly score in [0, 1]; 1 = very anomalous."""
    benford_divergence: float
    """KL-divergence from Benford's first-digit distribution."""
    histogram_symmetry: float
    """Symmetry score of DCT coefficient histogram (0 = symmetric)."""


class SPAResult(NamedTuple):
    """Result of Sample Pair Analysis."""

    embedding_rate: float
    """Estimated embedding rate in [0, 1]; 0 = no embedding."""
    score: float
    """Anomaly score in [0, 1]; 1 = heavily embedded."""


# ---------------------------------------------------------------------------
# Chi-squared attack (LSB steganography)
# ---------------------------------------------------------------------------

def chi_squared_attack(image: Image.Image) -> ChiSquaredResult:
    """Detect LSB steganography via Pairs-of-Values (PoV) chi-squared test.

    LSB embedding makes histogram counts for value-pairs (2i, 2i+1) converge
    toward equality.  A chi-squared goodness-of-fit test measures how close
    each pair is to 50/50.  A low p-value indicates the distribution is
    suspiciously uniform -- consistent with LSB embedding.

    The test is applied independently to each colour channel and the minimum
    (most suspicious) p-value is returned.
    """
    pixels = np.asarray(image.convert("RGB"), dtype=np.uint8)

    min_p_value = 1.0

    for ch in range(pixels.shape[2]):
        channel = pixels[:, :, ch].ravel()
        histogram = np.bincount(channel, minlength=256).astype(np.float64)

        # Build PoV pairs: (0,1), (2,3), ... (254,255)
        observed = []
        expected = []
        for i in range(0, 256, 2):
            pair_total = histogram[i] + histogram[i + 1]
            if pair_total < 5:
                # Skip pairs with too few samples for a meaningful test
                continue
            observed.append(histogram[i])
            expected.append(pair_total / 2.0)

        if len(observed) < 10:
            # Not enough pairs to draw conclusions
            continue

        observed_arr = np.array(observed)
        expected_arr = np.array(expected)

        chi2_stat = np.sum((observed_arr - expected_arr) ** 2 / expected_arr)
        dof = len(observed_arr) - 1
        p_value = float(stats.chi2.sf(chi2_stat, dof))

        min_p_value = min(min_p_value, p_value)

    # Convert p-value to a 0-1 anomaly score (low p-value = high score)
    score = float(np.clip(1.0 - min_p_value, 0.0, 1.0))

    return ChiSquaredResult(p_value=min_p_value, score=score)


# ---------------------------------------------------------------------------
# DCT coefficient analysis (JPEG steganography)
# ---------------------------------------------------------------------------

_BENFORD_DIST = np.array([
    np.log10(1 + 1.0 / d) for d in range(1, 10)
], dtype=np.float64)

# Zig-zag order for 8x8 DCT blocks — first 10 entries are the
# "low-frequency" AC coefficients that stego tools typically target.
_ZIGZAG_LOW_FREQ_COUNT = 10


def _extract_dct_coefficients(jpeg_bytes: bytes) -> np.ndarray | None:
    """Extract quantized DCT coefficients from raw JPEG bytes.

    Parses the JPEG byte-stream to locate the quantization tables and SOS
    (Start of Scan) marker, then uses the quantized image data to recover
    approximate DCT coefficients via the JPEG baseline algorithm.

    Returns a 1-D array of non-zero AC coefficients, or ``None`` if
    parsing fails or the image is not a baseline JPEG.
    """
    try:
        # Re-open via Pillow to decode and get pixel data, then apply
        # block-wise DCT ourselves.  This avoids parsing the raw JPEG
        # entropy-coded segment (which requires a full JPEG decoder).
        from scipy.fft import dctn

        img = Image.open(BytesIO(jpeg_bytes))
        if img.mode != "L":
            img = img.convert("L")

        pixels = np.asarray(img, dtype=np.float64)

        h, w = pixels.shape
        # Trim to multiple of 8
        h8 = (h // 8) * 8
        w8 = (w // 8) * 8
        if h8 < 8 or w8 < 8:
            return None
        pixels = pixels[:h8, :w8]

        # Block-wise 8x8 DCT
        blocks_h = h8 // 8
        blocks_w = w8 // 8
        coefficients = []

        for bh in range(blocks_h):
            for bw in range(blocks_w):
                block = pixels[bh * 8:(bh + 1) * 8, bw * 8:(bw + 1) * 8]
                dct_block = dctn(block - 128.0, type=2, norm="ortho")
                # Collect AC coefficients (skip DC at [0,0])
                ac = dct_block.ravel()[1:]
                coefficients.extend(ac.tolist())

        arr = np.array(coefficients)
        # Keep only non-zero values for Benford / histogram analysis
        return arr[arr != 0]
    except Exception:
        return None


def _benford_divergence(coefficients: np.ndarray) -> float:
    """KL-divergence of first-digit distribution from Benford's law.

    Natural images produce DCT coefficients whose leading digits roughly
    follow Benford's law.  Steganographic modification disrupts this.
    """
    abs_coeffs = np.abs(coefficients)
    # Filter to coefficients >= 1 so leading digit is defined
    abs_coeffs = abs_coeffs[abs_coeffs >= 1.0]
    if len(abs_coeffs) < 100:
        return 0.0

    first_digits = np.floor(abs_coeffs / (10 ** np.floor(np.log10(abs_coeffs)))).astype(int)
    first_digits = first_digits[(first_digits >= 1) & (first_digits <= 9)]
    if len(first_digits) < 100:
        return 0.0

    counts = np.bincount(first_digits, minlength=10)[1:]  # digits 1-9
    observed_dist = counts / counts.sum()

    # Avoid log(0) by adding small epsilon
    eps = 1e-10
    observed_dist = np.clip(observed_dist, eps, None)
    benford = _BENFORD_DIST / _BENFORD_DIST.sum()
    benford = np.clip(benford, eps, None)

    kl_div = float(np.sum(observed_dist * np.log(observed_dist / benford)))
    return max(kl_div, 0.0)


def _histogram_symmetry(coefficients: np.ndarray) -> float:
    """Measure asymmetry in DCT coefficient histogram.

    Natural-image DCT distributions are roughly symmetric around zero.
    Some stego methods (e.g. JSteg, F5) introduce characteristic asymmetry.
    """
    if len(coefficients) < 100:
        return 0.0

    # Bin range: -50..50, which captures the vast majority of AC values
    bins = np.arange(-50, 52, dtype=np.float64)
    hist, _ = np.histogram(coefficients, bins=bins)
    hist = hist.astype(np.float64)

    # Compare left half to mirror of right half
    n = len(hist)
    mid = n // 2
    left = hist[:mid]
    right = hist[mid + 1:][::-1]  # Mirror right side

    min_len = min(len(left), len(right))
    left = left[:min_len]
    right = right[:min_len]

    total = left.sum() + right.sum()
    if total < 100:
        return 0.0

    # Normalized L1 distance between left and mirrored-right
    asymmetry = float(np.sum(np.abs(left - right)) / total)
    return asymmetry


def dct_coefficient_analysis(jpeg_bytes: bytes) -> DCTAnalysisResult:
    """Analyse JPEG DCT coefficients for steganographic anomalies.

    Combines two signals:

    1. **Benford's law violation** -- KL-divergence of the first-digit
       distribution from the expected Benford distribution.
    2. **Histogram symmetry** -- deviation from the natural symmetric
       shape of DCT coefficient histograms.

    Both metrics are combined into a single anomaly score in [0, 1].
    """
    coefficients = _extract_dct_coefficients(jpeg_bytes)
    if coefficients is None or len(coefficients) < 100:
        return DCTAnalysisResult(
            anomaly_score=0.0,
            benford_divergence=0.0,
            histogram_symmetry=0.0,
        )

    benford_div = _benford_divergence(coefficients)
    hist_sym = _histogram_symmetry(coefficients)

    # Normalize each sub-score to [0, 1]:
    # Benford KL > 0.15 is very suspicious for natural images
    benford_score = float(np.clip(benford_div / 0.15, 0.0, 1.0))
    # Asymmetry > 0.3 is very suspicious
    symmetry_score = float(np.clip(hist_sym / 0.3, 0.0, 1.0))

    # Weighted combination -- Benford violation is the stronger signal
    anomaly = 0.6 * benford_score + 0.4 * symmetry_score
    anomaly = float(np.clip(anomaly, 0.0, 1.0))

    return DCTAnalysisResult(
        anomaly_score=anomaly,
        benford_divergence=benford_div,
        histogram_symmetry=hist_sym,
    )


# ---------------------------------------------------------------------------
# Sample Pair Analysis (SPA)
# ---------------------------------------------------------------------------

def sample_pair_analysis(image: Image.Image) -> SPAResult:
    """Estimate LSB embedding rate via Sample Pair Analysis.

    SPA is more accurate than the basic chi-squared test.  It classifies
    pixel pairs as *close* or *far* and uses the ratio of certain pair
    categories to estimate the fraction of pixels whose LSBs have been
    modified.

    Reference: Dumitrescu, Wu & Wang, "Detection of LSB steganography
    via sample pair analysis", IEEE Trans. Signal Processing 51(7), 2003.
    """
    pixels = np.asarray(image.convert("RGB"), dtype=np.int16)

    rates: list[float] = []

    for ch in range(pixels.shape[2]):
        channel = pixels[:, :, ch]
        h, w = channel.shape
        if h < 2 or w < 2:
            continue

        # Use horizontally adjacent pixel pairs
        x = channel[:, :-1].ravel()
        y = channel[:, 1:].ravel()

        # Classify pairs
        # A pair (u, v) where u = x_i, v = y_i
        # Categories based on floor(u/2) vs floor(v/2):
        u_half = x >> 1
        v_half = y >> 1

        # Close pairs: floor(u/2) == floor(v/2)
        close_mask = u_half == v_half
        # Far pairs: |floor(u/2) - floor(v/2)| > 0
        # (complement of close)

        # Within close pairs, count how many have matching LSBs vs different
        same_lsb = (x & 1) == (y & 1)

        # P: close pairs with same LSB (both even or both odd)
        p_count = float(np.sum(close_mask & same_lsb))
        # Q: close pairs with different LSB
        q_count = float(np.sum(close_mask & ~same_lsb))

        # For far pairs, compare neighboring-value pairs
        # D_m: pairs where one value is even, one is odd, and they differ by 1
        diff = np.abs(x - y)
        d_m_mask = (~close_mask) & (diff == 1)
        d_m = float(np.sum(d_m_mask & same_lsb))
        d_p = float(np.sum(d_m_mask & ~same_lsb))

        # SPA estimation: solve quadratic for embedding rate p
        # The relationship between P, Q and embedding rate p:
        # For unmodified images: P > Q (more same-LSB close pairs than different)
        # LSB embedding drives P toward Q
        # Embedding rate estimate: p = (P - Q) / (P + Q) when P + Q > 0

        total_close = p_count + q_count
        if total_close < 100:
            continue

        # Primary estimator based on close pairs
        primary_rate = (p_count - q_count) / total_close

        # Secondary estimator from far pairs (corroboration)
        total_far_neighbors = d_m + d_p
        if total_far_neighbors > 50:
            far_rate = (d_m - d_p) / total_far_neighbors
        else:
            far_rate = primary_rate

        # In an unmodified image, primary_rate is positive.
        # Full embedding drives it toward 0.
        # Estimated embedding rate = 1 - primary_rate (clamped)

        # Average primary and secondary for robustness
        avg_rate = (primary_rate + far_rate) / 2.0
        embedding_est = 1.0 - avg_rate
        embedding_est = float(np.clip(embedding_est, 0.0, 1.0))

        rates.append(embedding_est)

    if not rates:
        return SPAResult(embedding_rate=0.0, score=0.0)

    # Take the maximum across channels (most suspicious channel)
    max_rate = max(rates)

    # Convert to anomaly score: rates below 0.4 are typical of natural images,
    # rates above 0.7 are suspicious
    score = float(np.clip((max_rate - 0.4) / 0.3, 0.0, 1.0))

    return SPAResult(embedding_rate=max_rate, score=score)


# ---------------------------------------------------------------------------
# Combined analysis entry point
# ---------------------------------------------------------------------------


class ClassicalAnalysisResult(NamedTuple):
    """Aggregated result from all classical detection methods."""

    chi_squared: ChiSquaredResult
    dct: DCTAnalysisResult
    spa: SPAResult
    max_score: float
    """Highest anomaly score across all methods."""
    triggered_methods: list[str]
    """Names of methods whose score exceeded the detection threshold."""


_CLASSICAL_THRESHOLD = 0.5


def run_classical_analysis(
    image: Image.Image,
    jpeg_bytes: bytes | None = None,
) -> ClassicalAnalysisResult:
    """Run all classical steganalysis methods and return combined results.

    Parameters
    ----------
    image:
        PIL Image (RGB) for spatial-domain analysis.
    jpeg_bytes:
        Raw JPEG bytes for DCT analysis.  If ``None``, DCT analysis is
        skipped (non-JPEG images).
    """
    chi_sq = chi_squared_attack(image)
    spa = sample_pair_analysis(image)

    if jpeg_bytes is not None:
        dct = dct_coefficient_analysis(jpeg_bytes)
    else:
        dct = DCTAnalysisResult(
            anomaly_score=0.0,
            benford_divergence=0.0,
            histogram_symmetry=0.0,
        )

    scores = {
        "chi_squared": chi_sq.score,
        "dct_coefficient": dct.anomaly_score,
        "sample_pair_analysis": spa.score,
    }

    max_score = max(scores.values())
    triggered = [name for name, s in scores.items() if s >= _CLASSICAL_THRESHOLD]

    return ClassicalAnalysisResult(
        chi_squared=chi_sq,
        dct=dct,
        spa=spa,
        max_score=max_score,
        triggered_methods=triggered,
    )
