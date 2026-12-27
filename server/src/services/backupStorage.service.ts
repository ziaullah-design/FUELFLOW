import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const ENCRYPTION_MAGIC = Buffer.from('FFENC1');

export interface BackupStorageObjectInfo {
  exists: boolean;
  sizeBytes?: number;
}

export interface BackupStorageProvider {
  readonly providerName: 'LOCAL' | 'S3' | 'R2';
  putObject(key: string, data: Buffer, contentType?: string): Promise<{ key: string; sizeBytes: number }>;
  headObject(key: string): Promise<BackupStorageObjectInfo>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
}

export function deriveAes256Key(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptBackupBuffer(plain: Buffer, secret: string): Buffer {
  const key = deriveAes256Key(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([ENCRYPTION_MAGIC, iv, authTag, encrypted]);
}

export function decryptBackupBuffer(payload: Buffer, secret: string): Buffer {
  if (payload.length < ENCRYPTION_MAGIC.length + 12 + 16) {
    throw new Error('Encrypted backup payload is truncated or invalid.');
  }
  const magic = payload.subarray(0, ENCRYPTION_MAGIC.length);
  if (!magic.equals(ENCRYPTION_MAGIC)) {
    throw new Error('Encrypted backup header mismatch.');
  }
  const ivStart = ENCRYPTION_MAGIC.length;
  const tagStart = ivStart + 12;
  const dataStart = tagStart + 16;

  const key = deriveAes256Key(secret);
  const iv = payload.subarray(ivStart, tagStart);
  const authTag = payload.subarray(tagStart, dataStart);
  const ciphertext = payload.subarray(dataStart);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export class LocalBackupStorageProvider implements BackupStorageProvider {
  public readonly providerName = 'LOCAL' as const;

  constructor(private readonly baseDir: string) {}

  private resolveKey(key: string): string {
    const safeName = path.basename(key);
    return path.join(this.baseDir, safeName);
  }

  async putObject(key: string, data: Buffer): Promise<{ key: string; sizeBytes: number }> {
    await fs.mkdir(this.baseDir, { recursive: true });
    const filePath = this.resolveKey(key);
    await fs.writeFile(filePath, data);
    return { key: path.basename(key), sizeBytes: data.length };
  }

  async headObject(key: string): Promise<BackupStorageObjectInfo> {
    const stat = await fs.stat(this.resolveKey(key)).catch(() => null);
    if (!stat) return { exists: false };
    return { exists: true, sizeBytes: stat.size };
  }

  async getObject(key: string): Promise<Buffer> {
    return fs.readFile(this.resolveKey(key));
  }

  async deleteObject(key: string): Promise<void> {
    await fs.rm(this.resolveKey(key), { force: true }).catch(() => undefined);
  }
}

export interface S3CompatibleConfig {
  providerName: 'S3' | 'R2';
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  prefix?: string;
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

export class S3CompatibleBackupStorageProvider implements BackupStorageProvider {
  public readonly providerName: 'S3' | 'R2';

  constructor(private readonly cfg: S3CompatibleConfig) {
    this.providerName = cfg.providerName;
  }

  private fullKey(key: string): string {
    const cleanKey = path.basename(key);
    const prefix = (this.cfg.prefix || '').replace(/^\/+|\/+$/g, '');
    return prefix ? `${prefix}/${cleanKey}` : cleanKey;
  }

  private async signedFetch(
    method: 'PUT' | 'HEAD' | 'GET' | 'DELETE',
    objectKey: string,
    body?: Buffer,
    contentType?: string
  ): Promise<Response> {
    const base = this.cfg.endpoint.replace(/\/+$/, '');
    const url = new URL(`${base}/${this.cfg.bucket}/${objectKey}`);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(body ?? '');

    const headers: Record<string, string> = {
      host: url.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
    if (contentType) {
      headers['content-type'] = contentType;
    }

    const sortedKeys = Object.keys(headers).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
    const signedHeaders = sortedKeys.join(';');
    const canonicalRequest = [
      method,
      url.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${this.cfg.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${this.cfg.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.cfg.region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign, 'utf8')
      .digest('hex');

    headers.Authorization = `AWS4-HMAC-SHA256 Credential=${this.cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return fetch(url.toString(), {
      method,
      headers,
      body: body ? new Uint8Array(body) : undefined,
    });
  }

  async putObject(
    key: string,
    data: Buffer,
    contentType = 'application/octet-stream'
  ): Promise<{ key: string; sizeBytes: number }> {
    const objectKey = this.fullKey(key);
    const res = await this.signedFetch('PUT', objectKey, data, contentType);
    if (!res.ok) {
      throw new Error(`Off-site backup upload failed (${res.status} ${res.statusText}).`);
    }
    return { key: objectKey, sizeBytes: data.length };
  }

  async headObject(key: string): Promise<BackupStorageObjectInfo> {
    const objectKey = key.includes('/') ? key : this.fullKey(key);
    const res = await this.signedFetch('HEAD', objectKey);
    if (res.status === 404) return { exists: false };
    if (!res.ok) {
      throw new Error(`Off-site backup check failed (${res.status}).`);
    }
    const len = Number(res.headers.get('content-length') || 0);
    return { exists: true, sizeBytes: Number.isFinite(len) ? len : undefined };
  }

  async getObject(key: string): Promise<Buffer> {
    const objectKey = key.includes('/') ? key : this.fullKey(key);
    const res = await this.signedFetch('GET', objectKey);
    if (!res.ok) {
      throw new Error(`Off-site backup download failed (${res.status}).`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async deleteObject(key: string): Promise<void> {
    const objectKey = key.includes('/') ? key : this.fullKey(key);
    await this.signedFetch('DELETE', objectKey).catch(() => undefined);
  }
}
