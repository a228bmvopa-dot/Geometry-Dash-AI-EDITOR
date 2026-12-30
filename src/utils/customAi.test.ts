import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContextPromptPrefix,
  classifyFolderFiles,
  isAllowedLocalAiBaseUrl,
  isSafeIconDataUrl,
  normalizeCustomAiEntry,
  normalizeLocalAiBaseUrl,
} from './customAi';

test('isAllowedLocalAiBaseUrl allows loopback and private LAN only', () => {
  assert.equal(isAllowedLocalAiBaseUrl('http://localhost:11434'), true);
  assert.equal(isAllowedLocalAiBaseUrl('http://127.0.0.1:1234/'), true);
  assert.equal(isAllowedLocalAiBaseUrl('http://192.168.1.42:8080'), true);
  assert.equal(isAllowedLocalAiBaseUrl('http://10.0.0.5:8000'), true);
  assert.equal(normalizeLocalAiBaseUrl('http://localhost:11434///'), 'http://localhost:11434');

  // Block public hosts, cloud metadata, credentials, unsafe schemes
  assert.equal(isAllowedLocalAiBaseUrl('https://evil.example.com'), false);
  assert.equal(isAllowedLocalAiBaseUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedLocalAiBaseUrl('http://user:pass@localhost:11434'), false);
  assert.equal(isAllowedLocalAiBaseUrl('file:///etc/passwd'), false);
  assert.equal(isAllowedLocalAiBaseUrl('javascript:alert(1)'), false);
});

test('classifyFolderFiles detects Modelfile, GGUF, Python scripts, and docs', () => {
  const ollama = classifyFolderFiles(['Modelfile', 'qwen2.5.gguf', 'README.md']);
  assert.equal(ollama.recommendedEngine, 'ollama');
  assert.equal(ollama.hasModelfile, true);
  assert.equal(ollama.modelFiles.length, 1);

  const llama = classifyFolderFiles(['models/llama-3.2-3b.gguf', 'config.json']);
  assert.equal(llama.recommendedEngine, 'llamacpp');
  assert.equal(llama.modelFiles[0], 'models/llama-3.2-3b.gguf');

  const py = classifyFolderFiles(['agent.py', 'requirements.txt']);
  assert.equal(py.recommendedEngine, 'python');
  assert.equal(py.scriptFiles[0], 'agent.py');

  const docs = classifyFolderFiles(['notes.md', 'system.txt']);
  assert.equal(docs.recommendedEngine, 'context');
  assert.equal(docs.docFiles.length, 2);
});

test('isSafeIconDataUrl rejects SVG and non-image URLs', () => {
  assert.equal(isSafeIconDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeIconDataUrl('data:image/webp;base64,UklGRg=='), true);
  assert.equal(isSafeIconDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeIconDataUrl('https://evil.com/icon.png'), false);
});

test('normalizeCustomAiEntry clamps settings and falls back safely', () => {
  const entry = normalizeCustomAiEntry({
    id: 'ai_1',
    name: 'Мой агент',
    kind: 'service',
    serviceId: 'lmstudio',
    baseUrl: 'http://evil.example.com',
    model: 'qwen2.5-coder',
    iconType: 'image',
    iconImageDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
    settings: {
      theme: 'black',
      scale: 99,
      temperature: -5,
      maxTokens: 100000,
      useFolderContext: true,
    },
    contextFiles: [{ name: 'rules.md', size: 100, excerpt: 'Отвечай кратко.' }],
  });
  assert.ok(entry);
  assert.equal(entry.baseUrl, 'http://localhost:1234'); // fallback because evil URL rejected
  assert.equal(entry.iconType, 'preset'); // rejected unsafe SVG
  assert.equal(entry.settings.scale, 1.3);
  assert.equal(entry.settings.temperature, 0);
  assert.equal(entry.settings.maxTokens, 8192);

  const prefix = buildContextPromptPrefix(entry);
  assert.match(prefix, /rules\.md/);
  assert.match(prefix, /Отвечай кратко/);
});
