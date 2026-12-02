# IMPLEMENTATION DECISIONS REGISTER (ADR)
## SEEHAT Pakistan — AI-Enabled Healthcare Management Platform
**Last Updated:** 2026-11-25  
**Scope:** Core Architecture, Technology Stack, and Staged Scope Management  

---

## Architecture Decision Records (ADRs)

### ADR-01: Adoption of MERN Stack for Platform Implementation
- **Status:** Recommended & Confirmed from Documentation Review
- **Context:** The SDS specifies a layered web application architecture, RESTful API endpoints, and MongoDB document persistence. The frontend requires a responsive, component-based single-page application (SPA).
- **Decision:** Use **React.js** for the frontend, **Node.js** with **Express.js** for the backend REST API, and **MongoDB** with **Mongoose** for data persistence.
- **Rationale:** 
  1. Native JSON data exchange across client, server, and database reduces serialization impedance mismatch.
  2. The team's Scope Document (Table 2) and SDS (Section 2.9) explicitly designate React.js, Node.js, Express.js, and MongoDB as the core implementation tools.
  3. Node.js v24.21.0 and MongoDB service (port 27017) are already installed and verified on the development host.
- **Consequences:** Highly efficient, modular development with rapid prototyping and consistent asynchronous execution.

---

### ADR-02: Staging of 30% Implementation Scope (Focusing on Mod-01, Mod-02, Mod-03)
- **Status:** Approved for Planning
- **Context:** The overall SEEHAT Pakistan system encompasses 7 core hospital modules plus an AI Diagnostic subsystem (OCR, RAG, XAI, Image Analysis). An initial 30% milestone is required for university evaluation.
- **Decision:** Prioritize the foundational infrastructure and the first three fundamental modules:
  1. Mod-01: Authentication, Authorization & User Management (FR-01, FR-02)
  2. Mod-02: Front-Desk & OPD Flow Management (FR-03, FR-05)
  3. Mod-03: Patient Health Record and Longitudinal Timeline (FR-06, FR-07)
- **Exclusions for this Stage:** Real-time OCR document ingestion, Deep Learning image analysis (X-ray), RAG vector databases (Chroma/FAISS), full pharmacy dispensing/inventory, and multi-department lab machine interfacing are deferred to subsequent implementation milestones.
- **Rationale:** A healthcare management platform cannot function without identity management, patient master records, and core longitudinal clinical timelines. Modules 04 through 07 directly depend on these three modules.

---

### ADR-03: Separation of User Accounts from Patient Clinical Profiles
- **Status:** Confirmed from SDS Section 2.9
- **Context:** Security and regulatory standards require strict isolation between administrative/staff system credentials and sensitive personal medical records.
- **Decision:** 
  - Staff credentials and system users are stored in the `users` collection.
  - Role definitions and permissions reside in the `roles` collection.
  - Patient demographic identities reside in the `patients` collection.
  - Clinical encounters and historical data reside in `healthRecords` and `medicalRecordEntries`.
- **Rationale:** Prevents credential exposure, ensures clear RBAC enforcement, and allows patients to have clinical records independent of whether they possess a patient portal login account.

---

### ADR-04: Unique SEHAT Patient ID Generation Strategy
- **Status:** Proposed & Recommended
- **Context:** The SRS and SDS require a collision-free, system-wide unique `sehatPatientId` generated upon registration, indexed alongside CNIC.
- **Decision:** Implement a deterministic/sequential structured identifier format: `SP-YYYYMM-XXXXX` (e.g., `SP-202611-00001`), where `SP` designates SEHAT Pakistan, followed by the registration year/month and a zero-padded counter or cryptographically safe unique segment.
- **Rationale:** Human-readable on printed OPD tokens, easily entered by registration staff, and ensures indexed lookup performance in MongoDB.

---

### ADR-05: Stateless JWT Authentication with Role Claims
- **Status:** Confirmed from SDS Section 2.11
- **Context:** The system requires secure, role-based route protection across various workstation terminals without server-side session bloat.
- **Decision:** Issue signed JSON Web Tokens (JWT) containing `userId`, `username`, and `role` upon successful login, with a standard expiry (e.g., 8 hours per shift) and HTTP Authorization Bearer validation. Passwords hashed using `bcrypt` (minimum 10 salt rounds).
- **Rationale:** Standard, robust authentication conforming to SDS Security Design principles.

---

### ADR-06: Strict Chronological Timeline Sorting on Database Retrieval
- **Status:** Confirmed from SDS Section 2.13 (ALG-05)
- **Context:** Physicians need an unambiguous longitudinal view of previous visits, diagnoses, and lab results in strict temporal order.
- **Decision:** Enforce descending chronological sort (`sort({ recordDate: -1, createdAt: -1 })`) on timeline queries. If an encounter date is missing, fallback to the entry creation timestamp rather than fabricating dates.
- **Rationale:** Prevents clinical ambiguity and adheres directly to SRS FR-07 and SDS ALG-05 pseudocode.
