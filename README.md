# ClinicFlow

ClinicFlow is an online booking service concept for primary care providers in southern Ontario.

## App and API

The frontend is currently a Vite-built static app. An Azure Functions API lives in `api/` and is deployed alongside it by the Azure Static Web Apps workflow. The appointment API is a first backend slice; the existing UI still uses browser `localStorage` for its demo accounts and appointment flows and is **not yet connected** to this API.

### Configure the Azure backend

1. Configure Azure Static Web Apps authentication and assign users the `patient`, `staff`, or `admin` role. The API reads the authenticated Static Web Apps principal; it does not trust a role, patient ID, or email sent in the request body.
2. Create an Azure Storage account with Table service enabled. In the Static Web App's application settings, set:
   - `TABLE_STORAGE_CONNECTION_STRING` to the storage account connection string (keep it secret; never commit it).
   - `CLINIC_ID` to a clinic-specific identifier. Deploy a separate app/API configuration per clinic until tenant-aware clinic membership is implemented.
   - Optionally, `APPOINTMENTS_TABLE_NAME` to a valid Azure Table name (defaults to `ClinicAppointments`).
3. The Functions app creates the appointments table on first request. For production, create it during infrastructure provisioning instead and grant the app only the permissions it needs.
4. Deploy the branch using the configured Azure Static Web Apps workflow. Authenticated requests are routed to the API; unauthenticated requests are blocked by `staticwebapp.config.json` and the function independently checks the trusted `x-ms-client-principal` header.

### Appointment API

All paths are under `/api/appointments` and require Static Web Apps authentication plus an assigned application role.

- `GET /api/appointments` — list up to 100 appointments visible to the caller. Patients see only their own appointments; staff and admins see appointments for the configured clinic.
- `GET /api/appointments?date=YYYY-MM-DD` — filter the list to a date.
- `POST /api/appointments` — patient-only booking. JSON body: `{ "date": "YYYY-MM-DD", "time": "09:00" }`. Supported times are hourly from 09:00 through 16:00. The clinic/date/time slot is unique; a conflicting booking returns `409`.
- `PATCH /api/appointments/{id}` — cancel a booked appointment with `{ "action": "cancel" }`. Patients may change only their own; staff/admin may change clinic appointments. ETags prevent overwriting a concurrent change.

The appointment `id` is the storage row key (`YYYY-MM-DD_HH:mm`). Appointment records deliberately omit name, email, and visit reason. Do not put clinical notes or other sensitive information in these records.

### Local development

Run the Vite app and API through Azure Static Web Apps CLI so the local proxy provides the trusted authentication context. A direct Vite server does not provide API authentication. Use test data only. See the Azure Static Web Apps CLI documentation for local auth configuration.

## Security and production readiness

This is a prototype implementation, not a production-ready medical records system. The current client-side login/session logic is not real authentication, and the appointment UI has not been migrated from `localStorage`. Do not use real patient information until a qualified review has addressed identity setup, tenant membership, privacy/legal requirements, encryption and key management, auditing, retention, backups, monitoring, and incident response. Do not expose the Functions API directly outside the Static Web Apps authentication boundary.
