// Run after `npm run prisma:generate --workspace users-service`.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true } });
  module._compile(output.outputText, filename);
};
const { PrismaService } = require('../apps/users-service/src/prisma/prisma.service.ts');
const service = new PrismaService();
assert.ok(service.userProfile, 'users PrismaService must expose the generated UserProfile delegate');
console.log('users PrismaService loads its generated UserProfile delegate');
