// @vitest-environment node
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { askSecond, draftFrom, fromLatex, isLocal, taskFor } from '../src/edu/second';
import { sayFormula } from '../src/edu/compose';
// @ts-expect-error plain JavaScript on purpose: it runs with Node alone
import { createService } from '../local-service/server.mjs';

const seen = (...texts: string[]) => ({ facts: [], reading: { width: 1, height: 1, shapes: [], unread: [], flatness: 1, phrases: texts.map((text) => ({ text, conf: 90, box: { x0: 0, y0: 0, x1: 1, y1: 1 } })) } });

describe('the draft of the second reading', () => {
  it('names the figures that the text reader did not see', () => {
    const d = draftFrom('Grupo A | Teoría | 37 %\nGrupo A | Prácticas | 71 %', 'chart', seen('37 %'), 'es');
    expect(d.text).toBe('Grupo A: Teoría 37 %, Prácticas 71 %.');
    expect(d.unseen).toEqual(['71']);
  });
  it('turns the LaTeX of a short formula into words', () => {
    expect(sayFormula(fromLatex(String.raw`$$x = -\frac{b}{2a}$$`), 'es')).toBe('x igual a menos b entre 2a');
    expect(sayFormula(fromLatex(String.raw`E = mc ^ { 2 }`), 'es')).toBe('E igual a mc al cuadrado');
    expect(sayFormula(fromLatex(String.raw`z = \frac{x - 5}{\sqrt{n}}`), 'es')).toContain('todo entre');
  });
  it('gives nothing for an empty answer', () => expect(draftFrom('', 'chart', seen(), 'es').text).toBe(''));
});

describe('the service on this computer', () => {
  const origin = 'http://localhost:5173';
  const { server, key } = createService({ read: async (b: Buffer) => `read ${b.length}`, hear: async (b: Buffer, l: string) => [{ start: 0, end: 1, text: `${l} ${b.length}` }] });
  let port = 0;
  beforeAll(() => new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ((port = (server.address() as AddressInfo).port), ok()))));
  afterAll(() => server.close());
  const ask = (headers: Record<string, string>, method = 'POST', path = '/v1/read?task=chart', body = 'abc') =>
    new Promise<{ status: number; allow?: string; body: string }>((ok, no) => {
      const r = request({ host: '127.0.0.1', port, path, method, headers: { 'content-type': 'image/png', ...headers } }, (res) => { let b = ''; res.on('data', (d) => (b += d)).on('end', () => ok({ status: res.statusCode!, allow: res.headers['access-control-allow-origin'] as string, body: b })); });
      r.on('error', no).end(method === 'POST' ? body : undefined);
    });
  const good = { origin, authorization: `Bearer ${key}` };

  it('answers the app with its key', async () => {
    const r = await ask(good);
    expect([r.status, r.allow, JSON.parse(r.body).text]).toEqual([200, origin, 'read 3']);
  });
  it.each([
    ['no key', { origin }, 401],
    ['another key', { origin, authorization: 'Bearer x' }, 401],
    ['another page', { ...good, origin: 'https://evil.example' }, 403],
    ['no page', { authorization: good.authorization }, 403],
    ['a name that points here', { ...good, host: 'evil.example' }, 403],
    ['something that is not a picture', { ...good, 'content-type': 'text/html' }, 415],
  ])('refuses %s', async (_, headers, status) => {
    const r = await ask(headers);
    expect(r.status).toBe(status);
    expect(r.body).not.toContain('read');
  });
  it('writes down sound with the same key, and says what it can do', async () => {
    const sound = { ...good, 'content-type': 'audio/l16' };
    expect(JSON.parse((await ask(sound, 'POST', '/v1/transcribe?language=es')).body).lines[0].text).toBe('spanish 3');
    expect(JSON.parse((await ask(good, 'GET', '/v1/status')).body)).toEqual({ pictures: true, speech: true });
    expect((await ask({ origin }, 'GET', '/v1/status')).status).toBe(401);
    expect((await ask(sound, 'POST', '/v1/transcribe?language=__proto__')).status).toBe(404);
    expect((await ask(good, 'POST', '/v1/transcribe?language=es')).status).toBe(415);
  });
  it('refuses an unknown task and a huge picture', async () => {
    expect((await ask(good, 'POST', '/v1/read?task=constructor')).status).toBe(404);
    expect((await ask(good, 'POST', undefined, 'x'.repeat(4 * 1024 * 1024 + 1))).status).toBe(413);
  });
  it('listens on this computer only and the app sends nowhere else', async () => {
    expect((server.address() as AddressInfo).address).toBe('127.0.0.1');
    expect(['http://127.0.0.1:8765', 'http://localhost:1'].map(isLocal)).toEqual([true, true]);
    expect(['https://example.com', 'http://127.0.0.1.evil.example', 'http://127.0.0.1@evil.example', 'http://192.168.1.2:1', 'x'].map(isLocal)).toEqual([false, false, false, false, false]);
    await expect(askSecond(new Blob(['a'], { type: 'image/png' }), 'chart', { address: 'https://example.com', key: 'k' })).rejects.toThrow('not-local');
  });
});

it('does not ask about a chart that has no written figures', () => {
  expect(taskFor({ kind: 'chart', facts: [{ doubts: ['no-values'] }] })).toBeNull();
  expect(taskFor({ kind: 'chart', facts: [{ doubts: ['low-ocr'] }] })).toBe('chart');
  expect(taskFor({ kind: 'slide', facts: [] })).toBeNull();
});
