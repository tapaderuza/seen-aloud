/**
 * What happened to the content of one video. Counts come from the code that did
 * the work, not from the mode the person chose.
 */
export interface PrivacyLedger {
  /** Key frames read by the text recogniser and the pixel measurements. */
  framesRead: number;
  /** Key frames also described by Gemini Nano. */
  framesNano: number;
  /** Key frames sent to a cloud model, including requests that failed after they may have left. */
  framesSent: number;
  localRequests: number;
  remoteRequests: number;
  /** Consents given for this video, with the time. */
  consents: Array<{ what: 'cloud-frames'; granted: boolean; at: string }>;
  notes: string[];
}

export function emptyPrivacyLedger(): PrivacyLedger {
  return { framesRead: 0, framesNano: 0, framesSent: 0, localRequests: 0, remoteRequests: 0, consents: [], notes: [] };
}

/**
 * Other hosts this page has contacted, as the browser reports them. It covers
 * the page itself; it cannot see requests made inside workers or by the
 * browser's own speech services, and the interface says so.
 */
export function otherHosts(entries: ReadonlyArray<{ name: string }>, origin: string): string[] {
  const hosts = new Set<string>();
  for (const { name } of entries) {
    try {
      const url = new URL(name, origin);
      if (/^https?:$/u.test(url.protocol) && url.origin !== origin) hosts.add(url.host);
    } catch {
      // not a URL the browser fetched
    }
  }
  return [...hosts].sort();
}
