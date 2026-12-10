# Computer Architecture and Organization

| | |
|---|---|
| **Authors** | Hayes John P |
| **Publisher** | Tata McGraw Hill Publications |
| **Year** | 2014 |
| **Department** | CSE |
| **ISBN-13** | 9780071159975 |
| **Copies in library** | 17 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Before software can think, someone has to wire the adder, the registers and the clock — this is that someone's manual.

## Summary

A design-oriented textbook on how a computer is built, from the register level up to the whole system. Only seven long chapters: it starts with the history and basic ideas of computing, then a chapter on design methodology (gate, register and processor levels), and then walks through the processor's instruction set, the datapath (including computer arithmetic), control unit design (hardwired and microprogrammed), the memory hierarchy, and system-level organisation like buses, I/O and parallel processing. The third edition gives more space to performance topics such as pipelining, caches and RISC, with many worked examples and end-of-chapter problems. It suits students who want to understand why hardware is designed the way it is, not just memorise block diagrams.

**Best for:** CSE/ECE students in the computer architecture course who want deeper, design-level explanations than lecture notes — borrow it when datapath and control unit topics start to feel abstract.

## Chapters

1. Computing and Computers
2. Design Methodology
3. Processor Basics
4. Datapath Design
5. Control Design
6. Memory Organization
7. System Organization

_Third edition (McGraw-Hill; Indian reprint ISBN 9780071159975). Chapter list taken from a reprint of the same third edition._

## Key topics

- Evolution of computers and performance measures
- Gate-, register- and processor-level design
- Instruction set architecture and addressing modes
- Fixed- and floating-point arithmetic circuits
- Hardwired and microprogrammed control
- Pipelining
- Cache and virtual memory
- Bus control, I/O and interrupts
- RISC vs CISC
- Parallel processing basics

## Prerequisites

- Digital logic design (gates, flip-flops, combinational circuits)
- Number systems and binary arithmetic
- Basic programming

## Subjects it serves

- Computer Architecture
- Computer Organization and Architecture
- Digital Principles and Computer Organization
- Advanced Computer Architecture

## Hotspot concepts (reel ideas)

- **Hardwired vs microprogrammed control** — Show the same instruction executed by a fixed logic circuit and then by a tiny 'program inside the CPU' stored in control memory — speed vs flexibility in 30 seconds.
- **Pipelining as an assembly line** — Use a laundry analogy (wash, dry, fold) to show how overlapping stages lets five instructions finish in far less time than five times one.
- **Booth's multiplication algorithm** — Multiply by 0111 1110 the slow way and then with Booth's trick that turns runs of 1s into one subtraction and one addition.
- **Cache hit ratio and why small, fast memory works** — Show a loop touching the same few addresses again and again — locality of reference explains why a tiny cache can serve most memory requests.

## Interesting facts

- The third edition was updated to give more space to pipelines, caches and RISC processors, reflecting how processor design changed in the decade before it.
- The whole book is packed into just seven chapters, each long enough to read like a mini-course.

**Tags:** `classic`, `deep-dive`, `conceptual`

## Similar books in the library

- [Computer Organization](../CSE/T0813-computer-organization.md)
- [Computer Organization and Architecture: Design for Performance](../CSE/T0816-computer-organization-and-architecture-design-for-performanc.md)
- [Computer Organization and Design](../CSE/T1642-computer-organization-and-design.md)
- [Computer System Architecture](../CSE/T0833-computer-system-architecture.md)
- [Computer Architecture: A Quantitative Approach](../CSE/T0778-computer-architecture-a-quantitative-approach.md)

## Sources

- https://m.dushu.com/book/11328583
- https://www.worldofbooks.com/en-gb/books/john-p-hayes/computer-architecture-and-organization/9780071159975

## Notes

Section-level contents not checked.
