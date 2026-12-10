# Computer Graphics: C Version

| | |
|---|---|
| **Authors** | Hearn Donald; Baker Pauli |
| **Publisher** | Dorling Kindersley |
| **Year** | 2011 |
| **Department** | CSE |
| **ISBN-13** | 9788177587654 |
| **Copies in library** | 24 |
| **Difficulty** | Intermediate |
| **Verification** | partial |

> Every pixel in your favourite game was placed by an algorithm. This book shows you the algorithms.

## Summary

The classic 'Hearn and Baker' textbook, which has been the standard first course in computer graphics in Indian universities for decades. It starts with display hardware and how a line or circle is actually drawn as pixels (DDA, Bresenham, midpoint algorithms), then covers attributes, 2D transformations, viewing and clipping, and moves to 3D object representation (polygons, splines, fractals), 3D viewing and projections, hidden-surface removal and lighting and shading. Algorithms are given as C code, so you can type them in and see the results. It is the place to learn what game engines and GPUs do under the hood.

**Best for:** CSE/IT students taking Computer Graphics who want to understand the algorithms behind drawing, transforming and shading on screen.

## Chapters

1. A Survey of Computer Graphics
2. Overview of Graphics Systems
3. Output Primitives
4. Attributes of Output Primitives
5. Two-Dimensional Geometric Transformations
6. Two-Dimensional Viewing
7. Structures and Hierarchical Modeling
8. Graphical User Interfaces and Interactive Input Methods
9. Three-Dimensional Concepts
10. Three-Dimensional Object Representations
11. Three-Dimensional Geometric and Modeling Transformations
12. Three-Dimensional Viewing
13. Visible-Surface Detection Methods
14. Illumination Models and Surface-Rendering Methods

_2nd edition (C Version, Prentice Hall 1996/97), reprinted in India by Pearson / Dorling Kindersley (ISBN 9788177587654). Chapters 1-14 are from a library catalogue record of the 2nd edition (1994 printing). The book also has later chapters on colour models and computer animation that the record did not list._

## Key topics

- Raster and random-scan displays
- Line and circle drawing (DDA, Bresenham, midpoint)
- Polygon filling and anti-aliasing
- 2D and 3D transformations with homogeneous coordinates
- Clipping (Cohen-Sutherland, Sutherland-Hodgman)
- Bezier and B-spline curves and surfaces
- Parallel and perspective projections
- Hidden-surface removal (z-buffer, depth sort)
- Phong/Gouraud shading and illumination models

## Prerequisites

- C programming
- Matrices and basic linear algebra
- Coordinate geometry

## Subjects it serves

- Computer Graphics
- Computer Graphics and Multimedia
- Computer Graphics and Visualization

## Hotspot concepts (reel ideas)

- **Bresenham's line algorithm uses only integers** — Animate a line being drawn pixel by pixel on a grid. At each step a simple integer decision chooses the next pixel, with no floating point needed.
- **Homogeneous coordinates turn translation into a matrix multiply** — Add a third coordinate w=1 and translation, rotation and scaling all become 3x3 matrices you can chain. This is the trick every GPU uses.
- **The z-buffer** — Show two overlapping triangles and a depth map. Each pixel keeps whichever surface is nearest, which is how a 3D scene sorts itself.
- **Bezier curves** — Drag four control points and watch a smooth curve follow. The same maths draws fonts, logos and the pen tool in design software.
- **Gouraud vs Phong shading** — Render the same low-poly sphere with flat, Gouraud and Phong shading side by side and watch the highlight become smoother.

## Interesting facts

- Hearn and Baker later rewrote the book around OpenGL as 'Computer Graphics with OpenGL'. The library also holds that version (T0790).

**Tags:** `classic`, `algorithmic`, `exam-saver`

## Similar books in the library

- [Computer Graphics: Principles and Practice](../CSE/T0792-computer-graphics-principles-and-practice.md)
- [Computer Graphics with Open GL](../CSE/T0790-computer-graphics-with-open-gl.md)
- [Principles of Interactive Computer Graphics](../CSE/T1368-principles-of-interactive-computer-graphics.md)
- [Computer Graphics for Java Programmers](../CSE/T0787-computer-graphics-for-java-programmers.md)

## Sources

- https://cendekia.unisza.edu.my/neuseal/Record/0000063171/TOC?print=1
- https://www.schweitzer-online.de/en/buch/Hearn/Computer-Graphics-C-Version/9780135786345/A27904243/

## Notes

Chapters 15-16 (colour models and computer animation) are known from general familiarity with this edition but were not shown in the record used, so they are not listed.
