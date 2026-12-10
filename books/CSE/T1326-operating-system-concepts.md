# Operating System Concepts

| | |
|---|---|
| **Authors** | Silberschatz Abraham; Galvin Peter Baer; Gagne GR |
| **Year** | 2012 |
| **Department** | CSE |
| **ISBN-13** | 9788126520510 |
| **Copies in library** | 42 |
| **Difficulty** | Intermediate |
| **Verification** | partial |

> Your laptop runs hundreds of programs on a handful of cores — this book reveals the juggling act behind it.

## Summary

The famous 'dinosaur book' — the most widely used textbook on how operating systems work. It explains what an OS does and how it is built: processes and threads, CPU scheduling, synchronization and deadlocks, memory and virtual memory, file systems, storage and I/O, then protection and security. The 8th edition adds distributed systems, real-time and multimedia systems, and case studies of Linux and Windows XP, along with newer material on multi-core processors and virtual machines. Concepts are explained with diagrams and C/Java examples, making it the standard reference for OS courses and placement interview prep.

**Best for:** CSE/IT students in the Operating Systems semester, and anyone preparing for GATE or placement interviews where OS questions are guaranteed.

## Chapters

1. Introduction
2. Operating System Structures
3. Processes
4. Threads
5. CPU Scheduling
6. Process Synchronization
7. Deadlocks
8. Main Memory
9. Virtual Memory
10. File-System Interface
11. File-System Implementation
12. Mass-Storage Structure
13. I/O Systems
14. Protection
15. Security
16. Distributed System Structures
17. Distributed File Systems
18. Distributed Coordination
19. Real-Time Systems
20. Multimedia Systems
21. The Linux System
22. Windows XP
23. Influential Operating Systems

_Library ISBN 9788126520510 is the Wiley India 8th edition (International Student version, first Indian printing 2009). Chapter list below is from the original 8th edition (Wiley, 2008); Indian student versions sometimes trim the later chapters, so the library copy may differ slightly._

## Key topics

- Processes, threads and system calls
- CPU scheduling algorithms (FCFS, SJF, Round Robin, priority)
- Critical section problem, semaphores and monitors
- Deadlock prevention, avoidance (Banker's algorithm) and detection
- Paging, segmentation and TLBs
- Virtual memory and page replacement
- File systems and disk scheduling
- Protection and security
- Distributed systems basics
- Linux and Windows case studies

## Prerequisites

- C programming
- Data Structures
- Computer Organization / Architecture basics

## Subjects it serves

- Operating Systems
- Operating Systems Laboratory
- Distributed Systems (intro)
- GATE CSE preparation

## Hotspot concepts (reel ideas)

- **Deadlock: four cars at a four-way stop, each waiting for the other** — Act out the four Coffman conditions with four friends and four pens, then break one condition to escape.
- **Belady's anomaly: giving FIFO more memory frames can cause MORE page faults** — Run the classic reference string with 3 frames vs 4 frames on screen — the fault count goes up — and the audience won't believe it.
- **Round Robin scheduling and the time quantum trade-off** — Animate three processes sharing a CPU with a tiny vs huge quantum — too small wastes time on switches, too big becomes FCFS.
- **Race condition: two threads incrementing the same counter get the wrong answer** — Run a 2-thread counter program live, get a number less than expected, then fix it with a mutex.
- **Virtual memory: every program thinks it owns the whole memory** — Show two programs using the same virtual address mapped to different physical frames via page tables.

## Interesting facts

- The book is nicknamed the 'dinosaur book' because its covers have featured dinosaurs for many editions.
- Lead author Abraham Silberschatz is a professor at Yale University and also co-authored the standard database text 'Database System Concepts'.

**Tags:** `classic`, `deep-dive`, `placement-prep`, `foundational`

## Similar books in the library

- [Modern Operating System](../CSE/T1261-modern-operating-system.md)
- [Operating Systems: Internals and Design Principles](../CSE/T1339-operating-systems-internals-and-design-principles.md)
- [Operating Systems: A Concept Based Approach](../CSE/T1337-operating-systems-a-concept-based-approach.md)
- [The Design of the Unix Operating Systems](../CSE/T1559-the-design-of-the-unix-operating-systems.md)
- [Distributed Operating Systems](../CSE/T0978-distributed-operating-systems.md)

## Sources

- https://www.oreilly.com/library/view/operating-system-concepts/9780470128725/
- https://bookswagon.com/book/operating-systems-concepts-silberschatz-galvin/9788126520510

## Notes

Catalog lists publisher blank and year 2012 (a reprint). Third author shown as 'Gagne GR' is Greg Gagne. TOC confirmed for the original 8th edition, not for the Indian ISV printing specifically.
