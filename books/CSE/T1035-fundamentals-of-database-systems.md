# Fundamentals of Database Systems

| | |
|---|---|
| **Authors** | Elmasri Ramez; Navathe Shamkant B |
| **Publisher** | Pearson Education |
| **Year** | 2011 |
| **Department** | CSE |
| **ISBN-13** | 9788131716250 |
| **Copies in library** | 23 |
| **Difficulty** | Intermediate |
| **Verification** | partial |

> Every app you use (UPI, Instagram, IRCTC) depends on the ideas in this book.

## Summary

'Elmasri and Navathe' is one of the two most widely prescribed DBMS textbooks (the other is Silberschatz-Korth). It covers the whole field in eleven parts: database concepts, the relational model and SQL, ER/EER conceptual design, object and XML databases, database programming, normalisation theory, file structures and indexing, query processing and optimisation, transactions with concurrency control and recovery, security and distributed databases, and advanced topics such as data mining, warehousing and information retrieval. A single COMPANY database example runs through the chapters, which makes the theory easy to follow, and the normalisation and transaction chapters are especially strong.

**Best for:** CSE/IT students taking DBMS who want rigorous coverage of normalisation, transactions and indexing. It is also a top GATE DBMS reference.

## Chapters

- Part 1: Introduction to Databases
1. Databases and Database Users
2. Database System Concepts and Architecture
- Part 2: Relational Data Model and SQL
3. The Relational Data Model and Relational Database Constraints
4. Basic SQL
5. More SQL: Complex Queries, Triggers, Views, and Schema Modification
6. The Relational Algebra and Relational Calculus
- Part 3: Conceptual Modeling and Database Design
7. Data Modeling Using the Entity-Relationship (ER) Model
8. The Enhanced Entity-Relationship (EER) Model
9. Relational Database Design by ER- and EER-to-Relational Mapping
10. Practical Database Design Methodology and Use of UML Diagrams
- Part 4: Object, Object-Relational, and XML Models
11. Object and Object-Relational Databases
12. XML: Extensible Markup Language
- Part 5: Database Programming Techniques
13. Introduction to SQL Programming Techniques
14. Web Database Programming Using PHP
- Part 6: Database Normalization Theory
15. Basics of Functional Dependencies and Normalization for Relational Databases
16. Relational Database Design Algorithms and Further Dependencies
- Part 7: File Structures, Indexing, and Hashing
17. Disk Storage, Basic File Structures, and Hashing
18. Indexing Structures for Files
- Part 8: Query Processing, Optimization, and Database Tuning
19. Algorithms for Query Processing and Optimization
20. Physical Database Design and Tuning
- Part 9: Transaction Processing, Concurrency Control, and Recovery
21. Introduction to Transaction Processing Concepts and Theory
22. Concurrency Control Techniques
23. Database Recovery Techniques
- Part 10: Additional Database Topics: Security and Distribution
24. Database Security
25. Distributed Databases
- Part 11: Advanced Database Models, Systems, and Applications
26. Enhanced Data Models for Advanced Applications
27. Introduction to Information Retrieval and Web Search
28. Data Mining Concepts
29. Overview of Data Warehousing and OLAP

_The library copy is a Pearson Education India printing (2011, ISBN 9788131716250), probably an Indian reprint of the 5th or 6th edition. The chapters below are from the 6th edition (Addison-Wesley, 2011). The 5th edition covers the same topics in a somewhat different order, with ER modelling before the relational model._

## Key topics

- Three-schema architecture and data independence
- Relational model and integrity constraints
- SQL queries, views and triggers
- Relational algebra and calculus
- ER/EER modelling and mapping to tables
- Functional dependencies and normal forms (1NF-BCNF, 4NF)
- Indexing: B+ trees and hashing
- Query processing and optimisation
- Transactions, serializability, locking and recovery
- Distributed databases and security

## Prerequisites

- Data Structures
- Discrete mathematics (sets, relations)

## Subjects it serves

- Database Management Systems
- Database Design
- Advanced Databases

## Hotspot concepts (reel ideas)

- **ACID and the bank-transfer problem** — Rs 500 leaves account A, the server crashes, and it never reaches B. Show how atomicity and logging guarantee all-or-nothing.
- **Normalisation removes update anomalies** — Show one messy table where changing a teacher's phone number needs ten edits. Split it into 3NF tables and it needs only one.
- **Deadlock between two transactions** — T1 locks row A and waits for B, while T2 locks B and waits for A. Animate the standoff and how the DBMS detects it and aborts one.
- **B+ tree index** — Search a million rows with no index (full scan) vs a B+ tree (about 3-4 node reads). Show the tree as a library card catalogue.
- **Query optimisation: same answer, different cost** — Show two relational-algebra plans for one SQL query. Pushing the selection down first shrinks the join dramatically.

## Interesting facts

- Shamkant Navathe is a professor at Georgia Tech, and Ramez Elmasri taught at the University of Texas at Arlington. The book has been through seven editions.

**Tags:** `classic`, `GATE-prep`, `deep-dive`

## Similar books in the library

- [Database System Comcepts](../CSE/T0934-database-system-comcepts.md)
- [Database Management Systems](../CSE/T0929-database-management-systems.md)
- [An Introduction to Database Systems](../CSE/T0603-an-introduction-to-database-systems.md)
- [Database Principles: Fundamentals of Design Implementation and Management](../CSE/T0932-database-principles-fundamentals-of-design-implementation-an.md)

## Sources

- https://sceweb.uhcl.edu/helm/DataBaseSystems/References/TableofContent-Elmasri.html
- https://www.schweitzer-online.de/buch/Elmasri/Fundamentals-Database-Systems/9780321369574/A25384791

## Notes

The edition of the library copy is not confirmed. The author affiliations and edition count come from general knowledge.
