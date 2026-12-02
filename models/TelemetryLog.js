const mongoose = require('mongoose');

const telemetryLogSchema = new mongoose.Schema({
  workspace: { type: String, default: 'default', index: true },
  provider: { type: String, required: true, default: 'groq' },
  prompt: { type: String, required: true },
  responsePreview: { type: String, required: true },
  model: { type: String, required: true },
  prompt_tokens: { type: Number, required: true },
  completion_tokens: { type: Number, required: true },
  total_tokens: { type: Number, required: true },
  estimated_cost: { type: Number, required: true },
  latency_ms: { type: Number, required: true },
  tokens_per_sec: { type: Number, required: true },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('TelemetryLog', telemetryLogSchema);