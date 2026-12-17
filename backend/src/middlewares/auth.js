const jwt = require('jsonwebtoken')
const config = require('../config')
const { ClientError } = require('../errors')

// Cek token dipisah biar admin dan member pakai aturan login yang sama
const readAuth = (req) => {
  const header = req.headers.authorization
  if (!header) {
    throw new ClientError('Silakan login terlebih dahulu', 401)
  }

  const token = header.replace('Bearer ', '')
  try {
    return jwt.verify(token, config.jwtSecret)
  } catch {
    throw new ClientError('Sesi login tidak valid, silakan login ulang', 401)
  }
}

const requireAdmin = (req, res, next) => {
  req.user = readAuth(req)
  if (req.user.role !== 'admin') {
    throw new ClientError('Akses hanya untuk admin', 403)
  }
  next()
}

const requireMember = (req, res, next) => {
  req.user = readAuth(req)
  if (req.user.role !== 'member') {
    throw new ClientError('Akses hanya untuk member', 403)
  }
  next()
}

module.exports = { requireAdmin, requireMember }
