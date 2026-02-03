# Memory Shards — Music Diary

- **frontend/**: React + Vite UI 
- **backend/**: FastAPI server that stores shards and serves audio/cover files

## 1) Run the backend

Open a terminal in VS Code:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

## 2) Run the frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

