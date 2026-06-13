const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require('@whiskeysockets/baileys')

const axios = require('axios')

// ================= AI FUNCTION =================
async function getAIResponse(text) {
  try {
    const res = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: text }]
      },
      {
        headers: {
          Authorization: "Bearer YOUR_API_KEY_HERE",
          "Content-Type": "application/json"
        }
      }
    )

    return res.data.choices[0].message.content
  } catch (e) {
    console.log("AI Error:", e.message)
    return "⚠️ AI failed to respond."
  }
}

// ================= BOT START =================
async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('./auth')

  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: true
  })

  sock.ev.on('creds.update', saveCreds)

  // ========== CONNECTION HANDLER ==========
  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update

    if (connection === 'open') {
      console.log("✅ Bot connected successfully")
    }

    if (connection === 'close') {
      const reason = lastDisconnect?.error?.output?.statusCode

      console.log("❌ Disconnected:", reason)

      if (reason !== DisconnectReason.loggedOut) {
        startBot()
      }
    }
  })

  // ========== MESSAGE HANDLER ==========
  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0]
    if (!msg.message) return

    const from = msg.key.remoteJid
    const text =
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      ""

    console.log("📩", text)

    // ================= COMMANDS =================

    // MENU
    if (text === "menu") {
      return sock.sendMessage(from, {
        text:
`📋 BOT MENU

🤖 ai <message> → Talk to AI
👋 hi → test bot
👥 tagall → mention group users (group only)
ℹ️ info → bot info`
      })
    }

    // TEST
    if (text === "hi") {
      return sock.sendMessage(from, {
        text: "Hello 👋 Bot is alive!"
      })
    }

    // BOT INFO
    if (text === "info") {
      return sock.sendMessage(from, {
        text: "🤖 WhatsApp AI Bot\nBuilt with Baileys + OpenAI"
      })
    }

    // ================= AI CHAT =================
    if (text.startsWith("ai ")) {
      const prompt = text.replace("ai ", "")
      const reply = await getAIResponse(prompt)

      return sock.sendMessage(from, { text: reply })
    }

    // ================= GROUP FEATURES =================
    if (text === "tagall") {
      const isGroup = from.endsWith("@g.us")
      if (!isGroup) {
        return sock.sendMessage(from, { text: "❌ This works only in groups." })
      }

      const metadata = await sock.groupMetadata(from)
      const mentions = metadata.participants.map(p => p.id)

      return sock.sendMessage(from, {
        text: "📢 Attention everyone!",
        mentions
      })
    }
  })
}

// ================= START =================
startBot()
