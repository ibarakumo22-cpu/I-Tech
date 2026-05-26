# I-Tech Inventory

A responsive equipment tracking dashboard with sign out/in history, signature capture, fault reporting, and admin monitoring.

## Features

- Add, remove, rename, and reset equipment
- Multi-selection for batch actions
- Equipment availability status tracking
- Sign out / sign in with user name, department, purpose, and signature
- Fault reporting with suggested solutions
- History dashboard with filtering and search
- Admin monitoring endpoint for audit access
- Responsive glassmorphism UI with animations

## Run locally (Python)

1. Open a terminal in the project folder.
2. Create and activate a virtual environment, install dependencies, and start the Flask server:

```powershell
cd "c:\Users\E reg\Downloads\I-tech"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

The backend listens on `http://127.0.0.1:5000` and the frontend expects the API at `/api` on that host.

## Default access

- Admin: `ibarakumo22@gmail.com` / `ibrakie22` (change via env `I_TECH_ADMIN_EMAIL`/`I_TECH_ADMIN_PASSWORD`)
- Employee: any email / `employee`

## Notes

- The app saves the last inventory and history cache in browser local storage for offline use.
- The backend stores records in `data.json`.
- Use the export button to download history as JSON.
