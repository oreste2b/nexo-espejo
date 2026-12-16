# Nexo · espejo privado

Espejo de solo lectura de las tareas de Nexo. Los datos están cifrados (AES-256-GCM, clave derivada del código de acceso con PBKDF2) en `api/_data.json`; este repositorio no contiene nada legible.

Acceso: `https://<dominio>/?k=CÓDIGO`, `/data.json?k=CÓDIGO`, `/llms.txt?k=CÓDIGO`, o `https://<dominio>/CÓDIGO`.

## API de agentes (v1)

Hub entre Barret, Claude, Muse y el Charm: tareas, buzón, cola de aprobaciones, canal del Charm y registro de actividad.
Documentación: `GET /v1/docs`. Aprobar desde el móvil: `/aprobar`.

- Claves por agente en la cabecera `Authorization: Bearer <clave>`; el repositorio solo guarda sus hashes (`api/_keys.json`). Se rotan con `POST /v1/keys {agent, rotate:true}`.
- Almacén: Upstash Redis conectado al proyecto en Vercel (variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`). Sin él, la API responde 503 en todo lo que no sea la documentación.
