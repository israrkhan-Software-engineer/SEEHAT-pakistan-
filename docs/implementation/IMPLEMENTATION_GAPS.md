# IMPLEMENTATION GAPS, DISCREPANCIES & DECISION POINTS
## SEEHAT Pakistan — AI-Enabled Healthcare Management Platform
**Last Updated:** 2026-11-25  
**Document Review Scope:** SRS v1.0, SDS v1.0, Scope Doc v1.0, and 10-Day Milestone Proposal  

---

## 1. Discrepancies and Inconsistencies Between Project Documents

During the comprehensive analysis of the project documentation, the following specific discrepancies and variations were detected:

### Gap 01: Module Count & Numbering Scheme (7 Modules vs. 8 Modules vs. 10 Modules)
- **Observation:**
  - **Scope Document (Section 7):** Lists 10 modules (Authentication, Patient Registration, EHR, Medical Report Management, OCR & Document Digitization, Appointment & Token, Multimodal AI CDSS, Clinical Notes & Patient History, Explainable AI & RAG, Admin Dashboard & Analytics).
  - **SRS (Section 1.3, Table 1):** Lists 8 modules: M-01 to M-07 (matching core hospital departments) plus **M-08: Patient Module**.
  - **SDS (Section 1.2 & Section 2.3):** Primarily defines a **7-module core architecture** (M-01 to M-07), occasionally mentioning the Patient Module as a client portal extension.
  - **10-Day Plan:** Targets **Mod-01, Mod-02, and Mod-03**.
- **Impact on 30% Milestone:** Minimal, because Mod-01 (Auth/User Mgmt), Mod-02 (Front-Desk/OPD), and Mod-03 (EHR/Timeline) are completely identical across all documents and form the undisputed foundation.
- **Decision / Proposal for Approval:** Standardize on the SDS/SRS architecture numbering: M-01 (Auth), M-02 (Front-Desk), M-03 (EHR/Timeline). Treat Patient Portal (M-08) as a later extension after staff workflows are operational.

---

### Gap 02: Handling of OCR in Mod-02 (Front-Desk) for the 30% Prototype
- **Observation:**
  - In SRS (FR-04) and SDS (Section 2.7.2, ALG-03), Historical Record Scanning & OCR is listed under Front-Desk workflows.
  - In the user's provided 10-day implementation plan, OCR is explicitly listed under *"Features Not Included in This Milestone"* (Section 12: "Full historical document OCR processing... deferred to later milestones").
  - The focus for Mod-02 in the 10-day plan is: Patient registration, CNIC search, duplicate checking, SEHAT Patient ID generation, OPD token creation, and queue status.
- **Decision / Proposal for Approval:** For the initial 30% milestone, implement Mod-02 with complete patient registration, validation, SEHAT ID generation, and OPD token queue management. Provide a file-upload stub/metadata endpoint for documents, while deferring the heavy Tesseract/OCR character extraction pipeline to the subsequent milestone.

---

### Gap 03: CNIC Formatting and Non-CNIC Patients (Children/Minors)
- **Observation:**
  - SRS FR-03 states: *"The system should allow registration staff to enter the CNIC number and other personal details of the patient... The system does not allow creation of duplicate IDs for the same patient."*
  - In Pakistan, children under 18 do not have a CNIC; they have a B-Form (CRC) number, or infants may be registered under a guardian's CNIC.
- **Decision / Proposal for Approval:** Implement CNIC validation with standard 13-digit Pakistani format (`XXXXX-XXXXXXX-X` or 13 unhyphenated digits). Add an optional `identificationType` field (`CNIC`, `B-Form`, `Guardian CNIC`) so pediatric and minor registrations do not cause database unique constraint collisions.

---

### Gap 04: Seed Data & Hospital Department Configuration
- **Observation:**
  - For OPD Token generation (FR-05) and User roles (FR-01), the system requires predefined roles (`admin`, `receptionist`, `doctor`, `lab_technician`, `pharmacist`) and clinical departments (e.g., `General Medicine`, `Cardiology`, `Pediatrics`).
- **Decision / Proposal for Approval:** Create an automated database seed script (`npm run seed`) during Day 2/Day 3 that pre-populates default system roles, initial admin credentials, and standard hospital departments so the system can be demonstrated immediately.

---

### Gap 05: Technology Stack Confirmation
- **Observation:**
  - SDS Table 2 (Section 10 in Scope Document) references React.js, Express.js, Node.js, and MongoDB. SDS Section 2.3 describes a layered web architecture but notes that specific libraries are subject to final confirmation.
  - Host inspection reveals **Node.js v24.21.0** and **MongoDB Server (running on localhost:27017)**.
- **Status:** Fully aligned. The MERN stack (React, Node, Express, MongoDB/Mongoose) is confirmed as the optimal, intended technology stack.

---

## 2. Items Requiring Supervisor / User Approval Before Coding

1. **Approval of the 10-Day / 3-Module Scope:** Confirmation that implementing **Mod-01 (Auth & RBAC)**, **Mod-02 (Front-Desk & OPD Flow)**, and **Mod-03 (EHR & Longitudinal Timeline)** plus the connected React UI fulfills the initial ~30% prototype requirement.
2. **Confirmation of Unique SEHAT Patient ID Format:** Approval of proposed format `SP-YYYYMM-XXXXX` (e.g., `SP-202611-00001`).
3. **Approval of Phased Step-by-Step Execution:** Confirmation that we will begin only with **Phase 0 (Foundation) & Mod-01**, test it completely, and wait for your explicit review before proceeding to Mod-02.
