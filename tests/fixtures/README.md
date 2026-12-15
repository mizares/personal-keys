# Fixtures de prueba

Bóvedas `.kdbx` creadas a mano en KeePassXC. Son desechables: nunca se usa la bóveda real en desarrollo.

**Contraseña de todos los fixtures:** `Contraseña123#` (sin archivo clave).

## Fixtures de apertura (spec 00)

| Archivo | Formato | KDF | Parámetros KDF |
| ------- | ------- | --- | -------------- |
| `kdbx31-aes.kdbx` | KDBX 3.1 | AES-KDF | rondas bajas |
| `kdbx4-argon2d.kdbx` | KDBX 4.0 | Argon2d | M=1 MiB, I=2000, P=2 |
| `kdbx4-argon2id.kdbx` | KDBX 4.0 | Argon2id | M=1 MiB |

Los tres tienen el mismo contenido. El nombre de la base coincide con el del archivo (sin extensión).

- Grupo raíz `Raíz` con `Grupo A` y `Grupo B`.
- En `Grupo A`: `Entrada A1`, usuario `usuario-a1`, contraseña `secreto-a1` (protegida) y atributo `token` = `valor-token` (protegido).

## `kdbx4-structure.kdbx` (spec 01)

KDBX 4.1, Argon2id, 1 MiB. Nombre de la base: `kdbx4-structure`.

```
Raíz (icono 48)
├── Grupo A            1 entrada
│   ├── Entrada completa
│   └── Subgrupo A1    1 entrada
│       └── Entrada icono propio
├── Grupo B            2 entradas
│   ├── Entrada campos
│   └── Entrada usuario protegido
└── Papelera           1 entrada (papelera de reciclaje, icono 43)
    └── Entrada borrada
```

| Entrada | Contenido |
| ------- | --------- |
| `Entrada completa` | usuario `usuario-completa`, contraseña `secreto-completa`, URL `https://ejemplo.test`, notas `notas de prueba`, etiqueta `etiqueta1`, expira el 2026-12-31T13:11:35Z, icono estándar 1 (`World`), con historial |
| `Entrada campos` | atributo `plano` = `valor-plano`, atributo protegido `secreto` = `valor-secreto` |
| `Entrada usuario protegido` | usuario `usuario-oculto` (en texto plano en el archivo; los tests lo vuelven protegido en memoria) |
| `Entrada icono propio` | icono personalizado (imagen de unos 23 KB), con historial |
| `Entrada borrada` | está en la papelera |

KeePassXC no permite proteger el campo estándar `UserName`, por eso el caso del usuario protegido se construye en memoria en el test y nunca se guarda.
