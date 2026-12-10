# Numerical Methods for Engineers

| | |
|---|---|
| **Authors** | Chapra Steven C; Canale Raymond |
| **Publisher** | Tata McGraw Hill Publications |
| **Year** | 2012 |
| **Department** | Maths |
| **ISBN-13** | 9780070634169 |
| **Copies in library** | 28 |
| **Difficulty** | Intermediate |
| **Verification** | partial |

> When the equation refuses to be solved, you don't give up - you iterate.

## Summary

A big, friendly, worked-example-heavy textbook that teaches how computers actually solve the maths engineers can't do by hand: roots of equations, linear systems, optimization, curve fitting, integration and differential equations. Each of its eight parts opens with motivation, explains two or three families of methods with algorithms and pseudocode, and closes with a full chapter of case studies drawn from chemical, civil, electrical and mechanical engineering. It stresses errors and when a method fails, not just the recipe. Great as a main text for a numerical methods course and as a reference later when you code these methods in Python, MATLAB or C.

**Best for:** Second-year students taking Numerical Methods who want to understand why each method works and see it on real engineering problems.

## Chapters

- Part 1: Modeling, Computers, and Error Analysis
1. Mathematical Modeling and Engineering Problem Solving
2. Programming and Software
3. Approximations and Round-Off Errors
4. Truncation Errors and the Taylor Series
- Part 2: Roots of Equations
5. Bracketing Methods
6. Open Methods
7. Roots of Polynomials
8. Case Studies: Roots of Equations
- Part 3: Linear Algebraic Equations
9. Gauss Elimination
10. LU Decomposition and Matrix Inversion
11. Special Matrices and Gauss-Seidel
12. Case Studies: Linear Algebraic Equations
- Part 4: Optimization
13. One-Dimensional Unconstrained Optimization
14. Multidimensional Unconstrained Optimization
15. Constrained Optimization
16. Case Studies: Optimization
- Part 5: Curve Fitting
17. Least-Squares Regression
18. Interpolation
19. Fourier Approximation
20. Case Studies: Curve Fitting
- Part 6: Numerical Differentiation and Integration
21. Newton-Cotes Integration Formulas
22. Integration of Equations
23. Numerical Differentiation
24. Case Studies: Numerical Integration and Differentiation
- Part 7: Ordinary Differential Equations
25. Runge-Kutta Methods
26. Stiffness and Multistep Methods
27. Boundary-Value and Eigenvalue Problems
28. Case Studies: Ordinary Differential Equations
- Part 8: Partial Differential Equations
29. Finite Difference: Elliptic Equations
30. Finite Difference: Parabolic Equations
31. Finite-Element Method
32. Case Studies: Partial Differential Equations
- Appendix A: The Fourier Series
- Appendix B: Getting Started with MATLAB

_Tata McGraw Hill Indian edition (ISBN 9780070634169). Chapter list taken from the McGraw-Hill 6th edition TOC; the exact edition of this Indian reprint was not confirmed, but the 5th and 6th editions share the same 8-part, 32-chapter structure._

## Key topics

- Round-off and truncation error
- Bisection, Newton-Raphson and secant methods
- Gauss elimination, LU decomposition, Gauss-Seidel
- Least-squares regression and interpolation
- Trapezoidal and Simpson's rules, Gauss quadrature
- Runge-Kutta and multistep methods for ODEs
- Finite difference methods for PDEs
- Introductory finite element method
- Unconstrained and constrained optimization

## Prerequisites

- Calculus (derivatives, integrals, Taylor series)
- Basic matrix algebra
- Basic programming in any language

## Subjects it serves

- Numerical Methods
- Statistics and Numerical Methods
- Transforms and Numerical Methods
- Computational Methods in Engineering

## Hotspot concepts (reel ideas)

- **Newton-Raphson converges insanely fast - until it doesn't** — Animate tangent lines zooming into a root in 3 steps, then show a bad starting guess where the tangent shoots off to infinity. Moral: your initial guess matters.
- **Round-off error: computers can't store 0.1 exactly** — Type 0.1 + 0.2 in Python on screen and show 0.30000000000000004, then explain binary fractions in 20 seconds.
- **Simpson's rule fits parabolas, not rectangles** — Overlay rectangles, trapezoids and parabolic strips on the same curve and show the error shrinking at each step.
- **Stiff differential equations** — Show an explicit solver blowing up with wild oscillations on a stiff problem while an implicit solver stays calm - why circuit and chemical simulators care.
- **Least-squares regression** — Scatter some real data (e.g. bike speed vs time), drag a line around and show the sum of squared errors dropping to its minimum.

## Interesting facts

- The book was first published in the mid-1980s and has gone through many editions, becoming one of the most widely used numerical methods texts in engineering schools.
- Steven Chapra is an environmental engineer (water-quality modelling) at Tufts University, which is why so many examples come from real engineering systems rather than pure maths.
- Every part ends with a dedicated case-study chapter, so methods are always tied back to chemical, civil, electrical and mechanical problems.

**Tags:** `classic`, `deep-dive`, `practical`, `coding-friendly`

## Similar books in the library

- [Numerical Methods for Scientists and Engineers](../Maths/T3431-numerical-methods-for-scientists-and-engineers.md)
- [Numerical Methods in Engineering and Science](../Maths/T3432-numerical-methods-in-engineering-and-science.md)
- [Applied Numerical Analysis](../Maths/T3343-applied-numerical-analysis.md)
- [Numerical Methods with Programs in C](../Maths/T3434-numerical-methods-with-programs-in-c.md)

## Sources

- https://highered.mheducation.com/sites/0073401064/information_center_view0/table_of_contents.html

## Notes

Exact edition of the TMH reprint not confirmed from the ISBN; chapter list is from the 6th edition (2010).
