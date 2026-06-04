# 007 — Steganographic Detection in Social Media

**Date**: 2026-05-17
**Status**: Active
**Tags**: `steganography`, `steganalysis`, `media-forensics`, `intelligence`, `future-capability`

---

## Context

Exploration of detecting steganographic messages hidden in images, audio, video, and GIF files shared on social media. This represents a high-intelligence signal — covert communication channels used by APT groups, intelligence operations, and terrorist organizations.

## 1. Steganography Survival Through Platform Compression

### Key Finding: Sophisticated methods DO survive social media processing

Simple LSB (Least Significant Bit) embedding is destroyed by platform compression. However, compression-aware methods survive.

### Methods That Survive

| Method                            | Mechanism                                                                     | Resilience                       |
| --------------------------------- | ----------------------------------------------------------------------------- | -------------------------------- |
| DCT Residual Modulation           | Manipulates DCT coefficient residuals that persist through JPEG recompression | High — designed for social media |
| Spread spectrum                   | Distributes payload across frequency domain                                   | Medium-High                      |
| Platform-specific trained models  | Deep learning encoder trained on target platform's compression profile        | High                             |
| CEDAR algorithm (2025)            | Targets downward recompression on social networking platforms                 | High                             |
| Robust audio steganography (RASF) | Psychoacoustic window control + error correction for AAC re-encoding          | High — near-zero bit error       |

### Platform Resilience Matrix

| Platform  | Image stego survival       | Audio stego survival | Notes                                             |
| --------- | -------------------------- | -------------------- | ------------------------------------------------- |
| Telegram  | Very high                  | Very high            | Lossless file-sharing mode preserves all payloads |
| Discord   | Very high                  | Very high            | Lossless file-sharing available                   |
| X/Twitter | Low (simple), Medium (DCT) | Unknown              | JPEG recompression, but DCT methods survive       |
| Facebook  | Low (simple), Medium (DCT) | Unknown              | Aggressive recompression                          |
| Instagram | Low (simple), Medium (DCT) | Unknown              | Heavy image processing                            |
| TikTok    | Low (spatial)              | Medium (robust)      | Video re-encoding, but audio methods emerging     |

### Academic References

- DCT Residual Modulation — _Signal Processing_, 2024
- Platform-specific robustness classifier — EURASIP 2023
- CEDAR algorithm — Springer Multimedia Tools, 2025
- RASF audio framework — ACM IH&MMSec 2025

## 2. Detection Methods (Steganalysis)

### Deep Learning Classifiers

| Architecture             | Accuracy (standard benchmarks)       | Robustness to compression                | Compute      |
| ------------------------ | ------------------------------------ | ---------------------------------------- | ------------ |
| SRNet                    | ~70-90% (varies by embedding method) | Moderate                                 | GPU required |
| YedroudjNet              | High on clean images                 | Degrades significantly under compression | GPU required |
| EfficientNet-based       | Good                                 | Best robustness to image transformations | Moderate GPU |
| MobileNet (lightweight)  | 63.8%                                | Poor                                     | CPU feasible |
| ShuffleNet (lightweight) | ~50% (random guessing)               | Very poor                                | CPU feasible |

### Key Limitations

- Detection accuracy drops sharply at low embedding rates (< 0.1 bpp)
- Detectors struggle with methods not seen during training
- Advanced adaptive steganography (WOW, HILL, S-UNIWARD) reduces SRNet detection to ~70%
- Statistical methods (chi-square, RS analysis) are obsolete against modern adaptive methods
- **Blind steganalysis** (detecting without knowing the method) is an active research frontier

### Emerging Approaches

- Active learning + off-policy deep RL for detection with minimal labeled data (Scientific Reports, 2025)
- Multi-classifier ensembles trained on libraries of different stego types
- Block-wise model pruning to reduce size while preserving accuracy

## 3. Audio/Video Steganography

- **Audio**: RASF framework (ACM IH&MMSec 2025) achieves robust audio steganography surviving AAC re-encoding using psychoacoustic window control
- **Video**: PCA-based video steganography designed for social media sharing (2022)
- **GIF**: Viable on platforms that preserve GIF format; limited steganalysis research in social media context
- Comprehensive survey covering image + video steganalysis for digital forensics (2025)

## 4. Real-World Threat — Documented Usage

### APT Groups

| Actor              | Method                                                      | Year   | Details                                |
| ------------------ | ----------------------------------------------------------- | ------ | -------------------------------------- |
| APT28 (Fancy Bear) | PNG payloads with AES-CBC encrypted shellcode in pixel LSBs | 2026   | Targeting European military/government |
| OilRig             | BMP attachments for email-based C2                          | Recent | Commands hidden in bitmap images       |
| Tuoni C2           | Steganography + AI-enhanced loaders                         | 2026   | Combined techniques                    |
| Quasar RAT         | Image steganography for malware delivery                    | Recent | Documented by Splunk                   |

