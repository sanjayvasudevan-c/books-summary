# Database System Comcepts

| | |
|---|---|
| **Authors** | Silberschatz Abraham; Korth Henry F; Sudarshan S |
| **Publisher** | Tata McGraw Hill Publications |
| **Year** | 2011 |
| **Department** | CSE |
| **ISBN-13** | 9780071289597 |
| **Copies in library** | 32 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Every UPI payment and every Instagram like is a database transaction that must never half-happen.

## Summary

Often called simply 'Korth' or 'the sailboat book' by students, this is one of the most widely used database textbooks in the world. It begins with the relational model and SQL (basic to advanced, including JDBC and triggers), moves to design with E-R diagrams and normalisation, and then opens up the engine room: storage, indexing with B+ trees and hashing, query processing and optimisation, transactions, concurrency control and recovery. Later parts cover parallel and distributed databases, data warehousing and mining, XML and object databases, and finish with case studies of PostgreSQL, Oracle, DB2 and SQL Server. A single running university database example ties the chapters together, which makes the ideas easy to follow.

**Best for:** CSE/IT students taking DBMS, and anyone who wants to understand what actually happens inside a database before placement interviews.

## Chapters

1. Introduction
- Part 1: Relational Databases
2. Introduction to the Relational Model
3. Introduction to SQL
4. Intermediate SQL
5. Advanced SQL
6. Formal Relational Query Languages
- Part 2: Database Design
7. Database Design and the E-R Model
8. Relational Database Design
9. Application Design and Development
- Part 3: Data Storage and Querying
10. Storage and File Structure
11. Indexing and Hashing
12. Query Processing
13. Query Optimization
- Part 4: Transaction Management
14. Transactions
15. Concurrency Control
16. Recovery System
- Part 5: System Architecture
17. Database-System Architectures
18. Parallel Databases
19. Distributed Databases
- Part 6: Data Warehousing, Data Mining, and Information Retrieval
20. Data Warehousing and Mining
21. Information Retrieval
- Part 7: Specialty Databases
22. Object-Based Databases
23. XML
- Part 8: Advanced Topics
24. Advanced Application Development
25. Spatial and Temporal Data and Mobility
26. Advanced Transaction Processing
- Part 9: Case Studies
27. PostgreSQL
28. Oracle
29. IBM DB2 Universal Database
30. Microsoft SQL Server
- Appendix A: Detailed University Schema

_ISBN 9780071289597 is the McGraw-Hill international/Indian printing of the 6th edition (2011). Chapter structure confirmed from the publisher's 6th-edition preface; the 7th edition (2019) reorganises some parts._

## Key topics

- Relational model and relational algebra
- SQL: queries, joins, views, triggers, JDBC
- E-R modelling
- Functional dependencies and normal forms (1NF to BCNF)
- File organisation, B+ tree indexing and hashing
- Query processing and optimisation
- ACID transactions and serializability
- Locking, timestamps and recovery (logs, ARIES)
- Distributed and parallel databases
- Data warehousing and mining

## Prerequisites

- Data structures (trees, hashing)
- Basic programming
- Discrete mathematics (sets, relations)

## Subjects it serves

- Database Management Systems
- Advanced Databases
- Distributed Databases
- Data Warehousing and Data Mining (intro)

## Hotspot concepts (reel ideas)

- **ACID and the bank-transfer problem** — Show money leaving account A, then the power cuts before it reaches B; explain how atomicity and the recovery log make sure the transfer either fully happens or not at all.
- **Why B+ trees make lookups fast** — Search one roll number among a crore rows by scanning vs walking a 3-4 level B+ tree, with a counter of disk reads for each.
- **Normalisation kills update anomalies** — Show one big messy student-course table where changing a teacher's phone number needs 50 edits, then split it into normalised tables where it needs one.
- **Deadlock between two transactions** — Two people each hold one key and wait for the other's key; map it to two transactions locking rows and show the waits-for graph cycle.
- **The query optimiser picks your plan for you** — Write one SQL join and show three different execution plans with wildly different costs; the optimiser chooses the cheapest automatically.

## Interesting facts

- The book's covers feature sailboats, which is why many students call it 'the sailboat book'.
- The 6th edition introduced a single university database schema used as a running example throughout the book.
- Abraham Silberschatz is also the lead author of the popular 'Operating System Concepts' (the 'dinosaur book').

**Tags:** `classic`, `deep-dive`, `interview-prep`, `exam-saver`

## Similar books in the library

- [Fundamentals of Database Systems](../CSE/T1035-fundamentals-of-database-systems.md)
- [Database Management Systems](../CSE/T0929-database-management-systems.md)
- [An Introduction to Database Systems](../CSE/T0603-an-introduction-to-database-systems.md)
- [Database Systems](../CSE/T0937-database-systems.md)
- [Principles of Distributed Database Systems](../CSE/T1366-principles-of-distributed-database-systems.md)

## Sources

- https://highered.mheducation.com/sites/0073523321/information_center_view0
- https://highered.mheducation.com/sites/dl/free/0073523321/836267/preface.pdf

## Notes

Title in catalog is misspelled ('Comcepts'); kept unchanged.
