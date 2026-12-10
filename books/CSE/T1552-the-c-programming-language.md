# The C++ Programming Language

| | |
|---|---|
| **Authors** | Stroustrup Bjarne |
| **Year** | 2009 |
| **Department** | CSE |
| **ISBN-13** | 9788131705216 |
| **Copies in library** | 24 |
| **Difficulty** | Advanced |
| **Verification** | verified |

> Learn C++ from the person who designed it.

## Summary

The definitive book on C++, written by Bjarne Stroustrup, the designer of the language. It opens with a fast tour of the language and the standard library, then goes through the basic facilities (types, pointers, functions, namespaces), the abstraction mechanisms (classes, operator overloading, inheritance, templates, exceptions), a long section on the standard library (containers, algorithms, iterators, strings, streams), and finally how to design real software in C++. It is dense and precise, and works better as a reference and a second book than as a first introduction. This edition describes C++98, so modern features like auto, lambdas and smart pointers (C++11 onwards) are not covered.

**Best for:** Students who already know basic C++ and want the authoritative explanation of how and why it works, or anyone preparing for C++-heavy interviews or competitive programming with the STL.

## Chapters

1. Notes to the Reader
2. A Tour of C++
3. A Tour of the Standard Library
- Part I: Basic Facilities
4. Types and Declarations
5. Pointers, Arrays, and Structures
6. Expressions and Statements
7. Functions
8. Namespaces and Exceptions
9. Source Files and Programs
- Part II: Abstraction Mechanisms
10. Classes
11. Operator Overloading
12. Derived Classes
13. Templates
14. Exception Handling
15. Class Hierarchies
- Part III: The Standard Library
16. Library Organization and Containers
17. Standard Containers
18. Algorithms and Function Objects
19. Iterators and Allocators
20. Strings
21. Streams
22. Numerics
- Part IV: Design Using C++
23. Development and Design
24. Design and Programming
25. Roles of Classes
- Appendix A: The C++ Grammar
- Appendix B: Compatibility
- Appendix C: Technicalities
- Appendix D: Locales
- Appendix E: Standard-Library Exception Safety

_Indian reprint (ISBN 9788131705216, Pearson Education India) of the 3rd / Special Edition (Addison-Wesley). The chapter list is from the author's own table of contents for the 3rd edition. The Special Edition has the same chapters plus two extra appendices (D and E)._

## Key topics

- Classes, constructors and destructors
- Operator overloading
- Inheritance and virtual functions
- Templates and generic programming
- Exception handling and exception safety
- STL containers, iterators and algorithms
- Namespaces and program organisation
- Object-oriented design with C++

## Prerequisites

- Comfortable with C or another programming language
- Basic data structures

## Subjects it serves

- Object Oriented Programming
- Programming in C++
- Object Oriented Programming and Data Structures

## Hotspot concepts (reel ideas)

- **RAII: the destructor as an automatic cleanup crew** — Open a file inside a scope, throw an exception, and show the destructor still closes it. This is why idiomatic C++ rarely needs a 'finally' block.
- **Templates generate code at compile time** — Write one max<T>() and call it with int, double and string. Then show that the compiler produced three separate functions, so there is no runtime cost.
- **Virtual functions and the vtable** — Call draw() through a Shape* pointing at a Circle and a Square. Then show the hidden table of function pointers that makes dynamic dispatch work.
- **STL: algorithms are separate from containers** — Use the same sort() and find() on a vector, an array and a deque. Iterators are the glue that makes one algorithm work on many containers.

## Interesting facts

- Stroustrup's site says the book took three years to write and went through twelve technical reviewers.
- The Special Edition added about 1,000 corrections and two new appendices, on locales and standard-library exception safety.
- Stroustrup says the 3rd/Special editions have been superseded by the 4th edition (C++11) for language and library topics, although the design chapters were dropped from the 4th.

**Tags:** `classic`, `deep-dive`, `reference`

## Similar books in the library

- [Object Oriented Programming with C++](../CSE/T1313-object-oriented-programming-with-c.md)
- [Object Oriented Programming in C++](../CSE/T1304-object-oriented-programming-in-c.md)
- [Data Structures and Algorithm Analysis in C++](../CSE/T0896-data-structures-and-algorithm-analysis-in-c.md)
- [Programming with ANSI C++](../CSE/T1426-programming-with-ansi-c.md)

## Sources

- https://stroustrup.com/3rd_tbl.html
- https://stroustrup.com/3rd.html

## Notes

The publisher field is blank in the catalogue. The ISBN prefix 978-81-317 indicates Pearson Education India.
