# IMPLEMENTATION MASTER PLAN
## SEEHAT Pakistan — AI-Enabled Healthcare Management Platform
**Target:** Initial Working Prototype (~30% Scope)  
**Reference Documents:** SRS Version 1.0, SDS Version 1.0, Scope Document Version 1.0  
**Project Sponsor:** Shifa Tameer-e-Millat University, Islamabad  
**Authors:** Israr Khan (BSSE-23F-0055), Savaira Umer (BSSE-23F-0071)  
**Supervision:** Prof. Dr. Saif Ur Rehman Khan, Ma'am Rida  

---

## 1. Project Implementation Overview

SEEHAT Pakistan is an integrated, web-based healthcare management and clinical decision support system designed specifically for resource-constrained public hospitals in Pakistan. The platform replaces fragmented, paper-based workflows with a unified digital infrastructure organized around a lifelong longitudinal patient record indexed by a **CNIC-based Unique SEHAT Patient ID**.

The full system scope spans 7-8 primary functional modules:
1. **Mod-01:** Authentication, Authorization and User Management (M-01) - **[COMPLETED: Backend API]**
2. **Mod-02:** Front-Desk and OPD Flow Management (M-02) - **[PENDING APPROVAL]**
3. **Mod-03:** Patient Health Record and Longitudinal Timeline (M-03) - **[PENDING APPROVAL]**
4. **Mod-04:** Doctor Workspace and Clinical Decision Support (M-04) - [Deferred]
5. **Mod-05:** Laboratory Management (M-05) - [Deferred]
6. **Mod-06:** Pharmacy Management (M-06) - [Deferred]
7. **Mod-07:** Hospital Administration and Analytics (M-07) - [Deferred]
8. *(M-08):* Patient Portal (Read-only patient access to personal health record) - [Deferred]

The immediate academic target is to build an **initial working prototype representing approximately 30% of the overall system implementation**, executed in a structured, modular, and dependency-driven sequence across 10 planned development days.

---

## 2. Approved 30% Implementation Scope

The 30% milestone establishes the foundational operating core of SEEHAT Pakistan. Advanced multimodal AI inference, large-scale OCR pipeline automation, and multi-department fulfillment (Lab/Pharmacy) are explicitly staged for subsequent development milestones.

### Priority Scope Breakdown:
1. **Project Foundation & Environment Setup:**
   - Modular project structure (separate `backend` and `frontend` directories).
   - Node.js runtime with Express.js REST API framework.
   - MongoDB database connection using Mongoose ODM with proper schema models and indexing.
   - Environment variable management (`.env`), security headers (`helmet`), CORS configuration, and central error-handling middleware.
   - **Status: COMPLETED & VERIFIED.**

2. **Mod-01: Authentication, Authorization & User Management (SRS FR-01, FR-02; SDS Section 2.6.3, ALG-01):**
   - User account data model with password encryption via `bcrypt.js`.
   - Role-Based Access Control (RBAC) supporting initial roles: `administrator`, `receptionist`, `doctor`, `lab_technician`, `pharmacist`.
   - JWT-based authentication with secure session handling and HTTP-bearer authorization.
   - Protected route middleware restricting API endpoints by role and permission.
   - User account lifecycle management (Active, Inactive, Locked) and foundational audit logging.
   - **Status: COMPLETED & VERIFIED (TC-01, TC-02, TC-03 PASS).**

3. **Mod-02: Front-Desk & OPD Flow Management (SRS FR-03, FR-05; SDS Section 2.6.3, ALG-02, ALG-04):**
   - Patient registration form and backend API with rigorous data validation (CNIC format, required demographic attributes).
   - Unique **SEHAT Patient ID** automated generation mechanism (e.g., formatted timestamp/hash prefix ensuring collision resistance).
   - Duplicate CNIC detection and collision prevention.
   - Existing patient profile lookup and retrieval by CNIC and SEHAT Patient ID.
   - OPD Token generation and active queue tracking (token counter, status: `Waiting`, `In-Consultation`, `Completed`).
   - **Status: PENDING APPROVAL TO BEGIN.**

