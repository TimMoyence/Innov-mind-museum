const { resolve } = require('node:path');

const root = resolve(__dirname, '../../..');
process.env.PGDATABASE ??= 'museum_dev';
process.env.TS_NODE_PROJECT ??= resolve(root, 'tsconfig.json');
require('ts-node/register/transpile-only');
const { compilerOptions } = require(resolve(root, 'tsconfig.json'));
require('tsconfig-paths').register({
  baseUrl: root,
  paths: { ...compilerOptions.paths, 'tests/*': ['tests/*'] },
});

const { buildAiTestService } = require(resolve(root, 'tests/ai/setup/ai-test-helpers.ts'));

module.exports = class MusaiumChatProvider {
  id() {
    return 'musaium-chat';
  }

  async callApi(prompt, { test }) {
    const locale = test.metadata.language;
    const service = buildAiTestService();
    const session = await service.createSession({ locale });
    const { message, metadata } = await service.postMessage(session.id, {
      text: prompt,
      context: { locale },
    });
    return { output: message.text, metadata: { citations: metadata.citations ?? [] } };
  }
};
