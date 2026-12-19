const express = require('express')
const { requireAdmin, requireMember } = require('../middlewares/auth')

// Endpoint di sini otomatis pakai /api/v1
const router = express.Router()

router.get('/health', (req, res) => {
  res.json({ status: 'success', message: 'Gopa Gym API berjalan' })
})

router.use('/auth', require('./auth.routes'))
// Chatbot dipakai pengunjung landing page juga, jadi gak perlu login
router.use('/chat', require('./chat.routes'))
// Daftar paket dipakai landing page, jadi cek adminnya dipasang di dalam packages.routes.js
router.use('/packages', require('./packages.routes'))
// Endpoint khusus member, jadi dipasang sebelum requireAdmin
router.use('/me', requireMember, require('./me.routes'))
// Foto ditampilin lewat <img> yang gak bisa ngirim token, jadi cek adminnya dipasang di dalam photos.routes.js
router.use(require('./photos.routes'))

// Dipasang setelah login biar token lama yang udah kedaluwarsa gak ngeblok login ulang
router.use(requireAdmin)
router.use('/members', require('./members.routes'))
router.use(require('./memberships.routes'))
router.use(require('./checkins.routes'))
router.use('/products', require('./products.routes'))
router.use('/sales', require('./sales.routes'))
router.use('/transactions', require('./transactions.routes'))
router.use('/reports', require('./reports.routes'))
router.use('/analytics', require('./analytics.routes'))

module.exports = router
