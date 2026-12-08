const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');

// Cấu hình Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'embong-pos',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  },
});

const shiftStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'embong-pos/shifts',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  },
});

const upload = multer({ storage: storage });
const uploadShift = multer({
  storage: shiftStorage,
  limits: { fileSize: 8 * 1024 * 1024 }
});

exports.uploadMiddleware = upload.single('image');
exports.uploadShiftMiddleware = uploadShift.single('image');

exports.uploadImage = (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Không tìm thấy file ảnh' });
  }
  res.json({ image_url: req.file.path });
};
