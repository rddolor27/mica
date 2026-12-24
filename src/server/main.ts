import { startServer } from './startServer.ts';

process.once('SIGINT', () => process.exit());

const { url } = await startServer();
console.log(`Mica is running. Open ${url}`);
