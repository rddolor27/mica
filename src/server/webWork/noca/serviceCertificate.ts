import { createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const LIFE_MS = 24 * 60 * 60 * 1000;
const CLOCK_ROOM_MS = 5 * 60 * 1000;

const TAG = {
  boolean: 0x01,
  integer: 0x02,
  bits: 0x03,
  bytes: 0x04,
  id: 0x06,
  text: 0x0c,
  time: 0x18,
  list: 0x30,
  set: 0x31,
  dnsName: 0x82,
  ipAddress: 0x87,
  version: 0xa0,
  extensions: 0xa3,
};

const ID = {
  ecdsaWithSha256: [0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02],
  commonName: [0x55, 0x04, 0x03],
  subjectAltName: [0x55, 0x1d, 0x11],
  basicConstraints: [0x55, 0x1d, 0x13],
  extendedKeyUsage: [0x55, 0x1d, 0x25],
  serverAuth: [0x2b, 0x06, 0x01, 0x05, 0x05, 0x07, 0x03, 0x01],
};

export type ServiceCertificate = { certificate: string; privateKey: string };

export function createServiceCertificate(): ServiceCertificate {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const algorithm = encode(TAG.list, encodeId(ID.ecdsaWithSha256));
  const name = encode(
    TAG.list,
    encode(
      TAG.set,
      encode(TAG.list, encodeId(ID.commonName), encode(TAG.text, Buffer.from('localhost'))),
    ),
  );
  const content = encode(
    TAG.list,
    encode(TAG.version, encode(TAG.integer, Buffer.from([2]))),
    encode(TAG.integer, Buffer.concat([Buffer.from([1]), randomBytes(15)])),
    algorithm,
    name,
    encode(
      TAG.list,
      encodeTime(new Date(Date.now() - CLOCK_ROOM_MS)),
      encodeTime(new Date(Date.now() + LIFE_MS)),
    ),
    name,
    publicKey,
    encode(TAG.extensions, encode(TAG.list, ...describeUse())),
  );
  const signature = sign('sha256', content, createPrivateKey(privateKey));
  const signedContent = encode(TAG.list, content, algorithm, encodeBits(signature));
  return { certificate: toPem(signedContent), privateKey };
}

function describeUse(): Buffer[] {
  const isRequired = encode(TAG.boolean, Buffer.from([0xff]));
  return [
    encode(
      TAG.list,
      encodeId(ID.subjectAltName),
      encode(
        TAG.bytes,
        encode(
          TAG.list,
          encode(TAG.dnsName, Buffer.from('localhost')),
          encode(TAG.ipAddress, Buffer.from([127, 0, 0, 1])),
        ),
      ),
    ),
    encode(
      TAG.list,
      encodeId(ID.basicConstraints),
      isRequired,
      encode(TAG.bytes, encode(TAG.list)),
    ),
    encode(
      TAG.list,
      encodeId(ID.extendedKeyUsage),
      encode(TAG.bytes, encode(TAG.list, encodeId(ID.serverAuth))),
    ),
  ];
}

function encode(tag: number, ...parts: Buffer[]): Buffer {
  const content = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), encodeLength(content.length), content]);
}

function encodeLength(length: number): Buffer {
  if (length < 0x80) return Buffer.from([length]);
  return length < 0x100
    ? Buffer.from([0x81, length])
    : Buffer.from([0x82, length >> 8, length & 0xff]);
}

function encodeId(id: number[]): Buffer {
  return encode(TAG.id, Buffer.from(id));
}

function encodeBits(bits: Buffer): Buffer {
  return encode(TAG.bits, Buffer.from([0]), bits);
}

function encodeTime(time: Date): Buffer {
  const text = `${time.toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;
  return encode(TAG.time, Buffer.from(text));
}

function toPem(content: Buffer): string {
  const lines = content.toString('base64').match(/.{1,64}/g) ?? [];
  return ['-----BEGIN CERTIFICATE-----', ...lines, '-----END CERTIFICATE-----', ''].join('\n');
}
