# The 8051 Microcontroller and Embedded Systems Using Assembly and C

| | |
|---|---|
| **Authors** | Mazidi Muhammad Ali; Mazidi Janice Gillispie; McKINLAY Rolin |
| **Year** | 2009 |
| **Department** | ECE |
| **ISBN-13** | 9788131710265 |
| **Copies in library** | 26 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Before Arduino made it easy, this book taught India's engineers to talk to hardware register by register.

## Summary

The go-to book for learning the 8051 microcontroller, teaching every topic in both assembly and embedded C side by side. It begins with the 8051 architecture, assembly programming, jumps and calls, I/O ports, addressing modes and arithmetic/logic instructions, then switches to C programming for the 8051. The second half covers the on-chip peripherals (timers, serial port, interrupts) and real-world interfacing: LCDs, keypads, ADC/DAC and sensors, external memory, the 8255, a real-time clock, relays, PWM, and DC and stepper motors. It's full of short, tested example programs, which makes it ideal alongside a microcontroller lab or project.

**Best for:** ECE/EEE/Mechatronics students in their microcontroller semester, and anyone writing firmware for a mini-project.

## Chapters

1. The 8051 Microcontroller
2. 8051 Assembly Language Programming
3. Jump, Loop, and Call Instructions
4. I/O Port Programming
5. 8051 Addressing Modes
6. Arithmetic and Logic Instructions and Programs
7. 8051 Programming in C
8. 8051 Hardware Connection and Intel Hex File
9. 8051 Timer Programming in Assembly and C
10. 8051 Serial Port Programming in Assembly and C
11. Interrupts Programming in Assembly and C
12. LCD and Keyboard Interfacing
13. ADC, DAC, and Sensor Interfacing
14. 8051 Interfacing to External Memory
15. 8051 Interfacing with the 8255
16. DS12887 RTC Interfacing and Programming
17. Motor Control: Relay, PWM, DC, and Stepper Motors

_Pearson Education India, 2nd edition (ISBN 9788131710265); chapters from Pearson India's page for this ISBN._

## Key topics

- 8051 architecture, registers and memory map
- Assembly instructions and addressing modes
- Embedded C for the 8051
- Timers and counters
- Serial (UART) communication
- Interrupts
- LCD and keypad interfacing
- ADC/DAC and sensor interfacing
- External memory and 8255 PPI
- PWM, DC and stepper motor control

## Prerequisites

- Digital electronics (number systems, logic gates)
- Basic C programming

## Subjects it serves

- Microprocessors and Microcontrollers
- Embedded Systems
- Microcontroller Based System Design
- Microprocessors and Microcontrollers Laboratory

## Hotspot concepts (reel ideas)

- **Generating an exact delay with a timer** — Work out the timer reload value for a 1 ms delay from an 11.0592 MHz crystal, then show an LED blinking at exactly 1 Hz on a scope.
- **Why 11.0592 MHz crystals?** — Show that this odd frequency divides evenly into standard baud rates like 9600, so serial communication has zero error. A nice 'aha' moment.
- **Interrupts vs polling** — A chef who keeps checking the oven (polling) vs one who waits for the timer to ding (interrupt). Then show the same thing in 8051 code.
- **PWM motor speed control** — Vary the duty cycle from 10% to 90% and watch a DC fan speed up, with the waveform shown next to it.
- **Same task in assembly and C** — Toggle a port pin both ways and compare code size and readability side by side. That's why the industry moved to C.

## Interesting facts

- The 8051 was introduced by Intel in 1980, and 8051-compatible cores are still built into many low-cost chips today.
- Muhammad Ali Mazidi is also known for widely used textbooks on the x86 PC, AVR and ARM microcontrollers.

**Tags:** `classic`, `lab-friendly`, `hands-on`, `exam-saver`

## Similar books in the library

- [8051 Microcontroller Architecture Programming and Application](../ECE/T1660-8051-microcontroller-architecture-programming-and-applicatio.md)
- [Microprocessors and Microcontrollers](../ECE/T2064-microprocessors-and-microcontrollers.md)
- [An Embedded Software Primer](../CSE/T0601-an-embedded-software-primer.md)
- [Embedded Systems Architecture Programming and Design](../ECE/T1946-embedded-systems-architecture-programming-and-design.md)
- [Microprocessors and Interfacing: Programming and Hardware](../ECE/T2301-microprocessors-and-interfacing-programming-and-hardware.md)

## Sources

- https://pearsoned.co.in/web/books/9788131710265_The-8051-Microcontroller-and-Embedded-Systems-Using-Assembly-and-C_Rolin-McKinlay.aspx
