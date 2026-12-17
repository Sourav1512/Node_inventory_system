import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('protected API rejects missing authentication', async () => {
  process.env.JWT_SECRET = 'test-secret';
  const server = createApp().listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/products`);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { message: 'Unauthorized access.' });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
