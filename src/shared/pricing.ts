export interface ModelPricingInfo {
  displayName: string;
  seriesName: string;
  family: 'Gemini' | 'Claude' | 'OpenAI' | 'Other';
  accentColor: string;
  /** USD per 1,000,000 tokens */
  inputPerM: number;
  cacheReadPerM: number;
  cacheWritePerM: number;
  outputPerM: number;
}

interface PricingRule {
  pattern: RegExp;
  info: Omit<ModelPricingInfo, 'seriesName'>;
}

const PRICING_RULES: PricingRule[] = [
  // Google Antigravity / Gemini 4 flagship models
  {
    pattern: /neon/i,
    info: {
      displayName: 'Gemini 4 Neon',
      family: 'Gemini',
      accentColor: '#D97757',
      inputPerM: 2.5,
      cacheReadPerM: 0.25,
      cacheWritePerM: 2.5,
      outputPerM: 15.0,
    },
  },
  {
    pattern: /carbon/i,
    info: {
      displayName: 'Gemini 4 Carbon',
      family: 'Gemini',
      accentColor: '#C98A4B',
      inputPerM: 1.5,
      cacheReadPerM: 0.15,
      cacheWritePerM: 1.5,
      outputPerM: 10.0,
    },
  },
  {
    pattern: /hydrogen/i,
    info: {
      displayName: 'Gemini 4 Hydrogen',
      family: 'Gemini',
      accentColor: '#6C9A7F',
      inputPerM: 0.35,
      cacheReadPerM: 0.035,
      cacheWritePerM: 0.35,
      outputPerM: 2.0,
    },
  },
  // Gemini 2.5 / 3 / Flash / Pro
  {
    pattern: /gemini.*flash.*lite/i,
    info: {
      displayName: 'Gemini Flash Lite',
      family: 'Gemini',
      accentColor: '#78A58C',
      inputPerM: 0.1,
      cacheReadPerM: 0.01,
      cacheWritePerM: 0.1,
      outputPerM: 0.4,
    },
  },
  {
    pattern: /gemini.*flash/i,
    info: {
      displayName: 'Gemini Flash',
      family: 'Gemini',
      accentColor: '#5B9679',
      inputPerM: 0.3,
      cacheReadPerM: 0.03,
      cacheWritePerM: 0.3,
      outputPerM: 2.5,
    },
  },
  {
    pattern: /gemini.*pro/i,
    info: {
      displayName: 'Gemini Pro',
      family: 'Gemini',
      accentColor: '#D97757',
      inputPerM: 1.25,
      cacheReadPerM: 0.125,
      cacheWritePerM: 1.25,
      outputPerM: 10.0,
    },
  },
  // Anthropic Claude models
  {
    pattern: /claude.*opus/i,
    info: {
      displayName: 'Claude Opus',
      family: 'Claude',
      accentColor: '#B85A3A',
      inputPerM: 15.0,
      cacheReadPerM: 1.5,
      cacheWritePerM: 18.75,
      outputPerM: 75.0,
    },
  },
  {
    pattern: /claude.*sonnet/i,
    info: {
      displayName: 'Claude Sonnet',
      family: 'Claude',
      accentColor: '#D97757',
      inputPerM: 3.0,
      cacheReadPerM: 0.3,
      cacheWritePerM: 3.75,
      outputPerM: 15.0,
    },
  },
  {
    pattern: /claude.*haiku/i,
    info: {
      displayName: 'Claude Haiku',
      family: 'Claude',
      accentColor: '#7C8EC4',
      inputPerM: 0.8,
      cacheReadPerM: 0.08,
      cacheWritePerM: 1.0,
      outputPerM: 4.0,
    },
  },
  // OpenAI GPT-6 / GPT-5 / Codex / o-series (check lightweight luna/sol tiers before generic gpt-5/gpt-6)
  {
    pattern: /luna/i,
    info: {
      displayName: 'GPT Luna',
      family: 'OpenAI',
      accentColor: '#84A8EB',
      inputPerM: 0.1,
      cacheReadPerM: 0.01,
      cacheWritePerM: 0.1,
      outputPerM: 0.5,
    },
  },
  {
    pattern: /sol\b|-sol/i,
    info: {
      displayName: 'GPT Sol',
      family: 'OpenAI',
      accentColor: '#628EE0',
      inputPerM: 2.0,
      cacheReadPerM: 0.1,
      cacheWritePerM: 2.0,
      outputPerM: 10.0,
    },
  },
  {
    pattern: /astra/i,
    info: {
      displayName: 'GPT Astra',
      family: 'OpenAI',
      accentColor: '#4A7BD0',
      inputPerM: 8.0,
      cacheReadPerM: 0.4,
      cacheWritePerM: 8.0,
      outputPerM: 40.0,
    },
  },
  {
    pattern: /codex/i,
    info: {
      displayName: 'Codex',
      family: 'OpenAI',
      accentColor: '#5B76C9',
      inputPerM: 2.0,
      cacheReadPerM: 0.2,
      cacheWritePerM: 2.0,
      outputPerM: 10.0,
    },
  },
  {
    pattern: /gpt-?5|o3|o4/i,
    info: {
      displayName: 'OpenAI Frontier',
      family: 'OpenAI',
      accentColor: '#5B76C9',
      inputPerM: 2.5,
      cacheReadPerM: 0.25,
      cacheWritePerM: 2.5,
      outputPerM: 10.0,
    },
  },
  {
    pattern: /gpt-?4/i,
    info: {
      displayName: 'GPT-4',
      family: 'OpenAI',
      accentColor: '#5B76C9',
      inputPerM: 2.5,
      cacheReadPerM: 1.25,
      cacheWritePerM: 2.5,
      outputPerM: 10.0,
    },
  },
];

