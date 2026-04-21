import { pipeline } from '@xenova/transformers';
import { performance } from 'perf_hooks';

const DEFAULT_MODELS = [
  'Xenova/all-MiniLM-L6-v2',
  'Xenova/bge-m3',
];

const SAMPLE_TEXTS = [
  'Spring Boot service fails readiness probe after deployment.',
  'Kubernetes rolling update without downtime requires correct health checks.',
  'DevOps teams should automate CI/CD and infrastructure provisioning.',
  'Java virtual threads can improve concurrency for I/O-heavy workloads.',
  'Agile retrospectives should result in a few concrete action items.',
  'System design for a URL shortener needs caching, persistence, and analytics.',
  'Ung dung Spring Boot bi cham khi ket noi database trong gio cao diem.',
  'Can toi uu cau hinh HPA de scale pod theo CPU va request latency.',
];

function parseArgs(argv) {
  const options = {
    models: [...DEFAULT_MODELS],
    iterations: 3,
    batchSize: SAMPLE_TEXTS.length,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--models') {
      const value = argv[++i];
      if (value) {
        options.models = value.split(',').map((entry) => entry.trim()).filter(Boolean);
      }
    } else if (arg === '--iterations') {
      const value = Number.parseInt(argv[++i] || '', 10);
      if (Number.isFinite(value) && value > 0) {
        options.iterations = value;
      }
    } else if (arg === '--batch-size') {
      const value = Number.parseInt(argv[++i] || '', 10);
      if (Number.isFinite(value) && value > 0) {
        options.batchSize = Math.min(value, SAMPLE_TEXTS.length);
      }
    }
  }

  return options;
}

function formatMs(value) {
  return `${value.toFixed(1)} ms`;
}

function formatVectorInfo(vector) {
  return `dim=${vector.length}`;
}

async function measureModel(modelId, texts, iterations) {
  const result = {
    modelId,
    loadMs: 0,
    warmupMs: 0,
    averageMs: 0,
    minMs: Number.POSITIVE_INFINITY,
    maxMs: 0,
    vectorDim: 0,
    iterations,
    batchSize: texts.length,
  };

  const loadStart = performance.now();
  const embedder = await pipeline('feature-extraction', modelId);
  result.loadMs = performance.now() - loadStart;

  const warmupStart = performance.now();
  const warmupOutput = await embedder(texts[0], { pooling: 'mean', normalize: true });
  result.warmupMs = performance.now() - warmupStart;
  result.vectorDim = warmupOutput.data.length;

  const timings = [];
  for (let iteration = 0; iteration < iterations; iteration++) {
    const start = performance.now();
    for (const text of texts) {
      await embedder(text, { pooling: 'mean', normalize: true });
    }
    const elapsed = performance.now() - start;
    timings.push(elapsed);
    result.minMs = Math.min(result.minMs, elapsed);
    result.maxMs = Math.max(result.maxMs, elapsed);
  }

  result.averageMs = timings.reduce((sum, value) => sum + value, 0) / timings.length;
  return result;
}

function printSummary(results) {
  console.log('');
  console.log('Embedding benchmark summary');
  console.log('='.repeat(80));

  for (const result of results) {
    const avgPerText = result.averageMs / result.batchSize;
    console.log(`Model: ${result.modelId}`);
    console.log(`  Load:        ${formatMs(result.loadMs)}`);
    console.log(`  Warmup:      ${formatMs(result.warmupMs)} (${formatVectorInfo({ length: result.vectorDim })})`);
    console.log(`  Avg batch:   ${formatMs(result.averageMs)} for ${result.batchSize} texts x ${result.iterations} rounds`);
    console.log(`  Avg / text:  ${formatMs(avgPerText)}`);
    console.log(`  Min batch:   ${formatMs(result.minMs)}`);
    console.log(`  Max batch:   ${formatMs(result.maxMs)}`);
    console.log('-'.repeat(80));
  }

  if (results.length >= 2) {
    const baseline = results[0];
    for (const candidate of results.slice(1)) {
      const ratio = candidate.averageMs / baseline.averageMs;
      console.log(
        `${candidate.modelId} vs ${baseline.modelId}: ${ratio.toFixed(2)}x batch time`
      );
    }
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const texts = SAMPLE_TEXTS.slice(0, options.batchSize);

  console.log('Running embedding benchmark...');
  console.log(`Models: ${options.models.join(', ')}`);
  console.log(`Iterations: ${options.iterations}`);
  console.log(`Batch size: ${texts.length}`);

  const results = [];
  for (const modelId of options.models) {
    console.log('');
    console.log(`Loading and testing ${modelId}...`);
    const result = await measureModel(modelId, texts, options.iterations);
    results.push(result);
    console.log(`  done: avg batch ${formatMs(result.averageMs)}, vector dim ${result.vectorDim}`);
  }

  printSummary(results);
}

main().catch((error) => {
  console.error('Benchmark failed.');
  console.error(error?.stack || error);
  process.exit(1);
});
