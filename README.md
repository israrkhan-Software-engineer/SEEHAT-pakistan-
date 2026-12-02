# SEEHAT-pakistan-

AI-Enabled National Healthcare Management Platform (MERN Stack) featuring Role-Based Access Control (RBAC), Google Authenticator 2FA for Administrators, Front-Desk Patient Registration & OPD Queue Management, Historical Document OCR, and Electronic Health Records (EHR) with Longitudinal Timeline.

## Modules Implemented (Initial Scope)
- **Mod-01:** Authentication, Role-Based Login Portal, Google Authenticator (TOTP) 2FA, User Management & Security Audit Logs
- **Mod-02:** Front-Desk Patient Registration (CNIC / B-Form / Unique SEHAT Patient ID), OPD Token & Queue Management, Historical Document Upload & OCR Review
- **Mod-03:** Patient Electronic Health Record (EHR) Baseline Summary & Chronological Longitudinal Timeline

## Quick Start
1. Copy `backend/.env.example` to `backend/.env` and configure MongoDB & JWT settings.
2. Install dependencies:
   - `cd backend && npm install`
   - `cd frontend && npm install`
3. Seed roles & default staff accounts:
   - `cd backend && npm run seed`
4. Start servers:
   - Backend: `cd backend && npm start` (port `5000`)
   - Frontend: `cd frontend && npm run dev` (port `3000`)
