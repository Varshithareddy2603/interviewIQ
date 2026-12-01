# InterviewIQ — Adaptive AI Interview & Coding Platform

InterviewIQ is a React + TypeScript + Vite platform with a Node server middleware providing:

- **Mock Interview**: Company- & experience-calibrated technical and behavioral interviews with adaptive voice follow-ups powered by Gemini / OpenAI (`.env`) and verified question calibration.
- **Coding Sandbox**: 15-testcase IDE with live Python, JavaScript, Java, C++, and C execution via Node middleware (`/api/code/execute`) and Acceptance Rate scoring.
- **Interview with Coding**: Combined proctored voice Q&A round followed immediately by live coding execution and AI code complexity review (`/api/llm/evaluate-code`).

## Local Setup

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY (or OPENAI_API_KEY) inside .env
npm run dev
```

## Production Build & Server

Because `/api/llm/*` and `/api/code/execute` run in Vite server middleware (mounted in both dev and preview modes), deploy on a Node host (such as Render using `render.yaml`, or Railway) rather than a static-only host:

```bash
npm run build
npm start -- --port 4173
```

Set `GEMINI_API_KEY` (or `OPENAI_API_KEY`) in your host's Environment Variables before deploying.
