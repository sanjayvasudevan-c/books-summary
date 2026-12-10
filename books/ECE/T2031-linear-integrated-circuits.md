# Linear Integrated Circuits

| | |
|---|---|
| **Authors** | Roy Choudhury D; Shail B Jain |
| **Publisher** | New Age International Publishers |
| **Year** | 2012 |
| **Department** | ECE |
| **ISBN-13** | 9788122430981 |
| **Copies in library** | 38 |
| **Difficulty** | Intermediate |
| **Verification** | partial |

> One cheap eight-pin chip can add, subtract, integrate, filter and oscillate — meet the op-amp.

## Summary

A standard Indian textbook on op-amps and linear ICs, widely used in ECE and EEE courses. It starts from IC fabrication and the internal structure of the op-amp, then covers op-amp characteristics (offsets, slew rate, frequency response) and a wide range of applications: amplifiers, integrators, differentiators, comparators, waveform generators, active filters, voltage regulators (78xx/79xx, 723), the 555 timer, the 565 PLL, and D/A and A/D converters. It is written for self-study, with many solved examples and lab experiments at the end of chapters, so it doubles as a lab companion. Clear and exam-oriented, it closely follows typical Linear Integrated Circuits syllabi.

**Best for:** ECE and EEE students in the LIC course and lab — borrow it before lab cycles to see the circuits and expected waveforms.

## Chapters

2. Operational Amplifier
3. Operational Amplifier Characteristics
4. Operational Amplifier Applications
5. Comparators and Waveform Generators
6. Voltage Regulators
7. Active Filter
8. 555 Timer
10. D-A and A-D Converters

_New Age International, ISBN 9788122430981 (same ISBN as the FOSSEE textbook-companion record; likely the 4th edition, library copy 2012). Chapter list is from the FOSSEE companion, which lists only chapters 2-8 and 10; chapters 1 and 9 not seen. A later multi-colour edition (2018) adds a separate OTA chapter._

## Key topics

- IC fabrication basics
- Op-amp internal stages and ideal vs practical op-amp
- Offset voltage, CMRR and slew rate
- Inverting, non-inverting, summing, integrator and differentiator circuits
- Comparators, Schmitt trigger and waveform generators
- Active filters (Butterworth)
- Voltage regulators: 78xx, 79xx, 723
- 555 timer: astable and monostable
- Phase-locked loop (565)
- DAC and ADC types

## Prerequisites

- Electronic Devices
- Electronic Circuits (BJT/FET amplifiers)
- Circuit Theory

## Subjects it serves

- Linear Integrated Circuits
- Linear Integrated Circuits and Applications
- Analog Electronics
- Linear and Digital IC Laboratory

## Hotspot concepts (reel ideas)

- **Virtual ground: the inverting input sits at 0 V even though it isn't connected to ground** — Measure the inverting terminal with a multimeter in a live inverting amplifier — 0 V — and explain why with negative feedback.
- **Slew rate: why your op-amp turns a fast sine wave into a triangle** — Crank up the input frequency on a 741 and show the output distort on the oscilloscope.
- **555 timer blinking an LED** — Build an astable 555 on a breadboard, then change one resistor and watch the blink rate follow the formula.
- **Schmitt trigger cleans up noisy signals** — Feed a noisy sine wave in and show the clean square wave out, with the two threshold lines marked.
- **DAC: turning binary numbers into voltage** — Flip DIP switches on an R-2R ladder and watch the output voltage step up like a staircase.

## Interesting facts

- IIT Bombay's FOSSEE project created a Python textbook companion for this book, re-solving its worked examples in Python code.
- Later editions added a separate chapter on Operational Transconductance Amplifiers (OTAs).

**Tags:** `exam-saver`, `lab-companion`, `practical`, `classic`

## Similar books in the library

- [Operational Amplifiers and Linear Integrated Circuits](../ECE/T2115-operational-amplifiers-and-linear-integrated-circuits.md)
- [Linear Integrated Circuits](../ECE/T2032-linear-integrated-circuits.md)
- [Design with Operational Amplifiers and Analog Integrated Circuits](../ECE/T2312-design-with-operational-amplifiers-and-analog-integrated-cir.md)
- [Operational Amplifiers and Linear Integrated Circuits](../ECE/T2113-operational-amplifiers-and-linear-integrated-circuits.md)

## Sources

- https://tbc-python.fossee.in/book-details/360/
- https://www.abebooks.co.uk/Linear-Integrated-Circuits-Paperback-Roy-Choudhury/32052303083/bd

## Notes

Chapters 1 and 9 not listed by the source (probably IC fabrication and phase-locked loops, but not confirmed), so the chapter list is incomplete.