### Terrorist Organizations

- ISIS, Al-Qaeda, Hezbollah, Hamas — documented steganography usage for covert communication
- Evolving digital strategies on social platforms (2025 study)
- Growing academic concern about stegomalware (comprehensive 2025 survey)

## 5. Feasibility for Dissipate

### Browser Extension (Client-Side)

**NOT feasible for full steganalysis.** Lightweight models (MobileNet, ShuffleNet) perform at or near random guessing. Full SRNet/EfficientNet requires GPU resources.

**Feasible as triage signal:**

- Statistical anomaly flags (unusual DCT coefficient distributions, entropy deviations)
- Known-stego image matching via perceptual hash database
- Flag suspicious media for server-side analysis

### Server-Side

**Feasible with GPU resources.**

- SRNet or EfficientNet inference for flagged media
- Batch processing of media fingerprints against stego signatures
- Requires dedicated GPU workers in the processing pipeline

### Recommended Approach (Future Phase)

```
Extension: lightweight statistical triage
    │
    ├─ Normal: skip (vast majority of media)
    │
    └─ Anomalous: flag + send media hash + statistical features
                          │
                          ▼
                  Server: GPU-accelerated steganalysis
                          │
                          ├─ Clean: discard flag
                          └─ Suspicious: alert + store for investigation
```

### Integration with Existing Architecture

- **Perceptual hashing** (already planned) provides a foundation — stego features can be extracted alongside
- **Media fingerprint database** can be extended with stego detection scores
- **New RabbitMQ consumer**: steganalysis worker (Python, GPU) processes flagged media
- **Event log**: stego detection results are events, enabling timeline reconstruction of covert channels
- **Coordination signal**: if multiple accounts share media with similar stego signatures → high-confidence covert coordination

### Open Questions

1. What false positive rate is acceptable for the triage stage?
2. How much GPU budget is available for server-side steganalysis?
3. Should Dissipate store flagged media temporarily for analysis, or only extract features?
4. Can stego detection be combined with the existing media fingerprinting pipeline, or does it need a separate path?
5. How do we handle Telegram/Discord where stego payloads survive intact — prioritize these platforms for stego detection?

## Sources

- [DCT Residual Modulation (Signal Processing, 2024)](https://www.sciencedirect.com/science/article/abs/pii/S0165168424000501)
- [Platform-specific stego robustness (EURASIP 2023)](https://jis-eurasipjournals.springeropen.com/articles/10.1186/s13635-023-00148-x)
- [CEDAR algorithm (2025)](https://link.springer.com/article/10.1007/s11042-025-21136-y)
- [RASF audio framework (ACM IH&MMSec 2025)](https://dl.acm.org/doi/full/10.1145/3733102.3733142)
- [EfficientNet steganalysis robustness (Frontiers AI, 2025)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11979228/)
- [Active learning steganalysis (Scientific Reports, 2025)](https://www.nature.com/articles/s41598-025-92082-w)
- [Advanced stego vs SRNet (2025)](https://link.springer.com/article/10.1007/s43995-025-00266-2)
- [PCA video steganography (2022)](https://www.researchgate.net/publication/361425873)
- [Steganalysis survey (2025)](https://www.sciencedirect.com/science/article/abs/pii/S1574013725001285)
- [APT28 steganographic campaign (2026)](https://www.trellix.com/blogs/research/apt28-stealthy-campaign-leveraging-cve-2026-21509-cloud-c2/)
- [OilRig BMP C2 (Palo Alto)](https://unit42.paloaltonetworks.com/oilrig-novel-c2-channel-steganography/)
- [Tuoni C2 + steganography (2026)](https://cyberpress.org/tuoni-c2-malware/)
- [Quasar RAT stego delivery (Splunk)](https://www.splunk.com/en_us/blog/security/image-steganography-quasar-rat-detection.html)
- [Terrorist steganography usage](https://policinginsight.com/feature/innovation/notions-of-intelligence-uncovering-the-terrorist-use-of-steganography-tactics/)
- [Stego Secure Chrome extension (2024)](https://journals.mriindia.com/index.php/ijacte/article/view/2604)
- [Lightweight model benchmarks (2025)](https://jurnal.iaii.or.id/index.php/RESTI/article/view/6091)
- [Block-wise pruning (Nature, 2023)](https://www.nature.com/articles/s41598-023-43386-2)
- [Stegomalware survey (2025)](https://www.sciencedirect.com/science/article/abs/pii/S0165168425000039)
