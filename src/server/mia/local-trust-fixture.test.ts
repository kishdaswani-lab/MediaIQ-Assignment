import assert from "node:assert/strict";
import { createSign, generateKeyPairSync, X509Certificate, type KeyObject } from "node:crypto";
import tls from "node:tls";
import { describe, it } from "node:test";

describe("local trust fixture", () => {
  it("keeps an unknown local issuer out of the bundled store and still checks the hostname", () => {
    const ca = issueCertificate({ commonName: "MediaIQ Local Fixture CA", issuer: null, isCa: true });
    const leaf = issueCertificate({
      commonName: "localhost",
      san: "localhost",
      issuer: ca,
      isCa: false,
    });
    const caCert = new X509Certificate(ca.pem);
    const leafCert = new X509Certificate(leaf.pem);
    const bundledCertificates = (
      tls as typeof tls & { getCACertificates(type: "default"): string[] }
    ).getCACertificates("default");
    const bundled = new Set(bundledCertificates.map((pem: string) => new X509Certificate(pem).fingerprint256));

    assert.equal(caCert.verify(caCert.publicKey), true);
    assert.equal(leafCert.verify(caCert.publicKey), true);
    assert.equal(caCert.ca, true);
    assert.equal(leafCert.issuer, caCert.subject);
    assert.equal(bundled.has(caCert.fingerprint256), false);
    assert.equal(tls.checkServerIdentity("localhost", peerFrom(leafCert)), undefined);
    const wrongName = tls.checkServerIdentity("example.test", peerFrom(leafCert)) as
      | (Error & { code?: string })
      | undefined;
    assert.equal(wrongName?.code, "ERR_TLS_CERT_ALTNAME_INVALID");
  });
});

function peerFrom(certificate: X509Certificate): tls.PeerCertificate {
  return {
    subject: { CN: "localhost" },
    subjectaltname: certificate.subjectAltName ?? "",
  } as tls.PeerCertificate;
}

type Issued = { key: KeyObject; pem: string };

function issueCertificate(input: {
  commonName: string;
  san?: string;
  issuer: Issued | null;
  isCa: boolean;
}): Issued {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const spki = publicKey.export({ type: "spki", format: "der" });
  const serial = Buffer.from([0x01, 0x02, 0x03, 0x04, input.isCa ? 0x0a : 0x0b, 0x06, 0x07, 0x08]);
  const subject = distinguishedName(input.commonName);
  const issuerName = input.issuer ? distinguishedName("MediaIQ Local Fixture CA") : subject;
  const now = Date.now();
  const extensions = input.isCa
    ? [basicConstraints()]
    : [subjectAltName(input.san ?? input.commonName)];
  const tbs = seq(Buffer.concat([
    context(0, integer(Buffer.from([0x02]))),
    integer(serial),
    sha256Rsa(),
    issuerName,
    seq(Buffer.concat([utc(new Date(now - 60_000)), utc(new Date(now + 86_400_000))])),
    subject,
    spki,
    context(3, seq(Buffer.concat(extensions))),
  ]));
  const signature = createSign("RSA-SHA256").update(tbs).sign(input.issuer?.key ?? privateKey);
  const der = seq(Buffer.concat([tbs, sha256Rsa(), bitString(signature)]));
  const pem = `-----BEGIN CERTIFICATE-----\n${der.toString("base64").match(/.{1,64}/g)?.join("\n")}\n-----END CERTIFICATE-----\n`;
  return { key: privateKey, pem };
}

function distinguishedName(commonName: string): Buffer {
  return seq(set(seq(Buffer.concat([oid([2, 5, 4, 3]), utf8(commonName)]))));
}

function sha256Rsa(): Buffer {
  return seq(Buffer.concat([oid([1, 2, 840, 113549, 1, 1, 11]), Buffer.from([0x05, 0x00])]));
}

function basicConstraints(): Buffer {
  return extension(oid([2, 5, 29, 19]), seq(boolean(true)));
}

function subjectAltName(dns: string): Buffer {
  const name = Buffer.from(dns);
  return extension(oid([2, 5, 29, 17]), seq(Buffer.concat([Buffer.from([0x82]), length(name.length), name])));
}

function extension(id: Buffer, value: Buffer): Buffer {
  return seq(Buffer.concat([id, octet(value)]));
}

function boolean(value: boolean): Buffer {
  return Buffer.concat([Buffer.from([0x01, 0x01, value ? 0xff : 0x00])]);
}

function integer(value: Buffer): Buffer {
  const body = value[0] & 0x80 ? Buffer.concat([Buffer.from([0x00]), value]) : value;
  return Buffer.concat([Buffer.from([0x02]), length(body.length), body]);
}

function utc(date: Date): Buffer {
  const part = (value: number) => String(value).padStart(2, "0");
  const text = `${String(date.getUTCFullYear()).slice(2)}${part(date.getUTCMonth() + 1)}${part(date.getUTCDate())}${part(date.getUTCHours())}${part(date.getUTCMinutes())}${part(date.getUTCSeconds())}Z`;
  return Buffer.concat([Buffer.from([0x17]), length(text.length), Buffer.from(text)]);
}

function oid(parts: number[]): Buffer {
  const bytes = [parts[0] * 40 + parts[1]];
  for (const part of parts.slice(2)) {
    const encoded = [part & 0x7f];
    let rest = part >> 7;
    while (rest > 0) {
      encoded.unshift((rest & 0x7f) | 0x80);
      rest >>= 7;
    }
    bytes.push(...encoded);
  }
  return Buffer.concat([Buffer.from([0x06]), length(bytes.length), Buffer.from(bytes)]);
}

function utf8(value: string): Buffer {
  const body = Buffer.from(value);
  return Buffer.concat([Buffer.from([0x0c]), length(body.length), body]);
}

function octet(value: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0x04]), length(value.length), value]);
}

function bitString(value: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from([0x00]), value]);
  return Buffer.concat([Buffer.from([0x03]), length(body.length), body]);
}

function seq(value: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0x30]), length(value.length), value]);
}

function set(value: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0x31]), length(value.length), value]);
}

function context(tag: number, value: Buffer): Buffer {
  return Buffer.concat([Buffer.from([0xa0 | tag]), length(value.length), value]);
}

function length(size: number): Buffer {
  if (size < 128) {
    return Buffer.from([size]);
  }
  const bytes: number[] = [];
  let rest = size;
  while (rest > 0) {
    bytes.unshift(rest & 0xff);
    rest >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}
