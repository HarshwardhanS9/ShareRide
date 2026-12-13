const path = require('path');
const multer = require('multer');
const config = require('../config');
const { ApiError } = require('../utils/http');
const storage = require('../utils/storage');

/*
 * Files are held in memory (max 5 MB each), checked, and only then written to storage
 * (local disk or Cloudinary, see utils/storage.js). After this middleware runs,
 * req.uploads = { images: [ref, ...], rcDocument: ref, dl: ref } with stored references.
 */

const KINDS = {
  'image/jpeg': { exts: ['.jpg', '.jpeg'], magic: [[0xff, 0xd8, 0xff]] },
  'image/png': { exts: ['.png'], magic: [[0x89, 0x50, 0x4e, 0x47]] },
  'application/pdf': { exts: ['.pdf'], magic: [[0x25, 0x50, 0x44, 0x46]] }, // "%PDF"
};
const IMAGE_TYPES = ['image/jpeg', 'image/png'];
const DOC_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const FIELD_KIND = { images: 'vehicles', rcDocument: 'documents', dl: 'documents' };

function filterFor(fieldTypes) {
  return (req, file, cb) => {
    const allowed = fieldTypes[file.fieldname];
    const kind = KINDS[file.mimetype];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed || !allowed.includes(file.mimetype) || !kind || !kind.exts.includes(ext)) {
      const names = (allowed || []).map((t) => t.split('/')[1].toUpperCase()).join('/');
      return cb(new ApiError(400, `Invalid file for "${file.fieldname}". Allowed: ${names || 'none'}`));
    }
    return cb(null, true);
  };
}

/**
 * The browser-supplied MIME type can be forged, so check each file's first bytes
 * ("magic number") before storing anything. Then save all files; if one save fails,
 * remove the ones already saved.
 */
async function checkAndStore(req, res, next) {
  const files = [];
  if (req.file) files.push(req.file);
  if (req.files) Object.values(req.files).forEach((arr) => files.push(...arr));

  const bad = files.find((f) => !KINDS[f.mimetype].magic.some((sig) => sig.every((b, i) => f.buffer[i] === b)));
  if (bad) return next(new ApiError(400, `"${bad.originalname}" is not a valid ${bad.mimetype} file`));

  const saved = [];
  req.uploads = { images: [] };
  try {
    for (const f of files) {
      // eslint-disable-next-line no-await-in-loop
      const ref = await storage.saveFile(FIELD_KIND[f.fieldname], f);
      saved.push(ref);
      if (f.fieldname === 'images') req.uploads.images.push(ref);
      else req.uploads[f.fieldname] = ref;
    }
  } catch (err) {
    saved.forEach((ref) => storage.deleteFile(ref));
    return next(err);
  }
  return next();
}

/** Remove everything this request uploaded (used when validation fails later). */
function discardUploads(req) {
  const u = req.uploads || {};
  [...(u.images || []), u.rcDocument, u.dl].filter(Boolean).forEach((ref) => storage.deleteFile(ref));
}

const limits = { fileSize: config.maxFileSize };
const memory = multer.memoryStorage();

const vehicleUpload = [
  multer({ storage: memory, limits, fileFilter: filterFor({ images: IMAGE_TYPES, rcDocument: DOC_TYPES }) }).fields([
    { name: 'images', maxCount: 5 },
    { name: 'rcDocument', maxCount: 1 },
  ]),
  checkAndStore,
];

const dlUpload = [
  multer({ storage: memory, limits, fileFilter: filterFor({ dl: DOC_TYPES }) }).single('dl'),
  checkAndStore,
];

module.exports = { vehicleUpload, dlUpload, discardUploads };
