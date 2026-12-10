# Data Structures and Algorithm Analysis in C

| | |
|---|---|
| **Authors** | Weiss Mark Allen |
| **Publisher** | Pearson Education |
| **Year** | 2010 |
| **Department** | CSE |
| **ISBN-13** | 9788177583588 |
| **Copies in library** | 38 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Same problem, different data structure — and your program goes from hours to milliseconds.

## Summary

A rigorous but readable data structures textbook that teaches every structure as an abstract data type, implements it in C, and then analyses its running time. It moves from lists, stacks and queues to trees (BST, AVL, splay, B-trees), hashing, heaps, sorting, disjoint sets and graph algorithms, then to algorithm design techniques, amortized analysis and advanced structures such as skip lists and Fibonacci heaps. The emphasis on 'why is this fast?' makes it a step up from cookbook-style books. Sample C code from the book is available on the author's site, so you can run and modify it in the lab.

**Best for:** CSE/IT/ECE students taking Data Structures who are comfortable with C and want to understand both the code and the analysis — great for placements too.

## Chapters

1. Introduction
2. Algorithm Analysis
3. Lists, Stacks, and Queues
4. Trees
5. Hashing
6. Priority Queues (Heaps)
7. Sorting
8. The Disjoint Set ADT
9. Graph Algorithms
10. Algorithm Design Techniques
11. Amortized Analysis
12. Advanced Data Structures and Implementation

_2nd edition, Pearson Education India (ISBN 9788177583588, ~528 pages; original 2nd edition 1997). Library copy is a 2010 reprint._

## Key topics

- Big-O analysis of running time
- Linked lists, stacks and queues
- Binary search trees, AVL and splay trees, B-trees
- Hashing and collision resolution
- Binary heaps and priority queues
- Sorting algorithms and lower bounds
- Union-find (disjoint sets)
- Graph algorithms: shortest paths, MST, DFS applications
- Greedy, divide-and-conquer, dynamic programming, backtracking
- Amortized analysis

## Prerequisites

- C programming (pointers, structures, recursion)
- Discrete Mathematics basics

## Subjects it serves

- Data Structures
- Programming and Data Structures
- Design and Analysis of Algorithms
- Data Structures Laboratory

## Hotspot concepts (reel ideas)

- **AVL tree rotations keep a binary search tree balanced** — Insert 1, 2, 3 into a BST and watch it become a linked list — then do one rotation and it snaps into a balanced tree.
- **Hashing gives near-instant lookup** — Compare searching a name in an unsorted list of 1 lakh entries vs computing its hash bucket in one step.
- **Union-find with path compression is almost constant time** — Show friend groups merging and how path compression flattens the tree so future lookups are one hop.
- **Dijkstra's algorithm: shortest route like Google Maps** — Animate distances spreading across a city graph, locking in the nearest unvisited node each step.
- **Heaps: always know the smallest item without sorting everything** — Show a hospital triage queue implemented as a min-heap, with insert and delete-min bubbling up/down.

## Interesting facts

- Mark Allen Weiss is a professor at Florida International University and wrote parallel versions of this book for C++ and Java; the C++ version is also in this library.
- The 2nd edition added a full chapter on algorithm design techniques and newer structures like skip lists, splay trees and Fibonacci heaps.

**Tags:** `classic`, `deep-dive`, `placement-prep`, `foundational`

## Similar books in the library

- [Data Structures and Algorithm Analysis in C++](../CSE/T0896-data-structures-and-algorithm-analysis-in-c.md)
- [Fundamentals of Data Structures in C](../CSE/T1030-fundamentals-of-data-structures-in-c.md)
- [Data Structures Using C](../CSBS/T0570-data-structures-using-c.md)
- [Introduction to the Design and Analysis of Algorithms](../CSE/T1155-introduction-to-the-design-and-analysis-of-algorithms.md)
- [Introduction to Algorithms](../CSE/T1126-introduction-to-algorithms.md)

## Sources

- https://www.pearsoned.co.in/prc/book/mark-allen-weiss-data-structures-algorithm-analysis-c-2e-2/9788177583588
- https://users.cis.fiu.edu/~weiss/dsaa_c2e/files.html
