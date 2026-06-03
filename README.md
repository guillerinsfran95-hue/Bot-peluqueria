# ✂️ Bot de Agendamiento — Peluquería (WhatsApp + Baileys)

## ¿Qué hace este bot?

- Recibe mensajes de WhatsApp
- Muestra menú de servicios con precios
- Permite elegir fecha y hora disponible
- Confirma la cita y guarda en archivo JSON
- Notifica al dueño cuando llega una nueva cita
- Permite ver y cancelar citas

---

## Instalación paso a paso

### 1. Requisitos
- Node.js v18 o superior → [nodejs.org](https://nodejs.org)
- Un número de WhatsApp para el bot (puede ser un número viejo)

### 2. Instalar dependencias

```bash
cd peluqueria-bot
npm install
```

### 3. Configurar el bot

Abre `src/bot.js` y edita la sección `CONFIG`:

```js
const CONFIG = {
  OWNER_NUMBER: "595991234567@s.whatsapp.net",  // Tu número con código de país
  PELUQUERIA_NOMBRE: "Peluquería Don Luis",      // Nombre de tu peluquería
  HORA_INICIO: 8,     // Hora de apertura (24hs)
  HORA_FIN: 19,       // Hora de cierre
  DURACION_TURNO: 30, // Minutos por turno
};
```

También puedes editar los servicios y precios:

```js
const SERVICIOS = [
  { id: "1", nombre: "Corte de cabello", duracion: 30, precio: "50.000 Gs" },
  // agrega o edita los que necesites
];
```

### 4. Ejecutar el bot

```bash
npm start
```

Aparecerá un código QR en la terminal. Escanéalo con WhatsApp:
> **WhatsApp → ⋮ → Dispositivos vinculados → Vincular dispositivo**

¡Listo! El bot ya está activo.

---

## Estructura de archivos

```
peluqueria-bot/
├── src/
│   └── bot.js          ← Código principal del bot
├── data/
│   └── citas.json      ← Citas guardadas automáticamente
├── auth_info/          ← Sesión de WhatsApp (se crea al escanear)
└── package.json
```

---

## Flujo del bot

```
Cliente escribe "hola"
       │
       ▼
 Menú principal
 1. Agendar turno
 2. Ver mis citas
 3. Cancelar cita
       │
       ▼ (elige 1)
 Lista de servicios
       │
       ▼
 Fechas disponibles (próximos 7 días)
       │
       ▼
 Horarios disponibles
       │
       ▼
 Ingresa nombre
       │
       ▼
 Confirmación
       │
       ▼
 ✅ Cita guardada + notificación al dueño
```

---

## Ver las citas guardadas

Las citas se guardan en `data/citas.json`. Puedes abrirlo con cualquier editor de texto o importarlo a Excel.

---

## ¿Cómo mantenerlo corriendo?

Para que el bot no se detenga cuando cierras la terminal, usa **PM2**:

```bash
npm install -g pm2
pm2 start src/bot.js --name peluqueria-bot
pm2 save
pm2 startup
```

---

## Preguntas frecuentes

**¿El número puede ser bloqueado?**  
Es posible pero raro para uso pequeño. Evita enviar mensajes masivos sin que el cliente haya escrito primero.

**¿Funciona en celular?**  
El bot corre en una computadora o servidor. El número de WhatsApp del bot puede ser de cualquier teléfono.

**¿Puedo tener múltiples peluqueros?**  
Actualmente el bot tiene un solo calendario. Para múltiples peluqueros se necesita extender el código.
