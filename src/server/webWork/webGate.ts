import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { once } from 'node:events';
import {
  createServer,
  type IncomingMessage,
  request as sendRequest,
  type ServerResponse,
} from 'node:http';
import { type AddressInfo, connect, type LookupFunction } from 'node:net';
import type { Duplex } from 'node:stream';
import { isLoopbackHost, isPublicAddress } from './publicAddress.ts';

const WEB_PORTS = ['80', '443'];
const CONNECT_LIMIT_MS = 20_000;
const CLOSED_TEXT = 'Mica keeps this address closed for agents.';
const PROXY_HEADERS = ['proxy-connection', 'proxy-authorization'];

export type AddressKind = 'public' | 'thisComputer' | 'closed' | 'unknown';

type Target = { hostname: string; port: string; addresses: LookupAddress[] };

export class WebGate {
  readonly #server = createServer((request, response) => void this.#forward(request, response));
  readonly #openSockets = new Set<Duplex>();
  readonly #openedLocalHosts = new Set<string>();

  constructor() {
    this.#server.on('connection', (socket) => this.#keepTrack(socket));
    this.#server.on('connect', (request, socket) => void this.#openTunnel(request, socket));
  }

  async open(): Promise<string> {
    this.#server.listen(0, '127.0.0.1');
    await once(this.#server, 'listening');
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  close(): void {
    this.#server.close();
    for (const socket of this.#openSockets) socket.destroy();
  }

  openLocalHost({ host }: URL): void {
    this.#openedLocalHosts.add(host);
  }

  async #forward(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = URL.parse(request.url ?? '');
    const target = url?.protocol === 'http:' ? await this.#findTarget(url) : null;
    if (!url || !target) {
      response.writeHead(403, { 'Content-Type': 'text/plain' }).end(CLOSED_TEXT);
      return;
    }
    const headers = Object.fromEntries(
      Object.entries(request.headers).filter(([name]) => !PROXY_HEADERS.includes(name)),
    );
    const outgoing = sendRequest(
      {
        hostname: target.hostname,
        port: target.port,
        method: request.method,
        path: `${url.pathname}${url.search}`,
        headers,
        lookup: useOnly(target.addresses),
      },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
        answer.on('error', () => response.destroy());
      },
    );
    outgoing.on('error', () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(502, { 'Content-Type': 'text/plain' }).end('No answer.');
    });
    response.on('close', () => outgoing.destroy());
    request.pipe(outgoing);
  }

  async #openTunnel(request: IncomingMessage, browserSocket: Duplex): Promise<void> {
    browserSocket.on('error', () => browserSocket.destroy());
    const url = URL.parse(`https://${request.url}`);
    const target = url && (await this.#findTarget(url));
    if (!target) {
      browserSocket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    const siteSocket = connect({
      host: target.hostname,
      port: Number(target.port),
      lookup: useOnly(target.addresses),
      autoSelectFamily: true,
      timeout: CONNECT_LIMIT_MS,
    });
    this.#keepTrack(siteSocket);
    siteSocket.once('connect', () => {
      siteSocket.setTimeout(0);
      browserSocket.write('HTTP/1.1 200 Connection established\r\n\r\n');
      siteSocket.pipe(browserSocket);
      browserSocket.pipe(siteSocket);
    });
    siteSocket.on('timeout', () => siteSocket.destroy());
    siteSocket.on('error', () => browserSocket.destroy());
    siteSocket.on('close', () => browserSocket.destroy());
    browserSocket.on('close', () => siteSocket.destroy());
  }

  async #findTarget(url: URL): Promise<Target | null> {
    const { hostname, port, addresses } = await findAddresses(url);
    const isOpened = this.#openedLocalHosts.has(`${url.hostname}:${port}`);
    const isWebsite = WEB_PORTS.includes(port) && isAllPublic(addresses);
    return isOpened || isWebsite ? { hostname, port, addresses } : null;
  }

  #keepTrack(socket: Duplex): void {
    this.#openSockets.add(socket);
    socket.on('close', () => this.#openSockets.delete(socket));
  }
}

export async function findAddressKind(url: URL): Promise<AddressKind> {
  const { port, addresses } = await findAddresses(url);
  if (isLoopbackHost(url.hostname)) return 'thisComputer';
  if (addresses.length === 0) return 'unknown';
  return WEB_PORTS.includes(port) && isAllPublic(addresses) ? 'public' : 'closed';
}

async function findAddresses(url: URL): Promise<Target> {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const port = url.port || (url.protocol === 'http:' ? '80' : '443');
  try {
    return { hostname, port, addresses: await lookup(hostname, { all: true }) };
  } catch {
    return { hostname, port, addresses: [] };
  }
}

function isAllPublic(addresses: LookupAddress[]): boolean {
  return addresses.length > 0 && addresses.every(({ address }) => isPublicAddress(address));
}

function useOnly(addresses: LookupAddress[]): LookupFunction {
  return (_hostname, { all }, callback) => {
    const [first] = addresses;
    if (all) callback(null, addresses);
    else callback(null, first?.address ?? '', first?.family);
  };
}
