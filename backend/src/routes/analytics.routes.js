const express = require('express')
const prisma = require('../db')

const router = express.Router()

// Hasil analisis tim DS cuma ada satu baris (id 1), jadi tinggal dibaca
router.get('/dashboard', async (req, res) => {
  const row = await prisma.dashboardAnalytics.findUnique({ where: { id: 1 } })

  res.json({
    status: 'success',
    data: {
      payload: row?.payload ?? {},
      updatedAt: row?.updatedAt ?? null,
    },
  })
})

module.exports = router
