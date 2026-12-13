/**
 * File storage with two interchangeable back ends:
 *
 *   Disk (default, local development and tests)
 *     vehicle photos -> uploads/vehicles/<file>    stored as "/uploads/vehicles/<file>" (public)
 *     documents      -> uploads/documents/<file>   stored as "documents/<file>"         (private)
 *
 *   Cloudinary (when CLOUDINARY_URL is set, e.g. on Vercel, whose filesystem is read-only)
 *     vehicle photos -> public delivery            stored as the full https URL
 *     documents      -> type "authenticated"        stored as "documents/<id>.<ext>"
 *                       viewable only through a short-lived signed download link
 *
 * Controllers only ever see the stored reference string, so they don't care which is active.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');

const useCloud = Boolean(process.env.CLOUDINARY_URL);
// On a serverless host without Cloudinary there is nowhere to keep files: uploads are refused
// with a clear message, while the rest of the API keeps working.
const noStorage = !useCloud && Boolean(process.env.VERCEL);
const CLOUD_FOLDER = 'shareride';
const LINK_TTL_SECONDS = 5 * 60;

let cloudinary = null;
if (useCloud) {
  // eslint-disable-next-line global-require
  cloudinary = require('cloudinary').v2; // reads CLOUDINARY_URL from the environment
  cloudinary.config({ secure: true });
}

const DIRS = {
  vehicles: path.join(config.uploadDir, 'vehicles'),
  documents: path.join(config.uploadDir, 'documents'),
};
// Only touch the filesystem when we actually store files on it (Vercel's disk is read-only).
if (!useCloud && !noStorage) Object.values(DIRS).forEach((d) => fs.mkdirSync(d, { recursive: true }));

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };
const randomName = () => `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;

function cloudUpload(buffer, options) {
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream(options, (err, res) => (err ? reject(err) : resolve(res))).end(buffer);
  });
}

/** Save a file. kind = 'vehicles' | 'documents'. Returns the reference to store in MongoDB. */
async function saveFile(kind, { buffer, mimetype }) {
  if (noStorage) {
    const err = new Error('File uploads are not configured on this server yet (CLOUDINARY_URL missing)');
    err.status = 503;
    throw err;
  }
  const name = randomName();
  const ext = EXT[mimetype];
  if (useCloud) {
    if (kind === 'vehicles') {
      const res = await cloudUpload(buffer, { folder: `${CLOUD_FOLDER}/vehicles`, public_id: name, resource_type: 'image' });
      return res.secure_url;
    }
    // PDFs are an "image" resource in Cloudinary. "authenticated" = no public URL exists.
    await cloudUpload(buffer, {
      folder: `${CLOUD_FOLDER}/documents`, public_id: name, resource_type: 'image', type: 'authenticated', format: ext,
    });
    return `documents/${name}.${ext}`;
  }
  const file = `${name}.${ext}`;
  await fs.promises.writeFile(path.join(DIRS[kind], file), buffer);
  return kind === 'vehicles' ? `/uploads/vehicles/${file}` : `documents/${file}`;
}

/** Delete a stored file. Never throws: a failed cleanup must not fail the request. */
async function deleteFile(ref) {
  if (!ref) return;
  try {
    if (useCloud) {
      if (ref.startsWith('documents/')) {
        const base = ref.slice('documents/'.length).replace(/\.[a-z]+$/, '');
        await cloudinary.uploader.destroy(`${CLOUD_FOLDER}/documents/${base}`, { type: 'authenticated', resource_type: 'image' });
      } else {
        const m = ref.match(/\/(shareride\/vehicles\/[^./]+)\.[a-z]+$/);
        if (m) await cloudinary.uploader.destroy(m[1], { resource_type: 'image' });
      }
      return;
    }
    const rel = ref.replace(/^\/?uploads\//, '');
    await fs.promises.unlink(path.join(config.uploadDir, rel));
  } catch {
    /* ignore */
  }
}

/** A link to a private document that stops working after a few minutes. */
function documentLink(ref) {
  const file = ref.slice('documents/'.length);
  if (useCloud) {
    const [base, format] = [file.replace(/\.[a-z]+$/, ''), file.split('.').pop()];
    return cloudinary.utils.private_download_url(`${CLOUD_FOLDER}/documents/${base}`, format, {
      type: 'authenticated',
      resource_type: 'image',
      expires_at: Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS,
      attachment: false,
    });
  }
  const token = jwt.sign({ purpose: 'file', file }, config.jwtSecret, { expiresIn: LINK_TTL_SECONDS });
  return `/api/files/raw/${encodeURIComponent(file)}?token=${token}`;
}

/** Verify a disk download token (disk mode only). Returns the absolute path or null. */
function resolveRawLink(file, token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (payload.purpose !== 'file' || payload.file !== file) return null;
  } catch {
    return null;
  }
  return path.join(DIRS.documents, path.basename(file));
}

module.exports = { useCloud, DIRS, saveFile, deleteFile, documentLink, resolveRawLink };
