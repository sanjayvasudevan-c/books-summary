# Numerical Methods with Programs in C

| | |
|---|---|
| **Authors** | Veerajan T; Ramachandran |
| **Publisher** | Tata McGraw Hill Publications |
| **Year** | 2008 |
| **Department** | Maths |
| **ISBN-13** | 9780070616851 |
| **Copies in library** | 24 |
| **Difficulty** | Intermediate |
| **Verification** | partial |

> When an equation has no neat answer, these methods get you as close as you need.

## Summary

A numerical methods textbook by T. Veerarajan, an author well known to Tamil Nadu engineering students, and T. Ramachandran. It is written for the university numerical methods paper and adds C programs for the main algorithms. It covers errors in computation, curve fitting, root-finding for equations, solving linear systems and eigenvalue problems, finite differences and interpolation, numerical differentiation and integration, difference equations, and numerical solutions of ODEs and PDEs. Each method comes with worked examples in exam format, so you can practise by hand and also run the code.

**Best for:** Anna University students preparing for Numerical Methods or Statistics and Numerical Methods who also want to code the algorithms in C.

## Chapters

1. Errors in Computer Arithmetic
2. Empirical Relations and Curve Fitting
3. Numerical Solutions of Algebraic and Transcendental Equations
4. Solution of Simultaneous Linear Algebraic Equations and Eigenvalue Problems
5. Finite Differences
6. Interpolation with Equal Intervals
7. Interpolation with Unequal Intervals
8. Numerical Differentiation and Integration
9. Difference Equations
10. Numerical Solution of Ordinary Differential Equations
11. Numerical Solution of Partial Differential Equations

_The chapters are from the Tata McGraw-Hill 2nd edition (2008, ISBN 9780070601611), taken from the Indian Statistical Institute library catalogue. The library copy has a different ISBN (9780070616851) with the same year and publisher, so it may be a variant printing of the same edition._

## Key topics

- Round-off and truncation errors
- Least-squares curve fitting
- Bisection, Newton-Raphson and iteration methods
- Gauss elimination, Gauss-Jordan, Gauss-Seidel
- Power method for eigenvalues
- Newton forward/backward and Lagrange interpolation
- Trapezoidal and Simpson's rules
- Euler, Taylor series and Runge-Kutta methods
- Finite-difference solution of Laplace, heat and wave equations
- C implementations of the algorithms

## Prerequisites

- Engineering Mathematics I
- Basic C programming

## Subjects it serves

- Numerical Methods
- Statistics and Numerical Methods
- Computational Methods

## Hotspot concepts (reel ideas)

- **Newton-Raphson converges extremely fast** — Find sqrt(2) by drawing tangent lines. The number of correct digits roughly doubles each step: 1.5, 1.4167, 1.41421...
- **Simpson's rule fits parabolas** — Shade area under a curve with trapezoids, then with parabolic strips. Simpson's error drops dramatically for the same number of points.
- **Runge-Kutta vs Euler** — Plot a projectile ODE with Euler's method drifting off the true path while RK4 stays on it at the same step size.
- **Round-off error builds up** — Add 0.1 ten thousand times in C with float and print the result. It is not exactly 1000, which shows why error analysis is chapter 1.

## Interesting facts

_Not available._

**Tags:** `exam-saver`, `hands-on-code`, `syllabus-aligned`

## Similar books in the library

- [Numerical Methods for Engineers](../Maths/T3429-numerical-methods-for-engineers.md)
- [Numerical Methods for Scientists and Engineers](../Maths/T3431-numerical-methods-for-scientists-and-engineers.md)
- [Applied Numerical Analysis](../Maths/T3343-applied-numerical-analysis.md)
- [Numerical Methods for Engineers](../Maths/T3428-numerical-methods-for-engineers.md)

## Sources

- https://library.isical.ac.in/bib/431241
- https://krishi.icar.gov.in/ohs-2.3.1/index.php/record/view/262348

## Notes

The catalogue spells the first author 'Veerajan'. Published sources spell it T. Veerarajan.
