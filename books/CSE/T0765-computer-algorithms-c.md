# Computer Algorithms C++

| | |
|---|---|
| **Authors** | Horowitz Ellis; Sahni Sartaj; Sanguthevar Rajasekaran |
| **Publisher** | Universities Press Publications |
| **Year** | 2017 |
| **Department** | CSE |
| **ISBN-13** | 9789386235145 |
| **Copies in library** | 17 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Learn five ways of thinking, and suddenly a thousand problems start looking familiar.

## Summary

A classic algorithms textbook organised by design technique rather than by problem: divide-and-conquer, greedy, dynamic programming, backtracking, branch-and-bound and so on, each with worked problems and analysis. Algorithms are written in a C++-style pseudocode, so it sits naturally beside a C++ data structures course. The later chapters go beyond the usual syllabus into lower-bound theory, NP-completeness, approximation algorithms and parallel (PRAM, mesh, hypercube) algorithms. It is the 'Horowitz-Sahni' that many Indian DAA syllabi are built around, and it is well suited to students who want both exam-style problems and solid proofs.

**Best for:** CSE/IT students taking Design and Analysis of Algorithms who want technique-by-technique coverage with proper analysis — borrow it at the start of the DAA semester.

## Chapters

1. Introduction
2. Elementary Data Structures
3. Divide-and-Conquer
4. The Greedy Method
5. Dynamic Programming
6. Basic Traversal and Search Techniques
7. Backtracking
8. Branch and Bound
9. Algebraic Problems
10. Lower Bound Theory
11. NP-Hard and NP-Complete Problems
12. Approximation Algorithms
13. PRAM Algorithms
14. Mesh Algorithms
15. Hypercube Algorithms

_Universities Press (India) second edition, ISBN 9789386235145, about 852 pages; the C++ version of the authors' 'Computer Algorithms' (originally Computer Science Press, 1998)._

## Key topics

- Asymptotic analysis and recurrences
- Divide-and-conquer (merge sort, quicksort, Strassen)
- Greedy method (knapsack, job sequencing, minimum spanning trees)
- Dynamic programming (multistage graphs, 0/1 knapsack, TSP)
- Backtracking (N-queens, sum of subsets, graph colouring)
- Branch and bound
- Lower bound theory
- NP-hard and NP-complete problems
- Approximation algorithms
- Parallel algorithms (PRAM, mesh, hypercube)

## Prerequisites

- Programming in C or C++
- Basic data structures (arrays, lists, trees, graphs)
- Discrete mathematics and proof by induction

## Subjects it serves

- Design and Analysis of Algorithms
- Data Structures
- Theory of Computation (NP-completeness)
- Parallel Algorithms

## Hotspot concepts (reel ideas)

- **Greedy vs dynamic programming on the knapsack problem** — Fill a bag with items of different weights and values: greedy by value-per-kg is perfect when items can be cut (fractional) but fails on 0/1 items — show the exact counterexample in three items.
- **The N-queens problem solved by backtracking** — Animate queens being placed row by row on a 4x4 board, hitting a dead end, and stepping back — the whole idea of backtracking in one visual.
- **Branch and bound pruning** — Show a big search tree, then cross out entire subtrees whose bound is already worse than the best answer found so far — watch thousands of nodes vanish.
- **NP-complete: verifying is easy, finding is hard** — Give viewers a Sudoku solution to check in seconds, then ask them to solve a blank one — that gap is the P vs NP question.
- **Lower bound for comparison sorting (n log n)** — Draw the decision tree for sorting three items: it needs 3! = 6 leaves, so no comparison sort can beat about log2(n!) comparisons.

## Interesting facts

- The book descends from Horowitz and Sahni's 'Fundamentals of Computer Algorithms'; the 'Computer Algorithms' version with Sanguthevar Rajasekaran was published by Computer Science Press in 1998 in pseudocode and C++ variants.
- Unlike many introductory algorithms books, it includes full chapters on parallel algorithms for PRAM, mesh and hypercube models.

**Tags:** `classic`, `deep-dive`, `exam-saver`, `problem-solving`

## Similar books in the library

- [Introduction to the Design and Analysis of Algorithms](../CSE/T1155-introduction-to-the-design-and-analysis-of-algorithms.md)
- [Introduction to Algorithms](../CSE/T1126-introduction-to-algorithms.md)
- [Algorithm Design](../CSE/T0597-algorithm-design.md)
- [Data Structures and Algorithm Analysis in C++](../CSE/T0896-data-structures-and-algorithm-analysis-in-c.md)
- [The Design and Analysis of Computer Algorithms](../CSE/T1558-the-design-and-analysis-of-computer-algorithms.md)

## Sources

- https://vedamsbooks.com/books/computer_algorithms_c++
- https://libcat.library.tamu.edu/Record/in00001380650/Description

## Notes

Chapter 15 title given as 'Hypercube' in the listing; 'Hypercube Algorithms' is the full chapter name.
