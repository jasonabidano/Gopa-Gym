const express = require('express')
const prisma = require('../db')

const router = express.Router()

// Hasil analisis Member Analytics (id = 1) — tidak diubah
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

// Hasil analisis Business Intelligence & ML (id = 2) — terpisah dari id = 1
router.get('/bi', async (req, res) => {
  const row = await prisma.dashboardAnalytics.findUnique({ where: { id: 2 } })

  res.json({
    status: 'success',
    data: {
      payload: row?.payload ?? {},
      updatedAt: row?.updatedAt ?? null,
    },
  })
})

module.exports = router
