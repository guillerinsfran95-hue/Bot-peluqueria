// ============================================================
//  BOT DE AGENDAMIENTO - PELUQUERÍA  (Baileys + Baileys)
// ============================================================
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import pino from "pino";
import fs from "fs";
import http from "http";

// ─── SERVIDOR HTTP PARA VER EL QR EN EL NAVEGADOR ───────────
let qrDataUrl = null;
let botConectado = false;

const server = http.createServer((req, res) => {
  if (req.url === "/qr" || req.url === "/") {
    if (botConectado) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<html><body style="font-family:sans-serif;text-align:center;padding:40px;background:#f0fff4">
        <h2 style="color:#1D9E75">✅ Bot conectado y funcionando</h2>
        <p>El bot ya está vinculado a WhatsApp. No necesitás escanear nada.</p>
      </body></html>`);
    } else if (qrDataUrl) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<html><body style="font-family:sans-serif;text-align:center;padding:40px;background:#fff">
        <h2>Escaneá este QR con WhatsApp</h2>
        <img src="${qrDataUrl}" style="width:300px;height:300px;border:2px solid #ccc;border-radius:8px"/>
        <p style="color:#666">WhatsApp → ⋮ → Dispositivos vinculados → Vincular dispositivo</p>
        <p style="color:#999;font-size:13px">Esta página se actualiza automáticamente cada 20 segundos</p>
        <script>setTimeout(()=>location.reload(),20000)</script>
      </body></html>`);
    } else {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<html><body style="font-family:sans-serif;text-align:center;padding:40px">
        <h2>Iniciando bot...</h2>
        <p>Esperá unos segundos y recargá la página</p>
        <script>setTimeout(()=>location.reload(),3000)</script>
      </body></html>`);
    }
  } else {
    res.writeHead(404); res.end("Not found");
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🌐 Servidor QR iniciado en puerto ${PORT}`);
  console.log(`   Abrí la URL pública de Railway para ver el QR\n`);
});

// ─── CONFIGURACIÓN ──────────────────────────────────────────
const CONFIG = {
  OWNER_NUMBER: "595991234567@s.whatsapp.net",
  PELUQUERIA_NOMBRE: "Peluquería Don Luis",
  HORA_INICIO: 8,
  HORA_FIN: 19,
  DURACION_TURNO: 30,
};

// ─── SERVICIOS ──────────────────────────────────────────────
const SERVICIOS = [
  { id: "1", nombre: "Corte de cabello", duracion: 30, precio: "50.000 Gs" },
  { id: "2", nombre: "Corte + barba",    duracion: 45, precio: "80.000 Gs" },
  { id: "3", nombre: "Barba / perfilado",duracion: 20, precio: "35.000 Gs" },
  { id: "4", nombre: "Coloración",       duracion: 90, precio: "150.000 Gs" },
  { id: "5", nombre: "Corte de niño",    duracion: 20, precio: "40.000 Gs" },
];

// ─── PERSISTENCIA ───────────────────────────────────────────
const CITAS_DIR = process.env.RAILWAY_ENVIRONMENT ? "/tmp" : "./data";
const CITAS_FILE = `${CITAS_DIR}/citas.json`;
if (!fs.existsSync(CITAS_DIR)) fs.mkdirSync(CITAS_DIR, { recursive: true });
if (!fs.existsSync(CITAS_FILE)) fs.writeFileSync(CITAS_FILE, "[]");

function cargarCitas() { return JSON.parse(fs.readFileSync(CITAS_FILE, "utf-8")); }
function guardarCita(cita) {
  const citas = cargarCitas(); citas.push(cita);
  fs.writeFileSync(CITAS_FILE, JSON.stringify(citas, null, 2));
}
function horariosOcupados(fecha) {
  return cargarCitas().filter(c => c.fecha === fecha && c.estado !== "cancelada").map(c => c.hora);
}

