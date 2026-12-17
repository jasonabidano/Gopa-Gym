const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const config = require('../config')
const { validateBody } = require('../middlewares/validate')

const router = express.Router()

// Nama field ngikutin API chatbot biar body-nya bisa langsung diterusin
const chatSchema = Joi.object({
  message: Joi.string().trim().max(500).required().label('Pesan'),
  session_id: Joi.string().max(64).label('ID sesi'),
})

router.post('/', validateBody(chatSchema), async (req, res) => {
  let answer
  try {
    const response = await fetch(`${config.chatbotUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
    })
    if (!response.ok) {
      throw new Error(`Chatbot membalas status ${response.status}`)
    }
    answer = await response.json()
  } catch (error) {
    // Frontend punya jawaban cadangan sendiri kalau chatbot gak bisa dihubungi
    console.error(error)
    return res.status(503).json({ status: 'error', message: 'Chatbot sedang tidak dapat dihubungi' })
  }

  await prisma.chatLog.create({
    data: {
      sessionId: answer.session_id,
      message: req.body.message,
      reply: answer.jawaban,
      intent: answer.intent,
      confidence: answer.confidence,
    },
  })

  // Gak dibungkus status dan data biar frontend cukup ganti VITE_CHATBOT_URL ke backend
  res.json(answer)
})

module.exports = router
