# Distributed Operating Systems

| | |
|---|---|
| **Authors** | Tanenbaum Andrew S |
| **Year** | 2013 |
| **Department** | CSE |
| **ISBN-13** | 9788177581799 |
| **Copies in library** | 26 |
| **Difficulty** | Advanced |
| **Verification** | verified |

> Many computers, one illusion - this book shows how that illusion is built and where it breaks.

## Summary

Tanenbaum's classic on how to make many networked computers behave like one system. It started as an expanded version of the distributed-systems part of his Modern Operating Systems. It covers communication (client-server, RPC, group communication), synchronization (clocks, mutual exclusion, elections, transactions, deadlock), processes and processor allocation, distributed file systems and distributed shared memory. Four case-study chapters then look at real research and industry systems: Amoeba, Mach, Chorus and OSF/DCE. The examples are from the 1990s, but the core ideas behind today's cloud, Kubernetes and big-data systems are explained here very clearly.

**Best for:** CSE final-years and PG students taking Distributed Systems, or anyone heading into cloud/DevOps who wants the theory behind it.

## Chapters

1. Introduction to Distributed Systems
2. Communication in Distributed Systems
3. Synchronization in Distributed Systems
4. Processes and Processors in Distributed Systems
5. Distributed File Systems
6. Distributed Shared Memory
7. Case Study I: Amoeba
8. Case Study II: Mach
9. Case Study III: Chorus
10. Case Study IV: DCE

_Pearson Education India reprint (ISBN 9788177581799) of the 1995 Prentice Hall book (original ISBN 9780132199087). There is only one edition, so the contents should match._

## Key topics

- Transparency and design goals of distributed systems
- Client-server model and remote procedure call (RPC)
- Group communication
- Logical clocks (Lamport) and clock synchronization
- Distributed mutual exclusion and election algorithms
- Atomic transactions and distributed deadlock
- Threads and processor allocation
- Distributed file system design
- Distributed shared memory and consistency models
- Microkernel case studies: Amoeba, Mach, Chorus, DCE

## Prerequisites

- Operating systems basics (processes, memory, file systems)
- Computer networks basics

## Subjects it serves

- Distributed Systems
- Distributed Operating Systems
- Advanced Operating Systems
- Cloud Computing (foundations)

## Hotspot concepts (reel ideas)

- **Lamport clocks: ordering events without a shared clock** — Three machines exchange messages and each stamps a counter. Show how the counters give a consistent event order even when the wall clocks disagree.
- **The bully election algorithm** — Act it out: the coordinator crashes, and the node with the highest ID 'bullies' its way into charge. It's how clusters pick a leader.
- **RPC makes a network call look like a function call** — Split screen: a local add(2,3) next to the same call being marshalled, sent, executed and returned over the network. Then list what can go wrong.
- **Consistency models in shared memory** — Two people edit the same shared doc on laggy connections. Show the difference between strict, sequential and eventual consistency.

## Interesting facts

- Andrew Tanenbaum is also the creator of MINIX, the teaching operating system that inspired Linus Torvalds to write Linux.
- Amoeba, one of the four case studies, was Tanenbaum's own distributed OS research project at Vrije Universiteit Amsterdam, and the Python language was first developed for it.
- The book is officially out of print in the US; its ideas continue in Tanenbaum and van Steen's later book 'Distributed Systems: Principles and Paradigms'.

**Tags:** `classic`, `deep-dive`, `theory-heavy`

## Similar books in the library

- [Distributed Systems](../CSE/T0980-distributed-systems.md)
- [Distributed Operating Systems: Concepts and Design](../CSE/T0979-distributed-operating-systems-concepts-and-design.md)
- [Advanced Concepts in Operating Systems: Distributed Database and Multiprocessor Operating Systems](../CSE/T0594-advanced-concepts-in-operating-systems-distributed-database.md)
- [Distributed Computing](../CSBS/T0567-distributed-computing.md)
- [Modern Operating System](../CSE/T1261-modern-operating-system.md)

## Sources

- https://www.informit.com/store/distributed-operating-systems-9780132199087
- https://find.library.upatras.gr/Record/85258/TOC?lng=en
