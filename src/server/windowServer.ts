import { startServer } from './startServer.ts';

process.stdin.on('close', () => process.exit()).resume();

const { url, followTeam } = await startServer();
console.log(`ready ${url}`);
followTeam((isWorking) => console.log(isWorking ? 'working' : 'resting'));
