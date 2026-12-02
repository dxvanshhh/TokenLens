const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const serverless = require('serverless-http');
require('dotenv').config();

const TelemetryLog = require('../../models/TelemetryLog');

const app = express();
const router = express.Router();

app.use(cors());
app.use(express.json());

let cachedConn = null;
async function connectDB() {
  if (cachedConn && mongoose.connection.readyState === 1) return cachedConn;
  cachedConn = await mongoose.connect(process.env.MONGO_URI, {
    maxPoolSize: 3,
    serverSelectionTimeoutMS: 5000
  });
  return cachedConn;
}

const MODEL_RATES_PER_1K = {
  // Groq
  'llama-3.3-70b-versatile': { input: 0.00059, output: 0.00079 },
  'llama-3.1-8b-instant': { input: 0.00005, output: 0.00008 },
  'llama3-70b-8192': { input: 0.00059, output: 0.00079 },
  'llama3-8b-8192': { input: 0.00005, output: 0.00008 },
  'gemma2-9b-it': { input: 0.00020, output: 0.00020 },
  'qwen/qwen3.8-27b': { input: 0.00030, output: 0.00060 },

  // Google Gemini / Vertex Express
  'gemini-2.5-flash': { input: 0.00015, output: 0.00060 },
  'gemini-2.5-pro': { input: 0.00125, output: 0.00500 },
  'gemini-2.0-flash': { input: 0.00010, output: 0.00040 },
  'gemini-2.0-flash-lite': { input: 0.000075, output: 0.00030 },

  // Anthropic Claude
  'claude-sonnet-4-20250514': { input: 0.00300, output: 0.01500 },
  'claude-3-7-sonnet-20250219': { input: 0.00300, output: 0.01500 },
  'claude-3-5-sonnet-20241022': { input: 0.00300, output: 0.01500 },
  'claude-3-5-haiku-20241022': { input: 0.00080, output: 0.00400 }
};

function detectProvider(apiKey, model = '') {
  if (apiKey.startsWith('AQ.')) return 'vertex_gemini';
  if (apiKey.startsWith('AIza') || model.toLowerCase().startsWith('gemini')) return 'gemini';
  if (apiKey.startsWith('sk-ant-') || model.toLowerCase().startsWith('claude')) return 'claude';
  return 'groq';
}

function resolveApiKey(provider, userKey) {
  const trimmed = (userKey || '').trim();
  if (trimmed) return trimmed;
  if (provider === 'gemini' || provider === 'vertex_gemini') return (process.env.GEMINI_API_KEY || '').trim();
  if (provider === 'claude') return (process.env.ANTHROPIC_API_KEY || '').trim();
  return (process.env.GROQ_API_KEY || '').trim();
}

