# Data Structures and Algorithms in Python

| | |
|---|---|
| **Authors** | Goodrich Micheal T; Tamassia Roberto; Goldwasser Michael H |
| **Publisher** | Wiley India |
| **Year** | 2022 |
| **Department** | CSE |
| **ISBN-13** | 9789354247866 |
| **Copies in library** | 23 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Python's list and dict are not magic. Build them yourself and learn how they work.

## Summary

A complete data structures course taught in Python by the well-known Goodrich-Tamassia author team, whose Java and C++ versions are used worldwide. It starts with a Python and OOP refresher, then covers algorithm analysis and recursion and works through arrays, stacks, queues, linked lists, trees, heaps/priority queues, hash maps, balanced search trees, sorting, graph algorithms, string matching, and memory management with B-trees. Every structure is built as a clean Python class, so you can see how Python's own list and dict work underneath. It suits the Anna University 'Data Structures Design' (Python) course well.

**Best for:** Second-year CSE/IT/AI-DS students doing DSA in Python, and anyone preparing for coding interviews in Python.

## Chapters

1. Introduction to Python
2. Object-Oriented Programming
3. Introduction to Data Structures and Algorithms
4. Recursion
5. Array-Based Sequences
6. Stacks
7. Queues
8. Linked Lists
9. Trees
10. Priority Queues
11. Maps, Hash Tables, and Sets
12. Search Trees
13. Sorting Algorithms
14. Graph Algorithms
15. Text Processing
16. Memory Management and B-Trees

_Wiley India 'Indian Adaptation' (ISBN 9789354247866, matches the library copy). The chapter list is from Wiley India's product sheet. The adaptation reorganises the original 2013 Wiley edition (for example, stacks and queues get separate chapters and there is a dedicated Python intro)._

## Key topics

- Big-O analysis
- Recursion
- Dynamic arrays and amortised analysis
- Stacks, queues and deques
- Linked lists
- Binary trees and tree traversals
- Heaps and priority queues
- Hash tables
- AVL, splay and red-black trees
- Sorting (merge, quick, heap)
- Graph traversal, shortest paths, MST
- Pattern matching and dynamic programming on text

## Prerequisites

- Basic Python programming
- Discrete mathematics basics

## Subjects it serves

- Data Structures Design
- Data Structures and Algorithms
- Python Programming (advanced)
- Design and Analysis of Algorithms (intro)

## Hotspot concepts (reel ideas)

- **Why list.append() is O(1) amortised** — Print sys.getsizeof(list) while appending in a loop. The size jumps in chunks because Python over-allocates, so most appends are cheap.
- **Hash tables give near-instant lookup** — Time 'x in list' vs 'x in set' on a million items: milliseconds vs microseconds. Then show the hash function choosing a bucket.
- **Recursion and the call stack** — Animate the frames for factorial(4) stacking up and unwinding, then trigger Python's RecursionError at around 1000 calls.
- **Dijkstra's shortest path** — Run it on a map of Chennai metro stations and highlight how each node gets settled with its final distance.
- **B-trees for databases** — Explain why databases use wide, shallow B-trees: each node fits one disk block, so finding one of a billion rows takes only a few reads.

## Interesting facts

- Goodrich and Tamassia's data structures textbooks also exist in Java and C++ versions. The library holds the C++ one (T0893).

**Tags:** `interview-prep`, `hands-on-code`, `modern-classic`

## Similar books in the library

- [Data Structures Algorithms in C++](../CSE/T0893-data-structures-algorithms-in-c.md)
- [Introduction to the Design and Analysis of Algorithms](../CSE/T1155-introduction-to-the-design-and-analysis-of-algorithms.md)
- [Data Structures and Algorithm Analysis in C](../CSE/T0895-data-structures-and-algorithm-analysis-in-c.md)
- [Think Python: How to Think Like a Computer Scientist](../CSE/T1589-think-python-how-to-think-like-a-computer-scientist.md)

## Sources

- https://www.wileyindia.com/wileyproductpdf/download/pdf/id/678/
- https://oreilly.com/library/view/data-structures-and/9781118290279
