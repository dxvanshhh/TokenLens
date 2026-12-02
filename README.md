# TokenLens

**TokenLens** is a full-stack, multi-provider LLM observability and API telemetry dashboard. It captures request-level token consumption, end-to-end latency, throughput (tokens/sec), and asymmetric financial costs across **Groq**, **Google Gemini**, and **Anthropic Claude** from a single interface.

---

## Overview

Modern AI workflows span multiple model providers, each returning incompatible usage payloads and billing structures. TokenLens eliminates provider lock-in through a unified serverless API proxy (`netlify/functions/api.js`) that auto-detects the active provider from the user's API key prefix (`gsk_`, `AIza`, `AQ.`, `sk-ant-`), fetches live models dynamically, normalizes telemetry metrics, and persists audit logs in **MongoDB Atlas**.

The interface uses a two-page architecture—a clean landing page (`index.html`) and an interactive telemetry console (`dashboard.html`)—with a restrained monochrome Light/Dark theme.

---

## Key Features

- **Auto-Provider Detection & Dynamic Model Loading:** Automatically routes requests and populates active model lists for **Groq**, **Google Gemini (AI Studio & Vertex AI Express)**, and **Anthropic Claude** based on API key prefix.
- **Asymmetric Dual-Currency Cost Engine (₹ INR / $ USD):** Computes real-time prompt and completion costs per 1K tokens with instant switching between Indian Rupees (`₹`) and US Dollars (`$`).
- **Real-Time Telemetry & Time-Series Visualization:** Tracks prompt tokens, completion tokens, latency (`ms`), and generation throughput (`tok/s`) using interactive **Chart.js** visualizations.
- **Persistent Audit Logs & CSV/JSON Export:** Stores every inference trace in **MongoDB Atlas** via Mongoose, complete with raw JSON metadata inspection and one-click `.csv` export.
- **Monochrome Adaptive UI:** Clean, distraction-free two-page layout supporting persistent Light and Dark modes.

---

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+), Chart.js
- **Backend & Serverless Proxy:** Node.js, Express.js, `serverless-http`, Netlify Functions
- **Database:** MongoDB Atlas (Mongoose ODM)
- **Supported LLM Providers:** Groq API, Google Gemini REST & Vertex AI Express API, Anthropic Messages API

---

## Project Structure

```text
TokenLens/
├── models/
│   └── TelemetryLog.js        # Mongoose schema for normalized LLM telemetry records
├── netlify/
│   └── functions/
│       └── api.js             # Express serverless proxy & multi-provider normalizer
├── public/
│   ├── index.html             # Landing page & architecture overview
│   ├── dashboard.html         # Interactive multi-provider telemetry console
│   ├── app.js                 # Frontend state, Chart.js rendering & API client
│   └── style.css              # Monochrome Light/Dark theme styles
├── netlify.toml               # Netlify build, esbuild bundler & /api/* redirect rules
├── package.json
└── .gitignore


1. Clone the repository:

Bash
git clone [https://github.com/dxvanshhh/TokenLens.git](https://github.com/dxvanshhh/TokenLens.git)
cd TokenLens

2. Install dependencies:

Bash
npm install

3. Configure environment variables:
Create a .env file in the root directory and add your MongoDB Atlas connection string:

Code snippet
MONGO_URI=your_mongodb_atlas_connection_string

4. Run locally with Netlify CLI:

Bash
npx netlify-cli dev
Open http://localhost:8888 in your browser.
