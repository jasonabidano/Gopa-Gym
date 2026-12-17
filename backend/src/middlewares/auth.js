const jwt = require('jsonwebtoken')
const config = require('../config')
const { ClientError } = require('../errors')

// Akun member belum punya endpoint sendiri, jadi semua endpoint setelah login khusus admin
const requireAdmin = (req, res, next) => {
  const header = req.headers.authorization
  if (!header) {
    throw new ClientError('Silakan login terlebih dahulu', 401)
  }

  const token = header.replace('Bearer ', '')
  try {
    req.user = jwt.verify(token, config.jwtSecret)
  } catch {
    throw new ClientError('Sesi login tidak valid, silakan login ulang', 401)
  }

  if (req.user.role !== 'admin') {
    throw new ClientError('Akses hanya untuk admin', 403)
  }
  next()
}

module.exports = { requireAdmin }
