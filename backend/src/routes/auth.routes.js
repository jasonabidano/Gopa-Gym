const express = require('express')
const Joi = require('joi')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const prisma = require('../db')
const config = require('../config')
const { ClientError } = require('../errors')
const { validateBody } = require('../middlewares/validate')

const router = express.Router()

const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().required().label('Email'),
  password: Joi.string().required().label('Password'),
})

router.post('/login', validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body

  const user = await prisma.user.findFirst({
    where: { email, isActive: true },
    include: { member: { select: { id: true, deletedAt: true } } },
  })

  // Pesannya sama biar gak ketahuan email mana yang terdaftar
  if (!user) {
    throw new ClientError('Email atau password salah', 401)
  }
  // Nonaktifin member cuma ngisi deletedAt, isActive di users gak ikut berubah
  if (user.member && user.member.deletedAt) {
    throw new ClientError('Email atau password salah', 401)
  }
  const isPasswordMatch = await bcrypt.compare(password, user.passwordHash)
  if (!isPasswordMatch) {
    throw new ClientError('Email atau password salah', 401)
  }

  const payload = { id: user.id, role: user.role }
  // Cukup buat satu hari kerja, besoknya login lagi
  const accessToken = jwt.sign(payload, config.jwtSecret, { expiresIn: '1d' })

  res.json({
    status: 'success',
    message: 'Login berhasil',
    data: {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        memberId: user.member ? user.member.id : null,
      },
    },
  })
})

module.exports = router
