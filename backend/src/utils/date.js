const DAY = 24 * 60 * 60 * 1000

// Tanggal hari ini versi WITA, jam 00:00 UTC biar pas disimpan ke kolom DATE
const todayWita = () => new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' }))

const addDays = (date, n) => new Date(date.getTime() + n * DAY)

const daysBetween = (from, to) => Math.round((to.getTime() - from.getTime()) / DAY)

// Kolom DATE dikirim ke frontend sebagai YYYY-MM-DD, bukan timestamp
const toDateOnly = (date) => date.toISOString().slice(0, 10)

module.exports = { todayWita, addDays, daysBetween, toDateOnly }
