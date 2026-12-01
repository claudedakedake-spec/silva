// 구독으로 로그인한 claude -p 호출. 실험 스크립트가 함께 쓴다.
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

export function tokens(u) {
  const input = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  return { input, cached: u.cache_read_input_tokens || 0, output: u.output_tokens || 0, total: input + (u.output_tokens || 0) };
}

// tools: 허용할 도구 이름들(쉼표). 비우면 도구 없음.
export function ask(system, prompt, model, { tools = '', timeout = 180000, extra = [] } = {}) {
  const env = { ...process.env };
  // API 키가 있으면 별도 청구될 수 있으므로 제거한다.
  for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDECODE']) delete env[k];
  // 도구, 설정, 플러그인, MCP를 모두 꺼야 기본 지시문 토큰이 붙지 않는다.
  const args = ['-p', '--model', model, '--effort', 'low', '--system-prompt', system, '--tools', tools,
    '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands',
    '--no-session-persistence', '--output-format', 'json',
    ...(tools ? ['--allowedTools', tools, '--permission-mode', 'dontAsk'] : []), ...extra];
  const r = spawnSync('claude', args, { input: prompt, env, cwd: tmpdir(), encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024 });
  if (r.error) throw r.error;
  let out;
  try { out = JSON.parse(r.stdout); } catch { throw new Error(r.stderr || r.stdout || `claude 종료 코드 ${r.status}`); }
  if (out.is_error || r.status !== 0) throw new Error(out.result || r.stderr || 'claude 호출 실패');
  return { text: out.result, tokens: tokens(out.usage), usd: out.total_cost_usd, raw: out };
}
