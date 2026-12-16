# Nexo · espejo privado

Espejo de solo lectura de las tareas de Nexo. Los datos están cifrados (AES-256-GCM, clave derivada del código de acceso con PBKDF2) en `api/_data.json`; este repositorio no contiene nada legible.

Acceso: `https://<dominio>/?k=CÓDIGO`, `/data.json?k=CÓDIGO`, `/llms.txt?k=CÓDIGO`, o `https://<dominio>/CÓDIGO`.
