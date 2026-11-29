import type { UsageRecorder } from '../services/usage';

/** 使用量を1行のJSONとして標準出力へ書く。CloudWatch Logsのメトリクスフィルターで集計できる形。 */
export function createJsonUsageRecorder(
  write: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
  now: () => Date = () => new Date(),
): UsageRecorder {
  return {
    record(entry) {
      write(JSON.stringify({ type: 'usage', at: now().toISOString(), ...entry }));
    },
  };
}
