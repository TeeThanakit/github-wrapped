#!/usr/bin/env node
const [major, minor] = process.versions.node.split('.').map(Number);

if (major < 18 || (major === 18 && minor < 3)) {
  console.error(`GitHub Wrapped needs Node 18.3 or newer. You have ${process.versions.node}. Get a newer version from https://nodejs.org`);
  process.exitCode = 1;
} else {
  // Loaded here so that an old Node version shows the message above.
  import('./run.mjs').then(({ run }) => run(process.argv.slice(2))).catch(error => {
    const expected = error.constructor.name === 'UserError';
    console.error(`\n${error.message}${expected ? '' : '\nRun the same command again.'}`);
    if (!expected && process.env.DEBUG) console.error(error.stack);
    process.exitCode = 1;
  });
}
