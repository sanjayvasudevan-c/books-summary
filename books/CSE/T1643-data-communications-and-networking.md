# Data Communications and Networking

| | |
|---|---|
| **Authors** | Forouzan Behrouz A; Fegan Sophia Chu |
| **Publisher** | Tata McGraw Hill Publications |
| **Year** | 2010 |
| **Department** | CSE; CSBS |
| **ISBN-13** | 9780070499355 |
| **Copies in library** | 28 |
| **Difficulty** | Beginner |
| **Verification** | verified |

> Your message crosses dozens of machines in milliseconds, and each one only reads the envelope meant for it.

## Summary

Forouzan's Data Communications and Networking is the most popular first networking textbook in Indian engineering colleges, known for its many clear figures. It follows the layered model from the bottom up: signals, digital and analog transmission, multiplexing, media and switching at the physical layer; error control, data link protocols, multiple access, Ethernet, wireless LANs, cellular and SONET at the data link layer; IP addressing, IPv4/IPv6, ARP/ICMP and routing at the network layer; UDP, TCP, SCTP and congestion control at the transport layer; then DNS, email, FTP, HTTP, SNMP and multimedia, finishing with cryptography and network security. It is very readable and suits students meeting networking for the first time.

**Best for:** CSE/IT/ECE students meeting networking for the first time, and anyone revising subnetting and protocols for placement interviews.

## Chapters

- Part 1: Overview
1. Introduction
2. Network Models
- Part 2: Physical Layer and Media
3. Data and Signals
4. Digital Transmission
5. Analog Transmission
6. Bandwidth Utilization: Multiplexing and Spreading
7. Transmission Media
8. Switching
9. Using Telephone and Cable Networks for Data Transmission
- Part 3: Data Link Layer
10. Error Detection and Correction
11. Data Link Control
12. Multiple Access
13. Wired LANs: Ethernet
14. Wireless LANs
15. Connecting LANs, Backbone Networks, and Virtual LANs
16. Wireless WANs: Cellular Telephone and Satellite Networks
17. SONET/SDH
18. Virtual-Circuit Networks: Frame Relay and ATM
- Part 4: Network Layer
19. Network Layer: Logical Addressing
20. Network Layer: Internet Protocol
21. Network Layer: Address Mapping, Error Reporting, and Multicasting
22. Network Layer: Delivery, Forwarding, and Routing
- Part 5: Transport Layer
23. Process-to-Process Delivery: UDP, TCP, and SCTP
24. Congestion Control and Quality of Service
- Part 6: Application Layer
25. Domain Name System
26. Remote Logging, Electronic Mail, and File Transfer
27. WWW and HTTP
28. Network Management: SNMP
29. Multimedia
- Part 7: Security
30. Cryptography
31. Network Security
32. Security in the Internet: IPSec, SSL/TLS, PGP, VPN, and Firewalls

_Tata McGraw-Hill Indian edition (library: 2010, ISBN 9780070499355), which credits Sophia Chung Fegan; this matches the 4th edition (McGraw-Hill 2007). Chapter list from the publisher's 4th-edition TOC. The ISBN-to-edition match is inferred from the date and co-author; the 5th edition (2012) is restructured._

## Key topics

- OSI and TCP/IP models
- Line coding, modulation and multiplexing
- Transmission media and switching
- CRC, Hamming code and checksums
- Stop-and-wait, Go-Back-N and Selective Repeat
- CSMA/CD, CSMA/CA and Ethernet
- IPv4 addressing, subnetting and IPv6
- Routing (distance vector, link state)
- TCP, UDP and congestion control
- DNS, HTTP, email and network security

## Prerequisites

- Basic computer fundamentals
- Binary number systems
- Some programming (helpful for socket labs)

## Subjects it serves

- Computer Networks
- Data Communications and Networking
- Data Communication
- Network Security (intro)

## Hotspot concepts (reel ideas)

- **Encapsulation: envelopes inside envelopes** — Wrap a letter (data) in a TCP envelope, then an IP envelope, then an Ethernet envelope, and unwrap them layer by layer at the receiver.
- **Subnetting in 30 seconds** — Take 192.168.1.0/24, split it into four /26 subnets live on a whiteboard, and show the host ranges.
- **TCP three-way handshake** — Act out SYN, SYN-ACK, ACK between two people, then show the same exchange in a Wireshark capture.
- **CRC catches transmission errors** — Flip one bit in a frame and show the receiver's CRC remainder turning non-zero, flagging the error.
- **DNS: the internet's phonebook** — Type a website name and trace the lookup from your laptop to a root server, TLD server and the site's own name server.

## Interesting facts

- Behrouz Forouzan taught at De Anza College in California and also wrote the companion 'TCP/IP Protocol Suite', which the library also holds.
- Forouzan's books are known for their very large number of figures; the visual style is a big reason they are popular with first-time learners.

**Tags:** `classic`, `beginner-friendly`, `exam-saver`, `interview-prep`

## Similar books in the library

- [Computer Networks](../CSE/T0806-computer-networks.md)
- [Computer Networking: A Top Down Approach Featuring the Internet](../CSE/T1641-computer-networking-a-top-down-approach-featuring-the-intern.md)
- [Computer Networks: A Systems Approach](../CSE/T0809-computer-networks-a-systems-approach.md)
- [TCP/IP: Protocol Suite](../CSE/T1545-tcp-ip-protocol-suite.md)
- [Data Communications and Networking](../CSE/T1647-data-communications-and-networking.md)

## Sources

- https://highered.mheducation.com/sites/0072967757/information_center_view0/table_of_contents.html
- https://highered.mheducation.com/sites/0072967757/information_center_view0

## Notes

Edition inferred (see edition_note).
