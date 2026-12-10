# 📡 CazaEstafas · Radar de estafas en vivo

**¿Te llegó un SMS, WhatsApp o correo falso? Que nadie más pique.**

🔴 **En vivo:** https://cazaestafas.vercel.app

CazaEstafas es un radar colaborativo y en tiempo real de estafas. Subes la captura del mensaje falso que te llegó, aparece al instante en la pantalla de todo el mundo y con un toque avisas a tu familia por WhatsApp.

Cada año se pierden más de un billón de dólares en estafas en todo el mundo, y las víctimas suelen ser nuestros padres y abuelos. Las estafas se propagan en oleadas: la misma plantilla ("Hola mamá, cambié de número", "Tu paquete está retenido", "Tu cuenta ha sido bloqueada") llega a miles de personas en pocas horas. CazaEstafas convierte a cada persona que la recibe en una alarma para los demás.

## Qué hace

- 🚨 **Reportar en segundos**: captura, canal (SMS, WhatsApp, correo…), tipo de estafa, país y remitente.
- ✏️ **Tapa tus datos**: antes de subir la captura puedes arrastrar sobre ella para ocultar tu información personal. La imagen se recorta y comprime en el navegador.
- 📡 **Radar en vivo**: cada reporte nuevo aparece al instante en el radar, en el feed y con un aviso a todas las personas conectadas.
- 🙋 **"A mí también me llegó"**: un contador en tiempo real que muestra qué estafa se está extendiendo ahora mismo.
- 🔎 **¿Es estafa?**: pega un número, correo o enlace y comprueba si ya lo han reportado.
- 📲 **Avisar a la familia**: comparte el aviso por WhatsApp con un enlace directo al reporte.
- 🌎 **Global**: filtros por país y tipo de estafa, y un indicador de quién está conectado y desde dónde.

## Cómo usa Supabase

| Función | Uso |
|---|---|
| **Database** | Tabla `reports` con RLS: lectura pública e inserción anónima validada. La función `me_too()` (security definer) solo permite sumar de 1 en 1. |
| **Storage** | Bucket público `screenshots` para las capturas, ya comprimidas y con los datos personales tapados. |
| **Realtime: Postgres Changes** | Los INSERT y UPDATE de `reports` llegan al momento a todos los navegadores (feed, radar, contadores). |
| **Realtime: Presence** | Cuánta gente está mirando el radar y desde qué países. |

## Puesta en marcha

1. Ejecuta [`supabase/schema.sql`](supabase/schema.sql) en el SQL Editor de tu proyecto.
2. Pon tu URL y tu *publishable key* en [`config.js`](config.js).
3. Sirve la carpeta como sitio estático (GitHub Pages, Vercel, Netlify o `npx serve`).

Hecho en el **Supabase Builder Day** con HTML, CSS y JavaScript sin frameworks y `@supabase/supabase-js`.
