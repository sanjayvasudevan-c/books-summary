#!/usr/bin/env python3
"""Deterministic generator for seed/topics/topics.csv (the fixed topic vocabulary, about 350 topics).

Data format, one topic per line:  slug | Name | alias;alias | ddc;ddc
A line starting with '==' opens an area (a parent topic); the lines after it are its children.
Run:  python backend/scripts/gen_topics_seed.py        (rewrites the CSV)
      python backend/scripts/gen_topics_seed.py --check (exit 1 when the committed CSV differs)
"""
from __future__ import annotations

import csv
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "seed" / "topics" / "topics.csv"
COLUMNS = ["slug", "name", "aliases", "parent", "ddc_prefixes", "free_resources"]

DATA = """
== programming | Programming | coding;software development | 005.1;005.13;005.133
c-programming | C Programming | c language;programming in c;structured programming | 
cpp-programming | C++ Programming | cpp;c plus plus;stl;standard template library |
java-programming | Java Programming | core java;java se;jvm;servlets;jsp |
python-programming | Python Programming | python;numpy;pandas;scipy |
javascript-programming | JavaScript | javascript;ecmascript;typescript;jquery |
php-programming | PHP and Server-side Scripting | php;server side scripting |
dotnet-csharp | C# and .NET | c sharp;dot net;asp net |
r-programming | R Programming | r language;rstudio;ggplot |
matlab-programming | MATLAB and Simulink | matlab;simulink;octave |
shell-scripting | Shell Scripting | bash;shell programming;unix shell;awk;sed |
assembly-language | Assembly Language | assembler;machine language;8086 assembly |
object-oriented-programming | Object-Oriented Programming | oop;oops;inheritance and polymorphism;classes and objects |
functional-programming | Functional Programming | lambda calculus;haskell;scala;lisp |
android-development | Android Development | android;android studio;kotlin |
mobile-app-development | Mobile App Development | ios development;flutter;react native;swift programming |
competitive-programming | Competitive Programming | coding contests;programming puzzles;problem solving with programs |
coding-interviews | Coding Interview Preparation | acing it interviews;technical interviews;programming interview questions |
== data-structures-algorithms | Data Structures and Algorithms | dsa;data structure | 005.73
arrays-linked-lists | Arrays and Linked Lists | linked list;array operations;list implementation |
stacks-queues | Stacks and Queues | stack;queue;deque;priority queue |
trees-graphs | Trees and Graphs | binary tree;binary search tree;avl tree;b tree;heap |
sorting-searching | Sorting and Searching | sorting algorithm;binary search;quick sort;merge sort |
hashing | Hashing and Hash Tables | hash table;hash function;collision resolution |
algorithm-design | Algorithm Design Techniques | divide and conquer;greedy algorithm;backtracking;branch and bound | 005.1
algorithm-analysis | Algorithm Analysis | asymptotic notation;time complexity;big o notation;recurrence relation |
dynamic-programming | Dynamic Programming | memoization;optimal substructure |
graph-algorithms | Graph Algorithms | shortest path;minimum spanning tree;network flow;graph traversal |
computational-complexity | Computational Complexity | np complete;np hard;p vs np;intractability |
theory-of-computation | Theory of Computation | turing machine;computability;decidability;pushdown automata | 511.3
automata-theory | Automata and Formal Languages | finite automata;regular expression;context free grammar;formal language |
compiler-design | Compiler Design | lexical analysis;parsing;code generation;syntax analysis;compilers |
== computer-systems | Computer Systems | computing systems | 004.2;004.3;004.1
computer-organization | Computer Organization | computer organisation;instruction set;cpu design;register transfer |
computer-architecture | Computer Architecture | pipelining;cache memory;memory hierarchy;superscalar | 004.22
operating-systems | Operating Systems | process scheduling;deadlock;virtual memory;os concepts;memory management |
linux-unix | Linux and Unix | linux;unix;linux kernel;kernel programming;system programming | 005.432;005.43
distributed-systems | Distributed Systems | distributed computing;distributed algorithms;consensus;middleware | 004.36
parallel-computing | Parallel Computing | parallel programming;multithreading;openmp;mpi;gpu computing;cuda | 004.35
cloud-computing | Cloud Computing | aws;azure;cloud services;saas paas iaas;serverless | 004.67
virtualization-containers | Virtualization and Containers | docker;kubernetes;virtual machine;hypervisor;containers |
devops | DevOps | continuous integration;ci cd;infrastructure as code;jenkins;site reliability |
high-performance-computing | High Performance Computing | hpc;supercomputing;cluster computing;grid computing |
== databases-data | Databases and Data | data management;information systems | 005.74;005.75
database-management | Database Management Systems | dbms;rdbms;relational model;normalization;transaction processing;er model | 005.7585;005.756
sql-queries | SQL | structured query language;mysql;oracle sql;postgresql;pl sql |
nosql-databases | NoSQL Databases | mongodb;cassandra;redis;graph database;key value store;document database |
data-warehousing | Data Warehousing | olap;etl;data mart;star schema |
data-mining | Data Mining | association rules;clustering;classification techniques;knowledge discovery;weka | 006.312
big-data | Big Data | big data analytics;hadoop;spark;mapreduce;hive;kafka | 005.7
data-analytics | Data Analytics | analytics;business analytics;predictive analytics;excel analytics | 005.74
business-intelligence | Business Intelligence | bi tools;power bi;tableau;dashboards;reporting |
data-visualization | Data Visualization | infographics;charts and graphs;visual analytics;storytelling with data |
data-science | Data Science | data scientist;data science with python;exploratory data analysis | 006.312
information-retrieval | Information Retrieval | search engines;text retrieval;indexing and ranking;web search | 025.04
== artificial-intelligence-ml | Artificial Intelligence and Machine Learning | ai and ml;intelligent systems | 006.3
machine-learning | Machine Learning | supervised learning;unsupervised learning;regression and classification;scikit learn;ml algorithms | 006.31
deep-learning | Deep Learning | cnn;rnn;lstm;transformer networks;tensorflow;pytorch;keras | 006.32
neural-networks | Neural Networks | perceptron;backpropagation;artificial neural network;ann | 006.32
artificial-intelligence | Artificial Intelligence | intelligent agents;knowledge representation;search strategies;heuristic search | 006.3
natural-language-processing | Natural Language Processing | nlp;text mining;language models;sentiment analysis;speech and language processing | 006.35;410.285
computer-vision | Computer Vision | object detection;image recognition;opencv;machine vision | 006.37
pattern-recognition | Pattern Recognition | statistical pattern recognition;feature extraction;bayesian decision | 006.4
reinforcement-learning | Reinforcement Learning | markov decision process;q learning;policy gradient |
fuzzy-logic | Fuzzy Logic and Soft Computing | fuzzy sets;soft computing;neuro fuzzy;fuzzy systems |
evolutionary-computation | Genetic Algorithms and Evolutionary Computation | genetic algorithm;swarm intelligence;particle swarm;ant colony |
expert-systems | Expert Systems | rule based systems;knowledge based systems;inference engine |
generative-ai | Generative AI | large language models;llm;prompt engineering;chatgpt;diffusion models |
== networks-and-security | Networks and Security | | 
computer-networks | Computer Networks | networking;osi model;data communication networks;lan wan;routing protocols;network layer | 004.6
tcp-ip | TCP/IP and Internet Protocols | tcp ip;internet protocol;ipv6;http protocol;dns | 004.62
wireless-networks | Wireless Networks | wifi;wlan;ad hoc networks;wireless lan;bluetooth |
network-security | Network Security | firewalls;vpn;intrusion detection;ssl tls;security protocols |
cryptography | Cryptography | encryption;public key cryptography;rsa;aes;hash functions and digital signatures;cryptography and network security | 005.82
ethical-hacking | Ethical Hacking | penetration testing;kali linux;vulnerability assessment;hacking |
cyber-security | Cyber Security | cybersecurity;information security;cyber crime;security and privacy | 005.8
blockchain | Blockchain | distributed ledger;smart contracts;ethereum;bitcoin;hyperledger | 332.424
internet-of-things | Internet of Things | iot;iot protocols;smart devices;connected devices;arduino and raspberry pi |
mobile-computing | Mobile Computing | mobile networks;mobile ad hoc;pervasive computing;ubiquitous computing |
digital-forensics | Digital Forensics | cyber forensics;computer forensics;incident response |
web-security | Web Application Security | owasp;sql injection;cross site scripting;secure coding |
== software-engineering-area | Software Engineering and Development | software development process | 005.1;005.12
software-engineering | Software Engineering Principles | software process models;software life cycle;sdlc;software quality | 005.1
agile-scrum | Agile and Scrum | agile methods;scrum;extreme programming;kanban |
software-testing | Software Testing | test cases;unit testing;test automation;quality assurance;selenium |
software-architecture | Software Architecture | architectural patterns;microservices;system design;software design |
design-patterns | Design Patterns | gang of four;creational patterns;behavioral patterns;object oriented design |
uml-modeling | UML and Modeling | unified modeling language;use case diagram;class diagram;object oriented analysis |
requirements-engineering | Requirements Engineering | requirements analysis;requirement gathering;srs |
version-control-git | Version Control and Git | git;github;source control;version control |
software-project-management | Software Project Management | project estimation;cocomo;risk management in software;it project management |
== web-technologies | Web Technologies | internet programming | 005.2;006.7
web-development | Web Development | web design;web programming;full stack;web applications;website development | 006.7
html-css | HTML and CSS | html5;css3;responsive design;bootstrap |
frontend-frameworks | Frontend Frameworks | react;angular;vue;single page application |
nodejs-backend | Node.js and Backend | nodejs;express;rest api;backend development;django;flask;spring boot |
web-services-apis | Web Services and APIs | soap;restful services;graphql;microservices api |
ui-ux-design | UI and UX Design | user interface design;user experience;human computer interaction;usability;hci |
e-commerce | E-Commerce | online business;digital payments;e business;online shopping |
xml-json | XML and JSON | xml;json;ajax;data interchange |
== graphics-multimedia | Graphics and Multimedia | | 006.6;006.7
computer-graphics | Computer Graphics | opengl;rendering;graphics pipeline;3d graphics;ray tracing | 006.6
multimedia-systems | Multimedia Systems | audio and video;multimedia compression;video streaming;animation | 006.7
image-processing | Digital Image Processing | image enhancement;image segmentation;image compression;filtering and morphology | 006.42;621.367
augmented-virtual-reality | Augmented and Virtual Reality | mixed reality;metaverse;immersive technologies | 006.8
game-development | Game Development | game design;unity;unreal engine;game programming |
== electronics-communication | Electronics and Communication | ece;electronics engineering | 621.38;621.381
analog-electronics | Analog Electronics | analog circuits;amplifiers;feedback amplifiers;oscillators;bjt and fet | 621.3815
digital-electronics | Digital Electronics | logic gates;combinational circuits;sequential circuits;flip flops;counters;boolean algebra | 621.3815
digital-logic-design | Digital Logic Design | logic design;switching theory;state machines;k map |
electronic-devices-circuits | Electronic Devices and Circuits | diodes;transistors;rectifiers;semiconductor devices;electron devices | 621.3815
operational-amplifiers | Operational Amplifiers and Linear ICs | op amp;linear integrated circuits;555 timer;active filters |
vlsi-design | VLSI Design | very large scale integration;chip design;ic fabrication;physical design | 621.3815
cmos-circuits | CMOS Circuits | cmos design;mos transistor;low power design;digital cmos |
embedded-systems | Embedded Systems | embedded c;rtos;real time systems;embedded programming;firmware | 004.16
microprocessors | Microprocessors | 8085;8086;microprocessor architecture;interfacing | 004.165
microcontrollers | Microcontrollers | 8051;arm cortex;pic;avr;stm32;arduino | 004.165
hdl-fpga | HDL and FPGA | verilog;vhdl;fpga;hardware description language;system verilog |
signals-and-systems | Signals and Systems | continuous time signals;discrete time signals;lti systems;convolution;z transform |
digital-signal-processing | Digital Signal Processing | dsp;fft;fir filter;iir filter;discrete fourier transform | 621.3822
analog-communication | Analog Communication | amplitude modulation;frequency modulation;am fm;noise in communication |
digital-communication | Digital Communication | pulse code modulation;digital modulation;ask fsk psk;channel coding;baseband transmission | 621.382
information-theory-coding | Information Theory and Coding | information entropy;error correcting codes;coding theory;channel capacity | 003.54
communication-systems | Communication Systems | telecommunication;communication engineering;modulation techniques | 621.382
antennas-propagation | Antennas and Wave Propagation | antenna theory;radiation patterns;antenna arrays;radio wave propagation | 621.382
electromagnetic-theory | Electromagnetic Theory | maxwell equations;transmission lines;waveguides;electromagnetic waves;em fields | 537
microwave-engineering | Microwave Engineering | microwave devices;rf circuits;rf and microwave;waveguide components |
optical-communication | Optical Communication | optical fiber;fibre optics;optical networks;laser communication | 621.3692
satellite-communication | Satellite Communication | satellite systems;gps;orbital mechanics;remote sensing satellites |
mobile-communication | Mobile and Cellular Communication | gsm;lte;5g;cellular networks;wireless communication;mimo | 621.3845
radar-systems | Radar and Navigation Systems | radar engineering;sonar;navigation |
sensors-instrumentation | Sensors and Instrumentation | transducers;sensors;measurement and instrumentation;electronic instrumentation;signal conditioning | 681.2
semiconductor-physics | Semiconductor Physics | pn junction;band theory;carrier transport;solid state electronics | 537.622
photonics-optoelectronics | Photonics and Optoelectronics | optoelectronic devices;photodetectors;led;laser diodes;biophotonics | 535;621.36
power-electronics | Power Electronics | converters;inverters;rectifiers and choppers;scr;thyristors;smps | 621.317
== electrical-engineering | Electrical Engineering | eee;electrical technology | 621.3;621.31
circuit-theory | Circuit Theory | network analysis;network theorems;kirchhoff laws;ac circuits;resonance;basic electrical engineering | 621.3192
electrical-machines | Electrical Machines | electric machines;rotating machines;electromechanical energy conversion | 621.31042
transformers | Transformers | single phase transformer;three phase transformer;transformer design |
dc-machines | DC Machines | dc motor;dc generator;commutator |
induction-motors | Induction Motors | induction machines;three phase induction motor;ac motors;asynchronous machines |
synchronous-machines | Synchronous Machines | alternators;synchronous motor;synchronous generator |
power-systems | Power Systems | electric power systems;power system engineering;electrical power | 621.31
power-generation | Power Generation | thermal power;hydro power;nuclear power plant;generating stations;power plant | 621.312
transmission-distribution | Transmission and Distribution | overhead lines;underground cables;distribution systems;line parameters | 621.319
protection-switchgear | Switchgear and Protection | circuit breakers;relays;power system protection;fuses |
power-system-analysis | Power System Analysis | load flow;fault analysis;stability studies;power system stability;economic dispatch | 621.3191
electrical-drives | Electrical Drives | motor drives;speed control;vfd;drives and control |
renewable-energy | Renewable Energy | renewable sources;green energy;alternative energy;sustainable energy | 333.794
solar-energy | Solar Energy | solar pv;photovoltaic;solar thermal;solar cells | 621.47
wind-energy | Wind Energy | wind turbines;wind power;wind farms |
energy-storage | Energy Storage and Batteries | batteries;lithium ion;fuel cells;supercapacitors;battery management |
smart-grid | Smart Grid | microgrid;distributed generation;grid integration;demand response |
high-voltage-engineering | High Voltage Engineering | insulation;breakdown;lightning;surge voltage;corona |
electrical-measurements | Electrical Measurements | measuring instruments;ac bridges;energy meters;cro;ammeters and voltmeters | 621.37
control-systems | Control Systems | feedback control;transfer function;pid controller;root locus;bode plot;nyquist;state space;stability analysis | 629.8
industrial-automation | Industrial Automation | plc;scada;process control;hmi;industrial control systems | 670.427
electric-vehicles | Electric Vehicles | hybrid vehicles;electric traction;charging infrastructure | 629.2293
electrical-utilization | Utilization of Electrical Energy | illumination;electric heating;electric traction systems;welding power |
== mechanical-engineering | Mechanical Engineering | mech;mechanical technology | 621;620
engineering-mechanics | Engineering Mechanics | statics;dynamics of particles;rigid bodies;friction;free body diagram | 531;620.1
strength-of-materials | Strength of Materials | mechanics of materials;stress and strain;bending moment;torsion;beams;columns | 620.112;620.1
thermodynamics | Engineering Thermodynamics | laws of thermodynamics;entropy;thermodynamic cycles;steam tables;properties of steam;mollier diagram | 536;621.4021
heat-mass-transfer | Heat and Mass Transfer | conduction;convection;radiation heat transfer;heat exchangers;boiling and condensation;fins | 536.2;536.24
fluid-mechanics | Fluid Mechanics | fluid dynamics;bernoulli;viscosity;pipe flow;boundary layer;hydromechanics | 532
fluid-machinery | Fluid Machinery | pumps;turbines;hydraulic machines;compressors;fans and blowers | 621.2;621.6
hydraulics-pneumatics | Hydraulics and Pneumatics | fluid power;hydraulic circuits;pneumatic systems;actuators and valves | 621.2
internal-combustion-engines | Internal Combustion Engines | ic engines;petrol and diesel engines;engine performance;combustion | 621.43
automobile-engineering | Automobile Engineering | automotive;vehicle dynamics;transmission and braking;auto engineering | 629.2
refrigeration-air-conditioning | Refrigeration and Air Conditioning | hvac;vapour compression;psychrometry;refrigerants;cooling load;psychrometric chart | 621.56;697
power-plant-engineering | Power Plant Engineering | steam power plant;boilers;gas turbines;nuclear power;steam turbines | 621.1
machine-design | Machine Design | design of machine elements;shafts and keys;gears;bearings;springs;fasteners;design data book | 621.8;621.815
theory-of-machines | Theory of Machines | kinematics of machines;mechanisms;cams;gear trains;governors;flywheel | 621.83
mechanical-vibrations | Mechanical Vibrations | vibration analysis;damping;natural frequency;rotor dynamics;noise and vibration | 534;620.3
manufacturing-processes | Manufacturing Processes | production technology;manufacturing technology;machining processes;production processes | 670;621.7
machining | Machining and Machine Tools | metal cutting;lathe;milling;tool wear;machine tools;cnc machining | 621.9
welding-joining | Welding and Joining | arc welding;welding technology;brazing and soldering;weld defects | 671.52
casting-forming | Casting and Metal Forming | foundry;forging;rolling and extrusion;sheet metal;powder metallurgy | 671.2
cnc-cam | CNC and CAM | numerical control;g code;computer aided manufacturing;cad cam | 670.285
additive-manufacturing | Additive Manufacturing | 3d printing;rapid prototyping;fused deposition |
metrology-measurements | Metrology and Measurements | limits fits and tolerances;gauges;surface finish;dimensional measurement | 681.25
material-science | Materials Science | engineering materials;material science;crystal structure;phase diagrams;mechanical properties of materials | 620.11
metallurgy | Metallurgy and Heat Treatment | physical metallurgy;heat treatment;alloys;steel;corrosion of metals | 669
composite-materials | Composite Materials | polymer composites;fiber reinforced;ceramics;nanocomposites | 620.118
industrial-engineering | Industrial Engineering | work study;time and motion study;plant layout;method study;industrial management | 658.5
operations-research | Operations Research | linear programming;simplex method;transportation problem;assignment problem;queuing theory;optimization techniques | 519.72;658.4034
production-planning | Production Planning and Control | inventory control;scheduling;mrp;lean manufacturing;just in time | 658.5
quality-engineering | Quality Engineering | six sigma;statistical quality control;quality management;spc | 658.562
robotics | Robotics | robot kinematics;manipulators;mobile robots;robot programming;ros;industrial robots | 629.892
mechatronics | Mechatronics | mechatronic systems;sensors and actuators;electro mechanical systems;microcontroller based systems | 621
finite-element-method | Finite Element Method | fea;finite element analysis;ansys;meshing;computational mechanics | 620.00151
cfd | Computational Fluid Dynamics | cfd;numerical heat transfer;turbulence modelling;fluent |
engineering-graphics | Engineering Graphics and Drawing | engineering drawing;orthographic projection;autocad;isometric;technical drawing;draughtsmanship | 604.24
ergonomics | Ergonomics and Human Factors | human factors;biomechanics in ergonomics;work design;human response | 620.82
aerospace-engineering | Aerospace Engineering | aircraft;airplane;aeronautics;flight mechanics;aircraft structures | 629.1;629.13
aerodynamics | Aerodynamics | airfoil;lift and drag;compressible flow;gas dynamics;wind tunnel | 629.132
propulsion | Propulsion | rocket propulsion;jet engines;gas turbine engines;turbojet | 629.134
maintenance-engineering | Maintenance Engineering | reliability;condition monitoring;failure analysis;tribology;maintenance management | 620.0045
supply-chain-logistics | Supply Chain and Logistics | logistics;warehousing;procurement;supply chain management | 658.7
== civil-engineering | Civil Engineering | civil | 624;620
structural-analysis | Structural Analysis | indeterminate structures;moment distribution;influence lines;matrix methods;truss analysis | 624.171
reinforced-concrete | Reinforced Concrete Design | rcc;limit state design;concrete structures;beams and slabs | 624.1834
steel-structures | Steel Structures | steel design;structural steel;connections;plate girders | 624.1821
prestressed-concrete | Prestressed Concrete | prestressing;post tensioning;pre tensioned |
structural-dynamics | Structural Dynamics | dynamic analysis;response spectrum;structural vibrations |
earthquake-engineering | Earthquake Engineering | seismic design;earthquake resistant;seismology |
soil-mechanics | Soil Mechanics | soil properties;consolidation;shear strength;permeability;compaction | 624.15136
foundation-engineering | Foundation Engineering | footings;pile foundations;bearing capacity;retaining walls;geotechnical engineering | 624.15
engineering-geology | Engineering Geology | geology;rocks and minerals;applied geology;hydrogeology | 551
surveying | Surveying | total station;leveling;theodolite;chain surveying;gps surveying;advanced surveying | 526.9
remote-sensing-gis | Remote Sensing and GIS | geographic information systems;gis;photogrammetry;satellite imagery;geospatial | 526.982;910.285
highway-engineering | Highway Engineering | pavement design;road construction;traffic engineering;highway materials | 625.7
transportation-engineering | Transportation Engineering | transport planning;railway engineering;urban transport;traffic flow | 625;388
bridge-engineering | Bridge Engineering | bridge design;bridges;culverts;bridge construction | 624.2
airport-harbour-engineering | Airport and Harbour Engineering | airport planning;docks and harbours;runway design;port engineering | 629.136;627.2
hydrology | Hydrology | rainfall;runoff;hydrograph;groundwater;flood estimation | 551.48
irrigation-engineering | Irrigation Engineering | canals;dams;water requirement of crops;weirs;irrigation | 631.7;627.8
water-resources | Water Resources Engineering | water management;reservoir planning;hydropower;open channel flow;flow in open channels | 627;333.91
environmental-engineering | Environmental Engineering | environmental pollution;pollution control;environmental management;eia | 628;363.7
water-supply-sanitation | Water Supply and Sanitation | water treatment;water distribution;sewerage;drinking water | 628.1
wastewater-treatment | Wastewater Treatment | sewage treatment;effluent treatment;activated sludge;water pollution | 628.3;363.739
air-pollution | Air Pollution | air quality;emissions;particulate matter;climate change | 628.53;363.738
solid-waste-management | Solid Waste Management | waste management;recycling;e waste;landfill | 628.4
construction-materials | Construction Materials | building materials;cement;bricks;timber;alternative building materials | 691
concrete-technology | Concrete Technology | concrete mix design;admixtures;high performance concrete;durability of concrete | 666.893;691.3
building-construction | Building Construction | construction technology;building technology;masonry;building planning | 690
construction-management | Construction Management | construction project management;cpm and pert;scheduling and costing;contracts and tenders | 624.068
estimating-costing | Estimating and Costing | quantity surveying;valuation;rate analysis;specifications |
town-planning | Town and Urban Planning | urban planning;town planning;smart cities;urban design;urban pattern | 711
architecture | Architecture and Building Design | architectural design;building planning and design;draughtsmanship civil | 720
building-services | Building Services | smart buildings;green buildings;hvac in buildings;fire safety;automation systems in buildings | 690.0257;697
== mathematics | Mathematics | maths;engineering mathematics;applied mathematics | 510
calculus | Calculus | differentiation;integration;limits and continuity;multivariable calculus;advanced calculus | 515
differential-equations | Differential Equations | ode;ordinary differential equations;first order equations;higher order equations;series solutions | 515.35;515.352
linear-algebra | Linear Algebra | matrices;vector spaces;eigenvalues;eigenvectors;determinants;diagonalisation;cayley hamilton | 512.5
complex-analysis | Complex Analysis | complex variables;analytic functions;cauchy riemann;contour integration;conformal mapping;residues | 515.9
vector-calculus | Vector Calculus | gradient divergence curl;green theorem;stokes theorem;gauss divergence;line integrals | 515.63
transforms | Fourier and Laplace Transforms | laplace transform;fourier series;fourier transform;integral transforms | 515.723;515.243
partial-differential-equations | Partial Differential Equations | pde;heat equation;wave equation;boundary value problems;separation of variables | 515.353
probability-theory | Probability Theory | random variables;probability distributions;bayes theorem;expectation;conditional probability | 519.2
statistics | Statistics | descriptive statistics;hypothesis testing;regression analysis;sampling;anova;statistical methods | 519.5
numerical-methods | Numerical Methods | numerical analysis;interpolation;root finding;numerical integration;newton raphson;finite differences | 518
optimization-theory | Optimization | convex optimization;nonlinear programming;constrained optimization;gradient descent | 519.6
discrete-mathematics | Discrete Mathematics | sets and relations;propositional logic;combinatorics;recurrence;boolean functions;lattices | 511
graph-theory | Graph Theory | graphs and trees;coloring;planar graphs;eulerian and hamiltonian | 511.5
number-theory | Number Theory | prime numbers;congruences;modular arithmetic;diophantine | 512.7
abstract-algebra | Abstract Algebra | groups rings fields;group theory;modern algebra;galois theory | 512
real-analysis | Real Analysis | mathematical analysis;sequences and series;metric spaces;measure theory | 515.8;517
topology | Topology | point set topology;metric topology |  514
stochastic-processes | Stochastic Processes | markov chains;queueing models;poisson process;random processes | 519.23
mathematical-modelling | Mathematical Modelling | simulation modelling;system dynamics;modeling and simulation;discrete event simulation | 003;511.8
== physics | Physics | engineering physics;applied physics | 530
classical-mechanics | Classical Mechanics | newtonian mechanics;lagrangian;hamiltonian;mathematical principles of natural philosophy | 531;530.1
electromagnetism | Electromagnetism | electrostatics;magnetostatics;electrodynamics;classical electromagnetism | 537;538
optics | Optics | geometrical optics;interference;diffraction;polarization;wave optics | 535
waves-oscillations | Waves and Oscillations | simple harmonic motion;sound waves;ultrasonics;acoustics | 534
statistical-mechanics | Statistical Mechanics | statistical physics;thermal physics;kinetic theory;partition function | 530.13;536.7
quantum-mechanics | Quantum Mechanics | quantum theory;schrodinger equation;wave function;quantum physics | 530.12
modern-physics | Modern Physics | atomic physics;special relativity;photoelectric effect;dual nature;relativity | 539;530.11
solid-state-physics | Solid State Physics | crystal structure physics;superconductivity;dielectric and magnetic materials;condensed matter | 530.41
nuclear-physics | Nuclear Physics | radioactivity;nuclear reactions;particle physics;nuclear energy | 539.7
properties-of-matter | Properties of Matter | elasticity;surface tension;viscosity of liquids | 539.1;531
lasers | Lasers and Applications | laser physics;holography;fiber optics physics | 621.366
astronomy-cosmology | Astronomy and Cosmology | astrophysics;universe;solar system | 520;523
== chemistry | Chemistry | engineering chemistry;applied chemistry | 540;660
physical-chemistry | Physical Chemistry | chemical kinetics;chemical thermodynamics;phase equilibria;surface chemistry | 541
organic-chemistry | Organic Chemistry | reaction mechanisms;stereochemistry;organic synthesis;hydrocarbons | 547
inorganic-chemistry | Inorganic Chemistry | coordination compounds;periodic table;transition metals;main group elements | 546
analytical-chemistry | Analytical Chemistry | titrations;chromatography;instrumental methods;qualitative analysis | 543
spectroscopy | Spectroscopy | uv visible;nmr;ir spectroscopy;mass spectrometry | 543.5
electrochemistry-corrosion | Electrochemistry and Corrosion | electrochemical cells;corrosion control;electroplating;batteries chemistry | 541.37;620.11223
water-technology | Water Technology | hardness of water;water softening;desalination;boiler feed water | 628.16
polymer-chemistry | Polymer Chemistry | polymers;plastics;rubber;polymerisation;biodegradable polymers | 668.9
fuels-combustion | Fuels and Combustion | calorific value;coal;petroleum;biofuels;alternate fuels | 662
nanomaterials | Nanomaterials and Nanotechnology | nanoscience;nanoparticles;carbon nanotubes;graphene | 620.5
green-chemistry | Green Chemistry | sustainable chemistry;green synthesis;pollution prevention |
industrial-chemistry | Industrial Chemistry | chemical technology;chemical process;unit operations;process engineering | 660
biochemistry | Biochemistry | proteins;enzymes;carbohydrates;metabolism;nucleic acids | 572;574.19
== biomedical-life-sciences | Biomedical and Life Sciences | bme;life sciences;biology | 570;610
biomedical-instrumentation | Biomedical Instrumentation | ecg;eeg;medical instruments;patient monitoring;bio signals;hospital equipment | 610.28;615.47
biomechanics | Biomechanics | human movement;orthopaedic;prosthetics;gait analysis | 573.79
anatomy-physiology | Anatomy and Physiology | human body;physiology;organ systems;cell biology | 612
medical-imaging | Medical Imaging | mri;ct scan;ultrasound imaging;x ray;radiology | 616.0754
biomaterials | Biomaterials and Tissue Engineering | implants;tissue engineering;scaffolds;drug delivery |
microbiology | Microbiology | bacteria;virology;microorganisms;immunology | 576;579
biotechnology | Biotechnology | genetic engineering;recombinant dna;bioprocess;fermentation;bioreactors | 660.6
neuroscience | Neuroscience and Neuroprosthetics | brain;neural engineering;brain computer interface;neurology | 612.8;616.8
bioinformatics | Bioinformatics | genomics;sequence alignment;proteomics;computational biology | 570.285
genetics | Genetics | dna;heredity;molecular biology;genome | 576.5
== management | Management | business management;mba | 658
management-principles | Principles of Management | management functions;planning and organising;management theory;management process | 658.4
organizational-behaviour | Organizational Behaviour | group dynamics;motivation theories;organisational culture;team building | 658.3;302.35
human-resource-management | Human Resource Management | hrm;recruitment and selection;performance appraisal;training and development;industrial relations | 658.3
marketing-management | Marketing Management | marketing;marketing strategy;brand management;segmentation and targeting;consumer behaviour | 658.8
digital-marketing | Digital Marketing | seo;social media marketing;content marketing;online advertising;email marketing | 658.872
advertising | Advertising and Public Relations | advertising;public relations;promotion;media planning | 659.1
financial-management | Financial Management | corporate finance;capital budgeting;working capital;cost of capital;financial analysis | 658.15
financial-accounting | Financial Accounting | accounting;book keeping;balance sheet;journal and ledger;tally;gst | 657
cost-accounting | Cost and Management Accounting | costing;budgeting;variance analysis;marginal costing | 657.42
business-economics | Business Economics | managerial economics;demand and supply;market structures;price theory | 338.5;330
microeconomics | Microeconomics | consumer theory;production theory;game theory;price elasticity | 338.5
macroeconomics | Macroeconomics | national income;inflation;monetary policy;fiscal policy;gdp | 339
indian-economy | Indian Economy | economic development;five year plans;indian economic policy | 330.954
entrepreneurship | Entrepreneurship | startups;business plan;venture capital;new venture creation;innovation and entrepreneurship | 338.04;658.11
strategic-management | Strategic Management | corporate strategy;competitive advantage;swot;business policy | 658.4012
operations-management | Operations Management | operations strategy;service operations;capacity planning;process management | 658.5
project-management | Project Management | pmbok;project planning;project scheduling;risk management;project management professional | 658.404
business-ethics | Business Ethics | corporate governance;corporate social responsibility;csr;ethics in business | 174.4
business-communication | Business Communication | business correspondence;report writing;business writing;email etiquette;office communication | 651.7;808.066
banking-insurance | Banking and Insurance | banking;insurance;financial services;microfinance | 332.1;368
investment-markets | Investments and Stock Markets | stock market;mutual funds;portfolio management;securities analysis;trading | 332.6
taxation | Taxation | income tax;direct tax;indirect tax;gst law | 336.2
international-business | International Business | global business;international trade;foreign exchange;export import | 382;658.049
leadership | Leadership | leadership skills;leadership styles;people management;negotiation skills | 658.4092
research-methodology | Research Methodology | research methods;research design;data collection;sampling methods;thesis writing | 300.723;001.4
total-quality-management | Total Quality Management | quality circles;iso 9000;kaizen;continuous improvement |
== english-language-literature | English Language and Literature | english | 420;800
english-grammar | English Grammar | grammar;parts of speech;tenses;sentence structure;usage | 425;428.2
vocabulary-dictionaries | Vocabulary and Dictionaries | dictionary;thesaurus;word power;synonyms and antonyms;glossary | 423;415
communication-skills | Communication Skills | soft skills;spoken english;listening and speaking;public speaking;effective communication | 302.222;428
technical-writing | Technical Writing | technical communication;report and proposal writing;documentation;scientific writing | 808.0666;808.02
presentation-skills | Presentation Skills | group discussion;body language;oral presentation |
interview-skills | Interview and Career Skills | job interview;resume writing;cv writing;career development;placement preparation | 650.144
english-literature | English Literature | literary criticism;english poetry;literary history;shakespeare;victorian | 820;821
drama-plays | Drama and Plays | shakespearean plays;tragedy;playwrights;one act plays | 822
novels-fiction | Novels and Fiction | short stories;classic novels;fiction;english novel | 823;813
world-literature | World and Translated Literature | translated works;european literature;french literature;russian literature | 843;890
indian-writing | Indian Writing in English | indian literature;tagore;indian english fiction;regional literature | 891.4;823
language-learning | Language Learning | tamil;hindi;foreign languages;bilingual dictionary;translation | 494;490
linguistics | Linguistics and Phonetics | phonetics;semantics;syntax;language acquisition | 410
== general-studies | General Studies and Competitive Exams | general knowledge | 
aptitude-reasoning | Aptitude and Reasoning | quantitative aptitude;logical reasoning;verbal reasoning;non verbal reasoning;analytical reasoning | 160;153.43
competitive-exams | Competitive Exam Preparation | gate preparation;gre;toefl;cat;campus recruitment | 378.1662;378
civil-services | Civil Services and Public Administration | upsc;ias;public administration;governance;civil services interview | 351;320.954
indian-polity | Indian Polity and Constitution | constitution of india;political system;fundamental rights;bare act | 342.54;320.954
indian-history | Indian History | ancient india;medieval india;modern indian history;freedom struggle;indian past | 954;934;954.03
world-history | World History | european history;ancient civilisations;modern world history | 909;940
geography | Geography | human geography;physical geography;geography of india;world geography | 910;915
current-affairs | Current Affairs and Yearbooks | yearbook;general awareness;almanac;manorama | 032;032.02
environmental-studies | Environmental Studies | ecology;biodiversity;environmental education;climate | 333.7;363.7
ethics-values | Ethics and Human Values | professional ethics;moral values;engineering ethics;value education | 170;172;174
law-engineers | Law for Engineers | intellectual property;patents;environmental law;it act;contract law | 344.73;346
social-sciences | Social Sciences | sociology;indian society;social problems;social history | 300;301;306;361
political-science | Political Science | politics;international relations;public policy | 320
== self-development | Self Development and Psychology | personal growth | 150;158
self-help-motivation | Self-Help and Motivation | positive thinking;success;attitude;winning mindset;personal development | 158;170.4;248.4
psychology | Psychology | cognitive psychology;human behaviour;mind;subconscious mind;thinking | 150;153;154
emotional-intelligence | Emotional Intelligence | emotions;empathy;self awareness | 152.4
mindfulness-wellbeing | Mindfulness and Wellbeing | meditation;stress management;mental health;happiness;healing | 158.1;128
spirituality-philosophy | Spirituality and Philosophy | vivekananda;bhagavad gita;yoga;vedanta;mysticism;religion | 100;200;292;294;299
biographies | Biographies and Autobiographies | autobiography;life stories;memoir;great personalities;wings of fire | 920;509.2
time-productivity | Time Management and Productivity | habits;study skills;goal setting;productivity | 650.1
creativity-thinking | Creativity and Critical Thinking | critical thinking;lateral thinking;problem solving skills;design thinking;innovation | 153.35
memory-learning | Memory and Learning Techniques | speed reading;mind maps;learning how to learn;memory improvement | 153.14
== study-resources | Study Aids and Reference | study material | 
handbooks-data-books | Handbooks and Data Books | data book;ready reckoner;property tables;design handbook;engineering handbook | 620
lab-manuals | Laboratory Manuals | lab manual;practical manual;experiments;workshop practice | 
solved-problems | Solved Problems and Exam Prep | problem book;solved examples;multiple choice questions;question bank;exam guide | 
interview-questions | Interview Questions and Answers | viva questions;faq;interview guide | 
beginners-guides | Beginner Guides | for dummies;introduction to;first course;primer;getting started | 
reference-works | Encyclopedias and Technical Dictionaries | encyclopedia;technical dictionary;handbook of | 603;030
emerging-technologies | Emerging Technologies | quantum computing;drones;5g and 6g;digital twin;industry 4.0;nanotech | 
sustainability | Sustainability and Green Technology | sustainable development;circular economy;carbon footprint;eco friendly |
engineering-design | Engineering Design and Innovation | product design;systems engineering;design process;prototyping |
"""


def parse(data: str = DATA) -> list[dict]:
    rows, parent = [], ""
    for raw in data.strip().splitlines():
        line = raw.strip()
        if not line:
            continue
        area = line.startswith("==")
        parts = [p.strip() for p in line.lstrip("= ").split("|")]
        parts += [""] * (4 - len(parts))
        slug, name, aliases, ddc = parts[:4]
        if area:
            parent = slug
        rows.append({"slug": slug, "name": name, "aliases": aliases.replace(";", "|"), "parent": "" if area else parent,
                     "ddc_prefixes": ddc.replace(";", "|").replace(" ", ""), "free_resources": ""})
    return rows


def render(rows: list[dict]) -> str:
    import io

    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=COLUMNS, lineterminator="\n")
    w.writeheader()
    w.writerows(rows)
    return buf.getvalue()


def main(argv: list[str]) -> int:
    text = render(parse())
    if "--check" in argv:
        return 0 if OUT.exists() and OUT.read_text(encoding="utf-8") == text else 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT} ({len(parse())} topics)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
