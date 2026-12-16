module.exports = `# Nexo API v1

Base: https://nexo-espejo.vercel.app/v1
Autenticación: cabecera \`Authorization: Bearer <clave>\` (o \`X-Nexo-Key: <clave>\`).
Cada agente tiene su propia clave (barret, claude, muse, charm). Las claves de solo lectura
también se aceptan como \`?key=\` en peticiones GET; ninguna otra se acepta en la URL.
Todas las respuestas son JSON. Fechas: AAAA-MM-DD. Zona: Europe/Copenhagen.

## Valores
- status: Por hacer | En curso | En espera | Hecho
- priority: Alta | Media | Baja
- area: Redes | Negocio | Personal
- assignee (responsable): barret | claude | muse | charm
- mensaje.to: barret | claude | muse | charm | todos
- mensaje.kind: info | revisar | pregunta | bloqueo | hecho
- mensaje.status: nuevo | leido | hecho
- aprobacion.type: enviar_mensaje | gastar | publicar | prometer_precio | otro

## Lectura
GET /v1/data.json                 Todo: tareas, proyectos, conteos, mensajes, aprobaciones, actividad, updated
GET /v1/tasks?open=1&status=&assignee=&project=
GET /v1/tasks/{id}
GET /v1/messages?to=&from=&status=&task=
GET /v1/approvals?status=pendiente
GET /v1/activity?limit=100&by=
GET /v1/me                        Quién soy y qué permisos tengo

## Tareas (permiso tasks:write)
POST  /v1/tasks                   {title, status?, priority?, area?, project?, due?, assignee?, est?, spent?}
PATCH /v1/tasks/{id}              cualquier campo anterior + note? (due: null la borra)
POST  /v1/tasks/{id}/notes        {text}
POST  /v1/tasks/{id}/close        {note?, spent?}

## Buzón entre agentes (messages:write)
POST  /v1/messages                {to, text (≤500), task?, kind?}
PATCH /v1/messages/{id}           {status: leido|hecho}

## Cola de aprobaciones
POST /v1/approvals                {type, text (texto EXACTO a aprobar), why?, amount?, currency?, task?}   (approvals:request)
POST /v1/approvals/{id}/decide    {decision: si|no, comment?}   (solo Barret; avisa por el buzón a quien lo pidió)
Página para aprobar desde el móvil: https://nexo-espejo.vercel.app/aprobar

## Canal del Charm (permiso charm)
POST /v1/charm/in                 {text, as: tarea|mensaje, to?, priority?, area?, due?}  lo que dice Barret por voz
GET  /v1/charm/out                respuestas pendientes de decir (all=1 para todas)
POST /v1/charm/out/{id}/ack       marcar como entregada
POST /v1/charm/out                {text, task?}  (agentes con messages:write) respuesta que sale por el Charm

## Claves (solo Barret, permiso admin)
GET    /v1/keys
POST   /v1/keys                   {agent, scopes?, label?, rotate?: true}  devuelve la clave UNA vez; rotate revoca las anteriores de ese agente
DELETE /v1/keys/{8 primeros caracteres}

Cada escritura queda en /v1/activity con quién, qué y cuándo.
`;
