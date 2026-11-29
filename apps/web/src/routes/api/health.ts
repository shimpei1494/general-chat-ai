import { createFileRoute } from '@tanstack/react-router';
import { parseServerEnv } from '../../server/env';
import { buildHealthReport } from '../../server/health';

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: () => Response.json(buildHealthReport(parseServerEnv(process.env), new Date())),
    },
  },
});
