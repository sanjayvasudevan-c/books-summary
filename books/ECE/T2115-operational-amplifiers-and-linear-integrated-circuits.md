# Operational Amplifiers and Linear Integrated Circuits

| | |
|---|---|
| **Authors** | Gayakward Ramakant A |
| **Publisher** | PHI Learning Private Limited |
| **Year** | 2009 |
| **Department** | ECE |
| **ISBN-13** | 9788120320581 |
| **Copies in library** | 26 |
| **Difficulty** | Intermediate |
| **Verification** | partial |

> One tiny 8-pin chip can add, subtract, integrate, filter and oscillate - this book shows you how.

## Summary

A long-time favourite for learning op-amps from scratch to applications. It starts with what an op-amp is and how to read a datasheet, then explains negative feedback configurations and the non-ideal behaviour of real op-amps (offset, bias currents, slew rate, frequency response). From there it covers the big application areas: amplifiers, integrators and differentiators, active filters, oscillators, comparators, Schmitt triggers, ADC/DAC converters, and special ICs such as the 555 timer, PLL and voltage regulators. It's very practical, built around the 741 and other common ICs with lab-style examples, and well suited to students who learn by building circuits.

**Best for:** ECE/EEE second- and third-years taking LIC, and anyone building analog circuits in a lab or project.

## Chapters

1. Introduction to Operational Amplifier
2. Interpretation of Data Sheets and Characteristics of an Op-Amp
3. An Op-Amp with Negative Feedback
4. The Practical Op-Amp
5. Frequency Response of an Op-Amp
6. General Linear Applications
7. Active Filters and Oscillators
8. Comparators and Converters
9. Specialized IC Applications

_PHI Learning Indian edition (ISBN 9788120320581, 4th edition). The chapter list is from the FOSSEE (IIT Bombay) textbook-companion page for this ISBN, which only lists chapters that have worked examples, so a non-example chapter or appendix (such as lab experiments) may be missing._

## Key topics

- Ideal vs practical op-amp (741)
- Inverting, non-inverting and differential amplifiers
- Input offset voltage, bias current, CMRR, slew rate
- Frequency response and compensation
- Integrator, differentiator, instrumentation amplifier
- Butterworth active filters
- Phase-shift and Wien-bridge oscillators
- Comparators, Schmitt trigger, ADC and DAC
- 555 timer, PLL (565) and IC voltage regulators

## Prerequisites

- Electronic devices (BJT, diodes)
- Basic circuit theory

## Subjects it serves

- Linear Integrated Circuits
- Linear Integrated Circuits and Applications
- Analog Electronics
- Analog Integrated Circuits

## Hotspot concepts (reel ideas)

- **Virtual short: the two op-amp inputs 'look' connected** — Probe both inputs of a working inverting amplifier with a multimeter: same voltage, yet almost no current flows between them. Explain why in 20 seconds.
- **Slew rate limits** — Feed a fast sine wave into a 741 and watch the output turn into a triangle on a scope. A spec number becomes visible distortion.
- **555 timer as a blinking LED** — Build an astable circuit on a breadboard, change one resistor, and the blink rate changes, with the formula shown on screen.
- **Schmitt trigger kills noise** — Feed a noisy signal into a plain comparator (it chatters), then into a Schmitt trigger (clean output). Show the hysteresis loop.
- **Active filters** — Play music through a Butterworth low-pass filter you can switch on and off, and hear the high notes disappear.

## Interesting facts

- The 741 op-amp that the book is built around was introduced by Fairchild in 1968 and is still used in teaching labs today.

**Tags:** `classic`, `practical`, `lab-friendly`, `exam-saver`

## Similar books in the library

- [Linear Integrated Circuits](../ECE/T2031-linear-integrated-circuits.md)
- [Design with Operational Amplifiers and Analog Integrated Circuits](../ECE/T2312-design-with-operational-amplifiers-and-analog-integrated-cir.md)
- [Operational Amplifiers and Linear Integrated Circuits](../ECE/T2113-operational-amplifiers-and-linear-integrated-circuits.md)
- [Operational Amplifiers and Linear Integrated Circuits](../ECE/T2114-operational-amplifiers-and-linear-integrated-circuits.md)
- [Linear Integrated Circuits](../ECE/T2032-linear-integrated-circuits.md)

## Sources

- https://tbc-python.fossee.in/book-details/1053/

## Notes

The chapter list may be incomplete because it comes from a code-companion site; the edition number wasn't stated on that page.