// Fetch active models dynamically based on API key provider
router.post('/models', async (req, res) => {
  const rawKey = (req.body?.apiKey || '').trim();
  const provider = rawKey
    ? detectProvider(rawKey)
    : (process.env.GEMINI_API_KEY ? 'gemini' : process.env.ANTHROPIC_API_KEY ? 'claude' : 'groq');
  const activeKey = resolveApiKey(provider, rawKey);

  if (!activeKey) {
    return res.status(401).json({ error: 'Enter a valid Groq, Gemini, or Claude API key first.' });
  }

  try {
    if (provider === 'vertex_gemini') {
      return res.json([
        'gemini-2.5-flash',
        'gemini-2.5-pro',
        'gemini-2.0-flash'
      ]);
    }

    if (provider === 'gemini') {
      const gemRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(activeKey)}`);
      const data = await gemRes.json();
      if (!gemRes.ok) {
        return res.status(gemRes.status).json({ error: data.error?.message || 'Invalid Google Gemini API key.' });
      }

      const geminiModels = (data.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((id) => id.startsWith('gemini-') && !id.includes('embedding') && !id.includes('vision'))
        .sort((a, b) => (a === 'gemini-2.5-flash' ? -1 : b === 'gemini-2.5-flash' ? 1 : b.localeCompare(a)));

      return res.json(geminiModels);
    }

    if (provider === 'claude') {
      const claudeRes = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': activeKey,
          'anthropic-version': '2023-06-01'
        }
      });
      const data = await claudeRes.json();
      if (!claudeRes.ok) {
        return res.status(claudeRes.status).json({ error: data.error?.message || 'Invalid Anthropic API key.' });
      }

      const claudeModels = (data.data || [])
        .map((m) => m.id)
        .filter((id) => id.startsWith('claude-'));

      return res.json(claudeModels);
    }

    // Default: Groq
    const groqRes = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { 'Authorization': `Bearer ${activeKey}` }
    });
    const data = await groqRes.json();
    if (!groqRes.ok) {
      return res.status(groqRes.status).json({ error: data.error?.message || 'Invalid Groq API key.' });
    }

    const blockedKeywords = ['whisper', 'guard', 'tts', 'orpheus', 'canopylabs', 'playai', 'prompt-guard'];
    const chatModels = (data.data || [])
      .map((m) => m.id)
      .filter((id) => !blockedKeywords.some((word) => id.toLowerCase().includes(word)))
      .sort((a, b) => (a.includes('llama-3.3-70b') ? -1 : b.includes('llama-3.3-70b') ? 1 : a.localeCompare(b)));

    res.json(chatModels);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/logs', async (req, res) => {
  try {
    await connectDB();
    const logs = await TelemetryLog.find().sort({ createdAt: 1 });
    res.json(logs);
  } catch (err) {
    console.error('GET /logs Error:', err);
    res.status(500).json({ error: err.message || 'Failed to load logs.' });
  }
});

router.get('/logs/export.csv', async (req, res) => {
  try {
    await connectDB();
    const logs = await TelemetryLog.find().sort({ createdAt: 1 });
    const header = 'ID,Timestamp,Model,PromptTokens,CompletionTokens,TotalTokens,CostUSD,LatencyMs,TokensPerSec\n';
    const rows = logs.map((l, idx) =>
      `${idx + 1},${l.createdAt.toISOString()},${l.model},${l.prompt_tokens},${l.completion_tokens},${l.total_tokens},${l.estimated_cost},${l.latency_ms},${l.tokens_per_sec}`
    ).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="tokenlens-telemetry.csv"');
    res.send(header + rows);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to export CSV.' });
  }
});

router.post('/inference', async (req, res) => {
  const { prompt, apiKey = '', model = 'llama-3.3-70b-versatile' } = req.body;
  const provider = detectProvider(apiKey.trim(), model);
  const activeKey = resolveApiKey(provider, apiKey);

  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt text is required.' });
  }
  if (!activeKey) {
    return res.status(401).json({ error: `Please provide a valid ${provider.toUpperCase()} API key.` });
  }

  const startTime = Date.now();

  try {
    await connectDB();

    let prompt_tokens = 0;
    let completion_tokens = 0;
    let total_tokens = 0;
    let responsePreview = '';

    if (provider === 'gemini' || provider === 'vertex_gemini') {
      const gemUrl = provider === 'vertex_gemini'
        ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(activeKey)}`
        : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(activeKey)}`;

      const gemRes = await fetch(gemUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt.trim() }] }]
        })
      });

      const data = await gemRes.json();
      if (!gemRes.ok) {
        return res.status(gemRes.status).json({ error: data.error?.message || 'Gemini API request failed.' });
      }

      const usage = data.usageMetadata || {};
      prompt_tokens = usage.promptTokenCount || 0;
      completion_tokens = usage.candidatesTokenCount || 0;
      total_tokens = usage.totalTokenCount || (prompt_tokens + completion_tokens);
      responsePreview = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    } else if (provider === 'claude') {
      const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': activeKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          messages: [{ role: 'user', content: prompt.trim() }]
        })
      });

      const data = await claudeRes.json();
      if (!claudeRes.ok) {
        return res.status(claudeRes.status).json({ error: data.error?.message || 'Anthropic API request failed.' });
      }

      const usage = data.usage || {};
      prompt_tokens = usage.input_tokens || 0;
      completion_tokens = usage.output_tokens || 0;
      total_tokens = prompt_tokens + completion_tokens;
      responsePreview = (data.content || []).map((c) => c.text).join('');
    } else {
      // Groq (OpenAI-compatible)
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${activeKey}`
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt.trim() }]
        })
      });

      const data = await groqRes.json();
      if (!groqRes.ok) {
        return res.status(groqRes.status).json({ error: data.error?.message || 'Groq API request failed.' });
      }

      const usage = data.usage || {};
      prompt_tokens = usage.prompt_tokens || 0;
      completion_tokens = usage.completion_tokens || 0;
      total_tokens = usage.total_tokens || (prompt_tokens + completion_tokens);
      responsePreview = data.choices?.[0]?.message?.content || '';
    }

    const latency_ms = Math.max(Date.now() - startTime, 1);
    const rateKey = Object.keys(MODEL_RATES_PER_1K).find((k) => model.includes(k));
    const rates = rateKey ? MODEL_RATES_PER_1K[rateKey] : { input: 0.00050, output: 0.00100 };

    const rawCost = (prompt_tokens / 1000) * rates.input + (completion_tokens / 1000) * rates.output;
    const estimated_cost = Number(rawCost.toFixed(5));
    const tokens_per_sec = Number((completion_tokens / (latency_ms / 1000)).toFixed(1));

    const savedLog = await TelemetryLog.create({
      prompt: prompt.trim(),
      responsePreview,
      model,
      prompt_tokens,
      completion_tokens,
      total_tokens,
      estimated_cost,
      latency_ms,
      tokens_per_sec
    });

    res.status(201).json(savedLog);
  } catch (err) {
    console.error('POST /inference Error:', err);
    res.status(500).json({ error: err.message || 'Server or database error processing request.' });
  }
});

router.delete('/logs', async (req, res) => {
  try {
    await connectDB();
    await TelemetryLog.deleteMany({});
    res.json({ message: 'Cleared all telemetry records.' });
  } catch (err) {
    console.error('DELETE /logs Error:', err);
    res.status(500).json({ error: err.message || 'Failed to clear telemetry records.' });
  }
});

app.use('/api', router);
app.use('/.netlify/functions/api', router);

module.exports.handler = serverless(app);