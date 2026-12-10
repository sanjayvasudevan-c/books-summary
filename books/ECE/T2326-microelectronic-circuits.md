# Microelectronic Circuits

| | |
|---|---|
| **Authors** | Sedra Adel S; Smith Kenneth C |
| **Publisher** | Oxford University Press |
| **Year** | 2022 |
| **Department** | ECE; EEE |
| **ISBN-13** | 9780199476299 |
| **Copies in library** | 23 |
| **Difficulty** | Advanced |
| **Verification** | verified |

> A smartphone chip holds billions of transistors. This book explains how each one is put to work.

## Summary

'Sedra and Smith' is the standard electronics textbook in universities worldwide, and the publisher says it has taught more than a million students. It is design-oriented: it starts with semiconductor basics and the op-amp as an ideal building block, then covers diodes, BJTs and MOSFETs, single-stage and IC amplifiers, differential and multistage amplifiers, frequency response, feedback, power stages, op-amp internals, filters and oscillators. It ends with CMOS digital logic and memory circuits. The Indian adaptation keeps the original approach and has more than 1,350 end-of-chapter problems. It is most useful when you want to understand why a circuit is designed a certain way, not just how to analyse it.

**Best for:** ECE/EEE students who want to really understand transistor circuits, and anyone heading toward analog/VLSI design or core electronics interviews.

## Chapters

1. Electronics and Semiconductors
2. Operational Amplifiers
3. Diodes
4. Bipolar Junction Transistors (BJTs)
5. MOS Field-Effect Transistors (MOSFETs)
6. Transistor Amplifiers
7. Building Blocks of Integrated-Circuit Amplifiers
8. Differential and Multistage Amplifiers
9. Frequency Response
10. Feedback
11. Output Stages and Power Amplifiers
12. Operational-Amplifier Circuits
13. Filters and Tuned Amplifiers
14. Signal Generators and Waveform-Shaping Circuits
15. CMOS Digital Logic Circuits
16. Advanced Topics in Digital Integrated-Circuit Design
17. Memory Circuits

_Oxford University Press India, 7th edition (adapted version of the international 7th edition), adapted by Arun N. Chandorkar (formerly IIT Bombay), first published 2017, ISBN 9780199476299. This matches the library copy, which is a 2022 printing._

## Key topics

- Op-amp circuits and non-idealities
- Diode models and rectifiers
- BJT and MOSFET operation and biasing
- Small-signal models and amplifier configurations
- Current mirrors and IC biasing
- Differential pairs
- High-frequency response (Miller effect)
- Negative feedback topologies
- Class A/B/AB output stages
- Active filters, oscillators, CMOS logic and SRAM/DRAM cells

## Prerequisites

- Circuit Theory (KVL/KCL, Thevenin)
- Basic semiconductor physics

## Subjects it serves

- Electronic Devices and Circuits
- Electronic Circuits I and II
- Analog Electronics
- Analog IC Design / VLSI (intro)

## Hotspot concepts (reel ideas)

- **Negative feedback trades gain for everything else** — Show an op-amp with huge, unreliable open-loop gain. Add two resistors and you get a precise gain that barely changes with temperature or device spread.
- **The current mirror** — Two matched transistors: set a current in one and the other copies it. It is the basic biasing trick used throughout analog ICs.
- **Miller effect kills bandwidth** — A tiny 2 pF capacitor between input and output behaves like 200 pF because of the gain. Show the frequency response dropping.
- **CMOS inverter draws almost no static power** — Show the PMOS/NMOS pair: one is always off, so current flows only while switching. That is why billions of gates fit in a phone battery budget.
- **6-transistor SRAM cell** — Two cross-coupled inverters hold one bit and two access transistors read or write it. This is how a CPU's cache stores data.

## Interesting facts

- Adel Sedra and Kenneth C. Smith were both professors at the University of Toronto. The first edition of the book appeared in 1982.
- The Indian adaptation was done by Prof. Arun N. Chandorkar, formerly of IIT Bombay's Electrical Engineering department.

**Tags:** `classic`, `deep-dive`, `design-oriented`

## Similar books in the library

- [Electronic Devices and Circuit Theory](../ECE/T2320-electronic-devices-and-circuit-theory.md)
- [Electronic Devices and Circuits](../ECE/T2321-electronic-devices-and-circuits.md)
- [Electronic Devices and Circuits](../ECE/T1909-electronic-devices-and-circuits.md)
- [Operational Amplifiers and Linear Integrated Circuits](../ECE/T2115-operational-amplifiers-and-linear-integrated-circuits.md)
- [Digital Integrated Circuits: A Design Perspective](../ECE/T1817-digital-integrated-circuits-a-design-perspective.md)

## Sources

- https://india.oup.com/product/microelectronic-circuits-9780199476299/
- https://inst.eecs.berkeley.edu/~ee105/fa20/homework/ToC_Microelectronic_Circuits_Sedra_Smith_7th.pdf

## Notes

The University of Toronto affiliation and 1982 first edition come from general knowledge.
