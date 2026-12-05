import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function createKeyVault(encoded) {
  if (typeof encoded !== 'string' || !/^[a-f0-9]{64}$/i.test(encoded)) throw new Error('MADAR_KEY_ENCRYPTION_KEY must be 32 bytes encoded as hex.');
  const key=Buffer.from(encoded,'hex');
  const associatedData = owner => Buffer.from(`madar:partner-key:v1:${owner}`);
  return {
    seal(secret,owner) {
      const nonce=randomBytes(12);
      const cipher=createCipheriv('aes-256-gcm',key,nonce);
      cipher.setAAD(associatedData(owner));
      const encrypted=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
      return ['v1',nonce.toString('hex'),cipher.getAuthTag().toString('hex'),encrypted.toString('hex')].join(':');
    },
    open(value,owner) {
      const [,nonce,tag,data]=/^v1:([a-f\d]{24}):([a-f\d]{32}):([a-f\d]{140})$/.exec(value) ?? [];
      if (!nonce) throw new Error('Invalid encrypted partner key.');
      const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(nonce,'hex'));
      cipher.setAAD(associatedData(owner));
      cipher.setAuthTag(Buffer.from(tag,'hex'));
      return Buffer.concat([cipher.update(Buffer.from(data,'hex')),cipher.final()]).toString('utf8');
    },
  };
}
