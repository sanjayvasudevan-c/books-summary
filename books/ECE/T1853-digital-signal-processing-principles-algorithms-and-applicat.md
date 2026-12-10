# Digital Signal Processing: Principles Algorithms and Applications

| | |
|---|---|
| **Authors** | Proakis John G; Manolakis Dimitr |
| **Publisher** | Pearson Education |
| **Year** | 2007 |
| **Department** | ECE |
| **ISBN-13** | 9788131710005 |
| **Copies in library** | 24 |
| **Difficulty** | Advanced |
| **Verification** | verified |

> Your phone runs the FFT millions of times a day. This is the book that explains it properly.

## Summary

The standard 'Proakis' DSP textbook and one of the most widely prescribed references for the ECE DSP course in India. It starts with discrete-time signals and systems and the z-transform, builds up frequency analysis and sampling, and then covers the DFT and the FFT algorithms that make it fast. It goes on to implementing filters in hardware and software and designing FIR and IIR digital filters. The later chapters (multirate DSP, linear prediction, adaptive filters, spectrum estimation) carry over into postgraduate and research work. Derivations are complete and each chapter has many solved examples and problems.

**Best for:** ECE/EEE students taking DSP who want the full theory and lots of problems, and final-years doing audio, biomedical or communication signal projects.

## Chapters

1. Introduction
2. Discrete-Time Signals and Systems
3. The z-Transform and Its Application to the Analysis of LTI Systems
4. Frequency Analysis of Signals
5. Frequency-Domain Analysis of LTI Systems
6. Sampling and Reconstruction of Signals
7. The Discrete Fourier Transform: Its Properties and Applications
8. Efficient Computation of the DFT: Fast Fourier Transform Algorithms
9. Implementation of Discrete-Time Systems
10. Design of Digital Filters
11. Multirate Digital Signal Processing
12. Linear Prediction and Optimum Linear Filters
13. Adaptive Filters
14. Power Spectrum Estimation
- Appendix A: Random Number Generators
- Appendix B: Tables of Transition Coefficients for the Design of Linear-Phase FIR Filters

_4th edition (Pearson Prentice Hall 2007). The library copy is the Pearson Education India reprint, ISBN 9788131710005. Chapters are from a university catalogue TOC of the 4th edition._

## Key topics

- LTI systems, convolution and difference equations
- z-transform and pole-zero analysis
- DTFT and frequency response
- Sampling theorem and aliasing
- DFT and FFT (radix-2, decimation in time/frequency)
- FIR filter design (windows, frequency sampling)
- IIR filter design (bilinear transform, Butterworth, Chebyshev)
- Filter structures and finite word-length effects
- Multirate DSP (decimation, interpolation)
- Adaptive filters (LMS, RLS)

## Prerequisites

- Signals and Systems
- Complex numbers and calculus
- Basic probability (for later chapters)

## Subjects it serves

- Digital Signal Processing
- Discrete-Time Signal Processing
- Advanced DSP / Adaptive Signal Processing

## Hotspot concepts (reel ideas)

- **Aliasing: wagon wheels that spin backwards** — Film a spinning fan with a phone camera and it seems to rotate slowly or backwards. That is undersampling, and the sampling theorem explains it.
- **FFT turns N squared work into N log N** — Compare 1024-point DFT operations (about a million) with the FFT (about 10,000) using a speed bar animation. It is why real-time audio is possible.
- **FIR vs IIR filters** — Feed the same noisy ECG signal to both filters. FIR has linear phase but is long, IIR is short but distorts phase. Show the outputs side by side.
- **Adaptive noise cancellation** — Show how noise-cancelling earphones use an LMS-style adaptive filter that keeps updating itself to subtract the outside noise.
- **Decimation and interpolation** — Convert 48 kHz audio to 16 kHz for a voice assistant. Show why you must low-pass filter before throwing samples away.

## Interesting facts

- The FFT algorithm the book teaches was popularised by Cooley and Tukey in 1965. A similar method has been traced back to Gauss's unpublished work in the early 1800s.
- John G. Proakis is also the author of 'Digital Communications', another standard graduate text.

**Tags:** `classic`, `deep-dive`, `problem-heavy`

## Similar books in the library

- [Digital Signal Processing: A Computer Based Approach](../ECE/T1851-digital-signal-processing-a-computer-based-approach.md)
- [Digital Signal Processing](../ECE/T1845-digital-signal-processing.md)
- [Signals and Systems](../ECE/T2335-signals-and-systems.md)
- [Statistical Digital Signal Processing and Modeling](../ECE/T2214-statistical-digital-signal-processing-and-modeling.md)

## Sources

- https://libcat.library.tamu.edu/Record/in00002125261/TOC