4. **Mod-03: Patient Health Record and Longitudinal Timeline (SRS FR-06, FR-07; SDS Section 2.6.3, ALG-05):**
   - Central `HealthRecord` and `MedicalRecordEntry` schemas referencing `Patient._id`.
   - Storage of clinical entries: past visits, diagnoses, known allergies, baseline vitals, and previous treatment records.
   - Chronological sorting algorithm (`ALG-05`) organizing entries by recorded encounter date.
   - Resilient display and retrieval of historical records handling empty states or missing dates gracefully without synthetic data fabrication.
   - **Status: PENDING APPROVAL.**

5. **Integrated Web User Interface (Frontend):**
   - Clean, accessible React.js application with React Router DOM navigation.
   - Secure Login page with role-directed landing view.
   - Reception Desk UI: Patient Registration, CNIC search, SEHAT ID display, and OPD Token issuance.
   - Patient Profile and Longitudinal Timeline UI: Chronological visualization of health events.
   - **Status: PENDING APPROVAL.**

---

## 3. Technology Stack Confirmed from SRS/SDS

| Layer / Component | Technology | Rationale & Specifications (from SRS & SDS) |
|---|---|---|
| **Frontend Framework** | React.js (v18+) | Component-driven UI, declarative state management, modern browser compatibility |
| **UI Styling** | Tailwind CSS / Material UI (MUI) | Responsive design adapted for hospital workstation monitors |
| **HTTP Client & Routing** | Axios, React Router DOM (v6+) | REST API communication, client-side route guards based on RBAC |
| **Backend Runtime** | Node.js (LTS v24.21.0) | Asynchronous, event-driven runtime suitable for I/O-intensive hospital workflows |
| **Web API Framework** | Express.js | Robust routing, middleware chaining, and RESTful service design |
| **Primary Database** | MongoDB (Local service running on port 27017) | Flexible document data model accommodating evolving clinical record structures |
| **Data Modeling / ODM** | Mongoose (v8+) | Schema definition, strong type casting, data validation, and index management |
| **Authentication & Tokens** | JSON Web Tokens (`jsonwebtoken`) | Stateless token-based authentication with expiration handling |
| **Password Security** | `bcrypt` / `bcryptjs` | Salted hashing conforming to industry password protection standards |
| **Middleware & Security** | `helmet`, `cors`, `express-validator` | Defense-in-depth API protection, HTTP header hardening, input sanitization |
| **Testing Tools** | Postman, Node.js Test Runner / Supertest | Automated endpoint verification, status validation, unit/integration testing |

---

## 4. Module Dependencies Matrix

| Module | Depends On | Provides For | Current Status |
|---|---|---|---|
| **Foundation (Phase 0)** | Node.js, MongoDB | All Modules | **COMPLETED & CONNECTED** |
| **Mod-01 (Auth & RBAC)** | Foundation | Mod-02, Mod-03, Mod-04, etc. | **COMPLETED & VERIFIED** |
| **Mod-02 (Front-Desk)** | Mod-01 | Mod-03, Mod-04 | Pending Approval |
| **Mod-03 (EHR & Timeline)** | Mod-02, Mod-01 | Mod-04, Mod-05, Mod-06 | Pending Approval |
| **Frontend UI Integration**| Mod-01, Mod-02, Mod-03 | End Users | Pending Approval |

---

## 5. Overall Progress Tracking

- **Foundation & Infrastructure:** 100% (Completed)
- **Mod-01 (Auth & RBAC):** 100% (Backend Completed & Verified)
- **Mod-02 (Front-Desk & OPD):** 0% (Pending Approval)
- **Mod-03 (EHR & Timeline):** 0% (Pending Approval)
- **Frontend Integration:** 0% (Pending Approval)
- **Milestone Testing & Verification:** 25% (3 of 12 Test Cases Verified)
- **Estimated Overall 30% Milestone Progress:** ~10% / 30% Target
