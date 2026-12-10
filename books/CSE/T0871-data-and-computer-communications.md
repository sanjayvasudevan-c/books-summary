# Data and Computer Communications

| | |
|---|---|
| **Authors** | Stallings Williams |
| **Publisher** | Pearson Education |
| **Year** | 2012 |
| **Department** | CSE |
| **ISBN-13** | 9789332586932 |
| **Copies in library** | 26 |
| **Difficulty** | Intermediate |
| **Verification** | verified |

> Your WhatsApp message gets chopped, wrapped, routed and reassembled in milliseconds - here's every step.

## Summary

A complete, bottom-up guide to how data actually moves, from signals on a wire up to email and the web. The first half covers the physical and data-link layers: transmission, media, signal encoding, error detection, data link control and multiplexing. The second half covers WANs, cellular and wireless networks, LANs and Ethernet, IP, transport protocols, routing, congestion control, quality of service, MPLS and application protocols. Stallings is known for thorough, standards-accurate explanations and good diagrams. It's denser than a quick-revision guide, but it's the book to use when you want to really understand networking.

**Best for:** CSE/IT/ECE students in third year who want the full picture of networking from signals to applications, or anyone preparing for networking interviews or GATE.

## Chapters

1. Data Communications, Data Networks, and the Internet
2. Protocol Architecture, TCP/IP, and Internet-Based Applications
3. Data Transmission
4. Transmission Media
5. Signal Encoding Techniques
6. Error Detection and Correction
7. Data Link Control Protocols
8. Multiplexing
9. WAN Technology and Protocols
10. Cellular Wireless Networks
11. Local Area Network Overview
12. Ethernet
13. Wireless LANs
14. The Internet Protocol
15. Transport Protocols
16. Advanced Data Communications Topics
17. Wireless Transmission Techniques
18. Wireless Networks
19. Routing
20. Congestion Control
21. Internetwork Operation
22. Internetwork Quality of Service
23. Multiprotocol Label Switching
24. Electronic Mail, DNS, and HTTP
25. Internet Multimedia Support
26. Computer and Network Security Threats (online)
27. Computer and Network Security Techniques (online)

_Pearson Education India edition, ISBN 9789332586932 (912 pages). Its chapter list matches the 10th edition. The catalog's year (2012) may be a reprint date; chapters below are from Pearson India's page for this ISBN._

## Key topics

- OSI and TCP/IP protocol architecture
- Analog/digital transmission, bandwidth and channel capacity
- Line coding and modulation
- CRC and error-correcting codes
- Flow and error control: sliding window, HDLC
- FDM, TDM and multiplexing
- Ethernet and Wi-Fi (IEEE 802.11)
- IPv4/IPv6, TCP and UDP
- Routing algorithms and congestion control
- QoS, MPLS, DNS, HTTP and email

## Prerequisites

- Basic digital electronics
- Comfort with logarithms and basic probability
- Some programming helps for understanding protocols

## Subjects it serves

- Computer Networks
- Data Communication and Networks
- Communication Networks
- Wireless Networks

## Hotspot concepts (reel ideas)

- **Shannon capacity: every channel has a speed limit** — Show C = B log2(1+SNR) and plug in real numbers for a phone line vs Wi-Fi. That's why dial-up topped out around 56 kbps.
- **CRC catches errors with polynomial division** — Flip one bit in a frame and watch the receiver's remainder go non-zero. It's the same check that runs on every Ethernet frame you send.
- **Sliding window protocol** — Animate packets in flight with a window sliding forward as ACKs return, then show what Go-Back-N does after one loss.
- **TCP congestion control** — Plot the sawtooth of the congestion window as it slowly grows and then halves on a loss. That's why big downloads ramp up gradually.
- **Encapsulation like nested envelopes** — A letter goes in an envelope (TCP), in a parcel (IP), in a courier bag (Ethernet). Unwrap it layer by layer at the receiver.

## Interesting facts

- William Stallings has written dozens of textbooks on networking, operating systems, computer architecture and security, and has won the Textbook and Academic Authors Association's best computer science textbook award many times.
- Data and Computer Communications has been in print since the 1980s and has reached its 10th edition.

**Tags:** `classic`, `deep-dive`, `reference`

## Similar books in the library

- [Data Communications and Networking](../CSE/T1643-data-communications-and-networking.md)
- [Computer Networks](../CSE/T0806-computer-networks.md)
- [Computer Networking: A Top Down Approach Featuring the Internet](../CSE/T1641-computer-networking-a-top-down-approach-featuring-the-intern.md)
- [Computer Networks: A Systems Approach](../CSE/T0809-computer-networks-a-systems-approach.md)

## Sources

- https://pearsoned.co.in/web/books/9789332586932_Data-and-Computer-Communications_William-Stallings.aspx
- https://www.pearson.com/store/en-ca/p/data-and-computer-communications/P200000003353

## Notes

The publisher's page doesn't state the edition number; the chapter structure matches the 10th edition.
