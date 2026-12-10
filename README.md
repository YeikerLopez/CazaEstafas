# 📡 CazaEstafas · Radar de estafas en vivo

**¿Te llegó un SMS, WhatsApp o correo falso? Que nadie más pique.**

🔴 **En vivo:** https://cazaestafas.vercel.app

> **EN** — CazaEstafas is a real-time, crowd-sourced **scam radar**. You upload a screenshot of the fake SMS, WhatsApp or email you received, it pops up instantly on everyone's screen, and one tap warns your family on WhatsApp. Every person who receives a scam becomes an early warning for everyone else.

---

## El problema

Cada año se pierden más de **un billón de dólares** en estafas en todo el mundo, y las víctimas suelen ser nuestros padres y abuelos. Las estafas llegan en oleadas: la misma plantilla ("Hola mamá, cambié de número", "Tu paquete está retenido", "Tu cuenta ha sido bloqueada") alcanza a miles de personas en pocas horas. Cuando sale en las noticias, ya es tarde.

## La solución

CazaEstafas convierte a cada persona que recibe una estafa en una alarma para los demás, **en tiempo real**.

| | Función | Qué hace |
|---|---|---|
| 🚨 | **Reportar en segundos** | Captura + canal (SMS, WhatsApp, correo…) + tipo de estafa + país + remitente. |
| ✏️ | **Tapa tus datos** | Antes de subir la captura, arrastras sobre ella para ocultar tu información personal. La imagen se edita y comprime en el navegador. |
| 📡 | **Radar en vivo** | Cada reporte nuevo aparece al instante en el radar, en el feed y con un aviso a todas las personas conectadas. |
| 🙋 | **"Me llegó"** | Un contador en tiempo real que muestra qué estafa se está extendiendo ahora mismo. |
| 🔎 | **¿Es estafa?** | Pega un número, correo o enlace y comprueba si ya lo han reportado antes de responder. |
| 📲 | **Avisar a la familia** | Comparte el aviso por WhatsApp con un enlace directo al reporte y una tarjeta de vista previa. |
| 🚩 | **Moderación por la comunidad** | Con 3 marcas de "no es estafa / inapropiado", el reporte se oculta en vivo para todos. |
| 🌎 | **Global** | Filtros por país y por tipo de estafa, y un indicador de quién está conectado y desde dónde. |

## Cómo usa Supabase

| Función de Supabase | Uso en CazaEstafas |
|---|---|
| **Database (Postgres + RLS)** | Tabla `reports` con Row Level Security: lectura pública, inserción anónima validada (`hits = 1`, `flags = 0`), checks de longitud, canal y categoría, y ocultación automática con `flags < 3`. |
| **Database functions** | `me_too()` y `flag_report()` (*security definer*): los contadores solo suben de 1 en 1 y nadie puede manipularlos directamente. |
| **Storage** | Bucket público `screenshots` para las capturas, ya comprimidas y con los datos personales tapados. |
| **Realtime: Postgres Changes** | Los INSERT, UPDATE y DELETE de `reports` llegan al instante a todos los navegadores (feed, radar, contadores y moderación desde el dashboard). |
| **Realtime: Presence** | Cuánta gente está mirando el radar ahora mismo y desde qué países. |
| **Realtime: Broadcast** | Cuando la comunidad oculta un reporte, se avisa a todos los clientes para retirarlo de la pantalla. |

## Arquitectura

```mermaid
flowchart LR
  U1[📱 Persona que reporta] -- captura editada --> ST[(Supabase Storage<br/>bucket screenshots)]
  U1 -- insert reporte --> DB[(Postgres<br/>tabla reports + RLS)]
  U2[💻 Cualquier persona] -- rpc me_too / flag_report --> DB
  DB -- Postgres Changes<br/>INSERT · UPDATE · DELETE --> RT((Supabase Realtime))
  RT -- feed + radar + contadores en vivo --> U2
  RT -- Presence: conectados por país --> U2
  U2 -- Broadcast: ocultar reporte --> RT
  U2 -- 📲 WhatsApp --> F[👵 Familia avisada]
```

## Puesta en marcha

1. Ejecuta [`supabase/schema.sql`](supabase/schema.sql) y después [`supabase/02_moderacion.sql`](supabase/02_moderacion.sql) en el SQL Editor de tu proyecto.
2. Pon la URL de tu proyecto y tu *publishable key* en [`config.js`](config.js). Nunca pongas la secret key.
3. Sirve la carpeta como sitio estático (Vercel, GitHub Pages, Netlify o `npx serve`). No hay paso de compilación.

## Estructura

```
index.html                 Página: radar, buscador, feed y diálogos
styles.css                 Diseño (oscuro, responsive, mobile-first)
app.js                     Lógica: Supabase, Realtime, Storage, editor para tapar datos
config.js                  URL y publishable key (pública por diseño, la seguridad está en RLS)
supabase/schema.sql        Tabla, RLS, funciones, Realtime y bucket de Storage
supabase/02_moderacion.sql Moderación por la comunidad
```

Hecho en el **Supabase Builder Day** con HTML, CSS y JavaScript sin frameworks y `@supabase/supabase-js`.
