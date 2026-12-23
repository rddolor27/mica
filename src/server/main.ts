import { startServer } from './startServer.ts';

const { url } = await startServer();
console.log(`Mica is running. Open ${url}`);
