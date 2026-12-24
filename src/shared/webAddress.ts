export function readWebsite(address: string): string {
  return URL.parse(address)?.host.replace(/^www\./, '') ?? '';
}
