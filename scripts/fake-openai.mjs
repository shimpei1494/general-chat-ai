// OpenAI Responses APIのストリーミングを真似るテスト用サーバー。APIキーなしで画面を試すときやE2Eで使う。
//   node scripts/fake-openai.mjs [port]   → OPENAI_BASE_URL=http://127.0.0.1:<port>/v1
// 最後のユーザー発言に [slow] を含めるとゆっくり返し、[error] を含めると500を返す。
import http from 'node:http';
import { pathToFileURL } from 'node:url';

function lastUserText(body) {
  const input = Array.isArray(body.input) ? body.input : [];
  for (let i = input.length - 1; i >= 0; i -= 1) {
    const item = input[i];
    if (item?.role !== 'user') continue;
    if (typeof item.content === 'string') return item.content;
    return (item.content ?? []).map((part) => part.text ?? '').join('');
  }
  return '';
}

export function createFakeOpenAiServer() {
  return http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    if (req.method !== 'POST' || !req.url?.endsWith('/responses')) {
      res.writeHead(404).end();
      return;
    }
    const body = JSON.parse(raw || '{}');
    const prompt = lastUserText(body);
    if (prompt.includes('[error]')) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'fake failure', type: 'server_error' } }));
      return;
    }
    const isTitle = typeof body.instructions === 'string' && body.instructions.includes('タイトル');
    const answer = isTitle
      ? `タイトル: ${prompt.slice(0, 12)}`
      : `${body.model}より: 「${prompt}」への回答です。`;
    const slow = !isTitle && prompt.includes('[slow]');
    const pieces = slow ? Array.from({ length: 60 }, (_, i) => `${i} `) : answer.match(/.{1,4}/gsu);

    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    let seq = 0;
    const send = (event) =>
      res.write(
        `event: ${event.type}\ndata: ${JSON.stringify({ ...event, sequence_number: seq++ })}\n\n`,
      );
    const id = `resp_${Date.now()}`;
    const response = { id, object: 'response', model: body.model, output: [] };
    send({ type: 'response.created', response: { ...response, status: 'in_progress' } });
    send({
      type: 'response.output_item.added',
      output_index: 0,
      item: { id: 'msg_1', type: 'message', role: 'assistant', status: 'in_progress', content: [] },
    });
    for (const delta of pieces) {
      if (res.destroyed) return;
      send({
        type: 'response.output_text.delta',
        output_index: 0,
        item_id: 'msg_1',
        content_index: 0,
        delta,
      });
      if (slow) await new Promise((resolve) => setTimeout(resolve, 200));
    }
    const text = pieces.join('');
    send({
      type: 'response.output_item.done',
      output_index: 0,
      item: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        status: 'completed',
        content: [{ type: 'output_text', text, annotations: [] }],
      },
    });
    send({
      type: 'response.completed',
      response: {
        ...response,
        status: 'completed',
        usage: {
          input_tokens: prompt.length,
          output_tokens: text.length,
          total_tokens: prompt.length + text.length,
        },
      },
    });
    res.end();
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.argv[2] ?? 4010);
  createFakeOpenAiServer().listen(port, '127.0.0.1', () => {
    console.log(`fake OpenAI: http://127.0.0.1:${port}/v1`);
  });
}
