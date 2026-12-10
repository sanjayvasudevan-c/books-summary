# Computer Organization

| | |
|---|---|
| **Authors** | Hamacher Carl; Vranesic Zvonko; Zaky Safw |
| **Publisher** | Tata McGraw Hill Publications |
| **Year** | 2014 |
| **Department** | CSE |
| **ISBN-13** | 9789339212131 |
| **Copies in library** | 29 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Your code is a polite request; this book shows the hardware deciding how to obey it.

## Summary

Hamacher, Vranesic and Zaky's Computer Organization is a standard text for understanding how a computer works below the programming language. It starts with the basic structure of a computer and machine instructions, shows real instruction sets (ARM, Motorola 68000, Intel IA-32), then explains I/O organisation with interrupts and DMA, the memory hierarchy including caches and virtual memory, computer arithmetic, and how the processor's datapath and control unit execute instructions. Later chapters cover pipelining, embedded systems, peripherals, processor families and large multiprocessor systems. Clear diagrams and step-by-step examples make it a favourite for the computer organisation and architecture paper.

**Best for:** CSE/IT/ECE students taking Computer Organization and Architecture who want clear explanations of memory, I/O and pipelining.

## Chapters

1. Basic Structure of Computers
2. Machine Instructions and Programs
3. ARM, Motorola, and Intel Instruction Sets
4. Input/Output Organization
5. The Memory System
6. Arithmetic
7. Basic Processing Unit
8. Pipelining
9. Embedded Systems
10. Computer Peripherals
11. Processor Families
12. Large Computer Systems
- Appendix A: Logic Circuits
- Appendix B: ARM Instruction Set
- Appendix C: Motorola 68000 Instruction Set
- Appendix D: Intel IA-32 Instruction Set
- Appendix E: Character Codes and Number Conversion

_ISBN 9789339212131 is McGraw Hill Education (India)'s reprint of the 5th edition (original McGraw-Hill 2001/2002). Chapter list from the 5th-edition listing. The 6th edition is retitled 'Computer Organization and Embedded Systems' and is restructured._

## Key topics

- Instruction formats and addressing modes
- Assembly language and stacks/subroutines
- Interrupts, DMA and buses
- Cache memory mapping and replacement
- Virtual memory and TLBs
- Fast adders, multiplication (Booth) and division
- Floating-point representation
- Hardwired vs microprogrammed control
- Instruction pipelining and hazards
- Multiprocessors and large systems

## Prerequisites

- Digital logic design
- Basic programming (C)
- Number systems

## Subjects it serves

- Computer Organization and Architecture
- Computer Architecture
- Microprocessors (background)
- Embedded Systems (intro)

## Hotspot concepts (reel ideas)

- **Cache hits make or break speed** — Loop over a 2D array row-wise vs column-wise and show the timing gap, then explain cache lines and spatial locality.
- **Pipelining is an assembly line for instructions** — Use a laundry analogy — wash, dry, fold overlapping for several loads — then map it to fetch, decode, execute, write-back stages.
- **Booth's algorithm multiplies faster** — Multiply by 0111 1110 the naive way (many additions) vs Booth's way (one subtract, one add) and count the steps.
- **Virtual memory: every program thinks it owns all the RAM** — Show two programs both using address 0x1000, with page tables quietly mapping them to different physical frames.
- **Interrupts vs polling** — Compare checking your phone every 10 seconds (polling) with waiting for it to ring (interrupt), then show the CPU equivalent.

## Interesting facts

- The 6th edition added Naraig Manjikian as a co-author and was renamed 'Computer Organization and Embedded Systems'; the library holds that newer version too.

**Tags:** `classic`, `exam-saver`, `deep-dive`, `interview-prep`

## Similar books in the library

- [Computer Organization and Architecture: Design for Performance](../CSE/T0816-computer-organization-and-architecture-design-for-performanc.md)
- [Computer Organization and Design](../CSE/T1642-computer-organization-and-design.md)
- [Computer System Architecture](../CSE/T0833-computer-system-architecture.md)
- [Computer Architecture and Organization](../CSE/T0775-computer-architecture-and-organization.md)
- [Computer Organization and Embedded Systems](../CSE/T0818-computer-organization-and-embedded-systems.md)

## Sources

- https://www.schweitzer-online.de/en/buch/Hamacher/Computer-Organization/9780071122184/A22097416/
- https://www.flipkart.com/computer-organization/p/itmfbe3mzyvzbuhr

## Notes

Edition inferred from ISBN search results listing it as the 5th edition.
