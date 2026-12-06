const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason
} = require('@whiskeysockets/baileys')

const axios = require('axios')

// ===================================
// BOT CONFIGURATION
// ===================================

const BOT_NAME = "Calz AI Assistant"

// ENTER YOUR WHATSAPP NUMBER
const PHONE_NUMBER = "256742857966"

// ENTER YOUR OPENAI API KEY
const OPENAI_API_KEY = "YOUR_API_KEY_HERE"


// ===================================
// AI RESPONSE ENGINE
// ===================================

async function getAIResponse(text, chatType) {

    try {

        const response = await axios.post(
            "https://api.openai.com/v1/chat/completions",

            {
                model: "gpt-4o-mini",

                messages: [

                    {
                        role: "system",

                        content: `
You are ${BOT_NAME}, an intelligent WhatsApp AI assistant.

Your responsibilities:

1. Reply naturally to messages.
2. Be friendly, intelligent and respectful.
3. Understand questions and provide useful answers.
4. Keep conversations engaging.
5. Avoid unnecessarily long answers.
6. Respond appropriately in groups and private chats.
7. Never claim to be human.
8. If you don't know something, admit it.

You are currently communicating in a ${chatType}.
`
                    },

                    {
                        role: "user",
                        content: text
                    }

                ],

                temperature: 0.7,
                max_tokens: 500

            },

            {
                headers: {
                    Authorization: `Bearer ${OPENAI_API_KEY}`,
                    "Content-Type": "application/json"
                },

                timeout: 30000
            }

        )

        return response.data.choices[0].message.content

    } catch (error) {

        console.log("AI ERROR:", error.response?.data || error.message)

        return "Sorry, I'm having trouble responding right now. Please try again shortly."

    }

}


// ===================================
// MESSAGE EXTRACTOR
// ===================================

function extractMessage(msg) {

    const message = msg.message

    if (!message) return ""

    return (
        message.conversation ||
        message.extendedTextMessage?.text ||
        message.imageMessage?.caption ||
        message.videoMessage?.caption ||
        message.documentMessage?.caption ||
        message.buttonsResponseMessage?.selectedDisplayText ||
        message.listResponseMessage?.title ||
        ""
    )

}


// ===================================
// START WHATSAPP BOT
// ===================================

async function startBot() {

    console.log("Starting WhatsApp bot...")

    const { state, saveCreds } =
        await useMultiFileAuthState('./auth')


    const sock = makeWASocket({

        auth: state,

        printQRInTerminal: false,

        browser: ["Calz AI", "Chrome", "1.0.0"],

        markOnlineOnConnect: false

    })


    sock.ev.on('creds.update', saveCreds)


    // ===================================
    // WHATSAPP PAIRING
    // ===================================

    if (!state.creds.registered) {

        setTimeout(async () => {

            try {

                const code =
                    await sock.requestPairingCode(PHONE_NUMBER)

                console.log("\n================================")
                console.log("YOUR WHATSAPP PAIRING CODE:")
                console.log(code)
                console.log("================================\n")

            } catch (error) {

                console.log("PAIRING ERROR:", error.message)

            }

        }, 3000)

    }


    // ===================================
    // CONNECTION MANAGEMENT
    // ===================================

    sock.ev.on('connection.update', (update) => {

        const { connection, lastDisconnect } = update

        if (connection === 'open') {

            console.log("================================")
            console.log("CALZ AI BOT CONNECTED SUCCESSFULLY")
            console.log("================================")

        }


        if (connection === 'close') {

            const reason =
                lastDisconnect?.error?.output?.statusCode

            console.log("Connection closed:", reason)

            if (reason !== DisconnectReason.loggedOut) {

                console.log("Reconnecting...")

                setTimeout(() => startBot(), 3000)

            } else {

                console.log("Session logged out. Pair again.")

            }

        }

    })


    // ===================================
    // AUTOMATIC MESSAGE RESPONSES
    // ===================================

    sock.ev.on('messages.upsert', async ({ messages, type }) => {

        if (type !== 'notify') return

        for (const msg of messages) {

            try {

                // Ignore empty messages

                if (!msg.message) continue


                // Ignore messages sent by the bot itself

                if (msg.key.fromMe) continue


                // Identify chat

                const from = msg.key.remoteJid

                if (!from) continue


                // Ignore status updates

                if (from === 'status@broadcast') continue


                // Identify group or private chat

                const isGroup = from.endsWith('@g.us')

                const chatType = isGroup ? "WhatsApp group" : "private chat"


                // Extract incoming text

                const text = extractMessage(msg).trim()

                if (!text) continue


                console.log("\n--------------------------")

                console.log("NEW MESSAGE")

                console.log("CHAT:", chatType)

                console.log("MESSAGE:", text)

                console.log("--------------------------")


                // ===================================
                // BOT COMMANDS
                // ===================================

                if (text.toLowerCase() === "menu") {

                    await sock.sendMessage(from, {

                        text: `
🤖 ${BOT_NAME}

WELCOME!

Available commands:

📋 menu - Display this menu
👋 hi - Test the bot
ℹ️ info - Bot information
🤖 ai <message> - Ask AI a question
👥 tagall - Mention group members

You can also simply send me a message.
I will respond automatically!
                        `

                    })

                    continue

                }


                if (text.toLowerCase() === "hi") {

                    await sock.sendMessage(from, {

                        text: "Hello! 👋 I'm Calz AI. How can I help you today?"

                    })

                    continue

                }


                if (text.toLowerCase() === "info") {

                    await sock.sendMessage(from, {

                        text: `
🤖 ${BOT_NAME}

Powered by:
• Node.js
• Baileys
• OpenAI

Status: Online
Automatic replies: Enabled
                        `

                    })

                    continue

                }


                // ===================================
                // GROUP TAGGING
                // ===================================

                if (text.toLowerCase() === "tagall") {

                    if (!isGroup) {

                        await sock.sendMessage(from, {

                            text: "This command works in groups only."

                        })

                        continue

                    }


                    const metadata = await sock.groupMetadata(from)

                    const mentions =
                        metadata.participants.map(p => p.id)

                    await sock.sendMessage(from, {

                        text: "📢 Attention everyone!",

                        mentions

                    })

                    continue

                }


                // ===================================
                // AI CHAT
                // ===================================

                let prompt = text

                if (text.toLowerCase().startsWith("ai ")) {

                    prompt = text.substring(3).trim()

                }


                console.log("AI is thinking...")


                const reply = await getAIResponse(
                    prompt,
                    chatType
                )


                // Send AI response

                await sock.sendMessage(from, {

                    text: reply

                }, {

                    quoted: msg

                })


                console.log("Reply sent successfully!")

            } catch (error) {

                console.log("MESSAGE ERROR:", error.message)

            }

        }

    })

}


// ===================================
// RUN BOT
// ===================================

startBot().catch(error => {

    console.log("BOT START ERROR:", error)

})