const FALLBACK_PRICING: Omit<ModelPricingInfo, 'seriesName'> = {
  displayName: 'Unknown Model',
  family: 'Other',
  accentColor: '#8E8A80',
  inputPerM: 1.25,
  cacheReadPerM: 0.125,
  cacheWritePerM: 1.25,
  outputPerM: 10.0,
};

export function normalizeModelId(raw: string | undefined | null): string {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if (!cleaned) return 'unknown';
  return cleaned.replace(/^models\//, '');
}

const EFFORT_MAP: Record<string, string> = {
  xhigh: 'XHigh',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  thinking: 'Thinking',
};

function splitModelEffort(modelId: string): { base: string; effort: string | null } {
  const id = normalizeModelId(modelId);
  for (const [k, label] of Object.entries(EFFORT_MAP)) {
    const suffix = `-${k}`;
    if (id.endsWith(suffix) && id.length > suffix.length + 1) {
      return { base: id.slice(0, -suffix.length), effort: label };
    }
  }
  return { base: id, effort: null };
}

function prettifyModelBase(base: string): string {
  if (!base || base === 'unknown') return 'Unknown Model';
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^\d+(\.\d+)*$/.test(part)) return part;
      if (part === 'gpt') return 'GPT';
      if (part === 'oss') return 'OSS';
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

export function formatModelSeriesName(modelId: string): string {
  const id = normalizeModelId(modelId);
  if (id === 'unknown') return 'Unknown Model';
  const { base } = splitModelEffort(id);
  return prettifyModelBase(base);
}

export function formatModelDisplayName(modelId: string): string {
  const id = normalizeModelId(modelId);
  if (id === 'unknown') return 'Unknown Model';
  const { base, effort } = splitModelEffort(id);
  const prettyBase = prettifyModelBase(base);
  return effort ? `${prettyBase} · ${effort}` : prettyBase;
}

export function getModelPricing(modelId: string): ModelPricingInfo {
  const id = normalizeModelId(modelId);
  const displayName = formatModelDisplayName(id);
  const seriesName = formatModelSeriesName(id);
  for (const rule of PRICING_RULES) {
    if (rule.pattern.test(id)) {
      return {
        ...rule.info,
        displayName,
        seriesName,
      };
    }
  }
  return {
    ...FALLBACK_PRICING,
    displayName,
    seriesName,
  };
}

export function estimateCostUsd(
  modelId: string,
  inputTokens: number,
  cacheReadTokens: number,
  cacheWriteTokens: number,
  outputTokens: number,
): number {
  const p = getModelPricing(modelId);
  const cost =
    (inputTokens * p.inputPerM +
      cacheReadTokens * p.cacheReadPerM +
      cacheWriteTokens * p.cacheWritePerM +
      outputTokens * p.outputPerM) /
    1_000_000;
  return Number.isFinite(cost) ? cost : 0;
}

export function estimateCacheSavingsUsd(
  modelId: string,
  cacheReadTokens: number,
): number {
  if (cacheReadTokens <= 0) return 0;
  const p = getModelPricing(modelId);
  const diff = Math.max(0, p.inputPerM - p.cacheReadPerM);
  return (cacheReadTokens * diff) / 1_000_000;
}
