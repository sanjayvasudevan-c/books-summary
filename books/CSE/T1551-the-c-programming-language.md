# The C Programming Language

| | |
|---|---|
| **Authors** | Kernighan Brian W; Ritchie Dennis M |
| **Publisher** | Pearson Education |
| **Year** | 2023 |
| **Department** | CSE |
| **ISBN-13** | 9789332549449 |
| **Copies in library** | 35 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> The 'hello, world' you typed on day one started in this thin book — written by the man who invented C.

## Summary

Known simply as 'K&R', this is the book on C written by the language's creator Dennis Ritchie together with Brian Kernighan. In under 300 pages it teaches ANSI C through complete, tested example programs: types and operators, control flow, functions and program structure, pointers and arrays, structures, I/O, and how C programs talk to the UNIX system (files, system calls, memory allocation). It also includes a compact language reference manual. It assumes you already know basic programming ideas, so it's dense — but every page teaches something, and the exercises are famous for building real skill.

**Best for:** CSE/IT/ECE students who know the basics and want to truly master C and pointers — and anyone heading into systems, embedded or OS work.

## Chapters

1. A Tutorial Introduction
2. Types, Operators, and Expressions
3. Control Flow
4. Functions and Program Structure
5. Pointers and Arrays
6. Structures
7. Input and Output
8. The UNIX System Interface

_2nd edition (ANSI C), Pearson Education India, ISBN 9789332549449, 284 pages; library copy is a 2023 reprint. TOC from Pearson India's page (appendices, including the reference manual, not itemised there)._

## Key topics

- Data types, operators and expressions
- Control flow
- Functions, scope and multiple source files
- The C preprocessor
- Pointers, arrays and pointer arithmetic
- Structures, unions and self-referential structures
- Standard input/output and file handling
- UNIX system calls and storage allocation (malloc)

## Prerequisites

- Basic programming concepts (variables, loops, functions)
- Comfort with a terminal/compiler (gcc)

## Subjects it serves

- Programming in C
- Problem Solving and Programming in C
- Programming and Data Structures
- Systems Programming
- Operating Systems Lab

## Hotspot concepts (reel ideas)

- **Arrays and pointers are nearly the same thing in C** — Print a[i] and *(a+i) side by side, then show i[a] also works — the audience will not believe it compiles.
- **Writing your own strcpy in one line** — Show the classic while (*s++ = *t++) ; and unpack what each symbol does, step by step.
- **Everything in UNIX is a file** — Use read() and write() to copy a file, then the same code to read from the keyboard — same interface.
- **malloc: asking the OS for memory at runtime** — Show a program growing an array dynamically and the bug you get when you forget free().

## Interesting facts

- Dennis Ritchie created C at Bell Labs in the early 1970s to write the UNIX operating system; he and Ken Thompson later received the Turing Award for UNIX.
- The famous 'hello, world' first program became a programming tradition largely because of this book.
- The 2nd edition (1988) updated the book to the ANSI C standard, and it has stayed in print largely unchanged since.

**Tags:** `classic`, `legendary`, `deep-dive`, `foundational`

## Similar books in the library

- [Let Us C](../CSE/T1197-let-us-c.md)
- [A Book on C: Programming in C](../CSE/T0572-a-book-on-c-programming-in-c.md)
- [Programming in C: A Complete Introduction to the C Programming Language](../CSE/T1409-programming-in-c-a-complete-introduction-to-the-c-programmin.md)
- [C Programming FAQs: Frequently Asked Questions](../CSE/T0685-c-programming-faqs-frequently-asked-questions.md)
- [The Design of the Unix Operating Systems](../CSE/T1559-the-design-of-the-unix-operating-systems.md)

## Sources

- https://pearsoned.co.in/web/books/9789332549449_The-C-Programming-Language_Brian-W-Kernighan.aspx