// ─── HORARIOS Y FECHAS ──────────────────────────────────────
function obtenerHorariosDisponibles(fecha) {
  const ocupados = horariosOcupados(fecha);
  const horarios = [];
  for (let h = CONFIG.HORA_INICIO; h < CONFIG.HORA_FIN; h++) {
    for (let m = 0; m < 60; m += CONFIG.DURACION_TURNO) {
      const hora = `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
      if (!ocupados.includes(hora)) horarios.push(hora);
    }
  }
  return horarios;
}

function obtenerFechasDisponibles() {
  const fechas = []; const hoy = new Date(); let contador = 0;
  while (fechas.length < 7) {
    const dia = new Date(hoy); dia.setDate(hoy.getDate() + contador); contador++;
    if (dia.getDay() !== 0) {
      fechas.push({
        iso: dia.toISOString().split("T")[0],
        label: dia.toLocaleDateString("es-PY", { weekday:"long", day:"numeric", month:"long" }),
      });
    }
  }
  return fechas;
}

// ─── SESIONES ───────────────────────────────────────────────
const sesiones = new Map();
function getSesion(jid) { if (!sesiones.has(jid)) sesiones.set(jid, { paso:"inicio" }); return sesiones.get(jid); }
function setSesion(jid, data) { sesiones.set(jid, { ...getSesion(jid), ...data }); }
function resetSesion(jid) { sesiones.set(jid, { paso:"inicio" }); }

// ─── MENSAJES ───────────────────────────────────────────────
function msgBienvenida() {
  return `✂️ *¡Bienvenido a ${CONFIG.PELUQUERIA_NOMBRE}!* ✂️\n\n¿Qué deseas hacer?\n\n1️⃣ Agendar un turno\n2️⃣ Ver mis citas\n3️⃣ Cancelar una cita\n\n_Responde con el número de tu opción._`;
}
function msgServicios() {
  let msg = `💈 *Elige un servicio:*\n\n`;
  SERVICIOS.forEach(s => { msg += `${s.id}️⃣ ${s.nombre} — ${s.precio} (${s.duracion} min)\n`; });
  return msg + `\n_Responde con el número del servicio._`;
}
function msgFechas() {
  const fechas = obtenerFechasDisponibles();
  let msg = `📅 *Elige una fecha:*\n\n`;
  fechas.forEach((f, i) => { msg += `${i+1}. ${f.label}\n`; });
  return msg + `\n_Responde con el número._`;
}
function msgHorarios(fecha) {
  const horarios = obtenerHorariosDisponibles(fecha);
  if (horarios.length === 0) return `😔 No hay horarios disponibles para ese día.\n\n${msgFechas()}`;
  let msg = `🕐 *Horarios disponibles:*\n\n`;
  horarios.forEach((h, i) => { msg += `${i+1}. ${h}\n`; });
  return msg + `\n_Responde con el número._`;
}

// ─── PROCESADOR ─────────────────────────────────────────────
async function procesarMensaje(sock, jid, texto) {
  const s = getSesion(jid);
  const txt = texto.trim();
  if (["hola","inicio","menu","menú","0"].includes(txt.toLowerCase())) { resetSesion(jid); return msgBienvenida(); }

  switch (s.paso) {
    case "inicio": {
      if (txt === "1") { setSesion(jid, { paso:"elegir_servicio" }); return msgServicios(); }
      if (txt === "2") {
        const citas = cargarCitas().filter(c => c.jid === jid && c.estado !== "cancelada");
        if (citas.length === 0) return `📋 No tienes citas agendadas.\n\nEscribe *menu* para volver.`;
        let msg = `📋 *Tus citas:*\n\n`;
        citas.forEach((c, i) => { msg += `${i+1}. ${c.servicio} — ${c.fecha} a las ${c.hora}\n`; });
        return msg + `\nEscribe *menu* para volver.`;
      }
      if (txt === "3") {
        const citas = cargarCitas().filter(c => c.jid === jid && c.estado !== "cancelada");
        if (citas.length === 0) return `No tienes citas para cancelar.\n\nEscribe *menu* para volver.`;
        let msg = `❌ *¿Cuál cita deseas cancelar?*\n\n`;
        citas.forEach((c, i) => { msg += `${i+1}. ${c.servicio} — ${c.fecha} a las ${c.hora}\n`; });
        setSesion(jid, { paso:"cancelar", citas_usuario: citas });
        return msg + `\n_Responde con el número._`;
      }
      return msgBienvenida();
    }
    case "elegir_servicio": {
      const srv = SERVICIOS.find(s => s.id === txt);
      if (!srv) return `Por favor elige un número válido del 1 al ${SERVICIOS.length}.\n\n${msgServicios()}`;
      setSesion(jid, { paso:"elegir_fecha", servicio:srv }); return msgFechas();
    }
    case "elegir_fecha": {
      const fechas = obtenerFechasDisponibles();
      const idx = parseInt(txt) - 1;
      if (isNaN(idx) || idx < 0 || idx >= fechas.length) return `Por favor elige un número válido.\n\n${msgFechas()}`;
      setSesion(jid, { paso:"elegir_hora", fecha:fechas[idx] }); return msgHorarios(fechas[idx].iso);
    }
    case "elegir_hora": {
      const horarios = obtenerHorariosDisponibles(s.fecha.iso);
      const idx = parseInt(txt) - 1;
      if (isNaN(idx) || idx < 0 || idx >= horarios.length) return `Por favor elige un número válido.\n\n${msgHorarios(s.fecha.iso)}`;
      setSesion(jid, { paso:"confirmar_nombre", hora:horarios[idx] }); return `👤 ¿Cuál es tu nombre completo?`;
    }
    case "confirmar_nombre": {
      if (txt.length < 2) return `Por favor ingresa tu nombre.`;
      setSesion(jid, { paso:"confirmar", nombre:txt });
      return `✅ *Confirma tu cita:*\n\n👤 Nombre: ${txt}\n✂️ Servicio: ${s.servicio.nombre}\n📅 Fecha: ${s.fecha.label}\n🕐 Hora: ${s.hora}\n💰 Precio: ${s.servicio.precio}\n\n¿Confirmamos?\n1. ✅ Sí, confirmar\n2. ❌ Cancelar`;
    }
    case "confirmar": {
      if (txt === "1") {
        const cita = { id:Date.now().toString(), jid, nombre:s.nombre, servicio:s.servicio.nombre, fecha:s.fecha.iso, hora:s.hora, precio:s.servicio.precio, estado:"confirmada", creadoEn:new Date().toISOString() };
        guardarCita(cita);
        resetSesion(jid);
        await sock.sendMessage(CONFIG.OWNER_NUMBER, { text:`🔔 *Nueva cita agendada*\n\n👤 ${cita.nombre}\n✂️ ${cita.servicio}\n📅 ${s.fecha.label}\n🕐 ${cita.hora}\n📱 ${jid.replace("@s.whatsapp.net","")}` });
        return `🎉 *¡Cita confirmada!*\n\nTe esperamos el *${s.fecha.label}* a las *${s.hora}* hs.\n\nSi necesitas cancelar, escribe *menu*.\n¡Gracias por elegirnos! 💈`;
      }
      resetSesion(jid); return `Cita cancelada. Escribe *hola* cuando quieras agendar.`;
    }
    case "cancelar": {
      const idx = parseInt(txt) - 1;
      if (!s.citas_usuario || isNaN(idx) || idx < 0 || idx >= s.citas_usuario.length) return `Por favor elige un número válido.`;
      const citaACancelar = s.citas_usuario[idx];
      const todas = cargarCitas();
      fs.writeFileSync(CITAS_FILE, JSON.stringify(todas.map(c => c.id === citaACancelar.id ? {...c, estado:"cancelada"} : c), null, 2));
      resetSesion(jid);
      return `✅ Tu cita del *${citaACancelar.fecha}* a las *${citaACancelar.hora}* fue cancelada.\n\nEscribe *menu* para volver.`;
    }
    default: resetSesion(jid); return msgBienvenida();
  }
}

// ─── INICIO DEL BOT ──────────────────────────────────────────
async function iniciarBot() {
  const authDir = process.env.RAILWAY_ENVIRONMENT ? "/tmp/auth_info" : "./auth_info";
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({ version, auth:state, logger:pino({ level:"silent" }), printQRInTerminal:false });

  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      qrDataUrl = await QRCode.toDataURL(qr, { width:400 });
      console.log("\n📱 QR generado! Abrí la URL pública de tu servicio en Railway para escanearlo.");
    }
    if (connection === "open") {
      botConectado = true; qrDataUrl = null;
      console.log(`\n✅ Bot conectado y listo para recibir mensajes!\n`);
    }
    if (connection === "close") {
      botConectado = false;
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) { console.log("🔄 Reconectando..."); iniciarBot(); }
      else console.log("❌ Sesión cerrada.");
    }
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      if (msg.key.fromMe || !msg.message) continue;
      const jid = msg.key.remoteJid;
      if (jid.includes("@g.us")) continue;
      const texto = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
      if (!texto) continue;
      try {
        const respuesta = await procesarMensaje(sock, jid, texto);
        if (respuesta) await sock.sendMessage(jid, { text:respuesta });
      } catch (err) {
        console.error("Error:", err);
        await sock.sendMessage(jid, { text:"😓 Error. Escribe *hola* para reiniciar." });
      }
    }
  });
}

iniciarBot().catch(console.error);
