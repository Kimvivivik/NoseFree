import type { Insights } from '../_shared/insights.ts';
import { symptoms } from '../_shared/insights.ts';

export async function explain(
  report: Insights,
  reserve: () => Promise<boolean>,
  config: { key?: string; model?: string; enabled: boolean; fetch?: typeof fetch },
) {
  const fallback = { source: 'rules' as const, text: report.summary.join(' ') };
  if (!config.enabled || !config.key || !config.model || report.week.recorded === 0) return fallback;
  const factor = report.week.factors.find(item => (item.averageContribution ?? 0) > 0);
  const choices = [fallback.text, [...report.summary].reverse().join(' ')];
  if (factor) choices.push(`점수 기여가 가장 컸던 증상은 ${symptoms[factor.key]}입니다. ${report.summary.slice(1).join(' ')}`);
  const candidates = [...new Set(choices)];
  if (candidates.length < 2) return fallback;
  try {
    if (!await reserve()) return fallback;
    const response = await (config.fetch ?? fetch)('https://api.openai.com/v1/responses', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model, store: false, max_output_tokens: 256,
        instructions: 'Select the clearest Korean explanation from the given candidates. Return its index only in the specified JSON structure. Do not generate new medical advice or statistics.',
        input: JSON.stringify(candidates),
        text: { format: { type: 'json_schema', name: 'explanation_choice', strict: true,
          schema: { type: 'object', properties: { index: { type: 'integer', enum: candidates.map((_, i) => i) } },
            required: ['index'], additionalProperties: false } } },
      }),
    });
    if (!response.ok) return fallback;
    const body = await response.json();
    if (body.status !== 'completed' || !Array.isArray(body.output)) return fallback;
    const parts = body.output.flatMap((item: { type?: string; content?: unknown[] }) => item.type === 'message' && Array.isArray(item.content) ? item.content : []);
    if (parts.length !== 1 || parts[0]?.type !== 'output_text' || typeof parts[0].text !== 'string') return fallback;
    const choice = JSON.parse(parts[0].text);
    if (!choice || Object.keys(choice).length !== 1 || !Number.isInteger(choice.index) || !candidates[choice.index]) return fallback;
    return { source: 'ai-assisted' as const, text: candidates[choice.index] };
  } catch {
    return fallback;
  }
}
